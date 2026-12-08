"use server";

import { hasLocale, type Locale } from "next-intl";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { type FormState, formText, stateFromFailure } from "@/lib/auth/form-state";
import { createRateLimiter } from "@/lib/auth/rate-limit";
import { registerAccount } from "@/lib/auth/register";
import { REGISTRATION_FIELDS, type RegistrationField } from "@/lib/auth/registration-schema";
import { SIGNUP_TICKET_MAX_AGE_SECONDS, signupTicketCookie } from "@/lib/auth/signup-cookie";
import { parseSignupEmail, requestSignupCode, verifySignupCode } from "@/lib/auth/signup-email";
import type { SignupField, SignupState } from "@/lib/auth/signup-state";
import { createMailer, mailConfigured } from "@/lib/email/mailer";
import { composeSignupMail } from "@/lib/email/signup-mail";
import { composeRecoveryMail } from "@/lib/email/recovery-mail";
import {
  completeEmailRecovery,
  EMAIL_RECOVERY_COMPLETE_FIELDS,
  type EmailRecoveryCompleteField,
  type EmailRecoveryRequestField,
  requestEmailRecovery,
} from "@/lib/auth/email-recovery";
import { clientNetworkFromHeaders } from "@/lib/auth/request";
import type { AuthFailure } from "@/lib/auth/result";
import { RECOVER_FIELDS, type RecoverField, recoverPassword } from "@/lib/auth/recover";
import { type SignInField, signInWithUsername } from "@/lib/auth/sign-in";
import { EnvironmentError, serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ro'yxatdan o'tish va kirish formalarining server amallari (D-51).
 *
 * Har bir amal ochiq POST manzil: kiritilgan qiymatlar to'liq tekshiriladi (`src/lib/auth/`), hech qanday
 * qiymatga mijozdan kelgani uchun ishonilmaydi. Javobda faqat forma uchun kerakli narsa: xato kodi,
 * maydon xatolari va (parollarsiz) kiritilgan qiymatlar.
 */

/** Formadagi til; ro'yxatda bo'lmasa standart til. */
function localeFrom(formData: FormData): Locale {
  const value = formText(formData, "locale");
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

/** Sozlama xatosi foydalanuvchiga "xizmat ishlamayapti" bo'lib ko'rinadi; nomi faqat server jurnalida. */
function unavailable<Field extends string>(previous: FormState<Field>, values: Partial<Record<Field, string>>, error: unknown) {
  if (!(error instanceof EnvironmentError)) throw error;
  console.error(`[pilla-web] ${error.message}`);
  return { attempt: previous.attempt + 1, code: "UNAVAILABLE" as const, values };
}

/** Band qiymatlar maydon xatosi sifatida ko'rsatiladi: foydalanuvchi qaysi maydonni o'zgartirishni biladi. */
function withTakenFields(failure: AuthFailure<RegistrationField>): AuthFailure<RegistrationField> {
  const field = ({ USERNAME_TAKEN: "username", PHONE_TAKEN: "phone", EMAIL_TAKEN: "email" } as const)[
    failure.code as "USERNAME_TAKEN" | "PHONE_TAKEN" | "EMAIL_TAKEN"
  ];
  return field ? { ok: false, code: "INVALID_INPUT", fields: { [field]: "taken" } } : failure;
}

/**
 * Ro'yxatdan o'tish: bitta amal, bosqich `intent` bilan (email → kod → ma'lumotlar; `src/lib/auth/signup-state.ts`).
 * Pochta serveri sozlanmagan muhitda kod qadami o'tkazib yuboriladi va email tasdiqlanmagan holda yoziladi (avvalgidek).
 */
export async function signupAction(previous: SignupState, formData: FormData): Promise<SignupState> {
  const intent = formText(formData, "intent");
  const locale = localeFrom(formData);
  const email = formText(formData, "email");
  const next = (state: Omit<SignupState, "attempt">): SignupState => ({ attempt: previous.attempt + 1, ...state });

  try {
    if (intent === "change") {
      (await cookies()).delete(signupTicketCookie().name);
      return next({ stage: "email", values: { email } });
    }

    if (intent === "request" || intent === "resend") {
      const back = intent === "resend" ? "code" : "email";
      if (!mailConfigured()) {
        const parsed = parseSignupEmail(email);
        if (!parsed.ok) return next({ ...stateFromFailure(previous, parsed, { email }), stage: "email" });
        return next({ stage: "details", email: parsed.value, verified: false });
      }
      const admin = createSupabaseAdminClient();
      const result = await requestSignupCode(
        {
          admin,
          limiter: createRateLimiter(admin),
          ...clientNetworkFromHeaders(await headers()),
          mailer: createMailer(),
          compose: (kind, data) => composeSignupMail(locale, kind, data),
        },
        { email },
      );
      if (!result.ok) return { ...stateFromFailure(previous, result, { email }), stage: back, email: back === "code" ? email : undefined };
      return next({ stage: "code", email: result.value.email, resent: intent === "resend" });
    }

    if (intent === "verify") {
      const admin = createSupabaseAdminClient();
      const result = await verifySignupCode(
        { admin, limiter: createRateLimiter(admin), ...clientNetworkFromHeaders(await headers()) },
        { email, code: formText(formData, "code") },
      );
      if (!result.ok) return { ...stateFromFailure(previous, result, {}), stage: "code", email };
      const cookie = signupTicketCookie();
      (await cookies()).set(cookie.name, result.value.ticket, { ...cookie, maxAge: SIGNUP_TICKET_MAX_AGE_SECONDS });
      return next({ stage: "details", email, verified: true });
    }
  } catch (error) {
    const state = unavailable(previous, { email }, error);
    return { ...state, stage: intent === "verify" || intent === "resend" ? "code" : "email", email };
  }

  return submitRegistration(previous, formData, locale);
}

async function submitRegistration(previous: SignupState, formData: FormData, locale: Locale): Promise<SignupState> {
  const raw: Record<string, string> = Object.fromEntries(REGISTRATION_FIELDS.map((field) => [field, formText(formData, field)]));
  // Muassasa ro'yxatdan tanlanadi; "boshqa" tanlansa yoki ro'yxat yuklanmagan bo'lsa nomi yoziladi.
  const choice = formText(formData, "institution");
  raw.institutionId = choice === "other" ? "" : choice;
  raw.institutionOther = choice === "" || choice === "other" ? formText(formData, "institutionOther") : "";
  raw.locale = locale;
  const shown = { email: raw.email, verified: formText(formData, "verified") === "1" };

  // Xatodan keyin forma qayta to'ldiriladi — parollardan tashqari.
  const values: Partial<Record<SignupField, string>> = Object.fromEntries(
    Object.entries(raw).filter(([field]) => field !== "password" && field !== "passwordConfirm"),
  );
  values.institutionId = choice;

  const network = clientNetworkFromHeaders(await headers());
  const cookieStore = await cookies();
  const ticketCookie = signupTicketCookie();
  let username: string;
  try {
    // Pochta sozlangan muhitda ariza faqat tasdiqlangan email chiptasi bilan qabul qilinadi.
    const verification = mailConfigured();
    const ticket = verification ? (cookieStore.get(ticketCookie.name)?.value ?? "") : null;
    if (ticket === "") return { attempt: previous.attempt + 1, stage: "email", code: "EMAIL_NOT_VERIFIED", values: { email: raw.email } };
    const admin = createSupabaseAdminClient();
    const result = await registerAccount({ admin, limiter: createRateLimiter(admin), ...network }, raw, ticket);
    if (!result.ok) {
      if (result.code === "EMAIL_NOT_VERIFIED") {
        cookieStore.delete(ticketCookie.name);
        return { attempt: previous.attempt + 1, stage: "email", code: "EMAIL_NOT_VERIFIED", values: { email: raw.email } };
      }
      return { ...stateFromFailure(previous, withTakenFields(result), values), stage: "details", ...shown };
    }
    username = result.value.username;
  } catch (error) {
    return { ...unavailable(previous, values, error), stage: "details", ...shown };
  }
  cookieStore.delete(ticketCookie.name);

  // Ariza qabul qilindi: foydalanuvchi darhol tizimga kiradi va ariza holatini ko'radi.
  let signedIn = false;
  try {
    const admin = createSupabaseAdminClient();
    const result = await signInWithUsername(
      { session: createSupabaseServerClient(cookieStore), limiter: createRateLimiter(admin), ...network },
      { username, password: raw.password },
    );
    signedIn = result.ok;
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
  }
  if (!signedIn) redirect(getPathname({ href: { pathname: "/login", query: { registered: "1" } }, locale }));
  redirect(getPathname({ href: "/app", locale }));
}

export async function signInAction(previous: FormState<SignInField>, formData: FormData): Promise<FormState<SignInField>> {
  const locale = localeFrom(formData);
  const username = formText(formData, "username");
  const values = { username };

  try {
    const cookieStore = await cookies();
    const admin = createSupabaseAdminClient();
    const result = await signInWithUsername(
      {
        session: createSupabaseServerClient(cookieStore),
        limiter: createRateLimiter(admin),
        ...clientNetworkFromHeaders(await headers()),
      },
      { username, password: formText(formData, "password") },
    );
    if (!result.ok) return stateFromFailure(previous, result, values);
  } catch (error) {
    return unavailable(previous, values, error);
  }
  redirect(getPathname({ href: "/app", locale }));
}

/** Parolni tiklash kodi bilan yangilash (D-56). Muvaffaqiyatda kirish sahifasiga yo'naltiriladi: eski seanslar tugagan. */
export async function recoverAction(previous: FormState<RecoverField>, formData: FormData): Promise<FormState<RecoverField>> {
  const locale = localeFrom(formData);
  const raw: Record<string, string> = Object.fromEntries(RECOVER_FIELDS.map((field) => [field, formText(formData, field)]));
  // Xatodan keyin forma qayta to'ldiriladi — parollar va kodsiz (kod bir martalik, qayta kiritiladi).
  const values: Partial<Record<RecoverField, string>> = { username: raw.username };

  try {
    const admin = createSupabaseAdminClient();
    const result = await recoverPassword({ admin, limiter: createRateLimiter(admin), ...clientNetworkFromHeaders(await headers()) }, raw);
    if (!result.ok) return stateFromFailure(previous, result, values);
  } catch (error) {
    return unavailable(previous, values, error);
  }
  redirect(getPathname({ href: { pathname: "/login", query: { recovered: "1" } }, locale }));
}

/** Email orqali tiklash havolasini so'rash. Muvaffaqiyatda bir xil javob: hisob bor-yo'qligi oshkor qilinmaydi. */
export async function emailRecoveryRequestAction(
  previous: FormState<EmailRecoveryRequestField> & { sent?: boolean },
  formData: FormData,
): Promise<FormState<EmailRecoveryRequestField> & { sent?: boolean }> {
  const locale = localeFrom(formData);
  const identifier = formText(formData, "identifier");
  const values = { identifier };
  try {
    const admin = createSupabaseAdminClient();
    const ready = mailConfigured() && Boolean(serverEnv().SITE_URL);
    const result = await requestEmailRecovery(
      {
        admin,
        limiter: createRateLimiter(admin),
        ...clientNetworkFromHeaders(await headers()),
        mailer: ready ? createMailer() : null,
        siteUrl: ready ? (serverEnv().SITE_URL ?? null) : null,
        locale,
        compose: (data) => composeRecoveryMail(locale, data),
        defer: after,
      },
      { identifier },
    );
    if (!result.ok) return stateFromFailure(previous, result, values);
    return { attempt: previous.attempt + 1, sent: true };
  } catch (error) {
    return unavailable(previous, values, error);
  }
}

/** Havoladagi token bilan yangi parol o'rnatish. Muvaffaqiyatda kirish sahifasiga: eski seanslar tugagan. */
export async function emailRecoveryCompleteAction(
  previous: FormState<EmailRecoveryCompleteField>,
  formData: FormData,
): Promise<FormState<EmailRecoveryCompleteField>> {
  const locale = localeFrom(formData);
  const raw: Record<string, string> = Object.fromEntries(EMAIL_RECOVERY_COMPLETE_FIELDS.map((field) => [field, formText(formData, field)]));
  try {
    const admin = createSupabaseAdminClient();
    const result = await completeEmailRecovery({ admin, limiter: createRateLimiter(admin), ...clientNetworkFromHeaders(await headers()) }, raw);
    if (!result.ok) return stateFromFailure(previous, result, {});
  } catch (error) {
    return unavailable(previous, {}, error);
  }
  redirect(getPathname({ href: { pathname: "/login", query: { recovered: "1" } }, locale }));
}
