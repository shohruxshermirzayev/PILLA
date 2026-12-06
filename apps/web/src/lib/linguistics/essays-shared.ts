import { isSection, isUuid, type Section } from "./shared";

/**
 * L-1 yozma javob (insho): mijoz va server uchun umumiy qiymatlar. Chegaralar bazadagi bilan bir xil
 * (supabase/migrations/20261207160000_linguistic_essays.sql). Qarorni faqat inson qiladi — ball yo'q, AI baholamaydi.
 */
export const ESSAY_LIMITS = {
  title: { min: 3, max: 200 },
  prompt: { min: 10, max: 4000 },
  criteria: 4000,
  minWords: { min: 0, max: 2000 },
  maxWords: { min: 20, max: 5000 },
  body: 30000,
  feedback: { min: 3, max: 4000 },
} as const;

export const ESSAY_STATUSES = ["submitted", "accepted", "returned"] as const;
export type EssayStatus = (typeof ESSAY_STATUSES)[number];
export const isEssayStatus = (value: unknown): value is EssayStatus => typeof value === "string" && (ESSAY_STATUSES as readonly string[]).includes(value);

export const ESSAY_DECISIONS = ["accepted", "returned"] as const;
export type EssayDecision = (typeof ESSAY_DECISIONS)[number];
export const isEssayDecision = (value: unknown): value is EssayDecision => typeof value === "string" && (ESSAY_DECISIONS as readonly string[]).includes(value);

/** So'z soni: bo'shliqlar bilan ajratilgan bo'laklar (bazadagi `lg_word_count` bilan bir xil qoida; yakuniy hisob — bazada). */
export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === "" ? 0 : trimmed.split(/\s+/u).length;
}

export interface EssayTaskFields {
  section: Section;
  lecture: string | null;
  title: string;
  prompt: string;
  criteria: string;
  minWords: number;
  maxWords: number;
}

export type EssayTaskField = "section" | "lecture" | "title" | "prompt" | "criteria" | "words";

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
};

const integer = (value: string) => (/^\d{1,5}$/.test(value) ? Number(value) : Number.NaN);

export function parseEssayTaskForm(formData: FormData): { ok: true; value: EssayTaskFields } | { ok: false; field: EssayTaskField } {
  const section = formData.get("section");
  if (!isSection(section)) return { ok: false, field: "section" };
  const lectureValue = text(formData, "lecture");
  if (lectureValue !== "" && !isUuid(lectureValue)) return { ok: false, field: "lecture" };
  const title = text(formData, "title");
  if (title.length < ESSAY_LIMITS.title.min || title.length > ESSAY_LIMITS.title.max) return { ok: false, field: "title" };
  const prompt = text(formData, "prompt");
  if (prompt.length < ESSAY_LIMITS.prompt.min || prompt.length > ESSAY_LIMITS.prompt.max) return { ok: false, field: "prompt" };
  const criteria = text(formData, "criteria");
  if (criteria.length > ESSAY_LIMITS.criteria) return { ok: false, field: "criteria" };
  const minWords = integer(text(formData, "min_words"));
  const maxWords = integer(text(formData, "max_words"));
  if (
    !Number.isInteger(minWords) ||
    !Number.isInteger(maxWords) ||
    minWords < ESSAY_LIMITS.minWords.min ||
    minWords > ESSAY_LIMITS.minWords.max ||
    maxWords < ESSAY_LIMITS.maxWords.min ||
    maxWords > ESSAY_LIMITS.maxWords.max ||
    minWords >= maxWords
  ) {
    return { ok: false, field: "words" };
  }
  return { ok: true, value: { section, lecture: lectureValue === "" ? null : lectureValue, title, prompt, criteria, minWords, maxWords } };
}

export type EssayError =
  | "notFound"
  | "invalidState"
  | "stale"
  | "invalid"
  | "failed"
  | "pending"
  | "accepted"
  | "reviewed"
  | "hasAnswers"
  | "body"
  | "feedback"
  | "decision"
  | "sectionArchived"
  | EssayTaskField;

const STATE_HINTS: Record<string, EssayError> = { stale: "stale", pending: "pending", accepted: "accepted", reviewed: "reviewed", has_answers: "hasAnswers", section_archived: "sectionArchived" };
const FIELD_HINTS: readonly EssayError[] = ["section", "lecture", "title", "prompt", "criteria", "words", "body", "feedback", "decision"];

/** Baza xato kodi → interfeys xatosi (sabab matni foydalanuvchiga chiqmaydi). */
export function mapEssayError(code: string | undefined, hint?: string | null): EssayError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL002") return (hint && STATE_HINTS[hint]) || "invalidState";
  if (code === "22023") return hint && FIELD_HINTS.includes(hint as EssayError) ? (hint as EssayError) : "invalid";
  if (code === "23514") return "invalid";
  return "failed";
}

/** Talaba yana yozishi mumkinmi: hali yozmagan yoki oxirgi javobi qaytarilgan. */
export const canWriteEssay = (latest: EssayStatus | null) => latest === null || latest === "returned";
