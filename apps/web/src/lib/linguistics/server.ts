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
import { CONTENT_STATUSES, type ContentStatus, type ExerciseKind, isSection, KINDS, type Section, SECTIONS, SOURCE_TYPES, type SourceType } from "./shared";

export { type LinguisticsError, mapDatabaseError } from "./shared";

/**
 * L moduli — server qatlami: kirish tekshiruvi va o'qish. Ruxsat bazada (RLS: nashr qilingan kontent — faol
 * foydalanuvchilarga, qoralamalar — tahrirlovchilarga; javoblar — egasiga; to'g'ri javoblar API'ga yopiq).
 */
export interface LinguisticsAccess {
  locale: Locale;
  session: SupabaseClient;
  userId: string;
  /** Qoralama tayyorlash: Admin yoki L moduliga biriktirilgan Expert. */
  canEdit: boolean;
  /** Nashr va holat: faqat Admin. */
  canManage: boolean;
}

export type LinguisticsGuard = LinguisticsAccess | { unavailable: true; locale: Locale };

export async function requireLinguisticsUser(requested: string, need: "member" | "editor" = "member"): Promise<LinguisticsGuard> {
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
  if (profile?.status !== "active") redirect(getPathname({ href: "/app", locale }));

  const [roles, assignments] = await Promise.all([
    session.from("user_roles").select("role_code").eq("user_id", userId).is("revoked_at", null).is("scope_type", null),
    session.from("expert_assignments").select("id").eq("expert_id", userId).eq("module_code", "linguistic_knowledge").is("revoked_at", null).limit(1),
  ]);
  // Biriktirishlarni o'qish xatosi «biriktirilmagan» deb yashirilmaydi.
  if (roles.error || assignments.error) return { unavailable: true, locale };
  const codes = (roles.data ?? []).map((row) => String(row.role_code));
  // TOTP yoqilgan, lekin seans kod bilan tasdiqlanmagan — hisob sahifasiga (D-67).
  const mfa = await loadMfaState(session, codes, typeof data?.claims?.aal === "string" ? data.claims.aal : null);
  if (!mfaSatisfied(mfa)) redirect(getPathname({ href: "/app", locale }));

  const canManage = codes.includes("admin");
  const canEdit = canManage || (codes.includes("expert") && (assignments.data ?? []).length > 0);
  if (need === "editor" && !canEdit) notFound();
  return { locale, session, userId: String(userId), canEdit, canManage };
}

type Loaded<T> = { ok: true; value: T } | { ok: false };

function failed(scope: string, error: { code?: string | null } | null): { ok: false } {
  console.error(`[pilla-web] linguistics.load.${scope} code=${error?.code ? String(error.code).slice(0, 40) : "empty"}`);
  return { ok: false };
}

const str = (value: unknown) => (typeof value === "string" ? value : null);
const status = (value: unknown): ContentStatus => (CONTENT_STATUSES.includes(value as ContentStatus) ? (value as ContentStatus) : "draft");

export interface Lecture {
  id: string;
  section: Section;
  title: string;
  body: string;
  position: number;
  status: ContentStatus;
  revision: number;
  firstPublishedAt: string | null;
  updatedAt: string;
}

export interface Exercise {
  id: string;
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  options: string[];
  explanation: string;
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
  status: ContentStatus;
  revision: number;
  firstPublishedAt: string | null;
  updatedAt: string;
}

const LECTURE_COLUMNS = "id, section, title, body, position, status, revision, first_published_at, updated_at";
const EXERCISE_COLUMNS = "id, section, kind, prompt, options, explanation, difficulty, source_type, source_ref, status, revision, first_published_at, updated_at";
// Talaba sahifasi: izoh so'ralmaydi — u faqat javobdan keyin `lg_answer` natijasida ko'rsatiladi.
const PRACTICE_COLUMNS = "id, section, kind, prompt, options, difficulty, source_type, source_ref, status, revision, first_published_at, updated_at";

