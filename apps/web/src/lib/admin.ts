import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "next-intl";
import { connection } from "next/server";
import { loadMfaState, mfaSatisfied } from "@/lib/auth/mfa";
import { EnvironmentError } from "@/lib/env";
import { localizedName } from "@/lib/institutions";
import { isStudyForm, type StudyForm } from "@/lib/study-forms";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Admin bo'limi uchun ma'lumot. Hammasi Adminning o'z seansi bilan o'qiladi: baza Admin ruxsatlarini faqat
 * faol hisob, faol Admin roli va faol seansda beradi; TOTP yoqilgan bo'lsa — kod bilan tasdiqlangan seansda (RLS, D-67). Bu yerdagi tekshiruv
 * foydalanuvchini to'g'ri sahifaga yo'naltirish uchun, himoya esa bazada.
 */
export type AdminAccess =
  | { kind: "signed_out" }
  | { kind: "unavailable" }
  /** Admin emas: sahifa "topilmadi" deb javob beradi (bo'lim mavjudligi oshkor qilinmaydi). */
  | { kind: "forbidden" }
  /** Admin TOTP'ni yoqqan, lekin seans kod bilan tasdiqlanmagan: hisob sahifasida kod so'raladi (D-67). */
  | { kind: "needs_mfa" }
  | { kind: "ok"; session: SupabaseClient; userId: string };

export async function checkAdminAccess(): Promise<AdminAccess> {
  await connection();
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (error instanceof EnvironmentError) return { kind: "unavailable" };
    throw error;
  }
  const { data: claims, error } = await session.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return error?.name === "AuthRetryableFetchError" ? { kind: "unavailable" } : { kind: "signed_out" };

  const { data: roles, error: rolesError } = await session
    .from("user_roles")
    .select("role_code")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .is("scope_type", null);
  if (rolesError) return { kind: "unavailable" };
  const codes = (roles ?? []).map((role) => String(role.role_code));
  if (!codes.includes("admin")) return { kind: "forbidden" };
  const mfa = await loadMfaState(session, codes, typeof claims?.claims?.aal === "string" ? claims.claims.aal : null);
  if (!mfaSatisfied(mfa)) return { kind: "needs_mfa" };
  return { kind: "ok", session, userId };
}

export interface Application {
  id: string;
  username: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  institution: string | null;
  facultyName: string | null;
  specializationName: string | null;
  courseYear: number | null;
  groupName: string | null;
  /** Ta'lim shakli; avvalgi (shakl so'ralmagan) arizalarda yo'q. */
  studyForm: StudyForm | null;
  birthDate: string | null;
  birthPlace: string | null;
  submittedAt: string;
}

const APPLICATION_COLUMNS =
  "id, username, first_name, last_name, patronymic, phone, email, institution_id, institution_other, faculty_name, " +
  "specialization_name, course_year, group_name, study_form, birth_date, birth_place, updated_at";

/** Ko'rib chiqilishi kerak bo'lgan arizalar: eng eskisi birinchi. */
export async function loadApplications(
  session: SupabaseClient,
  locale: Locale,
): Promise<{ ok: true; items: Application[]; waitingForUser: number } | { ok: false }> {
  const [pending, waiting, institutions] = await Promise.all([
    session.from("profiles").select(APPLICATION_COLUMNS).eq("status", "pending").order("updated_at", { ascending: true }).limit(200),
    session.from("profiles").select("id", { count: "exact", head: true }).eq("status", "info_requested"),
    session.from("institutions").select("id, name"),
  ]);
  if (pending.error || waiting.error || institutions.error) return { ok: false };
  const names = new Map((institutions.data ?? []).map((row) => [String(row.id), localizedName(row.name, locale)]));
  const items = (pending.data ?? []).map((value) => {
    const row = value as unknown as Record<string, unknown>;
    const text = (key: string) => (typeof row[key] === "string" ? (row[key] as string) : null);
    return {
      id: String(row.id),
      username: text("username") ?? "",
      fullName: [text("last_name"), text("first_name"), text("patronymic")].filter(Boolean).join(" "),
      phone: text("phone"),
      email: text("email"),
      institution: (text("institution_id") && names.get(text("institution_id")!)) || text("institution_other"),
      facultyName: text("faculty_name"),
      specializationName: text("specialization_name"),
      courseYear: typeof row.course_year === "number" ? row.course_year : null,
      groupName: text("group_name"),
      studyForm: isStudyForm(row.study_form) ? row.study_form : null,
      birthDate: text("birth_date"),
      birthPlace: text("birth_place"),
      submittedAt: text("updated_at") ?? "",
    };
  });
  return { ok: true, items, waitingForUser: waiting.count ?? 0 };
}

