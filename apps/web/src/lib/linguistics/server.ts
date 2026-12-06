import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasLocale, type Locale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { loadMfaState, mfaSatisfied } from "@/lib/auth/mfa";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { resolveScript } from "./script-pref";
import { isScript, type Script } from "./scripts";
import {
  type Audience,
  CONTENT_STATUSES,
  type ContentStatus,
  type ExerciseKind,
  isFillOptions,
  isMatchOptions,
  isSection,
  isUuid,
  KINDS,
  type MatchOptions,
  type Section,
  SOURCE_TYPES,
  type SourceType,
  TEST_PURPOSES,
  type TestPurpose,
} from "./shared";
import { localizedText, type SectionOption, type SectionStatus } from "./sections";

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
  /** L moduliga biriktirilgan Expert: ekspert ko'rigi belgisini qo'yadi (bazada yana tekshiriladi). */
  isExpert: boolean;
  /** Tanlangan o'quv yozuvi: talaba ro'yxatlari va mashqlar faqat shu yozuvda (yozuvlar aralashmaydi). */
  script: Script;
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
  const isExpert = codes.includes("expert") && (assignments.data ?? []).length > 0;
  const canEdit = canManage || isExpert;
  if (need === "editor" && !canEdit) notFound();
  return { locale, session, userId: String(userId), canEdit, canManage, isExpert, script: await resolveScript(locale) };
}

type Loaded<T> = { ok: true; value: T } | { ok: false };

function failed(scope: string, error: { code?: string | null } | null): { ok: false } {
  console.error(`[pilla-web] linguistics.load.${scope} code=${error?.code ? String(error.code).slice(0, 40) : "empty"}`);
  return { ok: false };
}

const str = (value: unknown) => (typeof value === "string" ? value : null);
const status = (value: unknown): ContentStatus => (CONTENT_STATUSES.includes(value as ContentStatus) ? (value as ContentStatus) : "draft");

export type ContentOrigin = "original" | "manual" | "auto";
export const toOrigin = (value: unknown): ContentOrigin => (value === "manual" || value === "auto" ? value : "original");
export const toScript = (value: unknown): Script => (isScript(value) ? value : "latn");

export interface ExpertReview {
  by: string;
  at: string;
}
export const toExpertReview = (row: Record<string, unknown>): ExpertReview | null =>
  typeof row.expert_reviewed_by === "string" && typeof row.expert_reviewed_at === "string" ? { by: row.expert_reviewed_by, at: row.expert_reviewed_at } : null;

export interface Lecture {
  id: string;
  section: Section;
  title: string;
  body: string;
  position: number;
  objective: string;
  sourceType: SourceType;
  sourceRef: string;
  code: string | null;
  /** Ota mavzu (kichik mavzu bo'lsa). */
  parentId: string | null;
  status: ContentStatus;
  revision: number;
  firstPublishedAt: string | null;
  /** Ekspert ko'rigi belgisi (biriktirilgan Expert; tahrirdan keyin o'chadi). */
  expertReview: ExpertReview | null;
  updatedAt: string;
  /** Yozuv, lotin asl nusxaga havola (variant bo'lsa) va kelib chiqish (`auto` — avtomatik o'girilgan qoralama). */
  script: Script;
  variantOf: string | null;
  origin: ContentOrigin;
}

export interface Exercise {
  id: string;
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  /** Variantlar (moslashtirishda bo'sh — ustunlar `match` da; bo'sh joyda bo'sh — soni `blanks` da). */
  options: string[];
  match: MatchOptions | null;
  blanks: number;
  audience: Audience;
  lectureId: string | null;
  code: string | null;
  /** Mavzu (yoki bo'lim) ichidagi tartib — Admin belgilaydi (`lg_reorder`). */
  position: number;
  explanation: string;
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
  status: ContentStatus;
  revision: number;
  firstPublishedAt: string | null;
  /** Ekspert ko'rigi belgisi (biriktirilgan Expert; tahrirdan keyin o'chadi). */
  expertReview: ExpertReview | null;
  updatedAt: string;
  /** Yozuv, lotin asl nusxaga havola (variant bo'lsa) va kelib chiqish (`auto` — avtomatik o'girilgan qoralama). */
  script: Script;
  variantOf: string | null;
  origin: ContentOrigin;
}

