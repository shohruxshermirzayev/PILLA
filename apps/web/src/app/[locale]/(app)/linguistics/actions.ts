"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { EnvironmentError } from "@/lib/env";
import {
  CONTENT_STATUSES,
  type ContentStatus,
  type ExerciseField,
  type ExerciseKind,
  isSection,
  isUuid,
  KINDS,
  type LectureField,
  type LinguisticsError,
  mapDatabaseError,
  normalizeAnswer,
  parseAnswer,
  parseExerciseForm,
  parseLectureForm,
  parseTestForm,
  type TestField,
} from "@/lib/linguistics/shared";
import { SCRIPT_COOKIE } from "@/lib/linguistics/script-pref";
import { isScript } from "@/lib/linguistics/scripts";
import { mapSectionError, parseSectionForm, type SectionError } from "@/lib/linguistics/sections";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * L moduli amallari. Har biri foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: ruxsat (Admin,
 * biriktirilgan Expert, faol talaba), holat qoidalari va audit bazada. Bu yerda faqat forma shakli tekshiriladi.
 */
export interface LinguisticsActionState {
  attempt: number;
  error?: LinguisticsError | LectureField | ExerciseField | TestField;
  saved?: boolean;
  revision?: number;
}

export interface AnswerState {
  attempt: number;
  error?: LinguisticsError | "empty";
  result?: { correct: boolean; correctAnswer: unknown; explanation: string; answer: unknown };
}

const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};

type RpcError = { code?: string; hint?: string | null };

function failure(previous: { attempt: number }, scope: string, error: RpcError): LinguisticsActionState {
  const mapped = mapDatabaseError(error.code, error.hint);
  if (mapped === "failed") console.error(`[pilla-web] linguistics.${scope}: ${error.code ?? "empty"}`);
  const field = mapped === "invalid" && typeof error.hint === "string" ? (error.hint as LinguisticsActionState["error"]) : undefined;
  return { attempt: previous.attempt + 1, error: field ?? mapped };
}

async function session() {
  return createSupabaseServerClient(await cookies());
}

async function guarded<T extends { attempt: number }>(previous: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { ...previous, attempt: previous.attempt + 1, error: "failed" } as T;
  }
}

const revisionOf = (formData: FormData, id: string | null) => (id ? Number(formData.get("revision")) : null);
/** O'quv yozuvi (forma). Bazada tekshiriladi: yangi qator shu yozuvda yaratiladi, tahrirda yozuv o'zgarmaydi. */
const scriptOf = (formData: FormData) => {
  const value = formData.get("script");
  return isScript(value) ? value : "latn";
};
const rowOf = (data: unknown) => (Array.isArray(data) ? data[0] : data) as { id?: string; revision?: number } | null;

export async function saveLectureAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const locale = localeOf(formData);
  const idValue = formData.get("id");
  const id = isUuid(idValue) ? idValue : null;
  const revision = revisionOf(formData, id);
  if (id && !Number.isInteger(revision)) return { attempt: previous.attempt + 1, error: "invalid" };
  const parsed = parseLectureForm(formData);
  if (!parsed.ok) return { attempt: previous.attempt + 1, error: parsed.field };
  let saved: { id: string; revision: number } | null = null;
  const result = await guarded(previous, async () => {
    const { data, error } = await (await session()).rpc("lg_save_lecture", {
      p_id: id,
      p_revision: revision,
      p_section: parsed.value.section,
      p_title: parsed.value.title,
      p_body: parsed.value.body,
      p_position: parsed.value.position,
      p_objective: parsed.value.objective,
      p_source_type: parsed.value.sourceType,
      p_source_ref: parsed.value.sourceRef,
      p_code: parsed.value.code,
      p_script: scriptOf(formData),
      p_parent: parsed.value.parent,
    });
    if (error) return failure(previous, "lecture.save", error);
    const row = rowOf(data);
    if (!row?.id || typeof row.revision !== "number") return { attempt: previous.attempt + 1, error: "failed" as const };
    saved = { id: row.id, revision: row.revision };
    return { attempt: previous.attempt + 1, saved: true, revision: row.revision };
  });
  const target = saved as { id: string; revision: number } | null;
  if (target && !id) redirect(getPathname({ href: `/linguistics/manage/lectures/${target.id}?created=1`, locale }));
  if (target) refresh();
  return result;
}

