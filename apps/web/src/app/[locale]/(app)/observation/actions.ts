"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { formText } from "@/lib/auth/form-state";
import { EnvironmentError } from "@/lib/env";
import { type ActionError, loadMap, mapDatabaseError } from "@/lib/observation/server";
import {
  type Answers,
  canonicalJson,
  isUuid,
  type LessonFieldError,
  localizedTextSchema,
  MAX_TIME_SECONDS,
  mapStructureSchema,
  NOTE_MAX,
  parseLessonFields,
  rubricStructureSchema,
  sanitizeAnswers,
} from "@/lib/observation/shared";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * P moduli amallari. Har biri foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: ruxsat, holat qoidalari
 * va audit bazada (supabase/migrations/20261202100000_pedagogical_observation.sql). Bu yerda kiritilgan qiymat shakli
 * tekshiriladi va javoblar xaritaga moslab tozalanadi. Xato sababi foydalanuvchiga chiqmaydi — faqat kod.
 */

type Rpc = { ok: true; data: unknown } | { ok: false; error: ActionError; hint?: string };

async function rpc(name: string, args: Record<string, unknown>): Promise<Rpc> {
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { ok: false, error: "failed" };
  }
  const { data, error } = await session.rpc(name, args);
  if (error) {
    const mapped = mapDatabaseError(error.code);
    if (mapped === "failed") console.error(`[pilla-web] observation.${name}: ${error.code}`);
    return { ok: false, error: mapped, hint: typeof error.hint === "string" ? error.hint : undefined };
  }
  return { ok: true, data };
}

const position = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.min(MAX_TIME_SECONDS, Math.max(0, Math.floor(value))) : null);
const localeOf = (value: string) => (hasLocale(routing.locales, value) ? value : routing.defaultLocale);

// ---------------------------------------------------------------------------------------------------------------
// Talaba
// ---------------------------------------------------------------------------------------------------------------

export interface SimpleState {
  attempt: number;
  error?: ActionError;
}

/** Kuzatuvni boshlash (dars topshirig'i bilan tanishgach). Takroriy bosish xavfsiz — mavjud kuzatuv qaytadi. */
export async function startObservationAction(previous: SimpleState, formData: FormData): Promise<SimpleState> {
  const lessonId = formText(formData, "lessonId");
  if (!isUuid(lessonId)) return { attempt: previous.attempt + 1, error: "notFound" };
  const result = await rpc("po_start_observation", { p_lesson: lessonId });
  if (!result.ok) return { attempt: previous.attempt + 1, error: result.error };
  refresh();
  return { attempt: previous.attempt + 1 };
}

export type SaveResult = { ok: true; savedAt: string; revision: number } | { ok: false; error: ActionError };

/**
 * Avtosaqlash: javoblar (xaritaga moslab tozalanadi) va videodagi oxirgi joy. `revision` — brauzer oxirgi ko'rgan
 * javoblar versiyasi; boshqa oyna yoki qurilmada yangiroq javob saqlangan bo'lsa `stale` qaytadi va hech narsa yozilmaydi.
 */
