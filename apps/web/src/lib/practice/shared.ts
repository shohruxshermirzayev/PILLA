/**
 * A — Amaliyot moduli: brauzer va server uchun umumiy turlar, ro'yxatlar va chegaralar. Qiymatlar bazadagi qoidalar
 * bilan bir xil (supabase/migrations/20261206100000_practice_portfolio.sql); baza yakuniy tekshiruvchi.
 */
import { latinToCyrillic } from "@pilla/shared";
import { STUDY_FORMS } from "@/lib/study-forms";

export const MODULE_CODE = "practice_portfolio";

export const WORK_STATUSES = ["draft", "submitted", "returned", "accepted"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const PERIOD_STATUSES = ["draft", "open", "closed", "archived"] as const;
export type PeriodStatus = (typeof PERIOD_STATUSES)[number];

/** Davr holati o'tishlari (bazadagi `pp_set_period_status` bilan bir xil). */
export const PERIOD_TRANSITIONS: Record<PeriodStatus, Exclude<PeriodStatus, "draft">[]> = {
  draft: ["open"],
  open: ["closed"],
  closed: ["open", "archived"],
  archived: [],
};

export const ENROLLMENT_STATUSES = ["active", "completed", "withdrawn"] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

// Ta'lim shakli kodlari profil bilan umumiy (lib/study-forms.ts).
export { STUDY_FORMS, type StudyForm } from "@/lib/study-forms";

export const LESSON_KINDS = ["observed", "taught"] as const;
export type LessonKind = (typeof LESSON_KINDS)[number];

export const TASK_KINDS = ["diary", "lesson", "observation", "document", "report", "other"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export const FILE_KINDS = ["plan", "material", "photo", "video", "document", "other"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const ASSESSMENT_STATUSES = ["draft", "submitted", "returned", "confirmed"] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];

/** Ko'rib chiqiladigan ish turlari (`pp_submit`, `pp_review`). */
export const WORK_TYPES = ["entry", "lesson", "submission", "portfolio", "report"] as const;
export type WorkType = (typeof WORK_TYPES)[number];

/** Hisobot bo'limlari; birinchi uchtasi topshirish uchun majburiy (≥ 20 belgi). */
export const REPORT_SECTIONS = ["summary", "activities", "lessons", "achievements", "difficulties", "conclusions", "suggestions"] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];
export const REQUIRED_REPORT_SECTIONS: readonly ReportSection[] = ["summary", "activities", "conclusions"];

export const MODULE_SOURCES = ["pedagogical_observation", "innovative_lessons", "linguistic_knowledge", "project_learning"] as const;
export type ModuleSource = (typeof MODULE_SOURCES)[number];

/** Ish maydoni bo'limlari (`?tab=`). */
export const TABS = ["overview", "diary", "lessons", "tasks", "files", "portfolio", "report", "assessment", "history"] as const;
export type Tab = (typeof TABS)[number];

export const LIMITS = {
  title: { min: 3, max: 200 },
  place: 200,
  diaryText: 4000,
  lessonText: 6000,
  mentorFeedback: 2000,
  subject: { min: 2, max: 100 },
  topic: { min: 2, max: 200 },
  classLabel: 20,
  teacherRole: 120,
  submission: 8000,
  reportSection: 6000,
  note: 2000,
  comment: 2000,
  portfolioNote: 2000,
  taskDescription: 4000,
  summary: 4000,
  criterionNote: 1000,
  rubricReview: { min: 40, max: 4000 },
  reason: { min: 5, max: 500 },
  mentorName: 120,
  placeName: { min: 2, max: 200 },
  region: 100,
  address: 300,
  group: 40,
  fileName: 200,
} as const;

/** Ruxsat etilgan fayl turlari: kengaytma ↔ MIME (bazadagi `pp_mime_for_ext` va bucket ro'yxati bilan bir xil). */
export const FILE_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  png: "image/png",
  jpg: "image/jpeg",
  mp4: "video/mp4",
} as const;
export type FileExtension = keyof typeof FILE_TYPES;

export const ACCEPT_DOCUMENTS = ".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg";
export const ACCEPT_WITH_VIDEO = `${ACCEPT_DOCUMENTS},.mp4`;

export function extensionForMime(mime: string): FileExtension | null {
  const entry = (Object.entries(FILE_TYPES) as [FileExtension, string][]).find(([, value]) => value === mime);
  return entry ? entry[0] : null;
}

/** Fayl nomi bo'yicha MIME (brauzer bermasa yoki noto'g'ri bersa). `.jpeg` → `jpg`. */
export function mimeForFileName(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "jpeg") return FILE_TYPES.jpg;
  return ext in FILE_TYPES ? FILE_TYPES[ext as FileExtension] : null;
}

/** Fayl nomi: yo'l belgilari va boshqaruv belgilarisiz, 1–200 belgi (bazada ham tekshiriladi). */
export function cleanFileName(raw: string): string | null {
  const name = raw.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").replaceAll("/", "_").replaceAll("\\", "_").trim();
  if (name.length < 1) return null;
  return name.length > LIMITS.fileName ? name.slice(name.length - LIMITS.fileName) : name;
}

