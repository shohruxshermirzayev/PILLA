import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DATABASE_ERRORS } from "@pilla/shared";
import {
  type Answers,
  type LessonType,
  type LocalizedText,
  type MapStructure,
  mapStructureSchema,
  type RubricStructure,
  rubricStructureSchema,
  UUID_PATTERN,
} from "./shared";

/**
 * P moduli: server tomonidagi o'qish. Hammasi foydalanuvchining o'z seansi bilan — ruxsatni baza (RLS) beradi:
 * talaba faqat o'zini, Expert faqat biriktirilgan talabalarni, Admin hammasini ko'radi.
 */

export const MEDIA_BUCKET = "observation-media";

export type LessonStatus = "draft" | "published" | "archived";
export type ObservationStatus = "in_progress" | "submitted" | "returned" | "graded";

export interface Lesson {
  id: string;
  title: string;
  subject: string;
  grade: number;
  topic: string;
  lessonType: LessonType;
  objective: string;
  description: string | null;
  instructions: string | null;
  durationSeconds: number | null;
  /** Kutilgan dars davomiyligi (daqiqa; Admin kiritadi, TD-5). */
  expectedMinutes: number | null;
  hasVideo: boolean;
  hasPoster: boolean;
  videoSizeBytes: number | null;
  mapId: string | null;
  rubricId: string | null;
  status: LessonStatus;
  consentConfirmedAt: string | null;
  publishedAt: string | null;
  firstPublishedAt: string | null;
  /** Videoda voyaga yetmaganlar ko'rinadimi (null — Admin hali belgilamagan; B-05). */
  minorsVisible: boolean | null;
  updatedAt: string;
}

const LESSON_COLUMNS =
  "id, title, subject, grade, topic, lesson_type, objective, description, instructions, duration_seconds, expected_duration_minutes, video_path, poster_path, video_size_bytes, map_id, rubric_id, status, consent_confirmed_at, published_at, first_published_at, minors_visible, updated_at";

const str = (value: unknown) => (typeof value === "string" ? value : null);

function toLesson(row: Record<string, unknown>): Lesson {
  return {
    id: String(row.id),
    title: String(row.title),
    subject: String(row.subject),
    grade: Number(row.grade),
    topic: String(row.topic),
    lessonType: String(row.lesson_type) as LessonType,
    objective: String(row.objective),
    description: str(row.description),
    instructions: str(row.instructions),
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    expectedMinutes: row.expected_duration_minutes == null ? null : Number(row.expected_duration_minutes),
    hasVideo: typeof row.video_path === "string",
    hasPoster: typeof row.poster_path === "string",
    videoSizeBytes: row.video_size_bytes == null ? null : Number(row.video_size_bytes),
    mapId: str(row.map_id),
    rubricId: str(row.rubric_id),
    status: String(row.status) as LessonStatus,
    consentConfirmedAt: str(row.consent_confirmed_at),
    publishedAt: str(row.published_at),
    firstPublishedAt: str(row.first_published_at),
    minorsVisible: typeof row.minors_visible === "boolean" ? row.minors_visible : null,
    updatedAt: String(row.updated_at),
  };
}

/**
 * Yuklash muvaffaqiyatsiz. `notInstalled` — P jadvali yoki funksiyasi bazada yo'q (migratsiyalar shu bazaga
 * qo'llanmagan, Q-1): qayta urinish yordam bermaydi. `failed` — boshqa xato (tarmoq, ruxsat, vaqtinchalik).
 */
export type LoadFailure = { ok: false; reason: "notInstalled" | "failed" };
type Loaded<T> = { ok: true; value: T } | LoadFailure;

/** PostgREST va Postgres: jadval (PGRST205, 42P01) yoki funksiya (PGRST202, 42883) topilmadi. */
const SCHEMA_MISSING = new Set(["PGRST205", "PGRST202", "42P01", "42883"]);

/** Xato jurnalga faqat texnik kod bilan yoziladi (matn, manzil va maʼlumot emas); foydalanuvchiga sabab chiqmaydi. */
function loadFailed(scope: string, error: { code?: string | null } | null): LoadFailure {
  const code = error?.code ? String(error.code).slice(0, 40) : "empty";
  console.error(`[pilla-web] observation.load.${scope} code=${code}`);
  return { ok: false, reason: SCHEMA_MISSING.has(code) ? "notInstalled" : "failed" };
}