export async function saveAnswersAction(observationId: string, answers: Answers, at: number | null, revision: number, unacknowledged: Answers | null = null): Promise<SaveResult> {
  if (!isUuid(observationId) || !Number.isSafeInteger(revision) || revision < 0) return { ok: false, error: "notFound" };
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return { ok: false, error: "failed" };
  }
  // Xarita darsdan olinadi (RLS: talaba faqat o'z kuzatuvini va e'lon qilingan darsni ko'radi).
  const { data: row, error } = await session.from("po_observations").select("lesson_id, po_lessons(map_id)").eq("id", observationId).maybeSingle();
  if (error) return { ok: false, error: "failed" };
  const mapId = (row?.po_lessons as { map_id?: string } | null)?.map_id;
  if (!row || !mapId) return { ok: false, error: "notFound" };
  const map = await loadMap(session, mapId);
  if (!map.ok) return { ok: false, error: "failed" };
  if (!map.value) return { ok: false, error: "notFound" };
  const clean = sanitizeAnswers(map.value.structure, answers);
  // Bazadagi chegara baytlarda (octet_length): kirill va ʻ/ʼ 2 bayt.
  if (Buffer.byteLength(JSON.stringify(clean), "utf8") >= 200_000) return { ok: false, error: "invalid" };
  const { data: saved, error: saveError } = await session.rpc("po_save_observation", { p_id: observationId, p_answers: clean, p_position: position(at), p_revision: revision });
  if (saveError) {
    if (saveError.hint === "stale") {
      // Oldingi saqlash bazaga yozilgan, lekin javobi yo'qolgan bo'lishi mumkin (tarmoq uzildi). Bazadagi javoblar aynan
      // shu oynaniki bo'lsa — bu ziddiyat emas: versiya qabul qilinadi.
      const { data: current } = await session.from("po_observations").select("answers, answers_revision").eq("id", observationId).maybeSingle();
      if (current && canonicalJson(current.answers) === canonicalJson(clean)) {
        return { ok: true, savedAt: new Date().toISOString(), revision: Number(current.answers_revision) };
      }
      // Bazada aynan shu oynaning javobi yo'qolgan oxirgi saqlashi turibdi (keyin talaba yozishda davom etgan): bu ham
      // ziddiyat emas — yangi javoblar bazadagi versiya bilan bir marta qayta yoziladi (versiya tekshiruvi saqlanadi).
      if (current && unacknowledged && canonicalJson(current.answers) === canonicalJson(sanitizeAnswers(map.value.structure, unacknowledged))) {
        const { data: retried, error: retryError } = await session.rpc("po_save_observation", {
          p_id: observationId,
          p_answers: clean,
          p_position: position(at),
          p_revision: Number(current.answers_revision),
        });
        if (!retryError) return { ok: true, savedAt: new Date().toISOString(), revision: Number(retried) };
        if (retryError.hint === "stale") return { ok: false, error: "stale" };
        const mapped = mapDatabaseError(retryError.code);
        if (mapped === "failed") console.error(`[pilla-web] observation.save: ${retryError.code}`);
        return { ok: false, error: mapped };
      }
      return { ok: false, error: "stale" };
    }
    const mapped = mapDatabaseError(saveError.code);
    if (mapped === "failed") console.error(`[pilla-web] observation.save: ${saveError.code}`);
    return { ok: false, error: mapped };
  }
  return { ok: true, savedAt: new Date().toISOString(), revision: Number(saved) };
}

/** Videodagi joyni eslab qolish (pauza, sahifadan chiqish). */
export async function savePositionAction(observationId: string, at: number): Promise<{ ok: boolean }> {
  const value = position(at);
  if (!isUuid(observationId) || value === null) return { ok: false };
  const result = await rpc("po_save_position", { p_id: observationId, p_position: value });
  return { ok: result.ok };
}

export interface NoteInput {
  at: number;
  body: string;
  section: string | null;
}
export type NoteResult = { ok: true; id: string } | { ok: false; error: ActionError | "noteEmpty" | "noteTooLong" | "noteTime" };

function checkNote(input: NoteInput): { ok: true; value: NoteInput } | { ok: false; error: "noteEmpty" | "noteTooLong" | "noteTime" | "invalid" } {
  const body = typeof input.body === "string" ? input.body.normalize("NFC").trim() : "";
  if (!body) return { ok: false, error: "noteEmpty" };
  if (body.length > NOTE_MAX) return { ok: false, error: "noteTooLong" };
  if (!Number.isInteger(input.at) || input.at < 0 || input.at > MAX_TIME_SECONDS) return { ok: false, error: "noteTime" };
  const section = input.section === null || input.section === "" ? null : input.section;
  if (section !== null && !/^[a-z][a-z0-9_]{2,40}$/.test(section)) return { ok: false, error: "invalid" };
  return { ok: true, value: { at: input.at, body, section } };
}

export async function addNoteAction(observationId: string, input: NoteInput): Promise<NoteResult> {
  if (!isUuid(observationId)) return { ok: false, error: "notFound" };
  const checked = checkNote(input);
  if (!checked.ok) return { ok: false, error: checked.error };
  const result = await rpc("po_add_note", { p_observation: observationId, p_at: checked.value.at, p_body: checked.value.body, p_section: checked.value.section });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, id: String(result.data) };
}

