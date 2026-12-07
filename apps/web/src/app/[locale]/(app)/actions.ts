"use server";

import { DATABASE_ERRORS } from "@pilla/shared";
import { hasLocale, type Locale } from "next-intl";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { type FormState, formText, stateFromFailure } from "@/lib/auth/form-state";
import { parseResubmission, RESUBMISSION_FIELDS, type ResubmissionField } from "@/lib/auth/registration-schema";
import { logAuthError } from "@/lib/auth/result";
import { issueRecoveryCodes, recoverWithCode, startTotpEnrollment, type TotpEnrollment, verifyTotpCode } from "@/lib/auth/mfa";
import { CHANGE_PASSWORD_FIELDS, changePassword, type ChangePasswordField } from "@/lib/auth/change-password";
import { createRateLimiter, RATE_LIMITS, RateLimitUnavailableError, secondsUntilWindowEnds } from "@/lib/auth/rate-limit";
import { EnvironmentError } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseAnonClient, createSupabaseServerClient } from "@/lib/supabase/server";

/** Hisob sahifasining server amallari: arizani qayta yuborish, ikki bosqichli kirish. Chiqish — `POST /api/auth/logout`. */

function localeFrom(formData: FormData): Locale {
  const value = formText(formData, "locale");
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

/**
 * Admin qo'shimcha ma'lumot so'ragan arizani to'ldirib qayta yuborish. Foydalanuvchining o'z seansi
 * bilan: baza faqat o'z arizasini va faqat "ma'lumot so'ralgan" holatda o'zgartirishga ruxsat beradi.
 */
export async function resubmitAction(
  previous: FormState<ResubmissionField>,
  formData: FormData,
): Promise<FormState<ResubmissionField>> {
  const locale = localeFrom(formData);
  const raw: Record<string, string> = Object.fromEntries(RESUBMISSION_FIELDS.map((field) => [field, formText(formData, field)]));
  const choice = formText(formData, "institution");
  raw.institutionId = choice === "other" ? "" : choice;
  raw.institutionOther = choice === "" || choice === "other" ? formText(formData, "institutionOther") : "";
  const values: Partial<Record<ResubmissionField, string>> = { ...raw, institutionId: choice };
  const next = (extra: Omit<FormState<ResubmissionField>, "attempt" | "values">): FormState<ResubmissionField> => ({
    attempt: previous.attempt + 1,
    values,
    ...extra,
  });

  const parsed = parseResubmission(raw);
  if (!parsed.ok) return next({ code: "INVALID_INPUT", fields: parsed.fields });
  const value = parsed.value;

  let databaseCode: string | undefined;
  try {
    const session = createSupabaseServerClient(await cookies());
    const { error, status } = await session.rpc("resubmit_registration", {
      p_phone: value.phone,
      p_first_name: value.firstName,
      p_last_name: value.lastName,
      p_patronymic: value.patronymic,
      p_institution_id: value.institutionId,
      p_institution_other: value.institutionOther,
      p_faculty_name: value.facultyName,
      p_specialization_name: value.specializationName,
      p_course_year: value.courseYear,
      p_group_name: value.groupName,
      p_birth_date: value.birthDate,
      p_birth_place: value.birthPlace,
      p_study_form: value.studyForm,
    });
    if (error) {
      databaseCode = error.code;
      if (error.code !== DATABASE_ERRORS.invalidState) logAuthError("resubmit", { code: error.code, status });
    }
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next({ code: "UNAVAILABLE" });
  }

  switch (databaseCode) {
    case undefined:
      break;
    case DATABASE_ERRORS.phoneTaken:
      return next({ code: "INVALID_INPUT", fields: { phone: "taken" } });
    case "23503":
      return next({ code: "INVALID_INPUT", fields: { institutionId: "invalid" } });
    case "22023":
      // Noma'lum ta'lim shakli (baza kodni tanimadi).
      return next({ code: "INVALID_INPUT", fields: { studyForm: "invalid" } });
    case "23514":
      return next({ code: "INVALID_INPUT" });
    case DATABASE_ERRORS.invalidState:
      // Ariza holati o'zgargan (masalan, Admin allaqachon qaror qilgan): sahifa yangi holatni ko'rsatadi.
      break;
    default:
      return next({ code: "INTERNAL" });
  }
  redirect(getPathname({ href: "/app", locale }));
}

// ---------------------------------------------------------------------------------------------
// Ikki bosqichli kirish (TOTP): sozlash va kodni tekshirish.
// ---------------------------------------------------------------------------------------------

export interface TotpState {
  attempt: number;
  enrollment?: TotpEnrollment;
  error?: "invalid" | "format" | "RATE_LIMITED" | "UNAVAILABLE";
  retryAfterSeconds?: number;
  /** Yangi tiklash kodlari: faqat shu javobda, bir marta ko'rsatiladi (bazada faqat xeshi). */
  recoveryCodes?: string[];
}

export async function startTotpAction(previous: TotpState): Promise<TotpState> {
  try {
    const session = createSupabaseServerClient(await cookies());
    const { data } = await session.auth.getClaims();
    if (!data?.claims) return { attempt: previous.attempt + 1, error: "UNAVAILABLE" };
    const enrollment = await startTotpEnrollment(session);
    if (!enrollment) return { attempt: previous.attempt + 1, error: "UNAVAILABLE" };
    return { attempt: previous.attempt + 1, enrollment };
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "UNAVAILABLE" };
  }
}

