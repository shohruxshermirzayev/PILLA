import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "next-intl";
import { connection } from "next/server";
import { loadMfaState, type MfaState } from "@/lib/auth/mfa";
import { logAuthError } from "@/lib/auth/result";
import { EnvironmentError } from "@/lib/env";
import { localizedName } from "@/lib/institutions";
import { isStudyForm, type StudyForm } from "@/lib/study-forms";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Hisob sahifasi uchun ma'lumot: foydalanuvchining o'z seansi bilan o'qiladi, shuning uchun baza faqat
 * uning o'z yozuvlarini qaytaradi (RLS). Tasdiqlanmagan hisob rollar va boshqa jadvallarni ko'rmaydi.
 */
export type AccountStatus = "pending" | "info_requested" | "rejected" | "blocked" | "active" | "deleted";

export interface AccountProfile {
  username: string;
  firstName: string;
  lastName: string;
  patronymic: string | null;
  phone: string | null;
  status: AccountStatus;
  institutionId: string | null;
  institutionOther: string | null;
  facultyName: string | null;
  specializationName: string | null;
  courseYear: number | null;
  groupName: string | null;
  /** Ta'lim shakli; avvalgi (shakl so'ralmagan) arizalarda yo'q. */
  studyForm: StudyForm | null;
  birthDate: string | null;
  birthPlace: string | null;
}

export type AccountView =
  | { kind: "signed_out" }
  | { kind: "unavailable" }
  /** Auth'da hisob bor, lekin profil (ariza) yo'q: ro'yxatdan o'tish yarim yo'lda uzilgan. */
  | { kind: "missing_profile" }
  /**
   * Seans tokenining imzosi to'g'ri, lekin shu bazaning Auth xizmatida bunday foydalanuvchi yoki seans yo'q:
   * seans boshqa muhitdan (bir xil kalitli boshqa Supabase) qolgan yoki hisob o'chirilgan. Qayta kirish kerak.
   */
  | { kind: "stale_session" }
  | {
      kind: "ready";
      profile: AccountProfile;
      /** Ariza bo'yicha oxirgi qaror (bo'lsa): qaror va sabab. Kim qaror qilgani ko'rsatilmaydi. */
      review: { decision: string; reason: string | null } | null;
      roles: string[];
      institutionLabel: string | null;
      /** Ikki bosqichli kirish holati (faqat tasdiqlangan hisob uchun). */
      mfa: MfaState | null;
      recoveryCodesLeft: number | null;
    };

const PROFILE_COLUMNS =
  "username, first_name, last_name, patronymic, phone, status, institution_id, institution_other, " +
  "faculty_name, specialization_name, course_year, group_name, study_form, birth_date, birth_place";

export async function loadAccount(locale: Locale): Promise<AccountView> {
  // Faqat so'rov vaqtida: seans va hisob ma'lumoti oldindan tayyorlanmaydi (Auth mijozi joriy vaqtga tayanadi).
  await connection();
  let supabase;
  try {
    supabase = await getSupabaseServerClient();
  } catch (error) {
    if (error instanceof EnvironmentError) return { kind: "unavailable" };
    throw error;
  }

  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    return claimsError?.name === "AuthRetryableFetchError" ? { kind: "unavailable" } : { kind: "signed_out" };
  }

  // Faqat o'z yozuvlari: Admin seansida baza barcha foydalanuvchilarni qaytaradi, shuning uchun filtr shart.
  const userId = String(claims.claims.sub);
  const aal = typeof claims.claims.aal === "string" ? claims.claims.aal : null;
  const { data: row, error, status } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
  if (error) {
    logAuthError("account.profile", { code: error.code, status });
    return { kind: "unavailable" };
  }
  if (!row) return { kind: await resolveMissingProfile(supabase.auth) };
  const record = row as unknown as Record<string, unknown>;
  const text = (key: string) => (typeof record[key] === "string" ? (record[key] as string) : null);
  const profile: AccountProfile = {
    username: text("username") ?? "",
    firstName: text("first_name") ?? "",
    lastName: text("last_name") ?? "",
    patronymic: text("patronymic"),
    phone: text("phone"),
    status: (text("status") ?? "pending") as AccountStatus,
    institutionId: text("institution_id"),
    institutionOther: text("institution_other"),
    facultyName: text("faculty_name"),
    specializationName: text("specialization_name"),
    courseYear: typeof record.course_year === "number" ? record.course_year : null,
    groupName: text("group_name"),
    studyForm: isStudyForm(record.study_form) ? record.study_form : null,
    birthDate: text("birth_date"),
    birthPlace: text("birth_place"),
  };

  const [review, roles, institution] = await Promise.all([
    supabase
      .from("my_registration_reviews")
      .select("decision, reason")
      .order("decided_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    profile.status === "active"
      ? supabase.from("user_roles").select("role_code").eq("user_id", userId).is("revoked_at", null).is("scope_type", null)
      : null,
    profile.institutionId ? supabase.from("institutions").select("name").eq("id", profile.institutionId).maybeSingle() : null,
  ]);

  const roleCodes = (roles?.data ?? []).map((role) => String(role.role_code));
  const mfa = profile.status === "active" ? await loadMfaState(supabase, roleCodes, aal) : null;
  // Tiklash kodlari soni (kodlarning o'zi emas): faqat TOTP yoqilgan va kod bilan kirilgan seansda ko'rsatiladi.
  const codesLeft = mfa?.enrolled && mfa.verified ? await supabase.rpc("my_mfa_recovery_codes_remaining") : null;
  return {
    kind: "ready",
    profile,
    review: review.data ? { decision: String(review.data.decision), reason: review.data.reason ?? null } : null,
    roles: roleCodes,
    institutionLabel: institution?.data ? localizedName(institution.data.name, locale) : profile.institutionOther,
    mfa,
    recoveryCodesLeft: codesLeft && !codesLeft.error && typeof codesLeft.data === "number" ? codesLeft.data : null,
  };
}

/**
 * Profil topilmadi: sababini Auth serverining o'zidan aniqlaydi. `getClaims` tokenni faqat imzo bo'yicha
 * (lokal, JWKS) tekshiradi va foydalanuvchi shu bazada borligini so'ramaydi — bir xil kalitli boshqa muhitning
 * (masalan, boshqa lokal Supabase) tokeni ham o'tadi. Shuning uchun faqat shu kam uchraydigan holatda `getUser`
 * bilan Auth'ga murojaat qilinadi; oddiy kirishda qo'shimcha so'rov yo'q.
 *
 * - foydalanuvchi bor → `missing_profile` (ro'yxatdan o'tish yarim yo'lda uzilgan);
 * - Auth foydalanuvchini yoki seansni tanimaydi (4xx) → `stale_session` (qayta kirish kerak);
 * - Auth javob bermadi → `unavailable`.
 *
 * Jurnalga faqat hodisa nomi va texnik kod yoziladi (foydalanuvchi identifikatori emas).
 */
export async function resolveMissingProfile(auth: Pick<SupabaseClient["auth"], "getUser">): Promise<"missing_profile" | "stale_session" | "unavailable"> {
  const { data, error } = await auth.getUser();
  if (!error && data?.user) {
    logAuthError("account.missing_profile");
    return "missing_profile";
  }
  const status = error?.status;
  if (error && (error.name === "AuthRetryableFetchError" || status === undefined || status === 0 || status >= 500)) {
    logAuthError("account.missing_profile_check_unavailable", { code: error.code ?? null, status: status ?? null });
    return "unavailable";
  }
  logAuthError("account.stale_session", { code: error?.code ?? null, status: status ?? null });
  return "stale_session";
}
