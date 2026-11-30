"use server";

import { hasLocale, type Locale } from "next-intl";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { type FormState, formText, stateFromFailure } from "@/lib/auth/form-state";
import { createRateLimiter } from "@/lib/auth/rate-limit";
import { registerAccount } from "@/lib/auth/register";
import { REGISTRATION_FIELDS, type RegistrationField } from "@/lib/auth/registration-schema";
import { clientIpFromHeaders } from "@/lib/auth/request";
import type { AuthFailure } from "@/lib/auth/result";
import { RECOVER_FIELDS, type RecoverField, recoverPassword } from "@/lib/auth/recover";
import { type SignInField, signInWithUsername } from "@/lib/auth/sign-in";
import { EnvironmentError } from "@/lib/env";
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

export async function registerAction(
  previous: FormState<RegistrationField>,
  formData: FormData,
): Promise<FormState<RegistrationField>> {
  const locale = localeFrom(formData);
  const raw: Record<string, string> = Object.fromEntries(REGISTRATION_FIELDS.map((field) => [field, formText(formData, field)]));
  // Muassasa ro'yxatdan tanlanadi; "boshqa" tanlansa yoki ro'yxat yuklanmagan bo'lsa nomi yoziladi.
  const choice = formText(formData, "institution");
  raw.institutionId = choice === "other" ? "" : choice;
  raw.institutionOther = choice === "" || choice === "other" ? formText(formData, "institutionOther") : "";
  raw.locale = locale;

  // Xatodan keyin forma qayta to'ldiriladi — parollardan tashqari.
  const values: Partial<Record<RegistrationField, string>> = Object.fromEntries(
    Object.entries(raw).filter(([field]) => field !== "password" && field !== "passwordConfirm"),
  );
  values.institutionId = choice;

  const clientIp = clientIpFromHeaders(await headers());
  let username: string;
  try {
    const admin = createSupabaseAdminClient();
    const result = await registerAccount({ admin, limiter: createRateLimiter(admin), clientIp }, raw);
    if (!result.ok) return stateFromFailure(previous, withTakenFields(result), values);
    username = result.value.username;
  } catch (error) {
    return unavailable(previous, values, error);
  }

  // Ariza qabul qilindi: foydalanuvchi darhol tizimga kiradi va ariza holatini ko'radi.
  let signedIn = false;
  try {
    const cookieStore = await cookies();
    const admin = createSupabaseAdminClient();
    const result = await signInWithUsername(
      { session: createSupabaseServerClient(cookieStore), limiter: createRateLimiter(admin), clientIp },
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
        clientIp: clientIpFromHeaders(await headers()),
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
    const result = await recoverPassword({ admin, limiter: createRateLimiter(admin), clientIp: clientIpFromHeaders(await headers()) }, raw);
    if (!result.ok) return stateFromFailure(previous, result, values);
  } catch (error) {
    return unavailable(previous, values, error);
  }
  redirect(getPathname({ href: { pathname: "/login", query: { recovered: "1" } }, locale }));
}
