import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { rateLimitKey } from "@/lib/auth/rate-limit";
import { SlidingWindowLimiter } from "@/lib/observation/rate-limit";
import { type SharedLimitDeps, takeLimit, windowSeconds } from "@/lib/rate-limit/shared";

const rule = { name: "ch-write", limit: 2, windowMs: 60_000 };

/** Bazadagi `rate_limit_hit` o'rnida: kalit bo'yicha sobit oyna hisobi (bir nechta `web` nusxasi bitta hisobni ko'radi). */
function fakeDb(fail = false) {
  const counts = new Map<string, number>();
  const calls: Record<string, unknown>[] = [];
  const admin = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, ...args });
      if (fail) return { data: null, error: { message: "down" } };
      const key = `${String(args.p_key)}|${String(args.p_window_seconds)}`;
      const next = (counts.get(key) ?? 0) + Number(args.p_cost);
      counts.set(key, next);
      return { data: next, error: null };
    },
  } as unknown as SupabaseClient;
  return { admin, calls };
}

function deps(store: "memory" | "database", admin: SupabaseClient, logs: string[] = []): SharedLimitDeps {
  return { store, admin: () => admin, now: () => 90_000, log: (message) => logs.push(message) };
}

describe("takeLimit — modullar so'rov chegarasi", () => {
  it("memory: hisob faqat shu jarayon xotirasida, bazaga murojaat yo'q", async () => {
    const db = fakeDb();
    const local = new SlidingWindowLimiter(100, () => 0);
    expect((await takeLimit(rule, "u1", local, deps("memory", db.admin))).ok).toBe(true);
    expect((await takeLimit(rule, "u1", local, deps("memory", db.admin))).ok).toBe(true);
    expect((await takeLimit(rule, "u1", local, deps("memory", db.admin))).ok).toBe(false);
    expect(db.calls).toHaveLength(0);
  });

  it("database: ikki nusxa (alohida xotira) bitta umumiy hisobni ko'radi", async () => {
    const db = fakeDb();
    const instanceA = new SlidingWindowLimiter(100, () => 0);
    const instanceB = new SlidingWindowLimiter(100, () => 0);
    expect((await takeLimit(rule, "u1", instanceA, deps("database", db.admin))).ok).toBe(true);
    expect((await takeLimit(rule, "u1", instanceB, deps("database", db.admin))).ok).toBe(true);
    const third = await takeLimit(rule, "u1", instanceA, deps("database", db.admin));
    expect(third.ok).toBe(false);
    // 90 s: 60 soniyalik oynaning 30-soniyasi — keyingi oynagacha 30 s.
    if (!third.ok) expect(third.retryAfterMs).toBe(30_000);
    // Boshqa foydalanuvchining hisobi alohida.
    expect((await takeLimit(rule, "u2", instanceB, deps("database", db.admin))).ok).toBe(true);
    // Xotiradagi hisoblagichlarga tegilmagan.
    expect(instanceA.size + instanceB.size).toBe(0);
  });

  it("database: bazaga kalitning xeshi yoziladi — foydalanuvchi id'si ochiq emas", async () => {
    const db = fakeDb();
    await takeLimit(rule, "user-123", new SlidingWindowLimiter(), deps("database", db.admin));
    const call = db.calls[0];
    expect(call).toMatchObject({ name: "rate_limit_hit", p_window_seconds: 60, p_cost: 1 });
    expect(call.p_key).toBe(rateLimitKey({ name: "web:ch-write", windowSeconds: 60, limit: 2 }, "user-123"));
    expect(String(call.p_key)).not.toContain("user-123");
  });

  it("database javob bermasa — so'rov to'xtatilmaydi, xotiradagi hisobga o'tiladi va jurnalga kod yoziladi", async () => {
    const db = fakeDb(true);
    const logs: string[] = [];
    const local = new SlidingWindowLimiter(100, () => 0);
    expect((await takeLimit(rule, "u1", local, deps("database", db.admin, logs))).ok).toBe(true);
    expect((await takeLimit(rule, "u1", local, deps("database", db.admin, logs))).ok).toBe(true);
    expect((await takeLimit(rule, "u1", local, deps("database", db.admin, logs))).ok).toBe(false);
    expect(logs).toEqual(Array(3).fill("rate_limit.store_unavailable: ch-write"));
  });

  it("oyna bazadagi chegaraga (1 s … 1 kun) moslanadi", () => {
    expect(windowSeconds({ name: "a", limit: 1, windowMs: 500 })).toBe(1);
    expect(windowSeconds({ name: "a", limit: 1, windowMs: 10 * 60_000 })).toBe(600);
    expect(windowSeconds({ name: "a", limit: 1, windowMs: 3 * 86_400_000 })).toBe(86_400);
  });
});
