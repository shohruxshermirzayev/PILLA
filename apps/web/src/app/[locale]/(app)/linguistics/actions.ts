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
  isUuid,
  KINDS,
  type LectureField,
  type LinguisticsError,
  mapDatabaseError,
  parseAnswer,
  parseExerciseForm,
  parseLectureForm,
} from "@/lib/linguistics/shared";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * L moduli amallari. Har biri foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: ruxsat (Admin,
 * biriktirilgan Expert, faol talaba), holat qoidalari va audit bazada. Bu yerda faqat forma shakli tekshiriladi.
 */
export interface LinguisticsActionState {
  attempt: number;
  error?: LinguisticsError | LectureField | ExerciseField;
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

/** Holat (nashr, qoralamaga qaytarish, arxiv): faqat Admin — bazada tekshiriladi. */
export async function setStatusAction(previous: LinguisticsActionState, formData: FormData): Promise<LinguisticsActionState> {
  const id = formData.get("id");
  const kind = formData.get("kind");
  const next = formData.get("status");
  if (!isUuid(id) || (kind !== "lecture" && kind !== "exercise") || !CONTENT_STATUSES.includes(next as ContentStatus)) return { attempt: previous.attempt + 1, error: "invalid" };
  return guarded(previous, async () => {
    const { data, error } = await (await session()).rpc(kind === "lecture" ? "lg_set_lecture_status" : "lg_set_exercise_status", { p_id: id, p_status: next });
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
  if (!isUuid(id) || (kind !== "lecture" && kind !== "exercise")) return { attempt: previous.attempt + 1, error: "invalid" };
  let deleted = false;
  const result = await guarded(previous, async () => {
    const { error } = await (await session()).rpc(kind === "lecture" ? "lg_delete_lecture" : "lg_delete_exercise", { p_id: id });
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
  if (!isUuid(id) || !KINDS.includes(kind as ExerciseKind) || !Number.isInteger(count)) return { attempt: previous.attempt + 1, error: "invalid" };
  const value = parseAnswer(kind as ExerciseKind, formData, count);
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