/** Bir nechta yuklashdan birortasi «modul bazada yoʻq» sababi bilan tugaganmi (sahifadagi xabar uchun). */
export function unavailableReason(...results: ({ ok: true } | LoadFailure | null | undefined)[]): LoadFailure["reason"] | undefined {
  const failures = results.filter((result): result is LoadFailure => result != null && !result.ok);
  if (failures.length === 0) return undefined;
  return failures.some((failure) => failure.reason === "notInstalled") ? "notInstalled" : "failed";
}

/** Darslar: talabaga — e'lon qilinganlar; kontent tayyorlovchiga — hammasi (RLS). */
export async function loadLessons(session: SupabaseClient, options: { status?: LessonStatus } = {}): Promise<Loaded<Lesson[]>> {
  let query = session.from("po_lessons").select(LESSON_COLUMNS).order("grade").order("published_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(500);
  if (options.status) query = query.eq("status", options.status);
  const { data, error } = await query;
  if (error) return loadFailed("loadLessons", error);
  return { ok: true, value: ((data ?? []) as unknown as Record<string, unknown>[]).map(toLesson) };
}

export async function loadLesson(session: SupabaseClient, id: string): Promise<Loaded<Lesson | null>> {
  const { data, error } = await session.from("po_lessons").select(LESSON_COLUMNS).eq("id", id).maybeSingle();
  if (error) return loadFailed("loadLesson", error);
  return { ok: true, value: data ? toLesson(data as unknown as Record<string, unknown>) : null };
}

/** Darsning ichki fayl yo'llari (media manzillari uchun; brauzerga berilmaydi). */
export async function loadLessonMediaPaths(session: SupabaseClient, id: string): Promise<{ video: string | null; poster: string | null } | null> {
  const { data, error } = await session.from("po_lessons").select("video_path, poster_path").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return { video: str(data.video_path), poster: str(data.poster_path) };
}

export interface Version<T> {
  id: string;
  code: string;
  version: number;
  title: LocalizedText;
  structure: T;
  status: "draft" | "approved" | "retired";
  approvedAt: string | null;
  expertReview: string | null;
  createdAt: string;
}

function toVersion<T>(row: Record<string, unknown>, parse: (value: unknown) => T | null): Version<T> | null {
  const structure = parse(row.structure);
  if (!structure) return null;
  return {
    id: String(row.id),
    code: String(row.code),
    version: Number(row.version),
    title: row.title as LocalizedText,
    structure,
    status: String(row.status) as Version<T>["status"],
    approvedAt: str(row.approved_at),
    expertReview: str(row.expert_review),
    createdAt: String(row.created_at),
  };
}

const parseMap = (value: unknown) => {
  const parsed = mapStructureSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};
const parseRubric = (value: unknown) => {
  const parsed = rubricStructureSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

const VERSION_COLUMNS = "id, code, version, title, structure, status, approved_at, expert_review, created_at";

export async function loadMaps(session: SupabaseClient): Promise<Loaded<Version<MapStructure>[]>> {
  const { data, error } = await session.from("po_maps").select(VERSION_COLUMNS).order("code").order("version", { ascending: false });
  if (error) return loadFailed("loadMaps", error);
  return { ok: true, value: ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => toVersion(row, parseMap)).filter((v): v is Version<MapStructure> => v !== null) };
}

export async function loadRubrics(session: SupabaseClient): Promise<Loaded<Version<RubricStructure>[]>> {
  const { data, error } = await session.from("po_rubrics").select(VERSION_COLUMNS).order("code").order("version", { ascending: false });
  if (error) return loadFailed("loadRubrics", error);
  return { ok: true, value: ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => toVersion(row, parseRubric)).filter((v): v is Version<RubricStructure> => v !== null) };
}

export async function loadMap(session: SupabaseClient, id: string): Promise<Loaded<Version<MapStructure> | null>> {
  const { data, error } = await session.from("po_maps").select(VERSION_COLUMNS).eq("id", id).maybeSingle();
  if (error) return loadFailed("loadMap", error);
  return { ok: true, value: data ? toVersion(data as unknown as Record<string, unknown>, parseMap) : null };
}

