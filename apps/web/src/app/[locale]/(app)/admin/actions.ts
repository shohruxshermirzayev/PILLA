"use server";

import { accessV2, DATABASE_ERRORS } from "@pilla/shared";
import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { formText } from "@/lib/auth/form-state";
import { ADMIN_ACCOUNT_FIELDS, type AdminAccountError, type AdminAccountField, createAdminAccount } from "@/lib/auth/admin-accounts";
import { anonymizeAccount } from "@/lib/auth/anonymize-account";
import { logAuthError } from "@/lib/auth/result";
import { EnvironmentError } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Admin amallari (AUTH-04, D-46). Har biri Adminning o'z seansi bilan bazadagi funksiyani chaqiradi:
 * ruxsatni (Admin roli, ikki bosqichli kirish), holatni va "o'z hisobi ustidan" taqiqlarini baza tekshiradi,
 * amal va audit yozuvi bitta tranzaksiyada. Bu yerda faqat kiritilgan qiymat shakli tekshiriladi.
 */
export interface AdminActionState {
  attempt: number;
  error?: "reasonRequired" | "notFound" | "invalidState" | "ownAccount" | "lastAdmin" | "assignmentFailed" | "confirmMismatch" | "cleanupFailed" | "failed";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECISIONS = ["approved", "rejected", "info_requested"] as const;

/** Baza xato kodidan forma xatosiga. */
function mapError(code: string | undefined): AdminActionState["error"] {
  switch (code) {
    case DATABASE_ERRORS.notFound:
      return "notFound";
    case DATABASE_ERRORS.invalidState:
      return "invalidState";
    case DATABASE_ERRORS.ownAccount:
      return "ownAccount";
    case DATABASE_ERRORS.lastAdmin:
      return "lastAdmin";
    case "23514":
      return "reasonRequired";
    default:
      return "failed";
  }
}

async function callAdminFunction(
  previous: AdminActionState,
  name: string,
  args: Record<string, unknown>,
): Promise<AdminActionState> {
  try {
    const session = createSupabaseServerClient(await cookies());
    const { error, status } = await session.rpc(name, args);
    if (error) {
      const mapped = mapError(error.code);
      if (mapped === "failed") logAuthError(`admin.${name}`, { code: error.code, status });
      return { attempt: previous.attempt + 1, error: mapped };
    }
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  // Ro'yxat yangi holat bilan qayta chiziladi.
  refresh();
  return { attempt: previous.attempt + 1 };
}

export interface RecoveryCodeState extends AdminActionState {
  /** Yangi kod: faqat shu javobda, saqlanmaydi (bazada xesh). */
  code?: string;
}

/**
 * Parolni tiklash kodi (AUTH-07, D-56): Admin parolni ko'rmaydi va o'rnatmaydi, faqat bir martalik kod beradi.
 * Kod ro'yxat yangilanganda yo'qoladi — shuning uchun `refresh()` chaqirilmaydi.
 */
export async function recoveryCodeAction(previous: RecoveryCodeState, formData: FormData): Promise<RecoveryCodeState> {
  const userId = formText(formData, "userId");
  if (!UUID.test(userId)) return { attempt: previous.attempt + 1, error: "failed" };
  try {
    const session = createSupabaseServerClient(await cookies());
    const { data, error, status } = await session.rpc("create_recovery_code", { p_user_id: userId });
    if (error || typeof data !== "string") {
      const mapped = mapError(error?.code);
      if (mapped === "failed") logAuthError("admin.create_recovery_code", { code: error?.code, status });
      return { attempt: previous.attempt + 1, error: mapped };
    }
    return { attempt: previous.attempt + 1, code: data };
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
}

export async function reviewAction(previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const profileId = formText(formData, "profileId");
  const decision = formText(formData, "decision");
  const reason = formText(formData, "reason").trim().slice(0, 1000);
  if (!UUID.test(profileId) || !(DECISIONS as readonly string[]).includes(decision)) {
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  if (decision !== "approved" && reason === "") return { attempt: previous.attempt + 1, error: "reasonRequired" };
  return callAdminFunction(previous, "review_registration", {
    p_profile_id: profileId,
    p_decision: decision,
    p_reason: reason === "" ? null : reason,
  });
}

export async function setBlockedAction(previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const profileId = formText(formData, "profileId");
  const blocked = formText(formData, "blocked");
  if (!UUID.test(profileId) || (blocked !== "true" && blocked !== "false")) return { attempt: previous.attempt + 1, error: "failed" };
  return callAdminFunction(previous, "set_profile_blocked", { p_profile_id: profileId, p_blocked: blocked === "true" });
}

/**
 * Sinov hisobi belgisi (D-75): belgilangan hisob statistika va analitikaga kirmaydi. Baza tekshiradi (users.manage/all),
 * o'zgarish audit jurnaliga yoziladi; foydalanuvchi ma'lumotlari o'chirilmaydi.
 */
export async function setTestAccountAction(previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const userId = formText(formData, "userId");
  const test = formText(formData, "test");
  if (!UUID.test(userId) || (test !== "true" && test !== "false")) return { attempt: previous.attempt + 1, error: "failed" };
  return callAdminFunction(previous, "admin_set_test_account", { p_user_id: userId, p_test: test === "true" });
}

export async function roleAction(previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const userId = formText(formData, "userId");
  const role = formText(formData, "role");
  const operation = formText(formData, "operation");
  if (!UUID.test(userId) || !accessV2.isRole(role) || (operation !== "grant" && operation !== "revoke")) {
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  return callAdminFunction(previous, operation === "grant" ? "grant_role" : "revoke_role", { p_user_id: userId, p_role_code: role });
}

/**
 * Expert'ni modulga biriktirish (D-64): muassasa va ixtiyoriy guruh bo'yicha. Baza tekshiradi: Admin, foydalanuvchi faol
 * Expert, o'z hisobi emas, modul kodi to'g'ri, takroriy biriktirish yo'q (ikkalasi ham PL002 — bitta aniq xabar).
 */
export async function assignExpertAction(previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const expertId = formText(formData, "expertId");
  const moduleCode = formText(formData, "moduleCode");
  const institutionId = formText(formData, "institutionId");
  const groupName = formText(formData, "groupName").trim();
  if (!UUID.test(expertId) || !UUID.test(institutionId) || !accessV2.isModuleCode(moduleCode) || groupName.length > 40) {
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  const result = await callAdminFunction(previous, "assign_expert", {
    p_expert_id: expertId,
    p_institution_id: institutionId,
    p_module_code: moduleCode,
    p_group_name: groupName || null,
  });
  return result.error === "invalidState" ? { ...result, error: "assignmentFailed" } : result;
}

/** Biriktirishni bekor qilish (tarix saqlanadi: `revoked_at`). */
export async function revokeExpertAssignmentAction(previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const assignmentId = formText(formData, "assignmentId");
  if (!UUID.test(assignmentId)) return { attempt: previous.attempt + 1, error: "failed" };
  return callAdminFunction(previous, "revoke_expert_assignment", { p_id: assignmentId });
}

export interface CreateAccountState {
  attempt: number;
  error?: Exclude<AdminAccountError, "INVALID_INPUT">;
  fields?: Partial<Record<AdminAccountField, string>>;
  /** Xatodan keyin forma qiymatlari saqlanadi. */
  values?: Partial<Record<AdminAccountField, string>>;
  /** Natija: username va bir martalik faollashtirish kodi — faqat shu javobda (bazada xesh). */
  created?: { username: string; code: string };
}

/**
 * Admin emailsiz hisob ochadi (`src/lib/auth/admin-accounts.ts`). Maxfiy kalit faqat Auth hisobini yaratish uchun, serverda;
 * profil, rol, kod va audit — Adminning o'z seansi bilan bazada. Kod ro'yxat yangilanganda yo'qolmasligi uchun `refresh()` yo'q.
 */
export async function createAccountAction(previous: CreateAccountState, formData: FormData): Promise<CreateAccountState> {
  const values = Object.fromEntries(ADMIN_ACCOUNT_FIELDS.map((field) => [field, formText(formData, field)])) as Record<AdminAccountField, string>;
  const next = (extra: Omit<CreateAccountState, "attempt">): CreateAccountState => ({ attempt: previous.attempt + 1, ...extra });
  try {
    const result = await createAdminAccount(
      { session: createSupabaseServerClient(await cookies()), admin: createSupabaseAdminClient() },
      values,
    );
    if (result.ok) return next({ created: result.value });
    return next({ error: result.code === "INVALID_INPUT" ? undefined : result.code, fields: result.fields, values });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next({ error: "UNAVAILABLE", values });
  }
}

/**
 * Hisobni o'chirish — anonimlashtirish (audit H3). Qaytarib bo'lmaydi, shuning uchun Admin foydalanuvchi nomini qo'lda
 * yozib tasdiqlaydi. Ruxsat va cheklovlar bazada (`anonymize_profile`); Auth va yopiq videolarni server tozalaydi
 * (`lib/auth/anonymize-account.ts`). Tozalash bajarilmasa, tugmani qayta bosish xavfsiz.
 */
export async function anonymizeAccountAction(previous: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const userId = formText(formData, "userId");
  const username = formText(formData, "username");
  if (!UUID.test(userId) || username === "") return { attempt: previous.attempt + 1, error: "failed" };
  if (formText(formData, "confirm").trim() !== username) return { attempt: previous.attempt + 1, error: "confirmMismatch" };
  try {
    const result = await anonymizeAccount({ session: createSupabaseServerClient(await cookies()), admin: createSupabaseAdminClient() }, userId);
    if (!result.ok) return { attempt: previous.attempt + 1, error: result.error };
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  refresh();
  return { attempt: previous.attempt + 1 };
}
