"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { EnvironmentError } from "@/lib/env";
import { type IntegrationError, isUuid, type LessonField, mapDatabaseError, parseLessonForm } from "@/lib/integration/shared";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * I moduli amallari. Har biri foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: ruxsat (muallif,
 * Admin yoki biriktirilgan Expert), holat qoidalari va audit bazada. Bu yerda faqat forma shakli tekshiriladi.
 */
export interface IntegrationActionState {
  attempt: number;
  error?: IntegrationError | LessonField | "comment" | "decision";
  saved?: boolean;
  /** Saqlangandan keyingi reviziya (keyingi saqlash shu bilan yuboriladi). */
  revision?: number;
}

const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};

type RpcError = { code?: string; hint?: string | null };

function failure(previous: IntegrationActionState, scope: string, error: RpcError): IntegrationActionState {
  const mapped = mapDatabaseError(error.code, error.hint);
  if (mapped === "failed") console.error(`[pilla-web] integration.${scope}: ${error.code ?? "empty"}`);
  // Bazadagi maydon xatosi (hint) — formada o'sha maydon belgilanadi.
  const field = mapped === "invalid" && typeof error.hint === "string" ? (error.hint as IntegrationActionState["error"]) : undefined;
  return { attempt: previous.attempt + 1, error: field ?? mapped };
}

async function session() {
  return createSupabaseServerClient(await cookies());
}

/** Saqlash (yangi yoki mavjud reja); `intent=submit` bo'lsa — saqlab, darhol topshirish. */
export async function saveLessonAction(previous: IntegrationActionState, formData: FormData): Promise<IntegrationActionState> {
  const locale = localeOf(formData);
  const idValue = formData.get("id");
  const id = isUuid(idValue) ? idValue : null;
  const revision = id ? Number(formData.get("revision")) : null;
  if (id && !Number.isInteger(revision)) return { attempt: previous.attempt + 1, error: "invalid" };
  const parsed = parseLessonForm(formData);
  if (!parsed.ok) return { attempt: previous.attempt + 1, error: parsed.field };
  const lesson = parsed.value;
  const submit = formData.get("intent") === "submit";

  let target: { id: string; revision: number };
  try {
    const client = await session();
    const { data, error } = await client.rpc("il_save_lesson", {
      p_id: id,
      p_revision: revision,
      p_title: lesson.title,
      p_grade: lesson.grade,
      p_subjects: lesson.subjects,
      p_topic: lesson.topic,
      p_objective: lesson.objective,
      p_competencies: lesson.competencies,
      p_stages: lesson.stages,
      p_materials: lesson.materials,
    });
    if (error) return failure(previous, "save", error);
    const row = (Array.isArray(data) ? data[0] : data) as { id?: string; revision?: number } | null;
    if (!row?.id || typeof row.revision !== "number") return { attempt: previous.attempt + 1, error: "failed" };
    target = { id: row.id, revision: row.revision };

    if (submit) {
      const submitted = await client.rpc("il_submit_lesson", { p_id: target.id, p_revision: target.revision });
      if (submitted.error) {
        // Saqlandi, lekin topshirilmadi (masalan, bosqich yo'q): yangi reja bo'lsa uning sahifasiga o'tiladi.
        if (!id) redirect(getPathname({ href: `/integration/${target.id}?created=1`, locale }));
        const result = failure(previous, "submit", submitted.error);
        refresh();
        return { ...result, saved: true, revision: target.revision };
      }
    }
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  if (submit) redirect(getPathname({ href: `/integration/${target.id}?submitted=1`, locale }));
  if (!id) redirect(getPathname({ href: `/integration/${target.id}?created=1`, locale }));
  refresh();
  return { attempt: previous.attempt + 1, saved: true, revision: target.revision };
}

/** Qoralamani o'chirish (faqat muallif, faqat qoralama — bazada tekshiriladi). */
export async function deleteLessonAction(previous: IntegrationActionState, formData: FormData): Promise<IntegrationActionState> {
  const locale = localeOf(formData);
  const id = formData.get("id");
  if (!isUuid(id)) return { attempt: previous.attempt + 1, error: "notFound" };
  try {
    const { error } = await (await session()).rpc("il_delete_lesson", { p_id: id });
    if (error) return failure(previous, "delete", error);
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  redirect(getPathname({ href: "/integration?deleted=1", locale }));
}

/** Ko'rib chiqish qarori: tasdiqlash yoki izoh bilan qaytarish. */
export async function reviewLessonAction(previous: IntegrationActionState, formData: FormData): Promise<IntegrationActionState> {
  const locale = localeOf(formData);
  const id = formData.get("id");
  if (!isUuid(id)) return { attempt: previous.attempt + 1, error: "notFound" };
  const decision = formData.get("decision");
  if (decision !== "approved" && decision !== "returned") return { attempt: previous.attempt + 1, error: "decision" };
  const comment = String(formData.get("comment") ?? "").trim();
  if (comment.length > 2000 || (decision === "returned" && comment.length < 10)) return { attempt: previous.attempt + 1, error: "comment" };
  try {
    const { error } = await (await session()).rpc("il_review_lesson", { p_id: id, p_decision: decision, p_comment: comment || null });
    if (error) return failure(previous, "review", error);
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  redirect(getPathname({ href: "/integration/review?decided=1", locale }));
}