export async function loadRubric(session: SupabaseClient, id: string): Promise<Loaded<Version<RubricStructure> | null>> {
  const { data, error } = await session.from("po_rubrics").select(VERSION_COLUMNS).eq("id", id).maybeSingle();
  if (error) return loadFailed("loadRubric", error);
  return { ok: true, value: data ? toVersion(data as unknown as Record<string, unknown>, parseRubric) : null };
}

export interface Note {
  id: string;
  atSeconds: number;
  sectionCode: string | null;
  body: string;
}

export interface Observation {
  id: string;
  lessonId: string;
  studentId: string;
  status: ObservationStatus;
  answers: Answers;
  /** Javoblar versiyasi (bazada har saqlashda +1): eski oyna yangi javoblarni ustidan yozmasligi uchun. */
  answersRevision: number;
  lastPositionSeconds: number;
  startedAt: string;
  updatedAt: string;
  submittedAt: string | null;
}

function toObservation(row: Record<string, unknown>): Observation {
  return {
    id: String(row.id),
    lessonId: String(row.lesson_id),
    studentId: String(row.student_id),
    status: String(row.status) as ObservationStatus,
    answers: (row.answers ?? {}) as Answers,
    answersRevision: Number(row.answers_revision ?? 0),
    lastPositionSeconds: Number(row.last_position_seconds ?? 0),
    startedAt: String(row.started_at),
    updatedAt: String(row.updated_at),
    submittedAt: str(row.submitted_at),
  };
}

const OBSERVATION_COLUMNS = "id, lesson_id, student_id, status, answers, answers_revision, last_position_seconds, started_at, updated_at, submitted_at";

/** Kirgan foydalanuvchining kuzatuvlari (bosh sahifa va kutubxona holati uchun). */
export async function loadMyObservations(session: SupabaseClient, userId: string): Promise<Loaded<Observation[]>> {
  const { data, error } = await session.from("po_observations").select(OBSERVATION_COLUMNS).eq("student_id", userId).order("updated_at", { ascending: false }).limit(500);
  if (error) return loadFailed("loadMyObservations", error);
  return { ok: true, value: ((data ?? []) as unknown as Record<string, unknown>[]).map(toObservation) };
}

export async function loadObservation(session: SupabaseClient, id: string): Promise<Loaded<Observation | null>> {
  const { data, error } = await session.from("po_observations").select(OBSERVATION_COLUMNS).eq("id", id).maybeSingle();
  if (error) return loadFailed("loadObservation", error);
  return { ok: true, value: data ? toObservation(data as unknown as Record<string, unknown>) : null };
}

export async function loadMyObservationForLesson(session: SupabaseClient, userId: string, lessonId: string): Promise<Loaded<Observation | null>> {
  const { data, error } = await session.from("po_observations").select(OBSERVATION_COLUMNS).eq("student_id", userId).eq("lesson_id", lessonId).maybeSingle();
  if (error) return loadFailed("loadMyObservationForLesson", error);
  return { ok: true, value: data ? toObservation(data as unknown as Record<string, unknown>) : null };
}

export async function loadNotes(session: SupabaseClient, observationId: string): Promise<Loaded<Note[]>> {
  const { data, error } = await session.from("po_notes").select("id, at_seconds, section_code, body").eq("observation_id", observationId).order("at_seconds").order("created_at");
  if (error) return loadFailed("loadNotes", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({ id: String(row.id), atSeconds: Number(row.at_seconds), sectionCode: str(row.section_code), body: String(row.body) })),
  };
}

export interface Review {
  id: string;
  reviewerId: string;
  decision: "graded" | "returned";
  scores: Record<string, number>;
  percent: number;
  bandIndex: number;
  strengths: string | null;
  improvements: string | null;
  recommendations: string | null;
  createdAt: string;
}

export interface Submission {
  id: string;
  observationId: string;
  attempt: number;
  mapId: string;
  rubricId: string;
  answers: Answers;
  notes: { id: string; at_seconds: number; section_code: string | null; body: string }[];
  submittedAt: string;
  reviews: Review[];
}