const LECTURE_COLUMNS = "id, section, title, body, position, objective, source_type, source_ref, code, parent_id, status, revision, first_published_at, updated_at, expert_reviewed_by, expert_reviewed_at, script, variant_of, origin";
// Izoh (`explanation`) jadvaldan o'qilmaydi (bazada ustun huquqi yo'q): talabaga — javobdan keyin `lg_answer` va
// sinov natijasida, muharrirga — `lg_exercise_explanation` orqali.
const PRACTICE_COLUMNS = "id, section, kind, prompt, options, difficulty, source_type, source_ref, audience, lecture_id, code, position, status, revision, first_published_at, updated_at, expert_reviewed_by, expert_reviewed_at, script, variant_of, origin";
const EXERCISE_COLUMNS = PRACTICE_COLUMNS;

function toLecture(row: Record<string, unknown>): Lecture {
  return {
    id: String(row.id),
    section: String(row.section ?? ""),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    position: Number(row.position ?? 0),
    objective: String(row.objective ?? ""),
    sourceType: toSourceType(row.source_type),
    sourceRef: String(row.source_ref ?? ""),
    code: str(row.code),
    parentId: str(row.parent_id),
    status: status(row.status),
    revision: Number(row.revision ?? 0),
    firstPublishedAt: str(row.first_published_at),
    expertReview: toExpertReview(row),
    updatedAt: String(row.updated_at ?? ""),
    script: toScript(row.script),
    variantOf: str(row.variant_of),
    origin: toOrigin(row.origin),
  };
}

export const toDifficulty = (value: unknown): 1 | 2 | 3 => (Number(value) === 2 || Number(value) === 3 ? (Number(value) as 2 | 3) : 1);
export const toKind = (value: unknown): ExerciseKind => (KINDS.includes(value as ExerciseKind) ? (value as ExerciseKind) : "single");
export const toSourceType = (value: unknown): SourceType => (SOURCE_TYPES.includes(value as SourceType) ? (value as SourceType) : "expert");

function toExercise(row: Record<string, unknown>): Exercise {
  const difficulty = Number(row.difficulty);
  return {
    id: String(row.id),
    section: String(row.section ?? ""),
    kind: toKind(row.kind),
    prompt: String(row.prompt ?? ""),
    options: (Array.isArray(row.options) ? row.options : []).map(String),
    match: isMatchOptions(row.options) ? { left: row.options.left.map(String), right: row.options.right.map(String) } : null,
    blanks: isFillOptions(row.options) ? row.options.blanks : 0,
    audience: row.audience === "test" ? "test" : "practice",
    lectureId: str(row.lecture_id),
    code: str(row.code),
    position: Number(row.position ?? 0),
    explanation: String(row.explanation ?? ""),
    difficulty: difficulty === 2 || difficulty === 3 ? difficulty : 1,
    sourceType: SOURCE_TYPES.includes(row.source_type as SourceType) ? (row.source_type as SourceType) : "expert",
    sourceRef: String(row.source_ref ?? ""),
    status: status(row.status),
    revision: Number(row.revision ?? 0),
    firstPublishedAt: str(row.first_published_at),
    expertReview: toExpertReview(row),
    updatedAt: String(row.updated_at ?? ""),
    script: toScript(row.script),
    variantOf: str(row.variant_of),
    origin: toOrigin(row.origin),
  };
}

export interface SectionProgress {
  section: Section;
  published: number;
  attempted: number;
  mastered: number;
}

/** Mavzu (nashr qilingan ma'ruza) va joriy talabaning holati. */
export interface Topic {
  lectureId: string;
  section: Section;
  title: string;
  objective: string;
  done: boolean;
  exercises: number;
  attempted: number;
  mastered: number;
  tests: number;
  /** Ota mavzu (kichik mavzu bo'lsa); ro'yxatda kichik mavzu otasidan keyin keladi. */
  parentId: string | null;
}

/** Barcha nashr qilingan mavzular — bo'limlar va tartib raqami bo'yicha (o'quv ketma-ketligi). */
export async function loadTopics(session: SupabaseClient, script: Script): Promise<Loaded<Topic[]>> {
  const { data, error } = await session.rpc("lg_topics", { p_script: script });
  if (error) return failed("topics", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[])
      .map((row) => ({
        lectureId: String(row.lecture_id),
        section: String(row.section ?? ""),
        title: String(row.title ?? ""),
        objective: String(row.objective ?? ""),
        done: row.done === true,
        exercises: Number(row.exercises ?? 0),
        attempted: Number(row.attempted ?? 0),
        mastered: Number(row.mastered ?? 0),
        tests: Number(row.tests ?? 0),
        parentId: str(row.parent_id),
      })),
  };
}

