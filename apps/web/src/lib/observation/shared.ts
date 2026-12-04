/**
 * P moduli — Pedagogik kuzatuv: brauzer va server uchun umumiy qoidalar (docs/modules/pedagogical-observation/).
 * Bazadagi qoidalar bilan bir xil (supabase/migrations/20261202100000_pedagogical_observation.sql): u yerda ham
 * tekshiriladi — bu fayl foydalanuvchiga xatoni oldindan ko'rsatish va ma'lumotni tozalash uchun.
 */
import { latinToCyrillic, type Locale } from "@pilla/shared";
import { z } from "zod";

// CSP `eval` ga ruxsat bermaydi: Zod JIT rejimida `new Function` ishlay oladimi-yo'qligini sinaydi va brauzer CSP
// buzilishi haqida xabar beradi. JIT'siz rejim natijani o'zgartirmaydi, faqat bu sinovni o'chiradi (D-68, CSP).
z.config({ jitless: true });

export const MODULE_CODE = "pedagogical_observation";

/** Matn 4 tilda: uz (lotin) majburiy; o'zbek kirill bo'lmasa lotindan transliteratsiya qilinadi. */
export type LocalizedText = { uz: string; ru?: string; en?: string; "uz-Cyrl"?: string };

export function pickText(text: Partial<LocalizedText> | null | undefined, locale: Locale | string): string {
  if (!text) return "";
  const own = (text as Record<string, string | undefined>)[locale];
  if (own) return own;
  if (!text.uz) return "";
  return locale === "uz-Cyrl" ? latinToCyrillic(text.uz) : text.uz;
}

export const LESSON_TYPES = ["new_knowledge", "reinforcement", "repetition", "assessment", "combined", "non_traditional"] as const;
export type LessonType = (typeof LESSON_TYPES)[number];
export const GRADES = [1, 2, 3, 4] as const;

/** Ko'rsatkich bahosi: kuzatildi, qisman, kuzatilmadi, baholab bo'lmaydi (darsda bunday holat bo'lmagan). */
export const RATINGS = ["observed", "partial", "not_observed", "not_applicable"] as const;
export type Rating = (typeof RATINGS)[number];

const CODE = /^[a-z][a-z0-9_]{2,40}$/;
const text = (max: number) => z.string().max(max);
export const localizedTextSchema = z.object({ uz: text(3000).min(1), ru: text(3000).optional(), en: text(3000).optional(), "uz-Cyrl": text(3000).optional() });

export const mapSectionSchema = z.object({
  code: z.string().regex(CODE),
  group: z.enum(["observation", "synthesis"]),
  title: localizedTextSchema,
  guidance: localizedTextSchema.partial({ uz: true }).optional(),
  indicators: z.array(z.object({ code: z.string().regex(CODE), text: localizedTextSchema })).max(12),
  analysis: z.object({ prompt: localizedTextSchema, required: z.boolean(), minChars: z.number().int().min(0).max(2000) }),
  evidence: z.object({ required: z.boolean(), min: z.number().int().min(0).max(20) }),
});
export type MapSection = z.infer<typeof mapSectionSchema>;

export const mapStructureSchema = z
  .object({ intro: localizedTextSchema.optional(), sections: z.array(mapSectionSchema).min(1).max(40) })
  .superRefine((value, ctx) => {
    const sections = new Set<string>();
    const indicators = new Set<string>();
    for (const section of value.sections) {
      if (sections.has(section.code)) ctx.addIssue({ code: "custom", message: `duplicate section ${section.code}` });
      sections.add(section.code);
      for (const indicator of section.indicators) {
        if (indicators.has(indicator.code)) ctx.addIssue({ code: "custom", message: `duplicate indicator ${indicator.code}` });
        indicators.add(indicator.code);
      }
    }
  });
export type MapStructure = z.infer<typeof mapStructureSchema>;

