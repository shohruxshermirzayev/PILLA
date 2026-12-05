"use server";

import { normalizeUsername, validateUsername } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { EnvironmentError } from "@/lib/env";
import { testPaymentsAllowed } from "@/lib/projects/payments";
import { allowProjectsRequest, PROJECT_LIMITS, sessionSubject } from "@/lib/projects/rate-limit";
import { DECISIONS, isIdempotencyKey, isKind, isUuid, LIMITS, mapDatabaseError, type ProjectsError } from "@/lib/projects/shared";
import { removeObjects } from "@/lib/projects/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * L-2 amallari. Har biri foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: ruxsat, holat qoidalari va
 * audit bazada. Bu yerda forma shakli tekshiriladi. Istisno — sinov to'lovini tasdiqlash: uni faqat server (maxfiy
 * kalit, service_role) bajaradi, foydalanuvchi o'z tokeni bilan to'lovni tasdiqlay olmaydi (BR-27).
 */
export interface ProjectActionState {
  attempt: number;
  error?: ProjectsError | "title" | "kind" | "summary" | "body" | "changeNote" | "contribution" | "decision";
  done?: boolean;
  revision?: number;
}

type Rule = (typeof PROJECT_LIMITS)[keyof typeof PROJECT_LIMITS];
type RpcResult = { ok: true; data: unknown } | { ok: false; error: ProjectsError; hint?: string };

async function userSession(): Promise<SupabaseClient | null> {
  try {
    return await getSupabaseServerClient();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return null;
  }
}

async function rpc(name: string, args: Record<string, unknown>, rule: Rule = PROJECT_LIMITS.edit): Promise<RpcResult> {
  const session = await userSession();
  if (!session) return { ok: false, error: "failed" };
  if (!allowProjectsRequest(rule, await sessionSubject(session)).ok) return { ok: false, error: "rateLimited" };
  const { data, error } = await session.rpc(name, args);
  if (error) {
    const { data: claims } = await session.auth.getClaims();
    if (!claims?.claims?.sub) return { ok: false, error: "signedOut" };
    const mapped = mapDatabaseError(error.code, error.hint);
    if (mapped === "failed") console.error(`[pilla-web] projects.${name}: ${error.code}`);
    return { ok: false, error: mapped, hint: typeof error.hint === "string" ? error.hint : undefined };
  }
  return { ok: true, data };
}

const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};
const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.normalize("NFC").trim() : "";
};
const next = (previous: ProjectActionState, extra: Omit<ProjectActionState, "attempt"> = {}): ProjectActionState => ({ attempt: previous.attempt + 1, ...extra });
/** Bazadagi maydon xatosi (22023 + hint) — formada o'sha maydon belgilanadi. */
const fieldError = (result: Extract<RpcResult, { ok: false }>): ProjectActionState["error"] =>
  result.error === "invalid" && result.hint && ["title", "kind", "summary", "body", "changeNote", "contribution"].includes(result.hint)
    ? (result.hint as ProjectActionState["error"])
    : result.error;

// ---------------------------------------------------------------------------------------------------------------
// Loyiha
// ---------------------------------------------------------------------------------------------------------------

/** Saqlash: yangi loyiha (keyin uning sahifasiga) yoki mavjud ishchi nusxa. Yuklab olishga ruxsatni faqat egasi o'zgartiradi. */
export async function saveProjectAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const locale = localeOf(formData);
  const idValue = formData.get("id");
  const id = isUuid(idValue) ? idValue : null;
  const revision = id ? Number(formData.get("revision")) : null;
  if (id && !Number.isInteger(revision)) return next(previous, { error: "invalid" });
  const kind = formData.get("kind");
  if (!isKind(kind)) return next(previous, { error: "kind" });
  const title = text(formData, "title");
  if (title.length < LIMITS.title.min || title.length > LIMITS.title.max) return next(previous, { error: "title" });
  const summary = text(formData, "summary");
  if (summary.length > LIMITS.summary) return next(previous, { error: "summary" });
  const body = text(formData, "body");
  if (body.length > LIMITS.body) return next(previous, { error: "body" });
  // Belgi faqat egasining formasida bor; hammuallif formasida yo'q — o'zgarmaydi (null).
  const allow = formData.has("allowDownloadField") ? formData.get("allowDownload") === "on" : null;

  const result = await rpc("pj_save_project", { p_id: id, p_revision: revision, p_kind: kind, p_title: title, p_summary: summary, p_body: body, p_allow_download: allow });
  if (!result.ok) return next(previous, { error: fieldError(result) });
  const row = (Array.isArray(result.data) ? result.data[0] : result.data) as { id?: string; revision?: number } | null;
  if (!row?.id) return next(previous, { error: "failed" });
  if (!id) redirect(getPathname({ href: `/projects/${row.id}?created=1`, locale }));
  refresh();
  return next(previous, { done: true, revision: row.revision });
}