/** Bo'limlar bo'yicha o'zlashtirish (tartib bilan) va mavzular (o'rganilganlari bilan). */
export async function loadOverview(session: SupabaseClient, script: Script): Promise<Loaded<{ progress: SectionProgress[]; topics: Topic[] }>> {
  const [progress, topics] = await Promise.all([session.rpc("lg_progress", { p_script: script }), loadTopics(session, script)]);
  if (progress.error) return failed("progress", progress.error);
  if (!topics.ok) return topics;
  const rows = ((progress.data ?? []) as Record<string, unknown>[]).filter((row) => isSection(row.section));
  return {
    ok: true,
    value: {
      progress: rows.map((row) => ({ section: row.section as Section, published: Number(row.published ?? 0), attempted: Number(row.attempted ?? 0), mastered: Number(row.mastered ?? 0) })),
      topics: topics.value,
    },
  };
}

/**
 * Bo'lim: mavzular (holati bilan), mavzuga bog'lanmagan mashqlar va bo'lim testlari (talaba ko'rinishi). Mavzuga bog'langan
 * mashqlar mavzu sahifasida.
 */
export async function loadSection(
  session: SupabaseClient,
  section: Section,
  script: Script,
): Promise<Loaded<{ topics: Topic[]; exercises: Exercise[]; tests: TestCard[] }>> {
  const [topics, exercises, tests] = await Promise.all([
    loadTopics(session, script),
    // «Faqat sinov» mashqlari bo'lim sahifasida yo'q (talabaga RLS ham bermaydi; tahrirlovchi uchun shu filtr).
    session
      .from("lg_exercises")
      .select(PRACTICE_COLUMNS)
      .eq("section", section)
      .eq("script", script)
      .eq("status", "published")
      .eq("audience", "practice")
      .is("lecture_id", null)
      .order("position")
      .order("created_at"),
    loadTestCards(session, script),
  ]);
  if (!topics.ok) return topics;
  if (exercises.error) return failed("section.exercises", exercises.error);
  if (!tests.ok) return tests;
  return {
    ok: true,
    value: {
      topics: topics.value.filter((topic) => topic.section === section),
      exercises: ((exercises.data ?? []) as Record<string, unknown>[]).map(toExercise),
      tests: tests.value.filter((test) => test.section === section && test.lectureId === null),
    },
  };
}