export const USER_STATUSES = ["active", "pending", "info_requested", "rejected", "blocked"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface UserRow {
  id: string;
  username: string;
  fullName: string;
  status: string;
  roles: string[];
  /** Sinov hisobi: analitikaga kirmaydi (`admin_set_test_account`). */
  isTest: boolean;
}

/** Qidiruv so'zidan PostgREST filtri uchun xavfli belgilar olib tashlanadi. */
export function sanitizeSearch(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s._ʻʼ'-]/gu, "")
    .trim()
    .slice(0, 60);
}

/** Admin foydalanuvchilar ro'yxatining bitta sahifasi. 2000–5000 hisobda sahifa raqami (offset) yetarli va tez. */
export const USERS_PAGE_SIZE = 50;

/** `?page=` qiymati: 1 dan boshlanadi; noto'g'ri qiymat — 1. Juda katta raqam bazaga bormaydi. */
export function parsePage(value: unknown): number {
  const page = typeof value === "string" && /^\d{1,5}$/.test(value) ? Number(value) : 1;
  return page >= 1 ? page : 1;
}

export async function loadUsers(
  session: SupabaseClient,
  filters: {
    query: string;
    status: UserStatus | null;
    page?: number;
    /** Qo'shimcha filtrlar (talabalar ro'yxati): muassasa, kurs, ta'lim shakli, guruh (aniq nom, katta-kichik harfsiz). */
    institution?: string | null;
    course?: number | null;
    studyForm?: string | null;
    group?: string | null;
  },
): Promise<{ ok: true; items: UserRow[]; total: number; page: number; pageSize: number } | { ok: false }> {
  const page = filters.page ?? 1;
  const from = (page - 1) * USERS_PAGE_SIZE;
  let request = session
    .from("profiles")
    .select("id, username, first_name, last_name, patronymic, status, is_test_account", { count: "exact" })
    .neq("status", "deleted")
    // `id` — bir vaqtda yaratilgan hisoblar (masalan, guruh bilan import) sahifalar orasida takrorlanmasligi uchun.
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + USERS_PAGE_SIZE - 1);
  if (filters.status) request = request.eq("status", filters.status);
  if (filters.institution) request = request.eq("institution_id", filters.institution);
  if (filters.course) request = request.eq("course_year", filters.course);
  if (filters.studyForm) request = request.eq("study_form", filters.studyForm);
  const group = sanitizeSearch(filters.group ?? "");
  if (group) request = request.ilike("group_name", group.replaceAll("%", "").replaceAll("_", "\\_"));
  const query = sanitizeSearch(filters.query);
  if (query) {
    const pattern = `%${query.replaceAll("%", "").replaceAll("_", "\\_")}%`;
    request = request.or(`username.ilike.${pattern},first_name.ilike.${pattern},last_name.ilike.${pattern}`);
  }
  const { data, error, count } = await request;
  // Oxirgi sahifadan keyingi raqam: PostgREST 416 (PGRST103) qaytaradi — bo'sh sahifa, xato emas.
  if (error && error.code !== "PGRST103") return { ok: false };
  const rows = error ? [] : (data ?? []);
  const ids = rows.map((row) => String(row.id));
  const roles = ids.length
    ? await session.from("user_roles").select("user_id, role_code").is("revoked_at", null).is("scope_type", null).in("user_id", ids)
    : { data: [], error: null };
  if (roles.error) return { ok: false };
  const byUser = new Map<string, string[]>();
  for (const role of roles.data ?? []) {
    const list = byUser.get(String(role.user_id)) ?? [];
    list.push(String(role.role_code));
    byUser.set(String(role.user_id), list);
  }
  return {
    ok: true,
    total: count ?? 0,
    page,
    pageSize: USERS_PAGE_SIZE,
    items: rows.map((row) => ({
      id: String(row.id),
      username: String(row.username),
      fullName: [row.last_name, row.first_name, row.patronymic].filter(Boolean).join(" "),
      status: String(row.status),
      roles: (byUser.get(String(row.id)) ?? []).sort(),
      isTest: row.is_test_account === true,
    })),
  };
}

/** Expert'ning modulga biriktirilishi (D-64): muassasa va ixtiyoriy guruh bo'yicha. */
export interface ExpertAssignment {
  id: string;
  expertId: string;
  moduleCode: string;
  institutionId: string;
  institutionLabel: string;
  groupName: string | null;
}

/** Ko'rsatilgan Expert'larning faol biriktirishlari (Admin barchasini ko'radi — RLS `users.manage`). */
export async function loadExpertAssignments(
  session: SupabaseClient,
  expertIds: string[],
  locale: Locale,
): Promise<{ ok: true; items: ExpertAssignment[] } | { ok: false }> {
  if (expertIds.length === 0) return { ok: true, items: [] };
  const { data, error } = await session
    .from("expert_assignments")
    .select("id, expert_id, module_code, institution_id, group_name, institution:institutions(name)")
    .is("revoked_at", null)
    .in("expert_id", expertIds)
    .order("assigned_at", { ascending: true });
  if (error) return { ok: false };
  return {
    ok: true,
    items: (data ?? []).map((row) => {
      const institution = (Array.isArray(row.institution) ? row.institution[0] : row.institution) as { name?: unknown } | null;
      return {
        id: String(row.id),
        expertId: String(row.expert_id),
        moduleCode: String(row.module_code),
        institutionId: String(row.institution_id),
        institutionLabel: localizedName(institution?.name, locale) ?? "",
        groupName: row.group_name ? String(row.group_name) : null,
      };
    }),
  };
}

/** Faol muassasalar (biriktirish formasi uchun), Adminning o'z seansi bilan. */
export async function loadInstitutionOptions(session: SupabaseClient, locale: Locale): Promise<{ ok: true; items: { id: string; label: string }[] } | { ok: false }> {
  const { data, error } = await session.from("institutions").select("id, name").eq("status", "active");
  if (error) return { ok: false };
  const items = (data ?? [])
    .map((row) => ({ id: String(row.id), label: localizedName(row.name, locale) }))
    .filter((row): row is { id: string; label: string } => row.label !== null)
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  return { ok: true, items };
}