function toLecture(row: Record<string, unknown>): Lecture {
  return {
    id: String(row.id),
    section: isSection(row.section) ? row.section : "phonetics",
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    position: Number(row.position ?? 0),
    status: status(row.status),
    revision: Number(row.revision ?? 0),
    firstPublishedAt: str(row.first_published_at),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function toExercise(row: Record<string, unknown>): Exercise {
  const difficulty = Number(row.difficulty);
  return {
    id: String(row.id),
    section: isSection(row.section) ? row.section : "phonetics",
    kind: KINDS.includes(row.kind as ExerciseKind) ? (row.kind as ExerciseKind) : "single",
    prompt: String(row.prompt ?? ""),
    options: (Array.isArray(row.options) ? row.options : []).map(String),
    explanation: String(row.explanation ?? ""),
    difficulty: difficulty === 2 || difficulty === 3 ? difficulty : 1,
    sourceType: SOURCE_TYPES.includes(row.source_type as SourceType) ? (row.source_type as SourceType) : "expert",
    sourceRef: String(row.source_ref ?? ""),
    status: status(row.status),
    revision: Number(row.revision ?? 0),
    firstPublishedAt: str(row.first_published_at),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export interface SectionProgress {
  section: Section;
  published: number;
  attempted: number;
  mastered: number;
}

/** Bo'limlar bo'yicha o'zlashtirish (8 ta, tartib bilan) va nashr qilingan ma'ruzalar soni. */
export async function loadOverview(session: SupabaseClient): Promise<Loaded<{ progress: SectionProgress[]; lectures: Record<Section, number> }>> {
  const [progress, lectures] = await Promise.all([session.rpc("lg_progress"), session.from("lg_lectures").select("section").eq("status", "published")]);
  if (progress.error) return failed("progress", progress.error);
  if (lectures.error) return failed("lectures", lectures.error);
  const counts = Object.fromEntries(SECTIONS.map((section) => [section, 0])) as Record<Section, number>;
  for (const row of lectures.data ?? []) if (isSection(row.section)) counts[row.section] += 1;
  const rows = ((progress.data ?? []) as Record<string, unknown>[]).filter((row) => isSection(row.section));
  return {
    ok: true,
    value: {
      progress: rows.map((row) => ({ section: row.section as Section, published: Number(row.published ?? 0), attempted: Number(row.attempted ?? 0), mastered: Number(row.mastered ?? 0) })),
      lectures: counts,
    },
  };
}

/** Bo'lim: nashr qilingan ma'ruzalar va mashqlar (talaba ko'rinishi). */
export async function loadSection(session: SupabaseClient, section: Section): Promise<Loaded<{ lectures: Lecture[]; exercises: Exercise[] }>> {
  const [lectures, exercises] = await Promise.all([
    session.from("lg_lectures").select(LECTURE_COLUMNS).eq("section", section).eq("status", "published").order("position").order("created_at"),
    session.from("lg_exercises").select(PRACTICE_COLUMNS).eq("section", section).eq("status", "published").order("difficulty").order("created_at"),
  ]);
  if (lectures.error) return failed("section.lectures", lectures.error);
  if (exercises.error) return failed("section.exercises", exercises.error);
  return {
    ok: true,
    value: {
      lectures: ((lectures.data ?? []) as Record<string, unknown>[]).map(toLecture),
      exercises: ((exercises.data ?? []) as Record<string, unknown>[]).map(toExercise),
    },
  };
}

export async function loadLecture(session: SupabaseClient, id: string): Promise<Loaded<Lecture | null>> {
  const { data, error } = await session.from("lg_lectures").select(LECTURE_COLUMNS).eq("id", id).maybeSingle();
  if (error) return failed("lecture", error);
  return { ok: true, value: data ? toLecture(data as Record<string, unknown>) : null };
}

export async function loadExercise(session: SupabaseClient, id: string): Promise<Loaded<Exercise | null>> {
  const { data, error } = await session.from("lg_exercises").select(EXERCISE_COLUMNS).eq("id", id).maybeSingle();
  if (error) return failed("exercise", error);
  return { ok: true, value: data ? toExercise(data as Record<string, unknown>) : null };
}

/** Muharrir uchun to'g'ri javob (faqat Admin yoki biriktirilgan Expert — bazada tekshiriladi). */
export async function loadExerciseKey(session: SupabaseClient, id: string): Promise<Loaded<unknown>> {
  const { data, error } = await session.rpc("lg_exercise_key", { p_id: id });
  if (error) return failed("exercise.key", error);
  return { ok: true, value: data };
}

/** Boshqaruv: barcha holatdagi kontent (RLS: tahrirlovchiga qoralamalar ham). */
export async function loadManageList(session: SupabaseClient): Promise<Loaded<{ lectures: Lecture[]; exercises: Exercise[] }>> {
  const [lectures, exercises] = await Promise.all([
    session.from("lg_lectures").select(LECTURE_COLUMNS).order("section").order("position").order("created_at").limit(1000),
    session.from("lg_exercises").select(EXERCISE_COLUMNS).order("section").order("created_at").limit(2000),
  ]);
  if (lectures.error) return failed("manage.lectures", lectures.error);
  if (exercises.error) return failed("manage.exercises", exercises.error);
  return {
    ok: true,
    value: {
      lectures: ((lectures.data ?? []) as Record<string, unknown>[]).map(toLecture),
      exercises: ((exercises.data ?? []) as Record<string, unknown>[]).map(toExercise),
    },
  };
}

export interface Mistake {
  exerciseId: string;
  section: Section;
  prompt: string;
  answeredAt: string;
  wrongCount: number;
}

/** Xatolar daftari: oxirgi javobi noto'g'ri bo'lgan mashqlar (to'g'ri javob berilgach daftardan chiqadi). */
export async function loadMistakes(session: SupabaseClient): Promise<Loaded<Mistake[]>> {
  const { data, error } = await session.rpc("lg_mistakes");
  if (error) return failed("mistakes", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[])
      .filter((row) => isSection(row.section))
      .map((row) => ({
        exerciseId: String(row.exercise_id),
        section: row.section as Section,
        prompt: String(row.prompt ?? ""),
        answeredAt: String(row.answered_at ?? ""),
        wrongCount: Number(row.wrong_count ?? 0),
      })),
  };
}
