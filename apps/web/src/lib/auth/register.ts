import { authIdentifier, DATABASE_ERRORS } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ipRule, RATE_LIMITS, type RateLimiter, RateLimitUnavailableError, secondsUntilWindowEnds } from "./rate-limit";
import { TERMS_VERSION } from "../legal";
import { parseRegistration, type Registration, type RegistrationField } from "./registration-schema";
import { type AuthResult, fail, logAuthError, succeed } from "./result";
import { signupTicketEmail } from "./signup-email";

/**
 * Ro'yxatdan o'tish (AUTH-01–AUTH-04; D-45).
 *
 * Ikki qadam: (1) Supabase Auth'da hisob — identifikatori username'dan hosil qilingan texnik manzil;
 * (2) ariza — `pending` holatdagi profil (`create_registration`). Ikkinchi qadam bajarilmasa, birinchisi
 * qaytarib olinadi: profili yo'q hisob qolmasligi kerak.
 */
export interface RegisterDeps {
  /** Maxfiy kalitli mijoz: ochiq ro'yxatdan o'tish o'chiq, hisobni faqat server yaratadi (D-31). */
  admin: SupabaseClient;
  limiter: RateLimiter;
  /** So'rov egasining manzili (`clientIpFromForwardedFor`); aniqlanmagan bo'lsa `null`. */
  clientIp: string | null;
  /** IP chegarasi ko'paytuvchisi (`clientNetworkFromHeaders`): umumiy tarmoq uchun. Berilmasa 1. */
  ipLimitScale?: number;
}

export interface Registered {
  userId: string;
  username: string;
}

/** Supabase mijozi qaytaradigan xatoning biz ishlatadigan qismi. */
interface ServiceError {
  status?: number;
  code?: string | number;
  name?: string;
}

/** Xizmatga yetib bo'lmadi yoki u ichki xato qaytardi: foydalanuvchi keyinroq qayta urinishi mumkin. */
const isUnavailable = (error: ServiceError, status?: number): boolean => {
  const code = status ?? error.status;
  return error.name === "AuthRetryableFetchError" || code === undefined || code === 0 || code >= 500;
};

/**
 * `signupTicket` — email kodi tasdiqlangandan keyingi chipta (`src/lib/auth/signup-email.ts`). Berilsa email chiptadan
 * olinadi va tasdiqlangan holda yoziladi (formadagi `email` e'tiborsiz); chipta yaroqsiz bo'lsa — `EMAIL_NOT_VERIFIED`,
 * Auth hisobi yaratilmaydi. `null` — email tasdiqlash o'chiq muhit (pochta serveri sozlanmagan).
 */
