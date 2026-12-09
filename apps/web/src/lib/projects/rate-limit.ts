import "server-only";
import { type LimitRule, SlidingWindowLimiter } from "@/lib/observation/rate-limit";
import { type LimitOutcome, takeLimit } from "@/lib/rate-limit/shared";

export { sessionSubject } from "@/lib/observation/rate-limit";

/**
 * L-2 so'rovlari chegarasi: P modulidagi bilan bir xil sirpanuvchi oyna (server xotirasida, foydalanuvchi bo'yicha),
 * alohida hisoblagich. Maqsad — tsiklda yuborilgan so'rovlarni to'xtatish; oddiy ishda urilmaydi.
 */
const MINUTE = 60_000;

export const PROJECT_LIMITS = {
  /** Saqlash, mualliflar, rozilik. */
  edit: { name: "pj-edit", limit: 120, windowMs: MINUTE },
  /** Topshirish, qaytarib olish, moderatsiya qarori. */
  workflow: { name: "pj-workflow", limit: 30, windowMs: MINUTE },
  /** Fayl yuklash. */
  upload: { name: "pj-upload", limit: 60, windowMs: 10 * MINUTE },
  /** Yuklab olish. */
  download: { name: "pj-download", limit: 120, windowMs: MINUTE },
  /** Buyurtma ochish, sinov to'lovi, bekor qilish. */
  payment: { name: "pj-payment", limit: 20, windowMs: MINUTE },
  /** Karta to'lovi cheki yuborish (har biri AI tekshiruvini chaqiradi). */
  receipt: { name: "pj-receipt", limit: 10, windowMs: 10 * MINUTE },
  /** Admin: chek faylini ko'rish, qaror. */
  receiptReview: { name: "pj-receipt-review", limit: 120, windowMs: MINUTE },
} as const satisfies Record<string, LimitRule>;

const holder = globalThis as unknown as { __pillaProjectsLimiter?: SlidingWindowLimiter };
const limiter = (holder.__pillaProjectsLimiter ??= new SlidingWindowLimiter());

export async function allowProjectsRequest(rule: LimitRule, subject: string | null): Promise<LimitOutcome> {
  if (!subject) return { ok: true };
  const result = await takeLimit(rule, subject, limiter);
  if (!result.ok) console.error(`[pilla-web] projects.rate_limited: ${rule.name}`);
  return result;
}