/** Hech qachon topshirilmagan loyihani o'chirish (egasi). Fayllar Storage'dan ham o'chiriladi. */
export async function deleteProjectAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const locale = localeOf(formData);
  const id = formData.get("id");
  if (!isUuid(id)) return next(previous, { error: "notFound" });
  const result = await rpc("pj_delete_project", { p_id: id });
  if (!result.ok) return next(previous, { error: result.error });
  const session = await userSession();
  const paths = (Array.isArray(result.data) ? result.data : []).filter((path): path is string => typeof path === "string");
  if (session) await removeObjects(session, paths);
  redirect(getPathname({ href: "/projects?deleted=1", locale }));
}

export async function removeFileAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const fileId = formData.get("fileId");
  if (!isUuid(fileId)) return next(previous, { error: "notFound" });
  const result = await rpc("pj_remove_file", { p_file: fileId });
  if (!result.ok) return next(previous, { error: result.error });
  // Versiyaga kirmagan fayl — Storage'dan ham o'chiriladi; versiyadagisi tarix uchun saqlanadi.
  if (typeof result.data === "string") {
    const session = await userSession();
    if (session) await removeObjects(session, [result.data]);
  }
  refresh();
  return next(previous, { done: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Mualliflar va rozilik
// ---------------------------------------------------------------------------------------------------------------

export async function inviteMemberAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  const username = normalizeUsername(text(formData, "username"));
  if (!isUuid(projectId)) return next(previous, { error: "notFound" });
  if (validateUsername(username)) return next(previous, { error: "username" });
  const result = await rpc("pj_invite_member", { p_project: projectId, p_username: username });
  if (!result.ok) return next(previous, { error: result.error });
  refresh();
  return next(previous, { done: true });
}

export async function respondInvitationAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  const accept = formData.get("accept");
  if (!isUuid(projectId) || (accept !== "yes" && accept !== "no")) return next(previous, { error: "notFound" });
  const result = await rpc("pj_respond_invitation", { p_project: projectId, p_accept: accept === "yes" });
  if (!result.ok) return next(previous, { error: result.error });
  refresh();
  return next(previous, { done: true });
}

export async function leaveProjectAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const locale = localeOf(formData);
  const projectId = formData.get("projectId");
  if (!isUuid(projectId)) return next(previous, { error: "notFound" });
  const result = await rpc("pj_leave_project", { p_project: projectId });
  if (!result.ok) return next(previous, { error: result.error });
  redirect(getPathname({ href: "/projects", locale }));
}

export async function removeMemberAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  const userId = formData.get("userId");
  if (!isUuid(projectId) || !isUuid(userId)) return next(previous, { error: "notFound" });
  const result = await rpc("pj_remove_member", { p_project: projectId, p_user: userId });
  if (!result.ok) return next(previous, { error: result.error });
  refresh();
  return next(previous, { done: true });
}

export async function contributionAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  const contribution = text(formData, "contribution");
  if (!isUuid(projectId)) return next(previous, { error: "notFound" });
  if (contribution.length > LIMITS.contribution) return next(previous, { error: "contribution" });
  const result = await rpc("pj_set_contribution", { p_project: projectId, p_contribution: contribution });
  if (!result.ok) return next(previous, { error: fieldError(result) });
  refresh();
  return next(previous, { done: true });
}

export async function consentAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  if (!isUuid(projectId) || formData.get("agree") !== "on") return next(previous, { error: "consent" });
  const result = await rpc("pj_give_consent", { p_project: projectId });
  if (!result.ok) return next(previous, { error: result.error });
  refresh();
  return next(previous, { done: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Topshirish va moderatsiya
// ---------------------------------------------------------------------------------------------------------------

export async function submitProjectAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  const revision = Number(formData.get("revision"));
  const note = text(formData, "changeNote");
  if (!isUuid(projectId) || !Number.isInteger(revision)) return next(previous, { error: "notFound" });
  if (note.length > LIMITS.changeNote) return next(previous, { error: "changeNote" });
  const result = await rpc("pj_submit_project", { p_project: projectId, p_revision: revision, p_change_note: note || null }, PROJECT_LIMITS.workflow);
  if (!result.ok) return next(previous, { error: fieldError(result) });
  refresh();
  return next(previous, { done: true });
}

export async function withdrawSubmissionAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  if (!isUuid(projectId)) return next(previous, { error: "notFound" });
  const result = await rpc("pj_withdraw_submission", { p_project: projectId }, PROJECT_LIMITS.workflow);
  if (!result.ok) return next(previous, { error: result.error });
  refresh();
  return next(previous, { done: true });
}

