import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasLocale, type Locale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { loadMfaState, mfaSatisfied } from "@/lib/auth/mfa";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { LessonFile } from "./files";
import { isUuid, type LessonFields, type LessonStatus, LESSON_STATUSES, type Material, type Method, type Stage, type Subject } from "./shared";

export { type IntegrationError, mapDatabaseError } from "./shared";

/**
 * I moduli — server qatlami: kirish tekshiruvi va o'qish. Ruxsat bazada (RLS: muallif o'z rejalarini, Admin yoki
 * biriktirilgan Expert topshirilganlarini ko'radi); bu yerdagi tekshiruv foydalanuvchini to'g'ri sahifaga olib boradi.
 */
export interface IntegrationAccess {
  locale: Locale;
  session: SupabaseClient;
  userId: string;
  /** Ko'rib chiqish bo'limi ko'rinadimi: Admin yoki modulga biriktirilgan Expert. */
  canReview: boolean;
}

export type IntegrationGuard = IntegrationAccess | { unavailable: true; locale: Locale };

export async function requireIntegrationUser(requested: string, need: "member" | "reviewer" = "member"): Promise<IntegrationGuard> {
  await connection();
  const locale: Locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (error instanceof EnvironmentError) return { unavailable: true, locale };
    throw error;
  }
  const { data, error } = await session.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    if (error?.name === "AuthRetryableFetchError") return { unavailable: true, locale };
    redirect(getPathname({ href: "/login", locale }));
  }
  const { data: profile, error: profileError } = await session.from("profiles").select("status").eq("id", userId).maybeSingle();
  if (profileError) return { unavailable: true, locale };
  // Profil yo'q yoki faol emas — hisob sahifasi holatni tushuntiradi.
  if (profile?.status !== "active") redirect(getPathname({ href: "/app", locale }));

  const [roles, assignments] = await Promise.all([
    session.from("user_roles").select("role_code").eq("user_id", userId).is("revoked_at", null).is("scope_type", null),
    session.from("expert_assignments").select("id").eq("expert_id", userId).eq("module_code", "innovative_lessons").is("revoked_at", null).limit(1),
  ]);
  // Biriktirishlarni o'qish xatosi "biriktirilmagan" deb yashirilmaydi.
  if (roles.error || assignments.error) return { unavailable: true, locale };
  const codes = (roles.data ?? []).map((row) => String(row.role_code));
  // TOTP yoqilgan, lekin seans kod bilan tasdiqlanmagan — hisob sahifasiga (D-67).
  const mfa = await loadMfaState(session, codes, typeof data?.claims?.aal === "string" ? data.claims.aal : null);
  if (!mfaSatisfied(mfa)) redirect(getPathname({ href: "/app", locale }));

  const canReview = codes.includes("admin") || (codes.includes("expert") && (assignments.data ?? []).length > 0);
  if (need === "reviewer" && !canReview) notFound();
  return { locale, session, userId: String(userId), canReview };
}

export interface IntegrationLesson extends LessonFields {
  id: string;
  authorId: string;
  status: LessonStatus;
  revision: number;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  createdAt: string;
  updatedAt: string;
}

const COLUMNS =
  "id, author_id, title, grade, subjects, topic, objective, competencies, stages, materials, status, revision, submitted_at, reviewed_at, review_comment, created_at, updated_at";

const str = (value: unknown) => (typeof value === "string" ? value : null);

/** Rejaning topshirilgan versiyasi (o'zgarmas nusxa) va unga berilgan qaror. */
export interface LessonVersion {
  version: number;
  content: LessonFields;
  submittedAt: string;
  decision: "approved" | "returned" | null;
  reviewComment: string | null;
  reviewedAt: string | null;
}

/** Versiyalar, eng yangisi birinchi (RLS: muallif yoki ko'rib chiquvchi; boshqalar uchun bo'sh). */
export async function loadVersions(session: SupabaseClient, lessonId: string): Promise<Loaded<LessonVersion[]>> {
  const { data, error } = await session
    .from("il_lesson_versions")
    .select("version, content, submitted_at, decision, review_comment, reviewed_at")
    .eq("lesson_id", lessonId)
    .order("version", { ascending: false })
    .limit(100);
  if (error) return failed("loadVersions", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => {
      const content = toLesson({ ...((row.content ?? {}) as Record<string, unknown>), id: "", author_id: "", created_at: "", updated_at: "" });
      return {
        version: Number(row.version),
        content: {
          title: content.title, grade: content.grade, subjects: content.subjects, topic: content.topic,
          objective: content.objective, competencies: content.competencies, stages: content.stages, materials: content.materials,
        },
        submittedAt: String(row.submitted_at),
        decision: row.decision === "approved" || row.decision === "returned" ? row.decision : null,
        reviewComment: str(row.review_comment),
        reviewedAt: str(row.reviewed_at),
      };
    }),
  };
}

