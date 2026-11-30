import "server-only";
import type { Locale } from "next-intl";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { localizedName } from "@/lib/institutions";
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
  birthDate: string | null;
  birthPlace: string | null;
}

export type AccountView =
  | { kind: "signed_out" }
  | { kind: "unavailable" }
  | { kind: "missing_profile" }
  | {
      kind: "ready";
      profile: AccountProfile;
      /** Ariza bo'yicha oxirgi qaror (bo'lsa): qaror va sabab. Kim qaror qilgani ko'rsatilmaydi. */
      review: { decision: string; reason: string | null } | null;
      roles: string[];
      institutionLabel: string | null;
    };

const PROFILE_COLUMNS =
  "username, first_name, last_name, patronymic, phone, status, institution_id, institution_other, " +
  "faculty_name, specialization_name, course_year, group_name, birth_date, birth_place";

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

  const { data: row, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).maybeSingle();
  if (error) return { kind: "unavailable" };
  if (!row) return { kind: "missing_profile" };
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
    profile.status === "active" ? supabase.from("user_roles").select("role_code").is("revoked_at", null) : null,
    profile.institutionId ? supabase.from("institutions").select("name").eq("id", profile.institutionId).maybeSingle() : null,
  ]);

  return {
    kind: "ready",
    profile,
    review: review.data ? { decision: String(review.data.decision), reason: review.data.reason ?? null } : null,
    roles: (roles?.data ?? []).map((role) => String(role.role_code)),
    institutionLabel: institution?.data ? localizedName(institution.data.name, locale) : profile.institutionOther,
  };
}