export async function updateNoteAction(noteId: string, input: NoteInput): Promise<NoteResult> {
  if (!isUuid(noteId)) return { ok: false, error: "notFound" };
  const checked = checkNote(input);
  if (!checked.ok) return { ok: false, error: checked.error };
  const result = await rpc("po_update_note", { p_id: noteId, p_at: checked.value.at, p_body: checked.value.body, p_section: checked.value.section });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, id: noteId };
}

export async function deleteNoteAction(noteId: string): Promise<{ ok: true } | { ok: false; error: ActionError }> {
  if (!isUuid(noteId)) return { ok: false, error: "notFound" };
  const result = await rpc("po_delete_note", { p_id: noteId });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export type SubmitResult = { ok: true } | { ok: false; error: ActionError; missing?: string[] };

/** Topshirish: baza to'liqlikni tekshiradi; yetishmasa bo'limlar kodi qaytadi (hint — vergul bilan). */
export async function submitObservationAction(observationId: string): Promise<SubmitResult> {
  if (!isUuid(observationId)) return { ok: false, error: "notFound" };
  const result = await rpc("po_submit_observation", { p_id: observationId });
  if (!result.ok) {
    const missing = result.error === "invalidState" && result.hint ? result.hint.split(",").map((code) => code.trim()).filter(Boolean) : undefined;
    return { ok: false, error: result.error, missing };
  }
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Baholovchi (Admin yoki biriktirilgan Expert)
// ---------------------------------------------------------------------------------------------------------------

export interface ReviewState {
  attempt: number;
  error?: ActionError | "scoresMissing" | "feedbackMissing" | "textTooLong";
}

// Bazadagi po_reviews_text_lengths cheklovi bilan bir xil.
const FEEDBACK_MAX = 3000;

export async function reviewSubmissionAction(previous: ReviewState, formData: FormData): Promise<ReviewState> {
  const next = previous.attempt + 1;
  const submissionId = formText(formData, "submissionId");
  const decision = formText(formData, "decision");
  const locale = localeOf(formText(formData, "locale"));
  if (!isUuid(submissionId) || (decision !== "graded" && decision !== "returned")) return { attempt: next, error: "invalid" };
  const codes = formData.getAll("criterion").filter((value): value is string => typeof value === "string" && /^[a-z][a-z0-9_]{2,40}$/.test(value));
  const scores: Record<string, number> = {};
  for (const code of codes) {
    const level = Number(formText(formData, `score.${code}`));
    if (!Number.isInteger(level) || level < 1 || level > 4) return { attempt: next, error: "scoresMissing" };
    scores[code] = level;
  }
  if (codes.length === 0) return { attempt: next, error: "scoresMissing" };
  const text = (name: string) => formText(formData, name).normalize("NFC").trim();
  const strengths = text("strengths");
  const improvements = text("improvements");
  const recommendations = text("recommendations");
  if ([strengths, improvements, recommendations].some((value) => value.length > FEEDBACK_MAX)) return { attempt: next, error: "textTooLong" };
  // Qaytarilgan ishda talaba nimani tuzatishini bilishi shart; baholangan ishda — kamida bitta izoh.
  if (decision === "returned" && !improvements) return { attempt: next, error: "feedbackMissing" };
  if (decision === "graded" && !strengths && !improvements && !recommendations) return { attempt: next, error: "feedbackMissing" };
  const result = await rpc("po_review_submission", {
    p_submission: submissionId,
    p_scores: scores,
    p_decision: decision,
    p_strengths: strengths,
    p_improvements: improvements,
    p_recommendations: recommendations,
  });
  if (!result.ok) return { attempt: next, error: result.error };
  redirect(`/${locale}/observation/review?reviewed=${decision}`);
}

// ---------------------------------------------------------------------------------------------------------------
// Kontent: darslar, xarita va rubrika versiyalari (Admin; qoralamani modul Experti ham tayyorlaydi)
// ---------------------------------------------------------------------------------------------------------------

export interface ManageState {
  attempt: number;
  error?: ActionError | LessonFieldError | "json" | "structure" | "code" | "expertReview";
  saved?: boolean;
  /** Xato bo'lsa kiritilgan qiymatlar (forma qayta tiklanganda yo'qolmasin). */
  values?: Record<string, string>;
}

const LESSON_FIELDS = ["title", "subject", "grade", "topic", "lessonType", "objective", "description", "instructions", "mapId", "rubricId"] as const;
const lessonValues = (formData: FormData) => Object.fromEntries(LESSON_FIELDS.map((name) => [name, formText(formData, name)]));

export async function saveLessonAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const next = previous.attempt + 1;
  const id = formText(formData, "id");
  const locale = localeOf(formText(formData, "locale"));
  if (id && !isUuid(id)) return { attempt: next, error: "notFound" };
  const fields = parseLessonFields(formData);
  if (!fields.ok) return { attempt: next, error: fields.error, values: lessonValues(formData) };
  const value = fields.value;
  const result = await rpc("po_save_lesson", {
    p_id: id || null,
    p_title: value.title,
    p_subject: value.subject,
    p_grade: value.grade,
    p_topic: value.topic,
    p_lesson_type: value.lessonType,
    p_objective: value.objective,
    p_description: value.description,
    p_instructions: value.instructions,
    p_map_id: value.mapId,
    p_rubric_id: value.rubricId,
  });
  if (!result.ok) return { attempt: next, error: result.error, values: lessonValues(formData) };
  if (!id) redirect(`/${locale}/observation/manage/lessons/${String(result.data)}?created=1`);
  refresh();
  return { attempt: next, saved: true };
}

export async function setLessonStatusAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const id = formText(formData, "id");
  const status = formText(formData, "status");
  if (!isUuid(id) || !["draft", "published", "archived"].includes(status)) return { attempt: previous.attempt + 1, error: "invalid" };
  const result = await rpc("po_set_lesson_status", { p_id: id, p_status: status });
  if (!result.ok) return { attempt: previous.attempt + 1, error: result.error };
  refresh();
  return { attempt: previous.attempt + 1, saved: true };
}