/** Mavzu sahifasi: ma'ruza, mavzu mashqlari, mavzu testlari va mavzular ketma-ketligi (oldingi/keyingi uchun). */
export async function loadTopicPage(
  session: SupabaseClient,
  id: string,
): Promise<Loaded<{ lecture: Lecture; exercises: Exercise[]; tests: TestCard[]; topics: Topic[]; counterparts: Counterpart[] } | null>> {
  const lecture = await loadLecture(session, id);
  if (!lecture.ok) return lecture;
  if (!lecture.value) return { ok: true, value: null };
  // Mavzu sahifasi — mavzuning o'z yozuvida (ketma-ketlik ham shu yozuvdagi mavzular bo'yicha).
  const script = lecture.value.script;
  const base = lecture.value.variantOf ?? (script === "latn" ? id : null);
  const [exercises, tests, topics, siblings] = await Promise.all([
    session.from("lg_exercises").select(PRACTICE_COLUMNS).eq("lecture_id", id).eq("status", "published").eq("audience", "practice").order("position").order("created_at"),
    loadTestCards(session, script),
    loadTopics(session, script),
    // Shu mavzuning boshqa yozuvlardagi nashr qilingan nusxalari (asl lotin va uning variantlari).
    base && isUuid(base)
      ? session.from("lg_lectures").select("id, script").eq("status", "published").or(`id.eq.${base},variant_of.eq.${base}`)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (siblings.error) return failed("topic.siblings", siblings.error);
  if (exercises.error) return failed("topic.exercises", exercises.error);
  if (!tests.ok) return tests;
  if (!topics.ok) return topics;
  return {
    ok: true,
    value: {
      lecture: lecture.value,
      exercises: ((exercises.data ?? []) as Record<string, unknown>[]).map(toExercise),
      tests: tests.value.filter((test) => test.lectureId === id),
      topics: topics.value,
      counterparts: ((siblings.data ?? []) as Record<string, unknown>[])
        .map((row) => ({ id: String(row.id), script: toScript(row.script) }))
        .filter((row) => row.id !== id),
    },
  };
}

/** Mavzuning boshqa yozuvdagi nashr qilingan nusxasi. */
export interface Counterpart {
  id: string;
  script: Script;
}

export interface LectureOption {
  id: string;
  section: Section;
  title: string;
  status: ContentStatus;
  parentId: string | null;
}

/** Muharrirlar uchun mavzular ro'yxati (mashq va sinovni mavzuga bog'lash). */
/**
 * Mavzu tanlash ro'yxati — berilgan yozuvdagi mavzular (mashq/sinov boshqa yozuvdagi mavzuga biriktirilmaydi).
 * Yozuvsiz — barcha yozuvlar (faqat nom ko'rsatish uchun: tahrir tarixidagi mavzu nomi).
 */
export async function loadLectureOptions(session: SupabaseClient, script?: Script): Promise<Loaded<LectureOption[]>> {
  const base = session.from("lg_lectures").select("id, section, title, status, parent_id");
  const { data, error } = await (script ? base.eq("script", script) : base)
    .order("section")
    .order("position")
    .order("created_at")
    .limit(1000);
  if (error) return failed("lecture.options", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      section: String(row.section ?? ""),
      title: String(row.title ?? ""),
      status: status(row.status),
      parentId: str(row.parent_id),
    })),
  };
}

export async function loadLecture(session: SupabaseClient, id: string): Promise<Loaded<Lecture | null>> {
  const { data, error } = await session.from("lg_lectures").select(LECTURE_COLUMNS).eq("id", id).maybeSingle();
  if (error) return failed("lecture", error);
  return { ok: true, value: data ? toLecture(data as Record<string, unknown>) : null };
}

/** Muharrir uchun mashq (izohi bilan — faqat Admin yoki biriktirilgan Expert, bazada tekshiriladi). */
export async function loadExercise(session: SupabaseClient, id: string): Promise<Loaded<Exercise | null>> {
  const { data, error } = await session.from("lg_exercises").select(EXERCISE_COLUMNS).eq("id", id).maybeSingle();
  if (error) return failed("exercise", error);
  if (!data) return { ok: true, value: null };
  const explanation = await session.rpc("lg_exercise_explanation", { p_id: id });
  if (explanation.error) return failed("exercise.explanation", explanation.error);
  return { ok: true, value: { ...toExercise(data as Record<string, unknown>), explanation: String(explanation.data ?? "") } };
}

/** Muharrir uchun to'g'ri javob (faqat Admin yoki biriktirilgan Expert — bazada tekshiriladi). */
export async function loadExerciseKey(session: SupabaseClient, id: string): Promise<Loaded<unknown>> {
  const { data, error } = await session.rpc("lg_exercise_key", { p_id: id });
  if (error) return failed("exercise.key", error);
  return { ok: true, value: data };
}