export async function saveExerciseAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const locale = localeOf(formData);
  const idValue = formData.get("id");
  const id = isUuid(idValue) ? idValue : null;
  const revision = revisionOf(formData, id);
  if (id && !Number.isInteger(revision)) return { attempt: previous.attempt + 1, error: "invalid" };
  const parsed = parseExerciseForm(formData);
  if (!parsed.ok) return { attempt: previous.attempt + 1, error: parsed.field };
  const exercise = parsed.value;
  let saved: { id: string; revision: number } | null = null;
  const result = await guarded(previous, async () => {
    const { data, error } = await (await session()).rpc("lg_save_exercise", {
      p_id: id,
      p_revision: revision,
      p_section: exercise.section,
      p_kind: exercise.kind,
      p_prompt: exercise.prompt,
      p_options: exercise.options,
      p_answer: exercise.answer,
      p_explanation: exercise.explanation,
      p_difficulty: exercise.difficulty,
      p_source_type: exercise.sourceType,
      p_source_ref: exercise.sourceRef,
      p_audience: exercise.audience,
      p_lecture: exercise.lecture,
      p_code: exercise.code,
      p_script: scriptOf(formData),
    });
    if (error) return failure(previous, "exercise.save", error);
    const row = rowOf(data);
    if (!row?.id || typeof row.revision !== "number") return { attempt: previous.attempt + 1, error: "failed" as const };
    saved = { id: row.id, revision: row.revision };
    return { attempt: previous.attempt + 1, saved: true, revision: row.revision };
  });
  const target = saved as { id: string; revision: number } | null;
  if (target && !id) redirect(getPathname({ href: `/linguistics/manage/exercises/${target.id}?created=1`, locale }));
  if (target) refresh();
  return result;
}

export type ContentKind = "lecture" | "exercise" | "test";
const CONTENT_KINDS: readonly ContentKind[] = ["lecture", "exercise", "test"];
const isContentKind = (value: unknown): value is ContentKind => CONTENT_KINDS.includes(value as ContentKind);

/** Holat: qoralama ↔ ekspert ko'rigi — har qanday muharrir; nashr, nashrdan olish, arxiv — faqat Admin (bazada tekshiriladi). */
export async function setStatusAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const id = formData.get("id");
  const kind = formData.get("kind");
  const next = formData.get("status");
  if (!isUuid(id) || !isContentKind(kind) || !CONTENT_STATUSES.includes(next as ContentStatus)) return { attempt: previous.attempt + 1, error: "invalid" };
  return guarded(previous, async () => {
    const { data, error } = await (await session()).rpc(`lg_set_${kind}_status`, { p_id: id, p_status: next });
    if (error) return failure(previous, `${kind}.status`, error);
    refresh();
    return { attempt: previous.attempt + 1, saved: true, revision: typeof data === "number" ? data : undefined };
  });
}

/** Hech qachon nashr qilinmagan qoralamani o'chirish. */
export async function deleteContentAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const locale = localeOf(formData);
  const id = formData.get("id");
  const kind = formData.get("kind");
  if (!isUuid(id) || !isContentKind(kind)) return { attempt: previous.attempt + 1, error: "invalid" };
  let deleted = false;
  const result = await guarded(previous, async () => {
    const { error } = await (await session()).rpc(`lg_delete_${kind}`, { p_id: id });
    if (error) return failure(previous, `${kind}.delete`, error);
    deleted = true;
    return { attempt: previous.attempt + 1 };
  });
  if (deleted) redirect(getPathname({ href: "/linguistics/manage?deleted=1", locale }));
  return result;
}