export async function setLessonConsentAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const id = formText(formData, "id");
  const confirmed = formText(formData, "confirmed");
  if (!isUuid(id) || (confirmed !== "yes" && confirmed !== "no")) return { attempt: previous.attempt + 1, error: "invalid" };
  const result = await rpc("po_set_lesson_consent", { p_id: id, p_confirmed: confirmed === "yes" });
  if (!result.ok) return { attempt: previous.attempt + 1, error: result.error };
  refresh();
  return { attempt: previous.attempt + 1, saved: true };
}

type Kind = "map" | "rubric";
const kindOf = (value: string): Kind | null => (value === "map" || value === "rubric" ? value : null);

function parseVersionJson(kind: Kind, titleText: string, structureText: string): { ok: true; title: unknown; structure: unknown } | { ok: false; error: "json" | "structure" } {
  let title: unknown;
  let structure: unknown;
  try {
    title = JSON.parse(titleText);
    structure = JSON.parse(structureText);
  } catch {
    return { ok: false, error: "json" };
  }
  if (!localizedTextSchema.safeParse(title).success) return { ok: false, error: "structure" };
  const schema = kind === "map" ? mapStructureSchema : rubricStructureSchema;
  if (!schema.safeParse(structure).success) return { ok: false, error: "structure" };
  return { ok: true, title, structure };
}

/** Yangi qoralama versiya: mavjud versiyadan nusxa (kod o'sha, raqam keyingisi). */
export async function cloneVersionAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const next = previous.attempt + 1;
  const kind = kindOf(formText(formData, "kind"));
  const sourceId = formText(formData, "sourceId");
  const locale = localeOf(formText(formData, "locale"));
  if (!kind || !isUuid(sourceId)) return { attempt: next, error: "invalid" };
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return { attempt: next, error: "failed" };
  }
  const { data: source, error } = await session.from(kind === "map" ? "po_maps" : "po_rubrics").select("code, title, structure").eq("id", sourceId).maybeSingle();
  if (error) return { attempt: next, error: "failed" };
  if (!source) return { attempt: next, error: "notFound" };
  const result = await rpc(kind === "map" ? "po_create_map_version" : "po_create_rubric_version", { p_code: source.code, p_title: source.title, p_structure: source.structure });
  if (!result.ok) return { attempt: next, error: result.error };
  redirect(`/${locale}/observation/manage/versions/${kind}/${String(result.data)}?created=1`);
}