export const rubricStructureSchema = z
  .object({
    levels: z.array(z.object({ value: z.number().int().min(1).max(4), label: localizedTextSchema })).length(4),
    criteria: z
      .array(
        z.object({
          code: z.string().regex(CODE),
          title: localizedTextSchema,
          weight: z.number().int().positive(),
          focus: localizedTextSchema.partial({ uz: true }).optional(),
          descriptors: z.record(z.string(), localizedTextSchema).optional(),
        }),
      )
      .min(1)
      .max(20),
    bands: z.array(z.object({ min: z.number().min(0).max(100), label: localizedTextSchema, summary: localizedTextSchema.partial({ uz: true }).optional() })).min(1).max(10),
  })
  .superRefine((value, ctx) => {
    const levels = value.levels.map((level) => level.value).sort();
    if (levels.join() !== "1,2,3,4") ctx.addIssue({ code: "custom", message: "levels must be 1..4" });
    const codes = new Set(value.criteria.map((criterion) => criterion.code));
    if (codes.size !== value.criteria.length) ctx.addIssue({ code: "custom", message: "duplicate criterion" });
    if (value.criteria.reduce((sum, criterion) => sum + criterion.weight, 0) !== 100) ctx.addIssue({ code: "custom", message: "weights must sum to 100" });
    for (let index = 1; index < value.bands.length; index += 1) {
      if (value.bands[index]!.min >= value.bands[index - 1]!.min) ctx.addIssue({ code: "custom", message: "bands must be descending" });
    }
    if (value.bands.at(-1)?.min !== 0) ctx.addIssue({ code: "custom", message: "last band must start at 0" });
  });
export type RubricStructure = z.infer<typeof rubricStructureSchema>;

/** Bir bo'lim javobi: ko'rsatkichlar bahosi va talabaning tahlili. */
export interface SectionAnswer {
  indicators?: Record<string, Rating>;
  analysis?: string;
  /** Kuzatuv bo'limidagi bosqich darsda bo'lmagan: ko'rsatkich va dalil o'rniga asoslash yoziladi. */
  skipped?: boolean;
}

/** "Bosqich darsda bo'lmadi" asoslashining eng kam uzunligi (bazadagi po_missing_sections bilan bir xil). */
export const SKIP_REASON_MIN = 40;
export type Answers = Record<string, SectionAnswer>;

export const ANALYSIS_MAX = 5000;

/** Xaritaga mos javoblarni qoldiradi: noma'lum bo'lim va ko'rsatkichlar, noto'g'ri baholar tashlanadi; matn kesiladi. */
export function sanitizeAnswers(map: MapStructure, raw: unknown): Answers {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const result: Answers = {};
  for (const section of map.sections) {
    const value = source[section.code];
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const entry = value as { indicators?: unknown; analysis?: unknown };
    const answer: SectionAnswer = {};
    if (entry.indicators && typeof entry.indicators === "object" && !Array.isArray(entry.indicators)) {
      const ratings: Record<string, Rating> = {};
      for (const indicator of section.indicators) {
        const rating = (entry.indicators as Record<string, unknown>)[indicator.code];
        if (typeof rating === "string" && (RATINGS as readonly string[]).includes(rating)) ratings[indicator.code] = rating as Rating;
      }
      if (Object.keys(ratings).length > 0) answer.indicators = ratings;
    }
    if (typeof entry.analysis === "string" && entry.analysis.trim() !== "") answer.analysis = entry.analysis.normalize("NFC").slice(0, ANALYSIS_MAX);
    if (section.group === "observation" && (entry as { skipped?: unknown }).skipped === true) answer.skipped = true;
    if (answer.indicators || answer.analysis || answer.skipped) result[section.code] = answer;
  }
  return result;
}

/**
 * Kalitlar tartibidan qat'i nazar bir xil JSON matni (bazadagi jsonb kalitlarni o'z tartibida qaytaradi). Javob
 * yo'qolganda server saqlangan javoblarni yuborilgani bilan solishtirish uchun.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export interface NoteLike {
  section_code: string | null;
}

/** Bo'lim nima uchun to'liq emas (bazadagi `po_missing_sections` bilan bir xil qoida). */
export interface SectionGap {
  code: string;
  unratedIndicators: number;
  analysisShortBy: number;
  evidenceMissing: number;
}