/** Talaba javobi: natija, to'g'ri javob va izoh qaytadi (sahifa qayta yuklanmaydi). */
export async function answerAction(previous: AnswerState, formData: FormData): Promise<AnswerState> {
  const id = formData.get("exercise");
  const kind = formData.get("kind");
  const count = Number(formData.get("optionCount") ?? 0);
  const left = Number(formData.get("leftCount") ?? 0);
  if (!isUuid(id) || !KINDS.includes(kind as ExerciseKind) || !Number.isInteger(count) || !Number.isInteger(left)) return { attempt: previous.attempt + 1, error: "invalid" };
  const value = parseAnswer(kind as ExerciseKind, formData, count, left);
  if (value === null) return { attempt: previous.attempt + 1, error: "empty" };
  return guarded(previous, async () => {
    const { data, error } = await (await session()).rpc("lg_answer", { p_exercise: id, p_answer: value });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.answer: ${error.code ?? "empty"}`);
      return { attempt: previous.attempt + 1, error: mapped };
    }
    const row = (Array.isArray(data) ? data[0] : data) as { correct?: boolean; correct_answer?: unknown; explanation?: string } | null;
    if (!row || typeof row.correct !== "boolean") return { attempt: previous.attempt + 1, error: "failed" };
    return { attempt: previous.attempt + 1, result: { correct: row.correct, correctAnswer: row.correct_answer, explanation: String(row.explanation ?? ""), answer: value } };
  });
}

export interface MarkLectureState {
  attempt: number;
  error?: LinguisticsError;
  done?: boolean;
}

/** Mavzuni «o'rganildi» deb belgilash yoki belgini olib tashlash (faol talaba; nashr qilingan mavzu). */
export async function markLectureAction(previous: MarkLectureState, formData: FormData): Promise<MarkLectureState> {
  const lecture = formData.get("lecture");
  const done = formData.get("done");
  if (!isUuid(lecture) || (done !== "true" && done !== "false")) return { attempt: previous.attempt + 1, error: "invalid" };
  return guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_mark_lecture", { p_lecture: lecture, p_done: done === "true" });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.lecture.mark: ${error.code ?? "empty"}`);
      return { attempt: previous.attempt + 1, error: mapped };
    }
    refresh();
    return { attempt: previous.attempt + 1, done: done === "true" };
  });
}

/** Sinovni saqlash (qoralama): Admin yoki biriktirilgan Expert. */
export async function saveTestAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const locale = localeOf(formData);
  const idValue = formData.get("id");
  const id = isUuid(idValue) ? idValue : null;
  const revision = revisionOf(formData, id);
  if (id && !Number.isInteger(revision)) return { attempt: previous.attempt + 1, error: "invalid" };
  const parsed = parseTestForm(formData);
  if (!parsed.ok) return { attempt: previous.attempt + 1, error: parsed.field };
  const test = parsed.value;
  let saved: { id: string; revision: number } | null = null;
  const result = await guarded(previous, async () => {
    const { data, error } = await (await session()).rpc("lg_save_test", {
      p_id: id,
      p_revision: revision,
      p_title: test.title,
      p_description: test.description,
      p_purpose: test.purpose,
      p_time_limit: test.timeLimit,
      p_items: test.items,
      p_section: test.section,
      p_lecture: test.lecture,
      p_code: test.code,
      p_script: scriptOf(formData),
    });
    if (error) return failure(previous, "test.save", error);
    const row = rowOf(data);
    if (!row?.id || typeof row.revision !== "number") return { attempt: previous.attempt + 1, error: "failed" as const };
    saved = { id: row.id, revision: row.revision };
    return { attempt: previous.attempt + 1, saved: true, revision: row.revision };
  });
  const target = saved as { id: string; revision: number } | null;
  if (target && !id) redirect(getPathname({ href: `/linguistics/manage/tests/${target.id}?created=1`, locale }));
  if (target) refresh();
  return result;
}

export interface StartTestState {
  attempt: number;
  error?: LinguisticsError;
}

/** Sinovni boshlash yoki tugallanmagan urinishni davom ettirish — urinish sahifasiga o'tadi. */
export async function startTestAction(previous: StartTestState, formData: FormData): Promise<StartTestState> {
  const locale = localeOf(formData);
  const test = formData.get("test");
  if (!isUuid(test)) return { attempt: previous.attempt + 1, error: "invalid" };
  let attemptId: string | null = null;
  const result = await guarded(previous, async () => {
    const { data, error } = await (await session()).rpc("lg_start_test", { p_test: test });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.test.start: ${error.code ?? "empty"}`);
      return { attempt: previous.attempt + 1, error: mapped };
    }
    if (!isUuid(data)) return { attempt: previous.attempt + 1, error: "failed" as const };
    attemptId = data;
    return { attempt: previous.attempt + 1 };
  });
  if (attemptId) redirect(getPathname({ href: `/linguistics/tests/attempts/${attemptId}`, locale }));
  return result;
}

/** Sinov ijrochisi uchun javob shakli (brauzerda tuzilgan xom javob serverda yana tekshiriladi). */
export interface TestAnswerInput {
  exercise: string;
  kind: ExerciseKind;
  options: number;
  left: number;
  raw: unknown;
}

const answerOf = (input: TestAnswerInput) =>
  KINDS.includes(input.kind) && Number.isInteger(input.options) && Number.isInteger(input.left) ? normalizeAnswer(input.kind, input.raw, { options: input.options, left: input.left }) : null;

export type TestCallResult = { ok: true } | { ok: false; error: LinguisticsError };

/** Sinov davomida bitta javobni saqlash (avtomatik). To'liq bo'lmagan javob — saqlangan javobni olib tashlash. */
export async function saveTestAnswerAction(attemptId: string, input: TestAnswerInput): Promise<TestCallResult> {
  if (!isUuid(attemptId) || !isUuid(input?.exercise)) return { ok: false, error: "invalid" };
  try {
    const { error } = await (await session()).rpc("lg_save_test_answer", { p_attempt: attemptId, p_exercise: input.exercise, p_answer: answerOf(input) });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.test.answer: ${error.code ?? "empty"}`);
      return { ok: false, error: mapped };
    }
    return { ok: true };
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return { ok: false, error: "failed" };
  }
}