export async function verifyTotpAction(previous: TotpState, formData: FormData): Promise<TotpState> {
  const locale = localeFrom(formData);
  const factorId = formText(formData, "factorId");
  const code = formText(formData, "code").replace(/\s+/g, "");
  const next = (extra: Omit<TotpState, "attempt" | "enrollment">): TotpState => ({
    attempt: previous.attempt + 1,
    enrollment: previous.enrollment,
    ...extra,
  });
  if (!/^\d{6}$/.test(code) || !factorId) return next({ error: "format" });

  try {
    const session = createSupabaseServerClient(await cookies());
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return next({ error: "UNAVAILABLE" });

    // Kodni terib topishdan himoya: bitta hisob uchun 15 daqiqada 10 urinish.
    const admin = createSupabaseAdminClient();
    const attempts = await createRateLimiter(admin).record(RATE_LIMITS.mfaAccount, userId);
    if (attempts > RATE_LIMITS.mfaAccount.limit) {
      return next({ error: "RATE_LIMITED", retryAfterSeconds: secondsUntilWindowEnds(RATE_LIMITS.mfaAccount) });
    }

    const result = await verifyTotpCode(session, factorId, code);
    if (result === "invalid") return next({ error: "invalid" });
    if (result === "rate_limited") return next({ error: "RATE_LIMITED" });
    if (result === "unavailable") return next({ error: "UNAVAILABLE" });
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) return next({ error: "UNAVAILABLE" });
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next({ error: "UNAVAILABLE" });
  }
  redirect(getPathname({ href: "/app", locale }));
}

/**
 * Tiklash kodlarini yaratish (TOTP yoqilgach — alohida qadam) yoki qayta yaratish: faqat TOTP bilan tasdiqlangan (aal2)
 * seansda. Eski kodlar bekor bo'ladi. Alohida qadam, chunki TOTP tasdiqlanganda seans cookie'si yangilanib sahifa qayta
 * chiziladi — shu javobdagi kodlar ekranda qolmasdi.
 */
export async function regenerateRecoveryCodesAction(previous: TotpState): Promise<TotpState> {
  const next = (extra: Omit<TotpState, "attempt">): TotpState => ({ attempt: previous.attempt + 1, ...extra });
  try {
    const session = createSupabaseServerClient(await cookies());
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId || data?.claims?.aal !== "aal2") return next({ error: "UNAVAILABLE" });
    const codes = await issueRecoveryCodes(createSupabaseAdminClient(), userId);
    return codes ? next({ recoveryCodes: codes }) : next({ error: "UNAVAILABLE" });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next({ error: "UNAVAILABLE" });
  }
}

/**
 * TOTP qurilmasi yo'qolgan: kirishda (parol bilan kirilgan, kod kiritilmagan seans) tiklash kodi. To'g'ri bo'lsa TOTP
 * o'chiriladi, barcha seanslar tugatiladi va foydalanuvchi qayta kiradi (bayroq yoqilgan bo'lsa TOTP'ni darhol qayta
 * sozlaydi). Terib topishdan himoya — TOTP kodi bilan umumiy hisob chegarasi.
 */