export function sectionGaps(map: MapStructure, answers: Answers, notes: readonly NoteLike[]): SectionGap[] {
  const gaps: SectionGap[] = [];
  for (const section of map.sections) {
    const answer = answers[section.code] ?? {};
    if (section.group === "observation" && answer.skipped) {
      const shortBy = Math.max(0, SKIP_REASON_MIN - (answer.analysis?.trim().length ?? 0));
      if (shortBy) gaps.push({ code: section.code, unratedIndicators: 0, analysisShortBy: shortBy, evidenceMissing: 0 });
      continue;
    }
    const unratedIndicators = section.indicators.filter((indicator) => !answer.indicators?.[indicator.code]).length;
    const minChars = section.analysis.required ? Math.max(section.analysis.minChars, 1) : 0;
    const analysisShortBy = Math.max(0, minChars - (answer.analysis?.trim().length ?? 0));
    const evidenceNeeded = section.evidence.required ? Math.max(section.evidence.min, 1) : 0;
    const evidenceMissing = Math.max(0, evidenceNeeded - notes.filter((note) => note.section_code === section.code).length);
    if (unratedIndicators || analysisShortBy || evidenceMissing) gaps.push({ code: section.code, unratedIndicators, analysisShortBy, evidenceMissing });
  }
  return gaps;
}

/** Foiz = Σ vazn × (daraja / 4), 2 xonagacha (bazadagi hisob bilan bir xil). Har bir mezon 1..4 butun bo'lishi shart. */
export function scorePercent(rubric: RubricStructure, scores: Record<string, number>): number | null {
  let total = 0;
  for (const criterion of rubric.criteria) {
    const level = scores[criterion.code];
    if (!Number.isInteger(level) || level! < 1 || level! > 4) return null;
    total += (criterion.weight * level!) / 4;
  }
  if (Object.keys(scores).length !== rubric.criteria.length) return null;
  return Math.round(total * 100) / 100;
}

/** Natija darajasi: kamayish tartibidagi bandlardan birinchisi, foiz ≥ min. */
export function bandIndex(rubric: RubricStructure, percent: number): number {
  const index = rubric.bands.findIndex((band) => percent >= band.min);
  return index === -1 ? rubric.bands.length - 1 : index;
}