export async function registerAccount(
  deps: RegisterDeps,
  raw: Record<string, unknown>,
  signupTicket: string | null = null,
): Promise<AuthResult<Registered, RegistrationField>> {
  const parsed = parseRegistration(raw);
  if (!parsed.ok) return fail("INVALID_INPUT", { fields: parsed.fields });
  const registration = parsed.value;

  try {
    if (deps.clientIp) {
      const byIp = ipRule(RATE_LIMITS.registerIp, deps.ipLimitScale);
      const attempts = await deps.limiter.record(byIp, deps.clientIp);
      if (attempts > byIp.limit) {
        return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(byIp) });
      }
    }
  } catch (error) {
    if (!(error instanceof RateLimitUnavailableError)) throw error;
    return fail("UNAVAILABLE");
  }

  // Chipta Auth hisobidan oldin tekshiriladi: yaroqsiz chipta bilan hisob yaratilib, keyin o'chirilmaydi.
  // Yakuniy tekshiruv baribir bazada (`create_registration` chiptani shu tranzaksiyada iste'mol qiladi).
  if (signupTicket !== null && (await signupTicketEmail(deps.admin, signupTicket)) === null) return fail("EMAIL_NOT_VERIFIED");

  const created = await createAuthUser(deps.admin, registration);
  if (!created.ok) return created;
  const userId = created.value;

  const { error, status } = await deps.admin.rpc("create_registration", {
    p_user_id: userId,
    p_username: registration.username,
    p_phone: registration.phone,
    p_first_name: registration.firstName,
    p_last_name: registration.lastName,
    p_patronymic: registration.patronymic,
    p_institution_id: registration.institutionId,
    p_institution_other: registration.institutionOther,
    p_faculty_name: registration.facultyName,
    p_specialization_name: registration.specializationName,
    p_course_year: registration.courseYear,
    p_group_name: registration.groupName,
    p_birth_date: registration.birthDate,
    p_birth_place: registration.birthPlace,
    p_email: signupTicket === null ? registration.email : null,
    p_locale: registration.locale,
    p_study_form: registration.studyForm,
    p_signup_ticket: signupTicket,
    p_terms_version: TERMS_VERSION,
  });
  if (!error) return succeed({ userId, username: registration.username });

  // Ariza yaratilmadi: Auth hisobi qaytarib olinadi. Bu ham bajarilmasa, hisob "yetim" bo'lib qoladi —
  // keyingi urinishda `orphan_auth_user_id` orqali topiladi va o'chiriladi.
  const rollback = await deps.admin.auth.admin.deleteUser(userId);
  if (rollback.error) logAuthError("register.rollback_failed", rollback.error);

  if (error.code === DATABASE_ERRORS.notFound && error.hint === "ticket") return fail("EMAIL_NOT_VERIFIED");
  switch (error.code) {
    case DATABASE_ERRORS.usernameTaken:
      return fail("USERNAME_TAKEN");
    case DATABASE_ERRORS.phoneTaken:
      return fail("PHONE_TAKEN");
    case DATABASE_ERRORS.emailTaken:
      return fail("EMAIL_TAKEN");
    case "23503":
      // Tashqi kalit: tanlangan muassasa ma'lumotnomada yo'q.
      return fail("INVALID_INPUT", { fields: { institutionId: "invalid" } });
    case "22023":
      // Noma'lum ta'lim shakli: baza kodni tanimadi (server tekshiruvi bazadagi ro'yxatdan farq qiladi).
      return fail("INVALID_INPUT", { fields: { studyForm: "invalid" } });
    case "23514":
      // Baza cheklovi: server tekshiruvi bazadagi qoidadan ortda qolgan. Qaysi maydon ekani aytilmaydi.
      logAuthError("register.constraint", { code: error.code, status });
      return fail("INVALID_INPUT");
    default:
      logAuthError("register.create_registration", { code: error.code, status });
      return isUnavailable(error, status) ? fail("UNAVAILABLE") : fail("INTERNAL");
  }
}

/** Auth hisobini yaratadi; username band bo'lsa, u "yetim" hisobga tegishli emasligini tekshiradi. */
async function createAuthUser(
  admin: SupabaseClient,
  registration: Registration,
  retried = false,
): Promise<AuthResult<string, RegistrationField>> {
  const { data, error } = await admin.auth.admin.createUser({
    email: authIdentifier(registration.username),
    password: registration.password,
    // Texnik manzilga xat yuborilmaydi; haqiqiy email profilda alohida tasdiqlanadi (BR-04).
    email_confirm: true,
  });
  if (!error && data.user) return succeed(data.user.id);

  const failure: ServiceError = error ?? {};
  if (failure.code === "email_exists" || failure.code === "user_already_exists") {
    if (!retried && (await removeOrphan(admin, registration.username))) return createAuthUser(admin, registration, true);
    return fail("USERNAME_TAKEN");
  }
  if (failure.code === "weak_password") return fail("INVALID_INPUT", { fields: { password: "too_short" } });
  if (failure.status === 429) return fail("RATE_LIMITED");

  logAuthError("register.create_user", failure);
  return isUnavailable(failure) ? fail("UNAVAILABLE") : fail("INTERNAL");
}

/**
 * Username'ni band qilib turgan, lekin profili yo'q hisobni o'chiradi (avvalgi urinish yarim yo'lda
 * uzilgan). Bajarilayotgan boshqa ro'yxatdan o'tishga tegmaydi: baza bir daqiqadan yosh hisobni qaytarmaydi.
 */
async function removeOrphan(admin: SupabaseClient, username: string): Promise<boolean> {
  const { data: orphanId, error } = await admin.rpc("orphan_auth_user_id", { p_username: username });
  if (error || typeof orphanId !== "string") return false;
  const { error: deleteError } = await admin.auth.admin.deleteUser(orphanId);
  if (deleteError) {
    logAuthError("register.orphan_delete_failed", deleteError);
    return false;
  }
  return true;
}
