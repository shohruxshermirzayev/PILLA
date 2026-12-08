import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRateLimiter,
  ipRule,
  RATE_LIMITS,
  rateLimitKey,
  RateLimitUnavailableError,
  secondsUntilWindowEnds,
} from "@/lib/auth/rate-limit";

describe("urinishlar chegarasi", () => {
  describe("kalit", () => {
    it("bazaga xesh yoziladi: username ham, IP manzil ham ochiq ko'rinmaydi", () => {
      const key = rateLimitKey(RATE_LIMITS.signInAccount, "aziza_k");
      expect(key).toMatch(/^[0-9a-f]{64}$/);
      expect(key).not.toContain("aziza");
      expect(rateLimitKey(RATE_LIMITS.signInIp, "203.0.113.7")).not.toContain("203");
    });

    it("bir xil qoida va subyekt — bir xil kalit", () => {
      expect(rateLimitKey(RATE_LIMITS.signInAccount, "aziza_k")).toBe(rateLimitKey(RATE_LIMITS.signInAccount, "aziza_k"));
    });

    it("turli qoida yoki turli subyekt — turli kalit", () => {
      const keys = new Set([
        rateLimitKey(RATE_LIMITS.signInAccount, "aziza_k"),
        rateLimitKey(RATE_LIMITS.signInAccount, "sardor"),
        rateLimitKey(RATE_LIMITS.signInPair, "aziza_k"),
        rateLimitKey(RATE_LIMITS.signInIp, "aziza_k"),
        rateLimitKey(RATE_LIMITS.registerIp, "aziza_k"),
        rateLimitKey(RATE_LIMITS.usernameCheckIp, "aziza_k"),
      ]);
      expect(keys.size).toBe(6);
    });
  });

  describe("chegaralar", () => {
    it("hisob bo'yicha chegara IP bo'yicha chegaradan qattiq (docs/SECURITY_AND_PRIVACY.md §2)", () => {
      expect(RATE_LIMITS.signInPair.limit).toBeLessThan(RATE_LIMITS.signInAccount.limit);
      expect(RATE_LIMITS.signInAccount.limit).toBeLessThan(RATE_LIMITS.signInIp.limit);
    });

    it("har bir oyna bazadagi funksiya qabul qiladigan oraliqda (1 soniyadan 1 kungacha)", () => {
      for (const rule of Object.values(RATE_LIMITS)) {
        expect(rule.windowSeconds).toBeGreaterThanOrEqual(1);
        expect(rule.windowSeconds).toBeLessThanOrEqual(86_400);
        expect(rule.limit).toBeGreaterThan(0);
      }
    });

    it("qoida nomlari takrorlanmaydi", () => {
      const names = Object.values(RATE_LIMITS).map((rule) => rule.name);
      expect(new Set(names).size).toBe(names.length);
    });
  });

  describe("umumiy tarmoq uchun IP chegarasi (H2)", () => {
    it("chegara ko'paytiriladi; nom va oyna o'zgarmaydi (bazadagi kalit o'sha)", () => {
      const rule = ipRule(RATE_LIMITS.registerIp, 20);
      expect(rule).toEqual({ name: "register:ip", windowSeconds: 3600, limit: 1200 });
      expect(rateLimitKey(rule, "203.0.113.7")).toBe(rateLimitKey(RATE_LIMITS.registerIp, "203.0.113.7"));
    });

    it("ko'paytuvchi berilmasa yoki 1 bo'lsa — asl qoida", () => {
      expect(ipRule(RATE_LIMITS.signInIp)).toBe(RATE_LIMITS.signInIp);
      expect(ipRule(RATE_LIMITS.signInIp, 1)).toBe(RATE_LIMITS.signInIp);
    });

    it("hisob bo'yicha qoidalar ko'paytirilmaydi", () => {
      expect(() => ipRule(RATE_LIMITS.signInAccount, 20)).toThrowError(/ip/);
    });
  });

  describe("oyna tugashiga qolgan vaqt", () => {
    const rule = { name: "test", windowSeconds: 900, limit: 5 };

    it("oyna boshida to'liq oyna, oxirida bir soniya", () => {
      expect(secondsUntilWindowEnds(rule, Date.UTC(2026, 10, 30, 12, 0, 0))).toBe(900);
      expect(secondsUntilWindowEnds(rule, Date.UTC(2026, 10, 30, 12, 14, 59))).toBe(1);
      expect(secondsUntilWindowEnds(rule, Date.UTC(2026, 10, 30, 12, 15, 0))).toBe(900);
    });

    it("oyna o'rtasida qolgan qismi", () => {
      expect(secondsUntilWindowEnds(rule, Date.UTC(2026, 10, 30, 12, 5, 30))).toBe(570);
    });
  });

  describe("hisoblagich (baza funksiyasi orqali)", () => {
    const fakeAdmin = (response: { data?: unknown; error?: unknown }) => {
      const calls: { name: string; args: Record<string, unknown> }[] = [];
      const client = {
        rpc: async (name: string, args: Record<string, unknown>) => {
          calls.push({ name, args });
          return { data: response.data ?? null, error: response.error ?? null };
        },
      };
      return { client: client as unknown as SupabaseClient, calls };
    };

    it("urinishni qayd etish: kalit xeshi, oyna va 1 qiymati bilan chaqiradi", async () => {
      const { client, calls } = fakeAdmin({ data: 3 });
      expect(await createRateLimiter(client).record(RATE_LIMITS.signInAccount, "aziza_k")).toBe(3);
      expect(calls).toEqual([
        {
          name: "rate_limit_hit",
          args: { p_key: rateLimitKey(RATE_LIMITS.signInAccount, "aziza_k"), p_window_seconds: 900, p_cost: 1 },
        },
      ]);
    });

    it("sanash: 0 qiymati bilan chaqiradi — hisob o'zgarmaydi", async () => {
      const { client, calls } = fakeAdmin({ data: 0 });
      expect(await createRateLimiter(client).count(RATE_LIMITS.signInPair, "aziza_k|203.0.113.7")).toBe(0);
      expect(calls[0]!.args.p_cost).toBe(0);
    });

    describe("chegaradan oshish jurnalga yoziladi", () => {
      afterEach(() => vi.restoreAllMocks());

      it("faqat birinchi oshgan urinishda: qoida nomi va chegara; manzil va username yozilmaydi", async () => {
        const logged: string[] = [];
        vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
        const rule = ipRule(RATE_LIMITS.registerIp, 20);
        for (const data of [1199, 1200, 1201, 1202]) await createRateLimiter(fakeAdmin({ data }).client).record(rule, "203.0.113.7");
        expect(logged).toEqual(["[pilla-web] auth.rate_limited rule=register:ip limit=1200"]);
      });

      it("sanash (count) jurnalga yozmaydi", async () => {
        const logged: string[] = [];
        vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
        await createRateLimiter(fakeAdmin({ data: 6 }).client).count(RATE_LIMITS.signInPair, "aziza_k|203.0.113.7");
        expect(logged).toEqual([]);
      });
    });

    it("baza xato qaytarsa yoki javob son bo'lmasa — hisoblagich ishlamayapti deb hisoblanadi", async () => {
      for (const response of [{ error: { code: "XX000" } }, { data: null }, { data: "3" }]) {
        const limiter = createRateLimiter(fakeAdmin(response).client);
        await expect(limiter.record(RATE_LIMITS.signInIp, "203.0.113.7")).rejects.toBeInstanceOf(RateLimitUnavailableError);
      }
    });
  });
});