/** Sinovni yakunlash: oxirgi javoblar birga yuboriladi, natija sahifasi yangilanadi. */
export async function submitTestAction(attemptId: string, inputs: TestAnswerInput[]): Promise<TestCallResult> {
  if (!isUuid(attemptId) || !Array.isArray(inputs) || inputs.length > 100 || inputs.some((input) => !isUuid(input?.exercise))) return { ok: false, error: "invalid" };
  const answers = Object.fromEntries(inputs.map((input) => [input.exercise, answerOf(input)]));
  try {
    const { error } = await (await session()).rpc("lg_submit_test", { p_attempt: attemptId, p_answers: answers });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.test.submit: ${error.code ?? "empty"}`);
      return { ok: false, error: mapped };
    }
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return { ok: false, error: "failed" };
  }
  refresh();
  return { ok: true };
}

export interface ExpertReviewState {
  attempt: number;
  error?: LinguisticsError;
  reviewed?: boolean;
}

const REVIEW_KINDS = ["lecture", "exercise", "test", "essay_task"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

/** Ekspert ko'rigi belgisi: faqat L moduliga biriktirilgan Expert (bazada tekshiriladi). Reviziya oshmaydi. */
export async function setExpertReviewAction(previous: ExpertReviewState, formData: FormData): Promise<ExpertReviewState> {
  const id = formData.get("id");
  const kind = formData.get("kind");
  const reviewed = formData.get("reviewed");
  if (!isUuid(id) || !REVIEW_KINDS.includes(kind as ReviewKind) || (reviewed !== "true" && reviewed !== "false")) return { attempt: previous.attempt + 1, error: "invalid" };
  return guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_set_expert_review", { p_kind: kind, p_id: id, p_reviewed: reviewed === "true" });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.expert_review: ${error.code ?? "empty"}`);
      return { attempt: previous.attempt + 1, error: mapped };
    }
    refresh();
    return { attempt: previous.attempt + 1, reviewed: reviewed === "true" };
  });
}

/**
 * O'quv yozuvini tanlash (amaldagi lotin, kirill, yangi lotin): faqat ko'rsatiladigan kontentni tanlaydi, shu qurilmada
 * saqlanadi. Joriy sahifa yangi yozuv bilan qayta chiziladi.
 */
export async function setScriptAction(formData: FormData): Promise<void> {
  const script = formData.get("script");
  if (!isScript(script)) return;
  (await cookies()).set(SCRIPT_COOKIE, script, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365, httpOnly: true, secure: process.env.NODE_ENV === "production" });
  refresh();
}

// ---------------------------------------------------------------------------------------------
// Tartib, tarixdan tiklash va bo'limlar (D-76).
// ---------------------------------------------------------------------------------------------
const REORDER_KINDS = ["section", "lecture", "exercise"] as const;
type ReorderKind = (typeof REORDER_KINDS)[number];

/** Tartib: to'liq yangi ro'yxat (`id` maydonlari tartib bilan) — faqat Admin (bazada tekshiriladi). */
export async function reorderAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const kind = formData.get("kind");
  const ids = formData.getAll("id").map(String);
  if (!REORDER_KINDS.includes(kind as ReorderKind) || ids.length === 0 || ids.length > 999 || !ids.every(kind === "section" ? isSection : isUuid)) {
    return { attempt: previous.attempt + 1, error: "invalid" };
  }
  return guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_reorder", { p_kind: kind, p_ids: ids });
    if (error) return failure(previous, "reorder", error);
    refresh();
    return { attempt: previous.attempt + 1, saved: true };
  });
}

