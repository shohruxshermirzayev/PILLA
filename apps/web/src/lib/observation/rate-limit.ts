import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type LimitOutcome, takeLimit } from "@/lib/rate-limit/shared";

/**
 * P moduli so'rovlari chegarasi (TD-9): kirgan foydalanuvchi bo'yicha, server xotirasida, sirpanuvchi oyna bilan.
 *
 * Nima uchun xotirada: ko'p uchraydigan amallar (avtosaqlash, video oraliqlari) har birida bazaga yozuv qo'shilsa, yuklama
 * ikki baravar oshadi; loyihadagi auth cheklagichi (`lib/auth/rate-limit.ts`) maxfiy kalit talab qiladi va boshqa
 * modulga tegishli. Rejalashtirilgan deploy — bitta `web` konteyneri (docs/DEPLOYMENT_GUIDE.md): bitta jarayonda hisob
 * to'g'ri. Bir nechta nusxada har nusxa o'z hisobini yuritadi (chegara nusxalar soniga ko'payadi) — shunda gateway
 * darajasidagi cheklash kerak (docs/modules/pedagogical-observation/docs/gateway-proposal.md). Server qayta ishga
 * tushsa hisob nolga tushadi — bu himoya uchun maqbul.
 *
 * Chegaralar oddiy ishda urilmaydigan qilib tanlangan (avtosaqlash 1,5 s kechikish bilan — daqiqasiga ~40 dan oshmaydi):
 * maqsad — tsiklda yuborilgan so'rovlarni to'xtatish, foydalanuvchini cheklash emas.
 */
export interface LimitRule {
  readonly name: string;
  /** Oynadagi eng ko'p so'rovlar soni. */
  readonly limit: number;
  readonly windowMs: number;
}

const MINUTE = 60_000;

export const OBSERVATION_LIMITS = {
  /** Javoblarni avtosaqlash. */
  save: { name: "save", limit: 120, windowMs: MINUTE },
  /** Videodagi joyni eslab qolish (pauza, ijro davomida ~15 s da bir). */
  position: { name: "position", limit: 120, windowMs: MINUTE },
  /** Qayd qo'shish, tahrirlash, o'chirish. */
  note: { name: "note", limit: 60, windowMs: MINUTE },
  /** Kuzatuvni boshlash va topshirish. */
  workflow: { name: "workflow", limit: 30, windowMs: MINUTE },
  /** Baholash yoki qaytarish. */
  review: { name: "review", limit: 30, windowMs: MINUTE },
  /** Kontent boshqaruvi (dars, xarita, rubrika, rozilik, holat). */
  manage: { name: "manage", limit: 120, windowMs: MINUTE },
  /** Video yoki muqova yuklash. */
  upload: { name: "upload", limit: 30, windowMs: 10 * MINUTE },
  /** Video va muqovani ko'rish (har oldinga-orqaga o'tish — yangi Range so'rovi). */
  media: { name: "media", limit: 1200, windowMs: MINUTE },
} as const satisfies Record<string, LimitRule>;

interface Window {
  start: number;
  current: number;
  previous: number;
}

/**
 * Sirpanuvchi oyna hisoblagichi (joriy va oldingi oyna, oraliq vazn bilan): xotirada har kalitga uchta son.
 * Kalitlar soni cheklangan: oshsa, eskirganlari, keyin eng eskilari o'chiriladi.
 */
export class SlidingWindowLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly maxKeys = 20_000,
    private readonly now: () => number = Date.now,
  ) {}

  /** So'rovni hisoblaydi. Chegaradan oshsa — false va qancha kutish kerak (ms); hisob o'zgarmaydi. */
  take(rule: LimitRule, subject: string): { ok: true } | { ok: false; retryAfterMs: number } {
    const key = `${rule.name}:${subject}`;
    const now = this.now();
    let window = this.windows.get(key);
    if (!window || now - window.start >= 2 * rule.windowMs) {
      window = { start: now, current: 0, previous: 0 };
    } else if (now - window.start >= rule.windowMs) {
      window = { start: window.start + rule.windowMs, current: 0, previous: window.current };
    }
    const elapsed = (now - window.start) / rule.windowMs;
    const estimated = window.previous * (1 - elapsed) + window.current;
    if (estimated >= rule.limit) {
      this.store(key, window);
      return { ok: false, retryAfterMs: Math.max(1000, Math.ceil((1 - elapsed) * rule.windowMs)) };
    }
    window.current += 1;
    this.store(key, window);
    return { ok: true };
  }

  get size(): number {
    return this.windows.size;
  }

  private store(key: string, window: Window): void {
    this.windows.delete(key);
    this.windows.set(key, window);
    if (this.windows.size <= this.maxKeys) return;
    // Eng uzoq ishlatilmagan kalitlar (Map tartibi — oxirgi ishlatilish) o'chiriladi.
    for (const oldest of this.windows.keys()) {
      if (this.windows.size <= this.maxKeys) break;
      this.windows.delete(oldest);
    }
  }
}

// Bitta jarayon uchun bitta hisoblagich (ishlab chiqishda modul qayta yuklanganda ham saqlanadi).
const holder = globalThis as unknown as { __pillaObservationLimiter?: SlidingWindowLimiter };
const limiter = (holder.__pillaObservationLimiter ??= new SlidingWindowLimiter());

/**
 * Seans egasining identifikatori — faqat hisob kaliti uchun: cookie'dagi tokendan (tarmoq so'rovisiz). Token bu yerda
 * tekshirilmaydi: soxta token bilan so'rov bazada rad etiladi; bunday so'rovlar oqimini IP bo'yicha gateway to'xtatadi.
 */
export async function sessionSubject(session: SupabaseClient): Promise<string | null> {
  const { data } = await session.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown };
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Foydalanuvchi uchun so'rovni hisoblash. Seans yo'q bo'lsa cheklanmaydi (so'rov baribir rad etiladi). */
export async function allowObservationRequest(rule: LimitRule, subject: string | null): Promise<LimitOutcome> {
  if (!subject) return { ok: true };
  const result = await takeLimit(rule, subject, limiter);
  if (!result.ok) console.error(`[pilla-web] observation.rate_limited: ${rule.name}`);
  return result;
}

/** Amal nomi (baza funksiyasi) → chegara. */
export function ruleForFunction(name: string): LimitRule {
  if (name === "po_save_position") return OBSERVATION_LIMITS.position;
  if (name === "po_add_note" || name === "po_update_note" || name === "po_delete_note") return OBSERVATION_LIMITS.note;
  if (name === "po_start_observation" || name === "po_submit_observation") return OBSERVATION_LIMITS.workflow;
  if (name === "po_review_submission") return OBSERVATION_LIMITS.review;
  return OBSERVATION_LIMITS.manage;
}
