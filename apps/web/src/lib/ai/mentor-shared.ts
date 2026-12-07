/**
 * AI mentor (`POST /ai/mentor`, apps/ai/src/pilla_ai/mentor) javobini veb uchun xavfsiz shaklga keltirish. Server va
 * testlar uchun umumiy (server-only emas, maxfiy narsa yo'q).
 *
 * Qoidalar: AI rasmiy baho qo'ymaydi (`official` doim false deb ko'rsatiladi); ko'rsatmalar ekspert tasdiqlamagan bo'lsa
 * (`prompt_status` ≠ `approved`) javob «sinov rejimi» deb belgilanadi; auditor hal qilmagan kamchilik va manbasiz
 * da'volar foydalanuvchiga ochiq aytiladi. Xizmat xatosining ichki sababi ko'rsatilmaydi — faqat holat kodi.
 */
export const MENTOR_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type MentorLevel = (typeof MENTOR_LEVELS)[number];
export const isMentorLevel = (value: unknown): value is MentorLevel => typeof value === "string" && (MENTOR_LEVELS as readonly string[]).includes(value);

/** Veb tomonidagi savol chegarasi (xizmatniki 8000; foydalanuvchi uchun qisqaroq). */
export const MENTOR_QUESTION_MAX = 2000;

export const MENTOR_AGENTS = [
  "orchestrator",
  "linguistics",
  "methodology",
  "lesson_plan",
  "test_exam",
  "video_analysis",
  "research",
  "portfolio_project",
  "auditor",
] as const;
export type MentorAgent = (typeof MENTOR_AGENTS)[number];

/** `quota` — bepul AI tarifining (Gemini Free) umumiy kunlik kvotasi tugagan: foydalanuvchining o'z chegarasi emas. */
export type MentorFailure = "not_configured" | "not_approved" | "limited" | "quota" | "unavailable" | "invalid";

export interface MentorAnswer {
  answer: string;
  agents: MentorAgent[];
  /** Ko'rsatmalar ekspert tasdiqlaganmi. false — sinov rejimi (qoralama promptlar). */
  approved: boolean;
  needsHumanReview: boolean;
  cycles: number;
  grounded: boolean;
  unsourcedClaims: string[];
  warnings: string[];
  openQuestions: string[];
  gradeRequest: boolean;
  /** Javobni sinov (soxta) provayderi qaytargan — haqiqiy AI emas (`AI_ALLOW_FAKE_PROVIDER`, faqat ishlab chiqishda). */
  simulated: boolean;
  /**
   * Javob talaba tanlagan o'quv yozuviga (kirill yoki yangi lotin) avtomatik o'girilgan bo'lsa — o'sha yozuv. Xizmat
   * javobni amaldagi lotinda qaytaradi; o'girish faqat o'zbekcha interfeysda (rus/ingliz matni o'girilmaydi).
   */
  script?: "cyrl" | "latn2027";
}

export type MentorOutcome = { ok: true; value: MentorAnswer } | { ok: false; reason: MentorFailure };

const strings = (value: unknown, limit = 20): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, limit) : [];

/** HTTP holati va JSON tanasidan natija. Noma'lum yoki buzilgan javob — `invalid` (hech narsa uydirilmaydi). */
export function parseMentorReply(status: number, body: unknown): MentorOutcome {
  const detail = body !== null && typeof body === "object" ? (body as Record<string, unknown>).detail : undefined;
  if (status === 503) return { ok: false, reason: detail === "prompt_not_approved" ? "not_approved" : "unavailable" };
  if (status === 429) return { ok: false, reason: detail === "ai_quota_exhausted" ? "quota" : "limited" };
  if (status !== 200) return { ok: false, reason: status === 422 ? "invalid" : "unavailable" };
  if (body === null || typeof body !== "object") return { ok: false, reason: "invalid" };
  const data = body as Record<string, unknown>;
  if (typeof data.answer !== "string" || data.answer.trim() === "") return { ok: false, reason: "invalid" };
  const audit = data.audit !== null && typeof data.audit === "object" ? (data.audit as Record<string, unknown>) : {};
  const agents = strings(data.agents_used).filter((agent): agent is MentorAgent => (MENTOR_AGENTS as readonly string[]).includes(agent));
  return {
    ok: true,
    value: {
      answer: data.answer,
      agents: [...new Set(agents)],
      approved: data.prompt_status === "approved",
      // Auditor «hal bo'ldi» demagan har qanday holat — inson ko'rigi kerak (shubhada xavfsiz tomonga).
      needsHumanReview: audit.needs_human_review !== false,
      cycles: typeof audit.cycles === "number" ? audit.cycles : 0,
      grounded: data.grounded === true,
      unsourcedClaims: strings(data.unsourced_claims),
      warnings: strings(data.warnings),
      openQuestions: strings(data.open_questions),
      gradeRequest: data.grade_request === true,
      simulated: data.provider === "fake",
    },
  };
}

/** AI xizmati holati Admin uchun (`GET /ai/health`: provayderga so'rov yubormaydi, kalit va model nomi qaytarmaydi). */
export type AiHealth =
  | { state: "not_configured" }
  | { state: "down" }
  | { state: "ready" | "not_ready"; primary: string | null; fallback: string | null; draftPrompts: boolean; internalAuth: boolean };

const PROVIDER_NAMES = ["claude", "openai", "gemini", "ollama", "fake"] as const;
const providerName = (value: unknown): string | null => (typeof value === "string" && (PROVIDER_NAMES as readonly string[]).includes(value) ? value : null);

export function parseAiHealth(status: number, body: unknown): AiHealth {
  if (status !== 200 || body === null || typeof body !== "object") return { state: "down" };
  const data = body as Record<string, unknown>;
  if (data.service !== "pilla-ai") return { state: "down" };
  return {
    state: data.ready === true ? "ready" : "not_ready",
    primary: providerName(data.primary),
    fallback: providerName(data.fallback),
    draftPrompts: data.draft_prompts_allowed === true,
    internalAuth: data.internal_auth === "configured",
  };
}