/** Qoralama versiyani tahrirlash (JSON; brauzer va baza ham tekshiradi). */
export async function updateDraftVersionAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const next = previous.attempt + 1;
  const kind = kindOf(formText(formData, "kind"));
  const id = formText(formData, "id");
  if (!kind || !isUuid(id)) return { attempt: next, error: "invalid" };
  const parsed = parseVersionJson(kind, formText(formData, "title"), formText(formData, "structure"));
  if (!parsed.ok) return { attempt: next, error: parsed.error };
  const result = await rpc(kind === "map" ? "po_update_map_draft" : "po_update_rubric_draft", { p_id: id, p_title: parsed.title, p_structure: parsed.structure });
  if (!result.ok) return { attempt: next, error: result.error };
  refresh();
  return { attempt: next, saved: true };
}

/** Yangi kod bilan bo'sh bo'lmagan versiya (JSON'dan). Masalan, boshqa fan uchun alohida xarita. */
export async function createVersionAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const next = previous.attempt + 1;
  const kind = kindOf(formText(formData, "kind"));
  const code = formText(formData, "code").trim();
  const locale = localeOf(formText(formData, "locale"));
  if (!kind) return { attempt: next, error: "invalid" };
  if (!/^[a-z][a-z0-9_]{2,40}$/.test(code)) return { attempt: next, error: "code" };
  const parsed = parseVersionJson(kind, formText(formData, "title"), formText(formData, "structure"));
  if (!parsed.ok) return { attempt: next, error: parsed.error };
  const result = await rpc(kind === "map" ? "po_create_map_version" : "po_create_rubric_version", { p_code: code, p_title: parsed.title, p_structure: parsed.structure });
  if (!result.ok) return { attempt: next, error: result.error };
  redirect(`/${locale}/observation/manage/versions/${kind}/${String(result.data)}?created=1`);
}

export async function setVersionStatusAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const kind = kindOf(formText(formData, "kind"));
  const id = formText(formData, "id");
  const status = formText(formData, "status");
  if (!kind || !isUuid(id) || !["approved", "retired"].includes(status)) return { attempt: previous.attempt + 1, error: "invalid" };
  // Tasdiqlash uchun ekspert ko'rigi yozuvi majburiy (kim, qachon, xulosa) — bazada ham tekshiriladi.
  const expertReview = formText(formData, "expertReview").normalize("NFC").trim();
  if (status === "approved" && (expertReview.length < 10 || expertReview.length > 2000)) return { attempt: previous.attempt + 1, error: "expertReview" };
  const result = await rpc(kind === "map" ? "po_set_map_status" : "po_set_rubric_status", {
    p_id: id,
    p_status: status,
    p_expert_review: status === "approved" ? expertReview : null,
  });
  if (!result.ok) return { attempt: previous.attempt + 1, error: result.error };
  refresh();
  return { attempt: previous.attempt + 1, saved: true };
}

/** B-05: videoda voyaga yetmaganlar ko'rinadimi (Admin). `yes` — dars e'lon qilinmaydi (e'lon qilingan bo'lsa yopiladi). */
export async function setLessonMinorsAction(previous: ManageState, formData: FormData): Promise<ManageState> {
  const id = formText(formData, "id");
  const visible = formText(formData, "visible");
  if (!isUuid(id) || (visible !== "yes" && visible !== "no")) return { attempt: previous.attempt + 1, error: "invalid" };
  const result = await rpc("po_set_lesson_minors", { p_id: id, p_visible: visible === "yes" });
  if (!result.ok) return { attempt: previous.attempt + 1, error: result.error };
  refresh();
  return { attempt: previous.attempt + 1, saved: true };
}
