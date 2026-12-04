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
import {
  type Audience,
  CONTENT_STATUSES,
  type ContentStatus,
  type ExerciseKind,
  isMatchOptions,
  isSection,
  KINDS,
  type MatchOptions,
  type Section,
  SECTIONS,
  SOURCE_TYPES,
  type SourceType,
  TEST_PURPOSES,
  type TestPurpose,
} from "./shared";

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
  /** Variantlar (moslashtirishda bo'sh — ustunlar `match` da). */
  options: string[];
  match: MatchOptions | null;
  audience: Audience;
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
const EXERCISE_COLUMNS = "id, section, kind, prompt, options, explanation, difficulty, source_type, source_ref, audience, status, revision, first_published_at, updated_at";
// Talaba sahifasi: izoh so'ralmaydi — u faqat javobdan keyin `lg_answer` natijasida ko'rsatiladi.
const PRACTICE_COLUMNS = "id, section, kind, prompt, options, difficulty, source_type, source_ref, audience, status, revision, first_published_at, updated_at";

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

export const toDifficulty = (value: unknown): 1 | 2 | 3 => (Number(value) === 2 || Number(value) === 3 ? (Number(value) as 2 | 3) : 1);
export const toKind = (value: unknown): ExerciseKind => (KINDS.includes(value as ExerciseKind) ? (value as ExerciseKind) : "single");
export const toSourceType = (value: unknown): SourceType => (SOURCE_TYPES.includes(value as SourceType) ? (value as SourceType) : "expert");