export async function recoverMfaAction(previous: TotpState, formData: FormData): Promise<TotpState> {
  const locale = localeFrom(formData);
  const code = formText(formData, "recoveryCode");
  const next = (extra: Omit<TotpState, "attempt">): TotpState => ({ attempt: previous.attempt + 1, ...extra });
  if (!/^[0-9a-f]{16}$/i.test(code.replace(/[\s-]/g, ""))) return next({ error: "format" });
  try {
    const session = createSupabaseServerClient(await cookies());
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) redirect(getPathname({ href: "/login", locale }));

    const admin = createSupabaseAdminClient();
    const attempts = await createRateLimiter(admin).record(RATE_LIMITS.mfaAccount, userId);
    if (attempts > RATE_LIMITS.mfaAccount.limit) {
      return next({ error: "RATE_LIMITED", retryAfterSeconds: secondsUntilWindowEnds(RATE_LIMITS.mfaAccount) });
    }
    const result = await recoverWithCode(admin, userId, code);
    if (result === "invalid") return next({ error: "invalid" });
    if (result === "unavailable") return next({ error: "UNAVAILABLE" });
    // Seanslar bazada tugatildi; brauzerdagi cookie ham tozalanadi.
    await session.auth.signOut({ scope: "local" }).catch(() => undefined);
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) return next({ error: "UNAVAILABLE" });
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next({ error: "UNAVAILABLE" });
  }
  redirect(`${getPathname({ href: "/login", locale })}?mfaReset=1`);
}

// ---------------------------------------------------------------------------------------------
// Parolni almashtirish (kirgan foydalanuvchi, joriy parol bilan).
// ---------------------------------------------------------------------------------------------

export interface ChangePasswordState extends FormState<ChangePasswordField> {
  /** Parol almashtirildi. */
  changed?: boolean;
}

export async function changePasswordAction(previous: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const locale = localeFrom(formData);
  const raw = Object.fromEntries(CHANGE_PASSWORD_FIELDS.map((field) => [field, formText(formData, field)])) as Record<ChangePasswordField, string>;
  // Xatodan keyin parol maydonlari qayta to'ldirilmaydi.
  const next = (extra: Omit<ChangePasswordState, "attempt">): ChangePasswordState => ({ attempt: previous.attempt + 1, ...extra });

  let needsMfa = false;
  try {
    const session = createSupabaseServerClient(await cookies());
    const { data } = await session.auth.getClaims();
    const claims = data?.claims;
    const userId = typeof claims?.sub === "string" ? claims.sub : null;
    const email = typeof claims?.email === "string" ? claims.email : null;
    if (!userId || !email) redirect(getPathname({ href: "/login", locale }));

    // Ikki bosqichli kirish yoqilgan hisobda faqat shu bosqichdan o'tgan seans parolni almashtira oladi.
    const assurance = await session.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error) return next({ code: "UNAVAILABLE" });
    if (assurance.data.nextLevel === "aal2" && assurance.data.currentLevel !== "aal2") {
      needsMfa = true;
    } else {
      const profile = await session.from("profiles").select("username").eq("id", userId).maybeSingle();
      if (profile.error || !profile.data) return next({ code: "UNAVAILABLE" });

      const admin = createSupabaseAdminClient();
      const result = await changePassword(
        {
          limiter: createRateLimiter(admin),
          verifyPassword: async (password) => {
            // Alohida, xotiradagi seans: tekshiruv tugashi bilan yopiladi (foydalanuvchining joriy seansiga tegmaydi).
            const probe = createSupabaseAnonClient();
            const { data: signedIn, error } = await probe.auth.signInWithPassword({ email, password });
            if (error) {
              if (error.code === "invalid_credentials") return "invalid";
              logAuthError("change_password.verify", error);
              return "unavailable";
            }
            if (signedIn.session) await probe.auth.signOut({ scope: "local" });
            return signedIn.user?.id === userId ? "ok" : "invalid";
          },
          // Foydalanuvchining o'z seansi bilan: Auth boshqa seanslarni yopadi, joriy seans esa yangilanaveradi.
          // (Maxfiy kalit bilan almashtirilsa, Auth joriy seansni ham yopadi — foydalanuvchi bir soatdan keyin chiqib ketardi.)
          updatePassword: async (password) => {
            const { error } = await session.auth.updateUser({ password });
            if (error) logAuthError("change_password.update", error);
            return !error;
          },
          endOtherSessions: async () => !(await session.rpc("end_my_other_sessions")).error,
        },
        { id: userId, username: String(profile.data.username) },
        raw,
      );
      if (!result.ok) return { ...stateFromFailure(previous, result, {}), values: undefined };
      return next({ changed: true });
    }
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) return next({ code: "UNAVAILABLE" });
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next({ code: "UNAVAILABLE" });
  }
  if (needsMfa) redirect(getPathname({ href: "/app", locale }));
  return next({ code: "INTERNAL" });
}