function toLesson(row: Record<string, unknown>): IntegrationLesson {
  const status = LESSON_STATUSES.includes(row.status as LessonStatus) ? (row.status as LessonStatus) : "draft";
  const stages = Array.isArray(row.stages) ? (row.stages as Record<string, unknown>[]) : [];
  const materials = Array.isArray(row.materials) ? (row.materials as Record<string, unknown>[]) : [];
  return {
    id: String(row.id),
    authorId: String(row.author_id),
    title: String(row.title ?? ""),
    grade: Number(row.grade),
    subjects: (Array.isArray(row.subjects) ? row.subjects : []) as Subject[],
    topic: String(row.topic ?? ""),
    objective: String(row.objective ?? ""),
    competencies: (Array.isArray(row.competencies) ? row.competencies : []).map(String),
    stages: stages.map(
      (stage): Stage => ({
        title: String(stage.title ?? ""),
        minutes: Number(stage.minutes ?? 0),
        activities: String(stage.activities ?? ""),
        methods: (Array.isArray(stage.methods) ? stage.methods : []) as Method[],
      }),
    ),
    materials: materials.map((material): Material => ({ title: String(material.title ?? ""), url: str(material.url), note: String(material.note ?? "") })),
    status,
    revision: Number(row.revision ?? 0),
    submittedAt: str(row.submitted_at),
    reviewedAt: str(row.reviewed_at),
    reviewComment: str(row.review_comment),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

type Loaded<T> = { ok: true; value: T } | { ok: false };

function failed(scope: string, error: { code?: string | null } | null): { ok: false } {
  console.error(`[pilla-web] integration.load.${scope} code=${error?.code ? String(error.code).slice(0, 40) : "empty"}`);
  return { ok: false };
}

/** Muallifning o'z rejalari (oxirgi o'zgartirilgani birinchi). */
export async function loadMyLessons(session: SupabaseClient, userId: string): Promise<Loaded<IntegrationLesson[]>> {
  const { data, error } = await session.from("il_lessons").select(COLUMNS).eq("author_id", userId).order("updated_at", { ascending: false }).limit(200);
  if (error) return failed("loadMyLessons", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toLesson) };
}

/** Bitta reja (RLS: muallif yoki ko'rib chiquvchi; aks holda `null`). */
export async function loadLesson(session: SupabaseClient, id: string): Promise<Loaded<IntegrationLesson | null>> {
  const { data, error } = await session.from("il_lessons").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) return failed("loadLesson", error);
  return { ok: true, value: data ? toLesson(data as Record<string, unknown>) : null };
}

/** Rejaning faol fayllari (RLS: muallif yoki ko'rib chiquvchi). */
export async function loadLessonFiles(session: SupabaseClient, lessonId: string): Promise<Loaded<LessonFile[]>> {
  const { data, error } = await session
    .from("il_lesson_files")
    .select("id, file_name, mime_type, size_bytes, created_at")
    .eq("lesson_id", lessonId)
    .is("removed_at", null)
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) return failed("loadLessonFiles", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      name: String(row.file_name),
      mime: String(row.mime_type),
      size: Number(row.size_bytes),
      createdAt: String(row.created_at),
    })),
  };
}

export interface QueueItem {
  id: string;
  title: string;
  grade: number;
  subjects: Subject[];
  authorName: string;
  /** Talabaning guruhi (Expert guruh bo'yicha biriktiriladi). */
  authorGroup: string;
  status: LessonStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
}

/**
 * Ko'rib chiqish navbati: kutayotganlar (eng eskisi birinchi) va oxirgi ko'rib chiqilganlar. O'z rejalari kirmaydi
 * (o'z ishini ko'rib chiqish taqiqlangan). Muallif ismi — profil (Admin va biriktirilgan Expert ko'radi).
 */
/** Ko'rib chiqilganlar filtri va sahifa hajmi (Admin boshqaruvi: barcha qarorlar sahifalab ko'riladi). */
export const DECIDED_FILTERS = ["all", "approved", "returned"] as const;
export type DecidedFilter = (typeof DECIDED_FILTERS)[number];
export const DECIDED_PAGE_SIZE = 20;

export interface ReviewQueue {
  waiting: QueueItem[];
  done: QueueItem[];
  counts: { submitted: number; approved: number; returned: number };
  /** Tanlangan filtrdagi qarorlar soni (sahifalash uchun). */
  doneTotal: number;
}