/** Kuzatuvning barcha topshirishlari (yangisi birinchi) va ularning baholari (yangisi birinchi). */
export async function loadSubmissions(session: SupabaseClient, observationId: string): Promise<Loaded<Submission[]>> {
  const { data, error } = await session
    .from("po_submissions")
    .select("id, observation_id, attempt, map_id, rubric_id, answers, notes, submitted_at, po_reviews(id, reviewer_id, decision, scores, percent, band_index, strengths, improvements, recommendations, created_at)")
    .eq("observation_id", observationId)
    .order("attempt", { ascending: false });
  if (error) return loadFailed("loadSubmissions", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      observationId: String(row.observation_id),
      attempt: Number(row.attempt),
      mapId: String(row.map_id),
      rubricId: String(row.rubric_id),
      answers: (row.answers ?? {}) as Answers,
      notes: (row.notes ?? []) as Submission["notes"],
      submittedAt: String(row.submitted_at),
      reviews: ((row.po_reviews ?? []) as Record<string, unknown>[])
        .map((review) => ({
          id: String(review.id),
          reviewerId: String(review.reviewer_id),
          decision: String(review.decision) as Review["decision"],
          scores: (review.scores ?? {}) as Record<string, number>,
          percent: Number(review.percent),
          bandIndex: Number(review.band_index),
          strengths: str(review.strengths),
          improvements: str(review.improvements),
          recommendations: str(review.recommendations),
          createdAt: String(review.created_at),
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    })),
  };
}

export interface QueueItem {
  submissionId: string;
  observationId: string;
  lessonId: string;
  lessonTitle: string;
  studentName: string;
  studentGroup: string | null;
  attempt: number;
  status: ObservationStatus;
  submittedAt: string;
}

/** Navbat sahifasi kursori: oxirgi ko'rsatilgan topshirish (vaqt va identifikator). URL'da `vaqt~id` ko'rinishida. */
export interface QueueCursor {
  at: string;
  id: string;
}
export const QUEUE_PAGE_SIZE = 50;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;

export function parseQueueCursor(value: unknown): QueueCursor | null {
  if (typeof value !== "string") return null;
  const [at, id] = value.split("~");
  // Qat'iy ISO vaqt (PostgREST shunday beradi): `Date.parse` juda yumshoq — buzilgan kursor bazada xato beradi.
  if (!at || !id || !UUID_PATTERN.test(id) || !ISO_TIMESTAMP.test(at) || Number.isNaN(Date.parse(at))) return null;
  return { at, id };
}
export const formatQueueCursor = (item: { submittedAt: string; submissionId: string }) => `${item.submittedAt}~${item.submissionId}`;

/**
 * Baholovchi navbatining bir sahifasi: `waiting` — kutilayotganlar (eng eskisi birinchi), `done` — ko'rib chiqilganlar
 * (eng yangisi birinchi). `hasMore` — keyingi sahifa bor (bitta ortiqcha qator so'raladi).
 */
export async function loadReviewQueue(
  session: SupabaseClient,
  kind: "waiting" | "done",
  cursor: QueueCursor | null = null,
  limit: number = QUEUE_PAGE_SIZE,
): Promise<Loaded<{ items: QueueItem[]; hasMore: boolean }>> {
  const { data, error } = await session.rpc("po_review_queue", { p_kind: kind, p_cursor_at: cursor?.at ?? null, p_cursor_id: cursor?.id ?? null, p_limit: limit + 1 });
  if (error) return loadFailed("loadReviewQueue", error);
  const rows = ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    submissionId: String(row.submission_id),
    observationId: String(row.observation_id),
    lessonId: String(row.lesson_id),
    lessonTitle: String(row.lesson_title),
    studentName: `${String(row.student_last_name ?? "")} ${String(row.student_first_name ?? "")}`.trim(),
    studentGroup: str(row.student_group),
    attempt: Number(row.attempt),
    status: String(row.status) as ObservationStatus,
    submittedAt: String(row.submitted_at),
  }));
  return { ok: true, value: { items: rows.slice(0, limit), hasMore: rows.length > limit } };
}

export async function loadReviewCounts(session: SupabaseClient): Promise<Loaded<{ waiting: number; done: number }>> {
  const { data, error } = await session.rpc("po_review_counts");
  const row = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
  if (error || !row) return loadFailed("loadReviewCounts", error);
  return { ok: true, value: { waiting: Number(row.waiting ?? 0), done: Number(row.done ?? 0) } };
}

export interface Statistics {
  lessonsPublished: number;
  lessonsDraft: number;
  inProgress: number;
  submitted: number;
  returned: number;
  graded: number;
  averagePercent: number | null;
}