/** Admin qarori: tasdiqlash, o'zgartirishga qaytarish yoki rad etish (izoh — talablar — shart). */
export async function decideVersionAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const versionId = formData.get("versionId");
  const decision = formData.get("decision");
  const note = text(formData, "note");
  if (!isUuid(versionId)) return next(previous, { error: "notFound" });
  if (typeof decision !== "string" || !(DECISIONS as readonly string[]).includes(decision)) return next(previous, { error: "decision" });
  if (note.length > LIMITS.decisionNote || (decision !== "approved" && !note)) return next(previous, { error: "note" });
  const result = await rpc("pj_decide_version", { p_version: versionId, p_decision: decision, p_note: note || null }, PROJECT_LIMITS.workflow);
  if (!result.ok) return next(previous, { error: result.error });
  // Qarordan keyin forma yo'qoladi (kutilayotgan versiya qolmaydi): tasdiq xabari sahifada ko'rsatiladi.
  const projectId = formData.get("projectId");
  if (isUuid(projectId)) redirect(getPathname({ href: `/projects/manage/${projectId}?decided=1`, locale: localeOf(formData) }));
  refresh();
  return next(previous, { done: true });
}

export async function setListingAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const projectId = formData.get("projectId");
  const listed = formData.get("listed");
  if (!isUuid(projectId) || (listed !== "true" && listed !== "false")) return next(previous, { error: "notFound" });
  const result = await rpc("pj_set_listing", { p_project: projectId, p_listed: listed === "true" }, PROJECT_LIMITS.workflow);
  if (!result.ok) return next(previous, { error: result.error });
  refresh();
  return next(previous, { done: true });
}

// ---------------------------------------------------------------------------------------------------------------
// To'lov
// ---------------------------------------------------------------------------------------------------------------

/**
 * Yuklab olish buyurtmasi. Kalit forma bilan birga keladi (sahifa chizilganda yaratiladi): ikki marta bosilsa yoki
 * tarmoq uzilib qayta yuborilsa ham bitta buyurtma. Hozir faqat sinov provayderi (lokal muhitda) ishlaydi.
 */
export async function createOrderAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const locale = localeOf(formData);
  const projectId = formData.get("projectId");
  const key = formData.get("idempotencyKey");
  if (!isUuid(projectId) || !isIdempotencyKey(key)) return next(previous, { error: "invalid" });
  if (!testPaymentsAllowed()) return next(previous, { error: "provider" });
  const result = await rpc("pj_create_order", { p_project: projectId, p_provider: "test", p_idempotency_key: key }, PROJECT_LIMITS.payment);
  if (!result.ok) return next(previous, { error: result.error });
  const row = (Array.isArray(result.data) ? result.data[0] : result.data) as { id?: string } | null;
  if (!row?.id) return next(previous, { error: "failed" });
  redirect(getPathname({ href: `/projects/checkout/${row.id}`, locale }));
}

export async function cancelOrderAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const locale = localeOf(formData);
  const orderId = formData.get("orderId");
  const projectId = formData.get("projectId");
  if (!isUuid(orderId)) return next(previous, { error: "notFound" });
  const result = await rpc("pj_cancel_order", { p_order: orderId }, PROJECT_LIMITS.payment);
  if (!result.ok) return next(previous, { error: result.error });
  redirect(getPathname({ href: isUuid(projectId) ? `/projects/catalog/${projectId}?payment=cancelled` : "/projects/payments", locale }));
}

/**
 * Sinov to'lovi natijasi (pul yechilmaydi). Uch qulf: muhit (`PAYMENTS_TEST_MODE=on` va lokal Supabase), bazadagi
 * sinov rejimi va service_role. Buyurtma egasi seansdan aniqlanadi va bazada solishtiriladi.
 */
export async function testPaymentAction(previous: ProjectActionState, formData: FormData): Promise<ProjectActionState> {
  const locale = localeOf(formData);
  const orderId = formData.get("orderId");
  const projectId = formData.get("projectId");
  const outcome = formData.get("outcome");
  if (!isUuid(orderId) || !isUuid(projectId) || (outcome !== "paid" && outcome !== "failed")) return next(previous, { error: "invalid" });
  if (!testPaymentsAllowed()) return next(previous, { error: "provider" });
  const session = await userSession();
  if (!session) return next(previous, { error: "failed" });
  const { data: claims } = await session.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return next(previous, { error: "signedOut" });
  if (!allowProjectsRequest(PROJECT_LIMITS.payment, String(userId)).ok) return next(previous, { error: "rateLimited" });
  let status: string;
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("pj_test_payment_complete", { p_order: orderId, p_user: String(userId), p_outcome: outcome });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] projects.test_payment: ${error.code}`);
      return next(previous, { error: mapped });
    }
    status = String(data ?? "");
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next(previous, { error: "provider" });
  }
  if (status.startsWith("rejected")) return next(previous, { error: "status" });
  redirect(getPathname({ href: `/projects/catalog/${projectId}?payment=${status === "paid" ? "paid" : "failed"}`, locale }));
}