/** Boshqaruv: barcha holatdagi kontent va sinovlar (RLS: tahrirlovchiga qoralamalar ham). */
export async function loadManageList(
  session: SupabaseClient,
  script: Script,
): Promise<Loaded<{ lectures: Lecture[]; exercises: Exercise[]; tests: TestSummary[] }>> {
  const [lectures, exercises, tests] = await Promise.all([
    session.from("lg_lectures").select(LECTURE_COLUMNS).eq("script", script).order("section").order("position").order("created_at").limit(1000),
    session.from("lg_exercises").select(EXERCISE_COLUMNS).eq("script", script).order("section").order("position").order("created_at").limit(2000),
    session.from("lg_tests").select(TEST_COLUMNS).eq("script", script).order("created_at", { ascending: false }).limit(500),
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
  /** Ekspert ko'rigi belgisi (biriktirilgan Expert; tahrirdan keyin o'chadi). */
  expertReview: ExpertReview | null;
  section: Section | null;
  lectureId: string | null;
  code: string | null;
  script: Script;
  variantOf: string | null;
  origin: ContentOrigin;
}

const TEST_COLUMNS = "id, title, description, purpose, time_limit_minutes, status, revision, first_published_at, section, lecture_id, code, expert_reviewed_by, expert_reviewed_at, script, variant_of, origin";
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
    expertReview: toExpertReview(row),
    section: isSection(row.section) ? row.section : null,
    lectureId: str(row.lecture_id),
    code: str(row.code),
    script: toScript(row.script),
    variantOf: str(row.variant_of),
    origin: toOrigin(row.origin),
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
  /** Doira: mavzu testi — `lectureId`, bo'lim testi — faqat `section`, umumiy — ikkalasi ham yo'q. */
  section: Section | null;
  lectureId: string | null;
  lectureTitle: string | null;
}

export interface AttemptSummary {
  id: string;
  testTitle: string;
  purpose: TestPurpose;
  submittedAt: string;
  /** `null` — natija yashirin (savollari hali topshirilmagan kirish/chiqish sinovida ham bor). */
  score: number | null;
  total: number | null;
}

/**
 * Talaba uchun sinovlar: nashr qilinganlari (o'z holati bilan) va yakunlangan urinishlari. Avval ro'yxat funksiyasi
 * chaqiriladi — u vaqti tugagan urinishlarni yakunlaydi, shundan keyin natijalar o'qiladi.
 */
async function loadTestCards(session: SupabaseClient, script: Script): Promise<Loaded<TestCard[]>> {
  const overview = await session.rpc("lg_tests_overview", { p_script: script });
  if (overview.error) return failed("tests.overview", overview.error);
  return {
    ok: true,
    value: ((overview.data ?? []) as Record<string, unknown>[]).map((row) => ({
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
      section: isSection(row.section) ? row.section : null,
      lectureId: str(row.lecture_id),
      lectureTitle: str(row.lecture_title),
    })),
  };
}

export async function loadTestsHome(session: SupabaseClient, script: Script): Promise<Loaded<{ tests: TestCard[]; attempts: AttemptSummary[] }>> {
  const overview = await loadTestCards(session, script);
  if (!overview.ok) return overview;
  // Ball jadvaldan o'qilmaydi (bazada ustun huquqi yo'q): funksiya yashirin natijani niqoblaydi.
  const attempts = await session.rpc("lg_my_attempts", { p_script: script });
  if (attempts.error) return failed("tests.attempts", attempts.error);
  return {
    ok: true,
    value: {
      tests: overview.value,
      attempts: ((attempts.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        testTitle: String(row.title ?? ""),
        purpose: toPurpose(row.purpose),
        submittedAt: String(row.submitted_at ?? ""),
        score: typeof row.score === "number" ? row.score : null,
        total: typeof row.total === "number" ? row.total : null,
      })),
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
  blanks: number;
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
  answer: unknown;
  /** Faqat yakunlangach. */
  correct?: boolean;
  correctAnswer?: unknown;
  explanation?: string;
  /** Yakunlangach ham yashirin (to'g'ri/noto'g'ri, kalit va izoh): natija yashirin. */
  hidden?: boolean;
}

export interface AttemptView {
  id: string;
  testId: string;
  title: string;
  description: string;
  purpose: TestPurpose;
  section: Section | null;
  lectureId: string | null;
  timeLimit: number | null;
  status: "in_progress" | "submitted";
  startedAt: string;
  deadline: string | null;
  submittedAt: string | null;
  score: number | null;
  total: number | null;
  /**
   * Natija yashirin: sinov savollari talaba hali topshirmagan kirish/chiqish sinovida ham bor — ball va to'g'ri javoblar
   * o'sha sinov topshirilgach ko'rinadi.
   */
  resultHidden: boolean;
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
      section: isSection(row.section) ? row.section : null,
      lectureId: str(row.lecture_id),
      timeLimit: toLimit(row.time_limit_minutes),
      status: done ? "submitted" : "in_progress",
      startedAt: String(row.started_at ?? ""),
      deadline: str(row.deadline),
      submittedAt: str(row.submitted_at),
      score: typeof row.score === "number" ? row.score : null,
      total: typeof row.total === "number" ? row.total : null,
      resultHidden: done && row.result_hidden === true,
      now: String(row.now ?? ""),
      items: (Array.isArray(row.items) ? (row.items as Record<string, unknown>[]) : []).map((item) => ({
        exerciseId: String(item.exercise_id),
        position: Number(item.position ?? 0),
        section: String(item.section ?? ""),
        kind: toKind(item.kind),
        prompt: String(item.prompt ?? ""),
        options: (Array.isArray(item.options) ? item.options : []).map(String),
        match: isMatchOptions(item.options) ? { left: item.options.left.map(String), right: item.options.right.map(String) } : null,
        blanks: isFillOptions(item.options) ? item.options.blanks : 0,
        difficulty: toDifficulty(item.difficulty),
        sourceType: toSourceType(item.source_type),
        sourceRef: String(item.source_ref ?? ""),
        answer: item.answer ?? null,
        ...(done
          ? item.hidden === true
            ? { hidden: true }
            : { correct: item.correct === true, correctAnswer: item.correct_answer ?? null, explanation: String(item.explanation ?? "") }
          : {}),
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
  requestedScript: Script,
): Promise<Loaded<{ test: TestSummary | null; items: string[]; exercises: PickableExercise[]; lectures: LectureOption[] }>> {
  const test = id ? await session.from("lg_tests").select(TEST_COLUMNS).eq("id", id).maybeSingle() : { data: null, error: null };
  if (test.error) return failed("tests.editor", test.error);
  // Sinov savollari va mavzusi — faqat sinov yozuvida (bazada ham tekshiriladi).
  const script = test.data ? toScript((test.data as Record<string, unknown>).script) : requestedScript;
  const [items, exercises, lectures] = await Promise.all([
    id ? session.from("lg_test_items").select("exercise_id, position").eq("test_id", id).order("position") : Promise.resolve({ data: [], error: null }),
    session
      .from("lg_exercises")
      .select("id, section, kind, prompt, difficulty, audience")
      .eq("status", "published")
      .eq("script", script)
      .order("section")
      .order("difficulty")
      .order("created_at")
      .limit(2000),
    loadLectureOptions(session, script),
  ]);
  if (!lectures.ok) return lectures;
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
          section: String(row.section ?? ""),
          kind: toKind(row.kind),
          prompt: String(row.prompt ?? ""),
          difficulty: toDifficulty(row.difficulty),
          audience: (row.audience === "test" ? "test" : "practice") as Audience,
        })),
      lectures: lectures.value,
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
        section: String(item.section ?? ""),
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
  kind: ExerciseKind | null;
  lectureId: string | null;
  answeredAt: string;
  wrongCount: number;
}

/** Xatolar daftari: oxirgi javobi noto'g'ri bo'lgan mashqlar (to'g'ri javob berilgach daftardan chiqadi). */
export async function loadMistakes(session: SupabaseClient, script: Script): Promise<Loaded<Mistake[]>> {
  const { data, error } = await session.rpc("lg_mistakes", { p_script: script });
  if (error) return failed("mistakes", error);
  const rows = ((data ?? []) as Record<string, unknown>[]).filter((row) => isSection(row.section));
  // Mashq qayerda qayta ishlanadi: mavzuga bog'langan bo'lsa — mavzu sahifasida, aks holda bo'lim sahifasida.
  const ids = rows.map((row) => String(row.exercise_id)).filter(isUuid);
  const places = ids.length > 0 ? await session.from("lg_exercises").select("id, kind, lecture_id").in("id", ids) : { data: [], error: null };
  if (places.error) return failed("mistakes.places", places.error);
  const place = new Map(((places.data ?? []) as Record<string, unknown>[]).map((row) => [String(row.id), row]));
  return {
    ok: true,
    value: rows.map((row) => {
      const found = place.get(String(row.exercise_id));
      return {
        exerciseId: String(row.exercise_id),
        section: row.section as Section,
        prompt: String(row.prompt ?? ""),
        kind: (KINDS as readonly string[]).includes(String(found?.kind)) ? (found?.kind as ExerciseKind) : null,
        lectureId: str(found?.lecture_id),
        answeredAt: String(row.answered_at ?? ""),
        wrongCount: Number(row.wrong_count ?? 0),
      };
    }),
  };
}

export interface AdminOverview {
  sections: { section: Section; lecturesPublished: number; lecturesDraft: number; exercisesPublished: number; exercisesDraft: number; testsPublished: number; answers: number; correct: number; learners: number }[];
  totals: { learners: number; active7d: number; testsSubmitted: number; averageTestPercent: number | null };
  students: { id: string; username: string; isTestAccount: boolean; answered: number; mastered: number; accuracy: number | null; topicsDone: number; testsSubmitted: number; testPercent: number | null; lastActive: string | null }[];
}

const num = (value: unknown) => Number(value ?? 0);
const maybeNum = (value: unknown) => (value === null || value === undefined ? null : Number(value));

/** Admin monitoringi: bo'limlar kesimida kontent va natijalar, talabalar o'zlashtirishi (faqat Admin — bazada tekshiriladi). */
export async function loadAdminOverview(session: SupabaseClient): Promise<Loaded<AdminOverview>> {
  const { data, error } = await session.rpc("lg_admin_overview");
  if (error) return failed("admin.overview", error);
  const row = (data ?? {}) as Record<string, unknown>;
  const totals = (row.totals ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    value: {
      sections: (Array.isArray(row.sections) ? (row.sections as Record<string, unknown>[]) : [])
        .filter((item) => isSection(item.section))
        .map((item) => ({
          section: item.section as Section,
          lecturesPublished: num(item.lectures_published),
          lecturesDraft: num(item.lectures_draft),
          exercisesPublished: num(item.exercises_published),
          exercisesDraft: num(item.exercises_draft),
          testsPublished: num(item.tests_published),
          answers: num(item.answers),
          correct: num(item.correct),
          learners: num(item.learners),
        })),
      totals: { learners: num(totals.learners), active7d: num(totals.active_7d), testsSubmitted: num(totals.tests_submitted), averageTestPercent: maybeNum(totals.average_test_percent) },
      students: (Array.isArray(row.students) ? (row.students as Record<string, unknown>[]) : []).map((item) => ({
        id: String(item.id),
        username: String(item.username ?? ""),
        isTestAccount: item.is_test_account === true,
        answered: num(item.answered),
        mastered: num(item.mastered),
        accuracy: maybeNum(item.accuracy),
        topicsDone: num(item.topics_done),
        testsSubmitted: num(item.tests_submitted),
        testPercent: maybeNum(item.test_percent),
        lastActive: str(item.last_active),
      })),
    },
  };
}

export type RevisionKind = "lecture" | "exercise" | "essay_task" | "test";

/** Kontentning oldingi versiyasi (`lg_revision_history`): to'liq mazmun, keyingi versiyada o'zgargan maydonlar, kim va qachon. */
export interface RevisionEntry {
  revision: number;
  content: Record<string, unknown>;
  changed: string[];
  editedAt: string;
  editedBy: string | null;
  expertReviewedAt: string | null;
  expertName: string | null;
  replacedAt: string;
  replacedBy: string | null;
}

/** Tarix — faqat Admin va biriktirilgan Expert (baza tekshiradi). */
export async function loadRevisionHistory(session: SupabaseClient, kind: RevisionKind, id: string): Promise<Loaded<RevisionEntry[]>> {
  const { data, error } = await session.rpc("lg_revision_history", { p_kind: kind, p_id: id });
  if (error) return failed("revisions", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      revision: Number(row.revision),
      content: row.content && typeof row.content === "object" ? (row.content as Record<string, unknown>) : {},
      changed: Array.isArray(row.changed) ? row.changed.filter((key): key is string => typeof key === "string") : [],
      editedAt: String(row.edited_at),
      editedBy: str(row.edited_by_name),
      expertReviewedAt: str(row.expert_reviewed_at),
      expertName: str(row.expert_name),
      replacedAt: String(row.replaced_at),
      replacedBy: str(row.replaced_by_name),
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Yozuv variantlari: qamrov (muharrir).
// ---------------------------------------------------------------------------------------------
export type CoverageKind = "lecture" | "exercise" | "test" | "essay_task";
export interface CoverageVariant {
  id: string;
  status: ContentStatus;
  origin: ContentOrigin;
}
export interface CoverageRow {
  kind: CoverageKind;
  baseId: string;
  section: Section;
  code: string | null;
  title: string;
  baseStatus: ContentStatus;
  cyrl: CoverageVariant | null;
  latn2027: CoverageVariant | null;
}

const COVERAGE_KINDS: readonly CoverageKind[] = ["lecture", "exercise", "test", "essay_task"];

/** Har bir lotin asl nusxa (arxivdagidan tashqari) uchun kirill va yangi lotin variantlari holati. */
export async function loadScriptCoverage(session: SupabaseClient): Promise<Loaded<CoverageRow[]>> {
  const { data, error } = await session.rpc("lg_script_coverage");
  if (error) return failed("coverage", error);
  const variant = (id: unknown, state: unknown, origin: unknown): CoverageVariant | null =>
    typeof id === "string" ? { id, status: status(state), origin: toOrigin(origin) } : null;
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[])
      .filter((row) => COVERAGE_KINDS.includes(row.kind as CoverageKind) && isSection(row.section))
      .map((row) => ({
        kind: row.kind as CoverageKind,
        baseId: String(row.base_id),
        section: row.section as Section,
        code: str(row.code),
        title: String(row.title ?? ""),
        baseStatus: status(row.base_status),
        cyrl: variant(row.cyrl_id, row.cyrl_status, row.cyrl_origin),
        latn2027: variant(row.latn2027_id, row.latn2027_status, row.latn2027_origin),
      })),
  };
}

// ---------------------------------------------------------------------------------------------
// Bo'limlar katalogi (D-76).
// ---------------------------------------------------------------------------------------------
export interface SectionInfo extends SectionOption {
  position: number;
  description: string;
}

/**
 * Bo'limlar katalogi — tartib bo'yicha, joriy tildagi nom va tavsif bilan (o'zbekchaga qaytadi). RLS: talabaga faqat
 * faol bo'limlar, muharrirga arxivdagilari ham. So'rov ichida bir marta o'qiladi (React `cache`: bir seans va til uchun).
 */
export const loadSectionCatalog = cache(async (session: SupabaseClient, locale: string): Promise<Loaded<SectionInfo[]>> => {
  const { data, error } = await session.from("lg_sections").select("code, position, title, description, status").order("position").order("code");
  if (error) return failed("sections", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[])
      .filter((row) => isSection(row.code))
      .map((row) => ({
        code: String(row.code),
        position: Number(row.position ?? 0),
        title: localizedText(row.title, locale) || String(row.code),
        description: localizedText(row.description, locale),
        status: (row.status === "archived" ? "archived" : "active") as SectionStatus,
      })),
  };
});

/** Brauzer komponentlariga beriladigan qisqa shakl. */
export const sectionOptions = (sections: readonly SectionInfo[]): SectionOption[] => sections.map(({ code, title, status }) => ({ code, title, status }));

export interface ManagedSection {
  code: string;
  position: number;
  title: Record<string, unknown>;
  description: Record<string, unknown>;
  status: SectionStatus;
  lectures: number;
  exercises: number;
  tests: number;
  essayTasks: number;
  /** Chop etilgan kontent soni: bor bo'lsa, bo'lim arxivlanmaydi (bazada ham tekshiriladi). */
  published: number;
}

/** Admin ro'yxati: barcha bo'limlar (arxiv bilan), kontent soni va chop etilganlari (faqat Admin — bazada tekshiriladi). */
export async function loadSectionsManage(session: SupabaseClient): Promise<Loaded<ManagedSection[]>> {
  const [list, ...published] = await Promise.all([
    session.rpc("lg_sections_manage"),
    ...(["lg_lectures", "lg_exercises", "lg_tests", "lg_essay_tasks"] as const).map((table) => session.from(table).select("section").eq("status", "published").limit(10000)),
  ]);
  if (list.error) return failed("sections.manage", list.error);
  const counts = new Map<string, number>();
  for (const result of published) {
    if (result.error) return failed("sections.published", result.error);
    for (const row of (result.data ?? []) as Record<string, unknown>[]) {
      const code = String(row.section ?? "");
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  const object = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});
  return {
    ok: true,
    value: ((list.data ?? []) as Record<string, unknown>[]).map((row) => ({
      code: String(row.code),
      position: Number(row.sort_order ?? 0),
      title: object(row.title),
      description: object(row.description),
      status: row.status === "archived" ? "archived" : "active",
      lectures: Number(row.lectures ?? 0),
      exercises: Number(row.exercises ?? 0),
      tests: Number(row.tests ?? 0),
      essayTasks: Number(row.essay_tasks ?? 0),
      published: counts.get(String(row.code)) ?? 0,
    })),
  };
}