/** Bog'lanmagan (yetim) fayllar: soni va jami hajmi (TD-7; faqat Admin — boshqalarga baza rad etadi). */
export async function loadMediaOrphans(session: SupabaseClient): Promise<Loaded<{ count: number; bytes: number }>> {
  const { data, error } = await session.rpc("po_media_orphans");
  if (error || !Array.isArray(data)) return loadFailed("loadMediaOrphans", error);
  const rows = data as { size_bytes?: unknown }[];
  return { ok: true, value: { count: rows.length, bytes: rows.reduce((sum, row) => sum + Number(row.size_bytes ?? 0), 0) } };
}

export async function loadStatistics(session: SupabaseClient): Promise<Loaded<Statistics>> {
  const { data, error } = await session.rpc("po_statistics");
  if (error || !data) return loadFailed("loadStatistics", error);
  const value = data as Record<string, unknown>;
  return {
    ok: true,
    value: {
      lessonsPublished: Number(value.lessons_published ?? 0),
      lessonsDraft: Number(value.lessons_draft ?? 0),
      inProgress: Number(value.observations_in_progress ?? 0),
      submitted: Number(value.observations_submitted ?? 0),
      returned: Number(value.observations_returned ?? 0),
      graded: Number(value.observations_graded ?? 0),
      averagePercent: value.average_percent == null ? null : Number(value.average_percent),
    },
  };
}

/** Kirgan foydalanuvchining P modulidagi vakolatlari (sahifalarni ko'rsatish uchun; himoya bazada). */
export interface Capabilities {
  userId: string;
  canEdit: boolean;
  canManage: boolean;
  canReview: boolean;
  /** Ishlarni ko'ra oladi: Admin yoki P moduliga biriktirilgan Expert. Biriktirilmagan Expert baholash sahifasini ochadi, lekin ro'yxat o'rniga tushuntirish ko'radi. */
  assigned: boolean;
}

export async function loadCapabilities(session: SupabaseClient, userId: string): Promise<Capabilities | null> {
  const [roles, assignments] = await Promise.all([
    session.from("user_roles").select("role_code").eq("user_id", userId).is("revoked_at", null).is("scope_type", null),
    session.from("expert_assignments").select("id").eq("expert_id", userId).eq("module_code", "pedagogical_observation").is("revoked_at", null).limit(1),
  ]);
  if (roles.error) return null;
  const codes = (roles.data ?? []).map((row) => String(row.role_code));
  const isAdmin = codes.includes("admin");
  const isModuleExpert = codes.includes("expert") && (assignments.data ?? []).length > 0;
  if (assignments.error) return null;
  return { userId, canManage: isAdmin, canEdit: isAdmin || isModuleExpert, canReview: isAdmin || codes.includes("expert"), assigned: isAdmin || isModuleExpert };
}

/**
 * `stale` — javoblar boshqa oyna yoki qurilmada o'zgartirilgan (bazada PL002, hint `stale`).
 * `signedOut` — amal bajarilmadi, chunki seans tugagan yoki yaroqsiz (cookie o'chgan, chiqilgan): foydalanuvchiga
 * qayta kirish taklif qilinadi; ish joyidagi javoblar brauzer zaxirasida qoladi.
 * `rateLimited` — so'rovlar chegarasidan oshdi (TD-9, `rate-limit.ts`): bir ozdan keyin qayta urinish mumkin.
 */
export type ActionError = "notFound" | "invalidState" | "invalid" | "failed" | "stale" | "signedOut" | "rateLimited";

/**
 * Amal bajarilmaganda sababni aniqlash: seans tugaganmi (cookie yo'q yoki token yaroqsiz). Faqat xato yo'lida
 * chaqiriladi (muvaffaqiyatli amalga qo'shimcha so'rov yo'q). Auth serveri javob bermasa — seans tugagan deb
 * hisoblanmaydi (oddiy xato).
 */
export async function isSignedOut(session: SupabaseClient): Promise<boolean> {
  const { data, error } = await session.auth.getClaims();
  if (error?.name === "AuthRetryableFetchError") return false;
  return !data?.claims?.sub;
}

export function mapDatabaseError(code: string | undefined): ActionError {
  switch (code) {
    case DATABASE_ERRORS.notFound:
      return "notFound";
    case DATABASE_ERRORS.invalidState:
      return "invalidState";
    case "22023":
    case "23514":
      return "invalid";
    default:
      return "failed";
  }
}
