import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rateLimitKey } from "@/lib/auth/rate-limit";
import { serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { LimitRule, SlidingWindowLimiter } from "@/lib/observation/rate-limit";

/**
 * Modullar so'rov chegarasi uchun hisob qayerda yuritiladi (`RATE_LIMIT_STORE`).
 *
 * - `memory` (standart): har bir `web` jarayoni o'z xotirasida (`SlidingWindowLimiter`). Bitta `web` nusxasi uchun aniq
 *   va bazaga qo'shimcha yuklama bermaydi. Bir nechta nusxada chegara nusxalar soniga ko'payadi.
 * - `database`: hisob bazada (`public.rate_limit_hit`, auth cheklagichi bilan bir jadval): barcha nusxalar bitta hisobni
 *   ko'radi. Har bir cheklangan so'rovga bitta baza chaqiruvi qo'shiladi. `SUPABASE_SECRET_KEY` shart.
 *
 * Baza javob bermasa so'rov to'xtatilmaydi — shu jarayonning xotiradagi hisobiga o'tiladi (jurnalda
 * `rate_limit.store_unavailable`). Bu chegaralar foydalanuvchini emas, tsikldagi so'rovlar oqimini to'xtatish uchun:
 * hisoblagich buzilgani sababli butun sayt ishlamay qolmasligi kerak. Kirish urinishlari kabi xavfsizlik chegaralari
 * (`lib/auth/rate-limit.ts`) doim bazada va baza javob bermasa amal bajarilmaydi — ular bunga tegishli emas.
 */
export type LimitOutcome = { ok: true } | { ok: false; retryAfterMs: number };

export interface SharedLimitDeps {
  store: "memory" | "database";
  /** Maxfiy kalitli mijoz (faqat `database` uchun). */
  admin: () => SupabaseClient;
  now: () => number;
  log: (message: string) => void;
}

let cachedAdmin: SupabaseClient | undefined;

function defaultDeps(): SharedLimitDeps {
  return {
    store: serverEnv().RATE_LIMIT_STORE ?? "memory",
    admin: () => (cachedAdmin ??= createSupabaseAdminClient()),
    now: Date.now,
    log: (message) => console.error(`[pilla-web] ${message}`),
  };
}

/** Oyna soniyalarda (baza funksiyasi 1 soniyadan 1 kungacha qabul qiladi). */
export function windowSeconds(rule: LimitRule): number {
  return Math.min(86_400, Math.max(1, Math.ceil(rule.windowMs / 1000)));
}

/**
 * So'rovni hisoblaydi. `local` — shu modulning xotiradagi hisoblagichi (`memory` rejimida va baza javob bermaganda).
 * `database` rejimida oyna sobit (bazadagi auth cheklagichi kabi), `memory` rejimida — sirpanuvchi.
 */
export async function takeLimit(
  rule: LimitRule,
  subject: string,
  local: SlidingWindowLimiter,
  deps: SharedLimitDeps = defaultDeps(),
): Promise<LimitOutcome> {
  if (deps.store !== "database") return local.take(rule, subject);
  const seconds = windowSeconds(rule);
  try {
    const { data, error } = await deps.admin().rpc("rate_limit_hit", {
      p_key: rateLimitKey({ name: `web:${rule.name}`, windowSeconds: seconds, limit: rule.limit }, subject),
      p_window_seconds: seconds,
      p_cost: 1,
    });
    if (error || typeof data !== "number") throw new Error("rate_limit_hit");
    if (data <= rule.limit) return { ok: true };
    const elapsed = Math.floor(deps.now() / 1000) % seconds;
    return { ok: false, retryAfterMs: Math.max(1000, (seconds - elapsed) * 1000) };
  } catch {
    deps.log(`rate_limit.store_unavailable: ${rule.name}`);
    return local.take(rule, subject);
  }
}