export async function loadReviewQueue(
  session: SupabaseClient,
  userId: string,
  options: { decided?: DecidedFilter; page?: number } = {},
): Promise<Loaded<ReviewQueue>> {
  const decided = options.decided ?? "all";
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const select = "id, title, grade, subjects, status, submitted_at, reviewed_at, author_id";
  const from = (page - 1) * DECIDED_PAGE_SIZE;
  const count = (status: string) =>
    session.from("il_lessons").select("id", { count: "exact", head: true }).eq("status", status).neq("author_id", userId);
  const [waiting, submitted, approved, returned] = await Promise.all([
    session.from("il_lessons").select(select).eq("status", "submitted").neq("author_id", userId).order("submitted_at", { ascending: true }).limit(100),
    count("submitted"),
    count("approved"),
    count("returned"),
  ]);
  for (const result of [waiting, submitted, approved, returned]) {
    if (result.error) return failed("loadReviewQueue", result.error);
  }
  const doneTotal = decided === "approved" ? (approved.count ?? 0) : decided === "returned" ? (returned.count ?? 0) : (approved.count ?? 0) + (returned.count ?? 0);
  // Oxirgi sahifadan keyingi sahifa so'ralmaydi: PostgREST bunga xato (PGRST103) qaytaradi — bo'sh ro'yxat to'g'ri javob.
  let doneRows: Record<string, unknown>[] = [];
  if (from < doneTotal) {
    const done = await session
      .from("il_lessons")
      .select(select)
      .in("status", decided === "all" ? ["approved", "returned"] : [decided])
      .neq("author_id", userId)
      .order("reviewed_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + DECIDED_PAGE_SIZE - 1);
    if (done.error) return failed("loadReviewQueue", done.error);
    doneRows = (done.data ?? []) as Record<string, unknown>[];
  }
  const rows = [...((waiting.data ?? []) as Record<string, unknown>[]), ...doneRows];
  const authors = await loadAuthors(session, rows.map((row) => String(row.author_id)));
  if (!authors.ok) return failed("loadReviewQueue", null);
  const toItem = (row: Record<string, unknown>): QueueItem => {
    const author = authors.value.get(String(row.author_id));
    return {
      id: String(row.id),
      title: String(row.title ?? ""),
      grade: Number(row.grade),
      subjects: (Array.isArray(row.subjects) ? row.subjects : []) as Subject[],
      authorName: author?.name ?? "",
      authorGroup: author?.group ?? "",
      status: (row.status as LessonStatus) ?? "submitted",
      submittedAt: str(row.submitted_at),
      reviewedAt: str(row.reviewed_at),
    };
  };
  return {
    ok: true,
    value: {
      waiting: ((waiting.data ?? []) as Record<string, unknown>[]).map(toItem),
      done: doneRows.map(toItem),
      counts: { submitted: submitted.count ?? 0, approved: approved.count ?? 0, returned: returned.count ?? 0 },
      doneTotal,
    },
  };
}

/** Ko'rib chiquvchi uchun muallif ismi (profil RLS bilan; topilmasa bo'sh). */
/**
 * Mualliflarning ismi va guruhi. Admin `profiles` ni o'qiydi; Expert esa faqat o'ziga biriktirilgan talabalarni
 * niqoblangan `assigned_students` ko'rinishi orqali (I moduli bo'yicha) — `profiles` unga yopiq.
 */
export async function loadAuthors(session: SupabaseClient, ids: string[]): Promise<Loaded<Map<string, { name: string; group: string }>>> {
  const unique = [...new Set(ids)].filter(isUuid);
  const result = new Map<string, { name: string; group: string }>();
  if (unique.length === 0) return { ok: true, value: result };
  const put = (row: { first_name?: string | null; last_name?: string | null; group_name?: string | null }, id: string) =>
    result.set(id, { name: `${row.last_name ?? ""} ${row.first_name ?? ""}`.trim(), group: row.group_name?.trim() ?? "" });
  const profiles = await session.from("profiles").select("id, first_name, last_name, group_name").in("id", unique);
  if (profiles.error) return failed("loadAuthors", profiles.error);
  for (const row of profiles.data ?? []) put(row, String(row.id));
  const missing = unique.filter((id) => !result.has(id));
  if (missing.length > 0) {
    const assigned = await session.from("assigned_students").select("student_id, first_name, last_name, group_name").eq("module_code", "innovative_lessons").in("student_id", missing);
    if (assigned.error) return failed("loadAuthors", assigned.error);
    for (const row of assigned.data ?? []) put(row, String(row.student_id));
  }
  return { ok: true, value: result };
}

/** Bitta muallif: «Familiya Ism, guruh» (ko'rib chiquvchi sahifasi uchun). */
export async function loadAuthorName(session: SupabaseClient, authorId: string): Promise<string> {
  const authors = await loadAuthors(session, [authorId]);
  const author = authors.ok ? authors.value.get(authorId) : undefined;
  if (!author) return "";
  return author.group ? `${author.name}, ${author.group}` : author.name;
}