const RESTORE_KINDS = ["lecture", "exercise", "essay_task", "test"] as const;
type RestoreKind = (typeof RESTORE_KINDS)[number];
const EDITOR_PATHS: Record<RestoreKind, string> = { lecture: "lectures", exercise: "exercises", essay_task: "essays", test: "tests" };

/**
 * Tarixdagi versiyani tiklash (faqat qoralama; bazada odatdagi saqlash tekshiruvlari). Joriy versiya tarixga tushadi.
 * Muharrir sahifasi `?restored=<reviziya>` bilan qayta ochiladi — forma tiklangan qiymatlar bilan yangidan chiziladi.
 */
export async function restoreRevisionAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const locale = localeOf(formData);
  const kind = formData.get("kind");
  const id = formData.get("id");
  const revision = Number(formData.get("revision"));
  const current = Number(formData.get("current"));
  if (!RESTORE_KINDS.includes(kind as RestoreKind) || !isUuid(id) || !Number.isInteger(revision) || !Number.isInteger(current)) return { attempt: previous.attempt + 1, error: "invalid" };
  let restored: number | null = null;
  const result = await guarded(previous, async () => {
    const { data, error } = await (await session()).rpc("lg_restore_revision", { p_kind: kind, p_id: id, p_revision: revision, p_current: current });
    if (error) return failure(previous, "restore", error);
    if (typeof data !== "number") return { attempt: previous.attempt + 1, error: "failed" as const };
    restored = data;
    return { attempt: previous.attempt + 1, saved: true, revision: data };
  });
  if (restored !== null) redirect(getPathname({ href: `/linguistics/manage/${EDITOR_PATHS[kind as RestoreKind]}/${id}?restored=${restored}`, locale }));
  return result;
}

export interface SectionActionState {
  attempt: number;
  error?: SectionError;
  saved?: boolean;
}

function sectionFailure(previous: SectionActionState, scope: string, error: RpcError): SectionActionState {
  const mapped = mapSectionError(error.code, error.hint);
  if (mapped === "failed") console.error(`[pilla-web] linguistics.section.${scope}: ${error.code ?? "empty"}`);
  return { attempt: previous.attempt + 1, error: mapped };
}

/** Bo'limni qo'shish yoki tahrirlash (kod faqat yaratishda) — faqat Admin. Saqlangach bo'limlar ro'yxatiga qaytadi. */
export async function saveSectionAction(previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const locale = localeOf(formData);
  const create = formData.get("create") === "true";
  const parsed = parseSectionForm(formData);
  if (!parsed.ok) return { attempt: previous.attempt + 1, error: parsed.field };
  let saved = false;
  const result = await guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_save_section", {
      p_code: parsed.value.code,
      p_title: parsed.value.title,
      p_description: parsed.value.description,
      p_position: parsed.value.position,
      p_create: create,
    });
    if (error) return sectionFailure(previous, "save", error);
    saved = true;
    return { attempt: previous.attempt + 1, saved: true };
  });
  if (saved) redirect(getPathname({ href: `/linguistics/manage/sections?saved=${parsed.value.code}`, locale }));
  return result;
}

/** Arxivlash yoki faollashtirish. Chop etilgan kontenti bor bo'lim arxivlanmaydi (bazada tekshiriladi). */
export async function setSectionStatusAction(previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const code = formData.get("code");
  const next = formData.get("status");
  if (!isSection(code) || (next !== "active" && next !== "archived")) return { attempt: previous.attempt + 1, error: "invalid" };
  return guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_set_section_status", { p_code: code, p_status: next });
    if (error) return sectionFailure(previous, "status", error);
    refresh();
    return { attempt: previous.attempt + 1, saved: true };
  });
}

/** Faqat bo'sh bo'lim o'chiriladi (kontent bo'lsa — baza rad etadi, sababi ko'rsatiladi). */
export async function deleteSectionAction(previous: SectionActionState, formData: FormData): Promise<SectionActionState> {
  const code = formData.get("code");
  if (!isSection(code)) return { attempt: previous.attempt + 1, error: "invalid" };
  return guarded(previous, async () => {
    const { error } = await (await session()).rpc("lg_delete_section", { p_code: code });
    if (error) return sectionFailure(previous, "delete", error);
    refresh();
    return { attempt: previous.attempt + 1, saved: true };
  });
}