function toExercise(row: Record<string, unknown>): Exercise {
  const difficulty = Number(row.difficulty);
  return {
    id: String(row.id),
    section: isSection(row.section) ? row.section : "phonetics",
    kind: toKind(row.kind),
    prompt: String(row.prompt ?? ""),
    options: (Array.isArray(row.options) ? row.options : []).map(String),
    match: isMatchOptions(row.options) ? { left: row.options.left.map(String), right: row.options.right.map(String) } : null,
    audience: row.audience === "test" ? "test" : "practice",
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
    // «Faqat sinov» mashqlari bo'lim sahifasida yo'q (talabaga RLS ham bermaydi; tahrirlovchi uchun shu filtr).
    session.from("lg_exercises").select(PRACTICE_COLUMNS).eq("section", section).eq("status", "published").eq("audience", "practice").order("difficulty").order("created_at"),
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

/** Boshqaruv: barcha holatdagi kontent va sinovlar (RLS: tahrirlovchiga qoralamalar ham). */
export async function loadManageList(session: SupabaseClient): Promise<Loaded<{ lectures: Lecture[]; exercises: Exercise[]; tests: TestSummary[] }>> {
  const [lectures, exercises, tests] = await Promise.all([
    session.from("lg_lectures").select(LECTURE_COLUMNS).order("section").order("position").order("created_at").limit(1000),
    session.from("lg_exercises").select(EXERCISE_COLUMNS).order("section").order("created_at").limit(2000),
    session.from("lg_tests").select(TEST_COLUMNS).order("created_at", { ascending: false }).limit(500),
  ]);
  if (lectures.error) return failed("manage.lectures", lectures.error);
  if (exercises.error) return failed("manage.exercises", exercises.error);
  if (tests.error) return failed("manage.tests", tests.error);
  return {
    ok: true,
    value: {
      lectures: ((lectures.data ?? []) as Record<string, unknown>[]).map(toLecture),
      exercises: ((exercises.data ?? []) as Record<string, unknown>[]).map(toExercise),
      tests: ((tests.data ?? []) as Record<string, unknown>[]).map(toTest),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Sinovlar (L-2).
// ---------------------------------------------------------------------------------------------
export interface TestSummary {
  id: string;
  title: string;
  description: string;
  purpose: TestPurpose;
  timeLimit: number | null;
  status: ContentStatus;
  revision: number;
  firstPublishedAt: string | null;
}

const TEST_COLUMNS = "id, title, description, purpose, time_limit_minutes, status, revision, first_published_at";
const toPurpose = (value: unknown): TestPurpose => (TEST_PURPOSES.includes(value as TestPurpose) ? (value as TestPurpose) : "practice");
const toLimit = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

function toTest(row: Record<string, unknown>): TestSummary {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    purpose: toPurpose(row.purpose),
    timeLimit: toLimit(row.time_limit_minutes),
    status: status(row.status),
    revision: Number(row.revision ?? 0),
    firstPublishedAt: str(row.first_published_at),
  };
}

export interface TestCard {
  id: string;
  title: string;
  description: string;
  purpose: TestPurpose;
  timeLimit: number | null;
  items: number;
  activeAttempt: string | null;
  submitted: number;
  lastScore: number | null;
  lastTotal: number | null;
  canStart: boolean;
}

export interface AttemptSummary {
  id: string;
  testTitle: string;
  purpose: TestPurpose;
  submittedAt: string;
  score: number;
  total: number;
}

/**
 * Talaba uchun sinovlar: nashr qilinganlari (o'z holati bilan) va yakunlangan urinishlari. Avval ro'yxat funksiyasi
 * chaqiriladi — u vaqti tugagan urinishlarni yakunlaydi, shundan keyin natijalar o'qiladi.
 */
export async function loadTestsHome(session: SupabaseClient): Promise<Loaded<{ tests: TestCard[]; attempts: AttemptSummary[] }>> {
  const overview = await session.rpc("lg_tests_overview");
  if (overview.error) return failed("tests.overview", overview.error);
  const attempts = await session
    .from("lg_test_attempts")
    .select("id, submitted_at, score, total, lg_tests(title, purpose)")
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false })
    .limit(50);
  if (attempts.error) return failed("tests.attempts", attempts.error);
  return {
    ok: true,
    value: {
      tests: ((overview.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        title: String(row.title ?? ""),
        description: String(row.description ?? ""),
        purpose: toPurpose(row.purpose),
        timeLimit: toLimit(row.time_limit_minutes),
        items: Number(row.items ?? 0),
        activeAttempt: str(row.active_attempt),
        submitted: Number(row.submitted ?? 0),
        lastScore: typeof row.last_score === "number" ? row.last_score : null,
        lastTotal: typeof row.last_total === "number" ? row.last_total : null,
        canStart: row.can_start === true,
      })),
      attempts: ((attempts.data ?? []) as Record<string, unknown>[]).map((row) => {
        const test = (Array.isArray(row.lg_tests) ? row.lg_tests[0] : row.lg_tests) as Record<string, unknown> | null;
        return {
          id: String(row.id),
          testTitle: String(test?.title ?? ""),
          purpose: toPurpose(test?.purpose),
          submittedAt: String(row.submitted_at ?? ""),
          score: Number(row.score ?? 0),
          total: Number(row.total ?? 0),
        };
      }),
    },
  };
}

export interface AttemptItem {
  exerciseId: string;
  position: number;
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  options: string[];
  match: MatchOptions | null;
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
  answer: unknown;
  /** Faqat yakunlangach. */
  correct?: boolean;
  correctAnswer?: unknown;
  explanation?: string;
}

export interface AttemptView {
  id: string;
  testId: string;
  title: string;
  description: string;
  purpose: TestPurpose;
  timeLimit: number | null;
  status: "in_progress" | "submitted";
  startedAt: string;
  deadline: string | null;
  submittedAt: string | null;
  score: number | null;
  total: number | null;
  /** Server vaqti — brauzer soatidagi farqni hisobga olish uchun. */
  now: string;
  items: AttemptItem[];
}

/** Urinish (faqat egasi; boshqasiniki — topilmadi). Vaqti tugagan bo'lsa, baza uni shu yerda yakunlaydi. */
export async function loadAttempt(session: SupabaseClient, id: string): Promise<Loaded<AttemptView | null>> {
  const { data, error } = await session.rpc("lg_test_attempt", { p_attempt: id });
  if (error) {
    if (error.code === "PL001") return { ok: true, value: null };
    return failed("tests.attempt", error);
  }
  const row = (data ?? {}) as Record<string, unknown>;
  const done = row.status === "submitted";
  return {
    ok: true,
    value: {
      id: String(row.id),
      testId: String(row.test_id),
      title: String(row.title ?? ""),
      description: String(row.description ?? ""),
      purpose: toPurpose(row.purpose),
      timeLimit: toLimit(row.time_limit_minutes),
      status: done ? "submitted" : "in_progress",
      startedAt: String(row.started_at ?? ""),
      deadline: str(row.deadline),
      submittedAt: str(row.submitted_at),
      score: typeof row.score === "number" ? row.score : null,
      total: typeof row.total === "number" ? row.total : null,
      now: String(row.now ?? ""),
      items: (Array.isArray(row.items) ? (row.items as Record<string, unknown>[]) : []).map((item) => ({
        exerciseId: String(item.exercise_id),
        position: Number(item.position ?? 0),
        section: isSection(item.section) ? item.section : "phonetics",
        kind: toKind(item.kind),
        prompt: String(item.prompt ?? ""),
        options: (Array.isArray(item.options) ? item.options : []).map(String),
        match: isMatchOptions(item.options) ? { left: item.options.left.map(String), right: item.options.right.map(String) } : null,
        difficulty: toDifficulty(item.difficulty),
        sourceType: toSourceType(item.source_type),
        sourceRef: String(item.source_ref ?? ""),
        answer: item.answer ?? null,
        ...(done ? { correct: item.correct === true, correctAnswer: item.correct_answer ?? null, explanation: String(item.explanation ?? "") } : {}),
      })),
    },
  };
}

export interface PickableExercise {
  id: string;
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  difficulty: 1 | 2 | 3;
  audience: Audience;
}

/** Sinov muharriri: sinov, uning savollari (tartib bilan) va tanlash uchun nashr qilingan mashqlar. */
export async function loadTestEditor(
  session: SupabaseClient,
  id: string | null,
): Promise<Loaded<{ test: TestSummary | null; items: string[]; exercises: PickableExercise[] }>> {
  const [test, items, exercises] = await Promise.all([
    id ? session.from("lg_tests").select(TEST_COLUMNS).eq("id", id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    id ? session.from("lg_test_items").select("exercise_id, position").eq("test_id", id).order("position") : Promise.resolve({ data: [], error: null }),
    session.from("lg_exercises").select("id, section, kind, prompt, difficulty, audience").eq("status", "published").order("section").order("difficulty").order("created_at").limit(2000),
  ]);
  if (test.error) return failed("tests.editor", test.error);
  if (items.error) return failed("tests.items", items.error);
  if (exercises.error) return failed("tests.exercises", exercises.error);
  return {
    ok: true,
    value: {
      test: test.data ? toTest(test.data as Record<string, unknown>) : null,
      items: ((items.data ?? []) as Record<string, unknown>[]).map((row) => String(row.exercise_id)),
      exercises: ((exercises.data ?? []) as Record<string, unknown>[])
        .map((row) => ({
          id: String(row.id),
          section: isSection(row.section) ? row.section : ("phonetics" as Section),
          kind: toKind(row.kind),
          prompt: String(row.prompt ?? ""),
          difficulty: toDifficulty(row.difficulty),
          audience: (row.audience === "test" ? "test" : "practice") as Audience,
        }))
        .sort((a, b) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section)),
    },
  };
}

export interface TestStats {
  submitted: number;
  inProgress: number;
  students: number;
  averagePercent: number | null;
  items: { exerciseId: string; position: number; section: Section; prompt: string; answered: number; correct: number }[];
}

/** Sinov statistikasi (faqat Admin — bazada tekshiriladi). */
export async function loadTestStats(session: SupabaseClient, id: string): Promise<Loaded<TestStats>> {
  const { data, error } = await session.rpc("lg_test_stats", { p_test: id });
  if (error) return failed("tests.stats", error);
  const row = (data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    value: {
      submitted: Number(row.submitted ?? 0),
      inProgress: Number(row.in_progress ?? 0),
      students: Number(row.students ?? 0),
      averagePercent: row.average_percent === null || row.average_percent === undefined ? null : Number(row.average_percent),
      items: (Array.isArray(row.items) ? (row.items as Record<string, unknown>[]) : []).map((item) => ({
        exerciseId: String(item.exercise_id),
        position: Number(item.position ?? 0),
        section: isSection(item.section) ? item.section : "phonetics",
        prompt: String(item.prompt ?? ""),
        answered: Number(item.answered ?? 0),
        correct: Number(item.correct ?? 0),
      })),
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