/** Soniya → "m:ss" yoki "h:mm:ss". */
export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${minutes}:${secs}`;
}

/** "8:35", "08:35", "1:02:03" yoki soniya → soniya; noto'g'ri bo'lsa null. */
export function parseTimestamp(value: string): number | null {
  const trimmed = value.trim();
  if (/^\d{1,5}$/.test(trimmed)) return Number(trimmed);
  const match = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  if (Number(seconds) > 59 || (hours !== undefined && Number(minutes) > 59)) return null;
  return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds);
}

export const NOTE_MAX = 1000;
export const MAX_TIME_SECONDS = 21600;

/**
 * `[id]` sahifalari uchun yig'ish paytidagi namunaviy parametr (Cache Components kamida bittasini talab qiladi:
 * sahifa qobig'i oldindan tayyorlanadi). Bunday yozuv yo'q — so'rovda "topilmadi" qaytadi.
 */
/** Videodagi joy (soniya): butun, 0 … MAX_TIME_SECONDS; son bo'lmasa null. */
export const clampPosition = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(MAX_TIME_SECONDS, Math.max(0, Math.floor(value))) : null;

/** Javoblarni saqlash natijasi (`POST /api/observation/answers/{id}`). */
export type SaveResult =
  | { ok: true; savedAt: string; revision: number }
  | { ok: false; error: "notFound" | "invalidState" | "invalid" | "failed" | "stale" | "signedOut" | "rateLimited" };

/** Saqlash so'rovi tanasining eng katta hajmi (baytda): javoblar bazada 200 KB bilan cheklangan, ikki nusxa + zaxira. */
export const SAVE_BODY_MAX_BYTES = 450_000;

/** Natijasi noma'lum (javobi kelmagan) yozuvlardan nechtasi eslab qolinadi va solishtiriladi. */
export const UNACKNOWLEDGED_MAX = 3;

export interface SaveRequest {
  answers: Answers;
  at: number | null;
  revision: number;
  /** Shu oyna yuborgan, lekin natijasi noma'lum javoblar (eskidan yangiga, ko'pi bilan UNACKNOWLEDGED_MAX). */
  unacknowledged: Answers[];
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Saqlash so'rovi tanasini tekshirish (shakl; mazmun xaritaga moslab serverda tozalanadi). */
export function parseSaveRequest(raw: unknown): SaveRequest | null {
  if (!isPlainObject(raw)) return null;
  const { answers, at, revision, unacknowledged } = raw;
  if (!isPlainObject(answers)) return null;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) return null;
  if (at !== null && at !== undefined && clampPosition(at) === null) return null;
  let candidates: Answers[] = [];
  if (Array.isArray(unacknowledged)) {
    if (unacknowledged.length > UNACKNOWLEDGED_MAX || !unacknowledged.every(isPlainObject)) return null;
    candidates = unacknowledged as Answers[];
  } else if (unacknowledged !== null && unacknowledged !== undefined) return null;
  return { answers: answers as Answers, at: at === undefined || at === null ? null : (at as number), revision, unacknowledged: candidates };
}

export const PLACEHOLDER_ID = "00000000-0000-0000-0000-000000000000";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID_PATTERN.test(value);

/** Dars maydonlari (Admin formasi). Xato bo'lsa birinchi noto'g'ri maydon nomi. */
export interface LessonFields {
  title: string;
  subject: string;
  grade: number;
  topic: string;
  lessonType: LessonType;
  objective: string;
  description: string | null;
  instructions: string | null;
  mapId: string | null;
  rubricId: string | null;
  /** Darsning kutilgan davomiyligi (daqiqa), ixtiyoriy: video davomiyligi bilan solishtiriladi (TD-5). */
  expectedMinutes: number | null;
}
export type LessonFieldError =
  | "title"
  | "subject"
  | "grade"
  | "topic"
  | "lessonType"
  | "objective"
  | "description"
  | "instructions"
  | "mapId"
  | "rubricId"
  | "expectedMinutes";

export const EXPECTED_MINUTES_MIN = 5;
export const EXPECTED_MINUTES_MAX = 240;

export function parseLessonFields(formData: FormData): { ok: true; value: LessonFields } | { ok: false; error: LessonFieldError } {
  const get = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.normalize("NFC").trim() : "";
  };
  const title = get("title");
  if (title.length < 3 || title.length > 200) return { ok: false, error: "title" };
  const subject = get("subject") || "Ona tili";
  if (subject.length < 2 || subject.length > 80) return { ok: false, error: "subject" };
  const grade = Number(get("grade"));
  if (!(GRADES as readonly number[]).includes(grade)) return { ok: false, error: "grade" };
  const topic = get("topic");
  if (topic.length < 2 || topic.length > 200) return { ok: false, error: "topic" };
  const lessonType = get("lessonType");
  if (!(LESSON_TYPES as readonly string[]).includes(lessonType)) return { ok: false, error: "lessonType" };
  const objective = get("objective");
  if (objective.length < 10 || objective.length > 1000) return { ok: false, error: "objective" };
  const description = get("description");
  if (description.length > 3000) return { ok: false, error: "description" };
  const instructions = get("instructions");
  if (instructions.length > 3000) return { ok: false, error: "instructions" };
  const mapId = get("mapId");
  if (mapId && !isUuid(mapId)) return { ok: false, error: "mapId" };
  const rubricId = get("rubricId");
  if (rubricId && !isUuid(rubricId)) return { ok: false, error: "rubricId" };
  const expected = get("expectedMinutes");
  const expectedMinutes = expected === "" ? null : Number(expected);
  if (expectedMinutes !== null && (!/^\d{1,3}$/.test(expected) || expectedMinutes < EXPECTED_MINUTES_MIN || expectedMinutes > EXPECTED_MINUTES_MAX)) {
    return { ok: false, error: "expectedMinutes" };
  }
  return {
    ok: true,
    value: {
      title,
      subject,
      grade,
      topic,
      lessonType: lessonType as LessonType,
      objective,
      description: description || null,
      instructions: instructions || null,
      mapId: mapId || null,
      rubricId: rubricId || null,
      expectedMinutes,
    },
  };
}

/**
 * Video davomiyligi darsning kutilgan davomiyligidan sezilarli farq qiladimi (TD-5: kesilgan yoki boshqa video). Farq
 * chegarasi — kutilgan vaqtning 10 foizi, lekin kamida 3 daqiqa (dars boshi va oxiridagi tayyorgarlik kadrlari uchun).
 * Bu faqat Admin uchun ogohlantirish: e'lonni to'xtatmaydi. Qiymatlardan biri yo'q bo'lsa (metadata o'qilmagan yoki
 * kutilgan vaqt kiritilmagan) — null.
 */
export function durationMismatch(videoSeconds: number | null, expectedMinutes: number | null): { kind: "short" | "long"; videoSeconds: number; expectedMinutes: number } | null {
  if (videoSeconds === null || expectedMinutes === null || !Number.isFinite(videoSeconds) || videoSeconds <= 0 || expectedMinutes <= 0) return null;
  const expectedSeconds = expectedMinutes * 60;
  const tolerance = Math.max(180, expectedSeconds * 0.1);
  if (videoSeconds < expectedSeconds - tolerance) return { kind: "short", videoSeconds, expectedMinutes };
  if (videoSeconds > expectedSeconds + tolerance) return { kind: "long", videoSeconds, expectedMinutes };
  return null;
}

/** Media manzillari (server orqali; brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi — CSP). */
export const videoUrl = (lessonId: string, version?: string) => `/api/observation/lessons/${lessonId}/video${version ? `?v=${encodeURIComponent(version)}` : ""}`;
export const posterUrl = (lessonId: string, version?: string) => `/api/observation/lessons/${lessonId}/poster${version ? `?v=${encodeURIComponent(version)}` : ""}`;

/** Video yuklash: MP4 (H.264), hajm chegarasi — Storage sozlamasiga qarab; ilova tomonida 2 GiB. */
export const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;

/**
 * Serverning bitta so'rovni qabul qilish chegarasi: Node `requestTimeout` standart qiymati (300 s; `next start` uni
 * o'zgartirmaydi — TD-1). Yuklash shundan uzoq davom etsa, server ulanishni uzadi.
 */
export const UPLOAD_SERVER_LIMIT_MS = 300_000;

/**
 * Yuklash davomiyligi bahosi (joriy o'rtacha tezlik bo'yicha). Kamida 3 soniya va biroz ma'lumot o'tgach hisoblanadi
 * (boshidagi tebranish). `exceedsLimit` — umumiy vaqt server chegarasining 90 foizidan oshishi kutilmoqda.
 */
export function uploadForecast(loaded: number, total: number, elapsedMs: number): { remainingMs: number; totalMs: number; exceedsLimit: boolean } | null {
  if (!(loaded > 0) || !(total >= loaded) || elapsedMs < 3000) return null;
  const rate = loaded / elapsedMs;
  const remainingMs = (total - loaded) / rate;
  const totalMs = elapsedMs + remainingMs;
  return { remainingMs, totalMs, exceedsLimit: totalMs > UPLOAD_SERVER_LIMIT_MS * 0.9 };
}
export const MAX_POSTER_BYTES = 5 * 1024 * 1024;
