import "server-only";
import { serverEnv } from "@/lib/env";
import { type LimitRule, SlidingWindowLimiter } from "@/lib/observation/rate-limit";
import { type AiHealth, type MentorLevel, type MentorOutcome, parseAiHealth, parseMentorReply } from "./mentor-shared";
import { takeLimit } from "@/lib/rate-limit/shared";
import { aiRequestHeaders } from "./signing";

const PATH = "/ai/mentor";
/** Lokal bepul model bir savolga bir necha daqiqa sarflashi mumkin (MENTOR-LIVE-CHECK: 40–220 s). */
const TIMEOUT_MS = 300_000;

/** Server xotirasidagi to'siq: AI xizmatining o'z chegarasidan oldin (daqiqasiga 3, soatiga 20 savol). */
export const MENTOR_RATE = {
  minute: { name: "ai-mentor-min", limit: 3, windowMs: 60_000 },
  hour: { name: "ai-mentor-hour", limit: 20, windowMs: 3_600_000 },
} as const satisfies Record<string, LimitRule>;

const holder = globalThis as unknown as { __pillaMentorLimiter?: SlidingWindowLimiter };
const limiter = (holder.__pillaMentorLimiter ??= new SlidingWindowLimiter());

export function mentorConfigured(): boolean {
  const env = serverEnv();
  return Boolean(env.AI_SERVICE_URL && env.AI_INTERNAL_SECRET);
}

/**
 * Bitta savol: imzolangan so'rov (foydalanuvchi id'si imzoda — xizmat budjetni shu bo'yicha yuritadi). Savol matni
 * jurnalga yozilmaydi; xato bo'lsa faqat holat turi.
 */
export async function askMentor(userId: string, question: string, level: MentorLevel): Promise<MentorOutcome> {
  const env = serverEnv();
  if (!env.AI_SERVICE_URL || !env.AI_INTERNAL_SECRET) return { ok: false, reason: "not_configured" };
  for (const rule of [MENTOR_RATE.minute, MENTOR_RATE.hour]) {
    if (!(await takeLimit(rule, userId, limiter)).ok) return { ok: false, reason: "limited" };
  }
  const body = JSON.stringify({ question, level });
  const headers = aiRequestHeaders({ secret: env.AI_INTERNAL_SECRET, method: "POST", path: PATH, query: "", userId, body });
  let response: Response;
  try {
    response = await fetch(new URL(PATH, env.AI_SERVICE_URL), {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.error(`[pilla-web] ai.mentor: ${error instanceof Error ? error.name : "fetch"}`);
    return { ok: false, reason: "unavailable" };
  }
  const json: unknown = await response.json().catch(() => null);
  const outcome = parseMentorReply(response.status, json);
  if (!outcome.ok) console.error(`[pilla-web] ai.mentor: status=${response.status} reason=${outcome.reason}`);
  return outcome;
}

/** Admin umumiy ko'rinishi uchun: xizmat ishlayaptimi (3 s ichida). Provayderga so'rov ketmaydi — pul sarflanmaydi. */
export async function aiHealth(): Promise<AiHealth> {
  const env = serverEnv();
  if (!env.AI_SERVICE_URL || !env.AI_INTERNAL_SECRET) return { state: "not_configured" };
  try {
    const response = await fetch(new URL("/ai/health", env.AI_SERVICE_URL), { cache: "no-store", signal: AbortSignal.timeout(3000) });
    return parseAiHealth(response.status, await response.json().catch(() => null));
  } catch {
    return { state: "down" };
  }
}
