import "server-only";
import { type LimitRule, SlidingWindowLimiter } from "@/lib/observation/rate-limit";
import { type LimitOutcome, takeLimit } from "@/lib/rate-limit/shared";

export { sessionSubject } from "@/lib/observation/rate-limit";

/**
 * A so'rovlari chegarasi: P va L-2 dagi bilan bir xil sirpanuvchi oyna (server xotirasida, foydalanuvchi bo'yicha),
 * alohida hisoblagich. Maqsad — tsiklda yuborilgan so'rovlarni to'xtatish; oddiy ishda urilmaydi.
 */
const MINUTE = 60_000;

export const PRACTICE_LIMITS = {
  /** Saqlash (kundalik, dars, javob, hisobot, portfolio, boshqaruv). */
  edit: { name: "pp-edit", limit: 120, windowMs: MINUTE },
  /** Yuborish, ko'rib chiqish, baho, izoh. */
  workflow: { name: "pp-workflow", limit: 40, windowMs: MINUTE },
  /** Fayl yuklash. */
  upload: { name: "pp-upload", limit: 60, windowMs: 10 * MINUTE },
  /** Yuklab olish. */
  download: { name: "pp-download", limit: 120, windowMs: MINUTE },
  /** Eksport (CSV, shaxsiy ma'lumotlar). */
  export: { name: "pp-export", limit: 10, windowMs: MINUTE },
} as const satisfies Record<string, LimitRule>;

const holder = globalThis as unknown as { __pillaPracticeLimiter?: SlidingWindowLimiter };
const limiter = (holder.__pillaPracticeLimiter ??= new SlidingWindowLimiter());

export async function allowPracticeRequest(rule: LimitRule, subject: string | null): Promise<LimitOutcome> {
  if (!subject) return { ok: true };
  const result = await takeLimit(rule, subject, limiter);
  if (!result.ok) console.error(`[pilla-web] practice.rate_limited: ${rule.name}`);
  return result;
}
