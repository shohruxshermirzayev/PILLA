"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { EnvironmentError } from "@/lib/env";
import { countWords, ESSAY_LIMITS, type EssayError, isEssayDecision, mapEssayError, parseEssayTaskForm } from "@/lib/linguistics/essays-shared";
import { CONTENT_STATUSES, type ContentStatus, isUuid } from "@/lib/linguistics/shared";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isScript, type Script } from "@/lib/linguistics/scripts";

/**
 * L-1 yozma javob amallari. Ruxsat, holat qoidalari va audit bazada; bu yerda faqat forma shakli tekshiriladi.
 * Qarorni (qabul / qaytarish) faqat inson qiladi — AI baho ham, qaror ham bermaydi.
 */
export interface EssayActionState {
  attempt: number;
  error?: EssayError;
  saved?: boolean;
  revision?: number;
}

const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};

async function session() {
  return createSupabaseServerClient(await cookies());
}

function failure(previous: EssayActionState, scope: string, error: { code?: string; hint?: string | null }): EssayActionState {
  const mapped = mapEssayError(error.code, error.hint);
  if (mapped === "failed") console.error(`[pilla-web] linguistics.essay.${scope}: ${error.code ?? "empty"}`);
  return { attempt: previous.attempt + 1, error: mapped };
}

async function guarded(previous: EssayActionState, run: () => Promise<EssayActionState>): Promise<EssayActionState> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
}

/** Topshiriq qoralamasi: Admin yoki biriktirilgan Expert. Yangi topshiriq saqlangach — muharrir sahifasiga. */
export async function saveEssayTaskAction(previous: EssayActionState, formData: FormData): Promise<EssayActionState> {
  const locale = localeOf(formData);
  const idValue = formData.get("id");
  const id = isUuid(idValue) ? idValue : null;
  const revision = id ? Number(formData.get("revision")) : null;
  if (id && !Number.isInteger(revision)) return { attempt: previous.attempt + 1, error: "invalid" };
  const parsed = parseEssayTaskForm(formData);
  if (!parsed.ok) return { attempt: previous.attempt + 1, error: parsed.field };
  const task = parsed.value;
  let created: string | null = null;
  const result = await guarded(previous, async () => {
    const { data, error } = await (await session()).rpc("lg_save_essay_task", {
      p_id: id,
      p_revision: revision,
      p_section: task.section,
      p_lecture: task.lecture,
      p_title: task.title,
      p_prompt: task.prompt,
      p_criteria: task.criteria,
      p_min_words: task.minWords,
      p_max_words: task.maxWords,
      p_script: isScript(formData.get("script")) ? (formData.get("script") as Script) : "latn",
    });
    if (error) return failure(previous, "task.save", error);
    const row = (Array.isArray(data) ? data[0] : data) as { id?: string; revision?: number } | null;
    if (!row?.id || typeof row.revision !== "number") return { attempt: previous.attempt + 1, error: "failed" };
    if (!id) created = row.id;
    return { attempt: previous.attempt + 1, saved: true, revision: row.revision };
  });
  if (created) redirect(getPathname({ href: `/linguistics/manage/essays/${created}?created=1`, locale }));
  if (result.saved) refresh();
  return result;
}

/** Qoralama ↔ ekspert ko'rigi — har qanday muharrir; nashr, arxiv, nashrdan olish — faqat Admin (javobi bor topshiriq qoralamaga qaytmaydi). */
export async function setEssayTaskStatusAction(previous: EssayActionState, formData: FormData): Promise<EssayActionState> {
  const id = formData.get("id");
  const next = formData.get("status");
  if (!isUuid(id) || !CONTENT_STATUSES.includes(next as ContentStatus)) return { attempt: previous.attempt + 1, error: "invalid" };
  return guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_set_essay_task_status", { p_id: id, p_status: next });
    if (error) return failure(previous, "task.status", error);
    refresh();
    return { attempt: previous.attempt + 1, saved: true };
  });
}

/** Hech qachon nashr qilinmagan, javobsiz qoralamani o'chirish (tarixi ham o'chadi). O'chirilgach — kontent boshqaruviga. */
export async function deleteEssayTaskAction(previous: EssayActionState, formData: FormData): Promise<EssayActionState> {
  const locale = localeOf(formData);
  const id = formData.get("id");
  if (!isUuid(id)) return { attempt: previous.attempt + 1, error: "invalid" };
  let deleted = false;
  const result = await guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_delete_essay_task", { p_id: id });
    if (error) return failure(previous, "task.delete", error);
    deleted = true;
    return { attempt: previous.attempt + 1 };
  });
  if (deleted) redirect(getPathname({ href: "/linguistics/manage?deleted=1", locale }));
  return result;
}

/** Talaba javobi: so'z soni chegarasi shu yerda ham, bazada ham tekshiriladi. */
export async function submitEssayAction(previous: EssayActionState, formData: FormData): Promise<EssayActionState> {
  const task = formData.get("task");
  const body = formData.get("body");
  const min = Number(formData.get("minWords"));
  const max = Number(formData.get("maxWords"));
  if (!isUuid(task) || typeof body !== "string") return { attempt: previous.attempt + 1, error: "invalid" };
  if (body.trim() === "" || body.length > ESSAY_LIMITS.body) return { attempt: previous.attempt + 1, error: "body" };
  const words = countWords(body);
  if (Number.isInteger(min) && Number.isInteger(max) && (words < min || words > max)) return { attempt: previous.attempt + 1, error: "words" };
  return guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_submit_essay", { p_task: task, p_body: body });
    if (error) return failure(previous, "submit", error);
    refresh();
    return { attempt: previous.attempt + 1, saved: true };
  });
}

/** Ko'rib chiqish: biriktirilgan Expert yoki Admin; izoh majburiy. Qarordan keyin navbatga qaytadi. */
export async function reviewEssayAction(previous: EssayActionState, formData: FormData): Promise<EssayActionState> {
  const locale = localeOf(formData);
  const essay = formData.get("essay");
  const decision = formData.get("decision");
  const feedback = formData.get("feedback");
  if (!isUuid(essay)) return { attempt: previous.attempt + 1, error: "invalid" };
  if (!isEssayDecision(decision)) return { attempt: previous.attempt + 1, error: "decision" };
  const note = typeof feedback === "string" ? feedback.trim() : "";
  if (note.length < ESSAY_LIMITS.feedback.min || note.length > ESSAY_LIMITS.feedback.max) return { attempt: previous.attempt + 1, error: "feedback" };
  let done = false;
  const result = await guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_review_essay", { p_essay: essay, p_decision: decision, p_feedback: note });
    if (error) return failure(previous, "review", error);
    done = true;
    return { attempt: previous.attempt + 1, saved: true };
  });
  if (done) redirect(getPathname({ href: `/linguistics/review?reviewed=${decision}`, locale }));
  return result;
}
