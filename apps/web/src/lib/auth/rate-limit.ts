import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Urinishlar chegarasi (AUTH-11; docs/SECURITY_AND_PRIVACY.md §2).
 *
 * Hisob bazada yuritiladi (`public.rate_limit_hit`, faqat server chaqiradi): server qayta ishga tushsa
 * yoki bir nechta nusxada ishlasa ham saqlanadi. Bazaga kalitning xeshi yoziladi — username ham,
 * IP manzil ham u yerda ochiq saqlanmaydi.
 */
export interface RateLimitRule {
  /** Qoida nomi: kalitning bir qismi. */
  readonly name: string;
  readonly windowSeconds: number;
  /** Bitta oynada ruxsat etilgan urinishlar soni. */
  readonly limit: number;
}

/**
 * Chegaralar. Hisob bo'yicha qat'iy, IP manzil bo'yicha yumshoq: universitet tarmog'ida butun
 * auditoriya bitta manzildan chiqadi.
 */
export const RATE_LIMITS = {
  /** Bitta manzildan bitta hisobga noto'g'ri parol. */
  signInPair: { name: "sign-in:pair", windowSeconds: 15 * 60, limit: 5 },
  /** Bitta hisobga istalgan manzildan noto'g'ri parol. */
  signInAccount: { name: "sign-in:account", windowSeconds: 15 * 60, limit: 20 },
  /** Bitta manzildan barcha kirish urinishlari. */
  signInIp: { name: "sign-in:ip", windowSeconds: 15 * 60, limit: 150 },
  /** Bitta manzildan ro'yxatdan o'tish. */
  registerIp: { name: "register:ip", windowSeconds: 60 * 60, limit: 60 },
  /** Bitta manzildan username bandligini so'rash. */
  usernameCheckIp: { name: "username-check:ip", windowSeconds: 60, limit: 60 },
  /** Bitta hisob uchun ikki bosqichli kirish kodini tekshirish. */
  mfaAccount: { name: "mfa:account", windowSeconds: 15 * 60, limit: 10 },
  /** Bitta hisob uchun noto'g'ri tiklash kodi. Kod ~60 bit: bu chegara qo'pol kuchni emas, shovqinni cheklaydi. */
  recoverAccount: { name: "recover:account", windowSeconds: 60 * 60, limit: 10 },
  /** Bitta manzildan barcha tiklash urinishlari. */
  recoverIp: { name: "recover:ip", windowSeconds: 60 * 60, limit: 30 },
  /**
   * Bitta manzildan ro'yxatdan o'tish email kodi so'rash. Bitta email uchun alohida chegara bazada (60 soniya, soatiga 5):
   * bu chegara boshqa-boshqa manzillarga xat yog'dirishni (pochta serverimiz obro'si, xarajat) cheklaydi.
   */
  signupEmailIp: { name: "signup-email:ip", windowSeconds: 60 * 60, limit: 20 },
  /** Bitta manzildan email kodini tekshirish. Bitta kod 5 urinishdan keyin bazada yopiladi; bu — ko'p emailga terib ko'rishdan. */
  signupVerifyIp: { name: "signup-verify:ip", windowSeconds: 15 * 60, limit: 30 },
  /** Bitta manzildan email orqali tiklash havolasini so'rash (pochta serveri obro'si va boshqa odamlarga xat yog'dirish). */
  emailRecoveryIp: { name: "email-recovery:ip", windowSeconds: 60 * 60, limit: 10 },
  /** Bitta username/email uchun tiklash xati: hisob bor-yo'qligidan qat'i nazar bir xil hisoblanadi. */
  emailRecoveryAccount: { name: "email-recovery:account", windowSeconds: 60 * 60, limit: 3 },
  /** Bitta manzildan havola orqali yangi parol o'rnatish urinishlari (token 256 bit — bu shovqinni cheklaydi). */
  emailRecoveryCompleteIp: { name: "email-recovery-complete:ip", windowSeconds: 60 * 60, limit: 30 },
  /** Kirgan foydalanuvchi parolni o'zgartirayotganda noto'g'ri joriy parol (o'g'irlangan seans bilan terib topishdan). */
  changePasswordAccount: { name: "change-password:account", windowSeconds: 15 * 60, limit: 5 },
} as const satisfies Record<string, RateLimitRule>;

/**
 * IP bo'yicha qoida umumiy tarmoq (universitet NAT/proksi) uchun: chegara `scale` marta katta, nom va oyna o'sha (bazadagi
 * kalit o'zgarmaydi). `scale` — `clientNetworkFromHeaders` bergan `ipLimitScale`. Hisob bo'yicha qoidalar (parolni terib
 * topishdan himoya) hech qachon ko'paytirilmaydi.
 */
export function ipRule(rule: RateLimitRule, scale = 1): RateLimitRule {
  if (!rule.name.endsWith(":ip")) throw new Error(`ipRule faqat IP qoidasi uchun: ${rule.name}`);
  return scale === 1 ? rule : { ...rule, limit: rule.limit * scale };
}

/** Hisoblagich ishlamayapti (baza javob bermadi). Bunday holatda amal bajarilmaydi. */
export class RateLimitUnavailableError extends Error {
  constructor() {
    super("Urinishlar hisoblagichi javob bermadi");
    this.name = "RateLimitUnavailableError";
  }
}

export interface RateLimiter {
  /** Joriy oynadagi urinishlar soni; hisob o'zgarmaydi. */
  count(rule: RateLimitRule, subject: string): Promise<number>;
  /** Urinishni qayd etadi va yangi sonni qaytaradi. */
  record(rule: RateLimitRule, subject: string): Promise<number>;
}

/** Bazaga yoziladigan kalit: qoida va subyektdan (username yoki IP manzil) olingan xesh. */
export function rateLimitKey(rule: RateLimitRule, subject: string): string {
  return createHash("sha256").update(`${rule.name}|${subject}`).digest("hex");
}

/** Joriy oyna tugashiga qolgan vaqt: foydalanuvchiga "shuncha vaqtdan keyin urinib ko'ring" deyish uchun. */
export function secondsUntilWindowEnds(rule: RateLimitRule, nowMs: number = Date.now()): number {
  const elapsed = Math.floor(nowMs / 1000) % rule.windowSeconds;
  return rule.windowSeconds - elapsed;
}

/** `admin` — maxfiy kalitli mijoz (`createSupabaseAdminClient`). */
export function createRateLimiter(admin: SupabaseClient): RateLimiter {
  const hit = async (rule: RateLimitRule, subject: string, cost: number): Promise<number> => {
    const { data, error } = await admin.rpc("rate_limit_hit", {
      p_key: rateLimitKey(rule, subject),
      p_window_seconds: rule.windowSeconds,
      p_cost: cost,
    });
    if (error || typeof data !== "number") throw new RateLimitUnavailableError();
    return data;
  };
  return {
    count: (rule, subject) => hit(rule, subject, 0),
    record: async (rule, subject) => {
      const attempts = await hit(rule, subject, 1);
      // Oynada bir marta (birinchi rad etilgan urinishda): chegara haqiqiy foydalanuvchilarga tegayotganini ko'rish uchun
      // (masalan kampus NAT — RATE_LIMIT_SHARED_NETWORKS). Manzil va username jurnalga yozilmaydi.
      if (attempts === rule.limit + 1) console.error(`[pilla-web] auth.rate_limited rule=${rule.name} limit=${rule.limit}`);
      return attempts;
    },
  };
}