/** `[id]` sahifalarini yig'ishda tayyorlash uchun namunaviy parametr (mavjud yozuv emas). */
export const PLACEHOLDER_ID = "00000000-0000-0000-0000-000000000000";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
const member = <T extends string>(list: readonly T[]) => (value: unknown): value is T => typeof value === "string" && (list as readonly string[]).includes(value);
export const isWorkStatus = member(WORK_STATUSES);
export const isPeriodStatus = member(PERIOD_STATUSES);
export const isEnrollmentStatus = member(ENROLLMENT_STATUSES);
export const isStudyForm = member(STUDY_FORMS);
export const isLessonKind = member(LESSON_KINDS);
export const isTaskKind = member(TASK_KINDS);
export const isFileKind = member(FILE_KINDS);
export const isAssessmentStatus = member(ASSESSMENT_STATUSES);
export const isWorkType = member(WORK_TYPES);
export const isTab = member(TABS);
export const isModuleSource = member(MODULE_SOURCES);
export const isReportSection = member(REPORT_SECTIONS);

/** Sana `YYYY-MM-DD` (forma maydoni). */
export const isIsoDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** Mezonlar to'plami matni (uz majburiy; o'zbek kirill bo'lmasa lotindan). */
export type LocalizedText = { uz: string; ru?: string; en?: string; "uz-Cyrl"?: string };
export function pickText(text: Partial<LocalizedText> | null | undefined, locale: string): string {
  if (!text) return "";
  const own = (text as Record<string, string | undefined>)[locale];
  if (own) return own;
  if (!text.uz) return "";
  return locale === "uz-Cyrl" ? latinToCyrillic(text.uz) : text.uz;
}

export interface RubricLevel {
  level: number;
  descriptor: LocalizedText;
}
export interface RubricCriterion {
  code: string;
  weight: number;
  title: LocalizedText;
  levels: RubricLevel[];
}

/** Ballardan foiz (bazadagi `pp_assessment_percent` bilan bir xil): Σ vazn × ball / 4; hammasi baholanmagan bo'lsa — null. */
export function assessmentPercent(criteria: readonly RubricCriterion[], scores: Record<string, number>): number | null {
  if (criteria.some((criterion) => !(criterion.code in scores))) return null;
  const total = criteria.reduce((sum, criterion) => sum + (criterion.weight * (scores[criterion.code] ?? 0)) / 4, 0);
  return Math.round(total * 100) / 100;
}

/** Interfeys xato kodlari (matnni interfeys tarjima qiladi). */
export type PracticeError =
  | "notFound"
  | "invalidState"
  | "stale"
  | "invalid"
  | "own"
  | "failed"
  | "signedOut"
  | "rateLimited"
  | "duplicate"
  | "status"
  | "period"
  | "task"
  | "incomplete"
  | "quota"
  | "uploads"
  | "video"
  | "attached"
  | "portfolio"
  | "report"
  | "rate"
  | "attempts"
  | "hidden"
  | "transition";

/** Bazadagi xato (kod va hint) → interfeys kodi. Sabab foydalanuvchiga chiqmaydi. */
export function mapDatabaseError(code: string | undefined, hint?: string | null): PracticeError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL003") return "own";
  if (code === "PL002") {
    switch (hint) {
      case "revision":
        return "stale";
      case "duplicate":
      case "status":
      case "period":
      case "task":
      case "quota":
      case "uploads":
      case "video":
      case "attached":
      case "portfolio":
      case "report":
      case "rate":
      case "attempts":
      case "hidden":
        return hint;
      default:
        return "invalidState";
    }
  }
  if (code === "22023") return hint === "incomplete" ? "incomplete" : "invalid";
  if (code === "23514" || code === "23505") return "invalid";
  return "failed";
}

export function formatBytes(bytes: number, locale: string): string {
  const units = ["B", "KB", "MB", "GB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(locale === "uz-Cyrl" ? "uz-Cyrl-UZ" : locale, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value)} ${units[unit]}`;
}

/** CSV katakchasi: formula in'ektsiyasidan himoya (=, +, -, @ bilan boshlansa — apostrof), qo'shtirnoq ichida. */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** Talabaning o'z ma'lumotlarini JSON ko'rinishida yuklab olish manzili (API yo'li, sahifa emas). */
export const EXPORT_URL = "/api/practice/export";

/**
 * Audit yozadigan GET (eksport, CSV) boshqa saytdan ochilmaydi: brauzer `Sec-Fetch-Site: cross-site` yuboradi. Bu
 * ma'lumot o'qishga emas, begona sahifa nomidan soxta «eksport qilindi» yozuvlariga qarshi.
 */
export function isCrossSiteRequest(headers: Headers): boolean {
  return headers.get("sec-fetch-site") === "cross-site";
}
