import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { VariantScript } from "./scripts";
import { essayTaskVariant, exerciseVariant, lectureVariant, testVariant } from "./variants";

/**
 * Mavzuning boshqa yozuvdagi avtomatik qoralamasi: mavzu (ma'ruza), unga biriktirilgan mashqlar (kaliti va izohi
 * bilan), mavzu testlari va yozma topshiriqlar. Hammasi muharrirning o'z seansi bilan saqlash funksiyalari orqali —
 * ruxsat, tekshiruv, audit va «bir asl nusxaga bitta variant» qoidasi bazada. Mavjud variantlar qayta yaratilmaydi.
 * Kichik mavzu ota mavzusining variantiga biriktiriladi (ota varianti yo'q bo'lsa — avval u yaratiladi).
 * Testlar savolsiz yaratiladi: bazada testga faqat nashr qilingan mashq qo'shiladi (mutaxassis mashqlarni ko'rib,
 * Admin nashr qilgach, savollar qo'shiladi).
 */
export type VariantDraftResult = { ok: true; lectureId: string } | { ok: false; error: "not_found" | "failed"; code?: string };

type Row = Record<string, unknown>;
const rowOf = (data: unknown) => (Array.isArray(data) ? data[0] : data) as { id?: string } | null;

export async function createAutoVariant(session: SupabaseClient, baseLectureId: string, script: VariantScript): Promise<VariantDraftResult> {
  const fail = (scope: string, error: { code?: string } | null): VariantDraftResult => {
    console.error(`[pilla-web] linguistics.variant.${scope}: ${error?.code ?? "empty"}`);
    return { ok: false, error: "failed", code: error?.code };
  };
  const base = await session
    .from("lg_lectures")
    .select("id, section, title, body, position, objective, source_type, source_ref, code, script, status, parent_id")
    .eq("id", baseLectureId)
    .maybeSingle();
  if (base.error) return fail("base", base.error);
  const lecture = base.data as Row | null;
  if (!lecture || lecture.script !== "latn" || lecture.status === "archived") return { ok: false, error: "not_found" };

  // 1. Mavzu (mavjud bo'lsa — o'sha).
  const existing = await session.from("lg_lectures").select("id").eq("variant_of", baseLectureId).eq("script", script).maybeSingle();
  if (existing.error) return fail("lecture.existing", existing.error);
  let lectureId = existing.data ? String((existing.data as Row).id) : null;
  if (!lectureId) {
    // Kichik mavzu: ota mavzuning shu yozuvdagi varianti (yo'q bo'lsa — avval o'sha qoralama yaratiladi).
    let parent: string | null = null;
    if (typeof lecture.parent_id === "string") {
      const parentVariant = await session.from("lg_lectures").select("id").eq("variant_of", lecture.parent_id).eq("script", script).maybeSingle();
      if (parentVariant.error) return fail("lecture.parent", parentVariant.error);
      if (parentVariant.data) parent = String((parentVariant.data as Row).id);
      else {
        const created = await createAutoVariant(session, lecture.parent_id, script);
        if (!created.ok) return created;
        parent = created.lectureId;
      }
    }
    const text = lectureVariant({ title: String(lecture.title), body: String(lecture.body), objective: String(lecture.objective ?? "") }, script);
    const saved = await session.rpc("lg_save_lecture", {
      p_id: null,
      p_revision: null,
      p_section: lecture.section,
      p_title: text.title,
      p_body: text.body,
      p_position: lecture.position,
      p_objective: text.objective,
      p_source_type: lecture.source_type,
      p_source_ref: lecture.source_ref ?? "",
      p_code: lecture.code ?? null,
      p_parent: parent,
      p_script: script,
      p_variant_of: baseLectureId,
      p_origin: "auto",
    });
    if (saved.error) return fail("lecture.save", saved.error);
    lectureId = rowOf(saved.data)?.id ?? null;
    if (!lectureId) return fail("lecture.save", null);
  }

  // 2. Mashqlar (kalit va izoh — muharrir funksiyalari orqali; jadvaldan o'qilmaydi).
  const exercises = await session
    .from("lg_exercises")
    .select("id, section, kind, prompt, options, difficulty, source_type, source_ref, audience, code")
    .eq("lecture_id", baseLectureId)
    .eq("script", "latn")
    .neq("status", "archived")
    .order("position")
    .order("created_at");
  if (exercises.error) return fail("exercises", exercises.error);
  const baseExercises = (exercises.data ?? []) as Row[];
  const done = baseExercises.length
    ? await session.from("lg_exercises").select("variant_of").eq("script", script).in("variant_of", baseExercises.map((row) => String(row.id)))
    : { data: [], error: null };
  if (done.error) return fail("exercises.existing", done.error);
  const covered = new Set(((done.data ?? []) as Row[]).map((row) => String(row.variant_of)));
  for (const exercise of baseExercises) {
    const id = String(exercise.id);
    if (covered.has(id)) continue;
    const [key, explanation] = await Promise.all([session.rpc("lg_exercise_key", { p_id: id }), session.rpc("lg_exercise_explanation", { p_id: id })]);
    if (key.error) return fail("exercise.key", key.error);
    if (explanation.error) return fail("exercise.explanation", explanation.error);
    const text = exerciseVariant({ prompt: String(exercise.prompt), options: exercise.options, explanation: String(explanation.data ?? ""), answer: key.data }, script);
    const saved = await session.rpc("lg_save_exercise", {
      p_id: null,
      p_revision: null,
      p_section: exercise.section,
      p_kind: exercise.kind,
      p_prompt: text.prompt,
      p_options: text.options,
      p_answer: text.answer,
      p_explanation: text.explanation,
      p_difficulty: exercise.difficulty,
      p_source_type: exercise.source_type,
      p_source_ref: exercise.source_ref ?? "",
      p_audience: exercise.audience,
      p_lecture: lectureId,
      p_code: exercise.code ?? null,
      p_script: script,
      p_variant_of: id,
      p_origin: "auto",
    });
    if (saved.error) return fail("exercise.save", saved.error);
  }

  // 3. Mavzu testlari (savolsiz qoralama).
  const tests = await session
    .from("lg_tests")
    .select("id, title, description, purpose, time_limit_minutes, section, code")
    .eq("lecture_id", baseLectureId)
    .eq("script", "latn")
    .neq("status", "archived");
  if (tests.error) return fail("tests", tests.error);
  for (const test of (tests.data ?? []) as Row[]) {
    const has = await session.from("lg_tests").select("id").eq("variant_of", String(test.id)).eq("script", script).maybeSingle();
    if (has.error) return fail("test.existing", has.error);
    if (has.data) continue;
    const text = testVariant({ title: String(test.title), description: String(test.description ?? "") }, script);
    const saved = await session.rpc("lg_save_test", {
      p_id: null,
      p_revision: null,
      p_title: text.title,
      p_description: text.description,
      p_purpose: test.purpose,
      p_time_limit: test.time_limit_minutes ?? null,
      p_items: [],
      p_section: test.section ?? null,
      p_lecture: lectureId,
      p_code: test.code ?? null,
      p_script: script,
      p_variant_of: String(test.id),
      p_origin: "auto",
    });
    if (saved.error) return fail("test.save", saved.error);
  }

  // 4. Mavzuga biriktirilgan yozma topshiriqlar.
  const tasks = await session
    .from("lg_essay_tasks")
    .select("id, section, title, prompt, criteria, min_words, max_words")
    .eq("lecture_id", baseLectureId)
    .eq("script", "latn")
    .neq("status", "archived");
  if (tasks.error) return fail("tasks", tasks.error);
  for (const task of (tasks.data ?? []) as Row[]) {
    const has = await session.from("lg_essay_tasks").select("id").eq("variant_of", String(task.id)).eq("script", script).maybeSingle();
    if (has.error) return fail("task.existing", has.error);
    if (has.data) continue;
    const text = essayTaskVariant({ title: String(task.title), prompt: String(task.prompt), criteria: String(task.criteria ?? "") }, script);
    const saved = await session.rpc("lg_save_essay_task", {
      p_id: null,
      p_revision: null,
      p_section: task.section,
      p_lecture: lectureId,
      p_title: text.title,
      p_prompt: text.prompt,
      p_criteria: text.criteria,
      p_min_words: task.min_words,
      p_max_words: task.max_words,
      p_script: script,
      p_variant_of: String(task.id),
      p_origin: "auto",
    });
    if (saved.error) return fail("task.save", saved.error);
  }
  return { ok: true, lectureId };
}
