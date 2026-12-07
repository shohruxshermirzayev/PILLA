import { describe, expect, it } from "vitest";
import { isMentorLevel, parseAiHealth, parseMentorReply } from "@/lib/ai/mentor-shared";
import { parseServerEnv } from "@/lib/env";

/** AI mentor javobi (apps/ai `MentorResult.payload`) → veb natijasi. Hech narsa uydirilmaydi, shubhada xavfsiz tomonga. */
const reply = (extra: Record<string, unknown> = {}) => ({
  answer: "Ot predmet nomini bildiradi.",
  agents_used: ["orchestrator", "linguistics", "auditor"],
  audit: { verdict: "accept", cycles: 0, resolved: true, needs_human_review: false },
  grounded: false,
  unsourced_claims: [],
  warnings: [],
  open_questions: [],
  grade_request: false,
  official: false,
  prompt_status: "approved",
  ...extra,
});

describe("parseMentorReply", () => {
  it("tasdiqlangan promptli, auditdan o'tgan javob", () => {
    const outcome = parseMentorReply(200, reply());
    expect(outcome).toEqual({
      ok: true,
      value: {
        answer: "Ot predmet nomini bildiradi.",
        agents: ["orchestrator", "linguistics", "auditor"],
        approved: true,
        needsHumanReview: false,
        cycles: 0,
        grounded: false,
        unsourcedClaims: [],
        warnings: [],
        openQuestions: [],
        gradeRequest: false,
        simulated: false,
      },
    });
  });

  it("sinov (soxta) provayderi javobi ochiq belgilanadi; haqiqiy provayder va noma'lum qiymat — yo'q", () => {
    const fake = parseMentorReply(200, reply({ provider: "fake" }));
    expect(fake.ok && fake.value.simulated).toBe(true);
    for (const provider of ["claude", "ollama", undefined, "FAKE"]) {
      const outcome = parseMentorReply(200, reply({ provider }));
      expect(outcome.ok && outcome.value.simulated).toBe(false);
    }
  });

  it("qoralama prompt — sinov rejimi; noma'lum holat ham tasdiqlangan deb hisoblanmaydi", () => {
    for (const status of ["draft", "mixed", undefined, "APPROVED"]) {
      const outcome = parseMentorReply(200, reply({ prompt_status: status }));
      expect(outcome.ok && outcome.value.approved).toBe(false);
    }
  });

  it("auditor hal qilmagan yoki audit maydoni yo'q bo'lsa — inson ko'rigi kerak", () => {
    const unresolved = parseMentorReply(200, reply({ audit: { needs_human_review: true, cycles: 2 } }));
    expect(unresolved.ok && [unresolved.value.needsHumanReview, unresolved.value.cycles]).toEqual([true, 2]);
    const missing = parseMentorReply(200, reply({ audit: undefined }));
    expect(missing.ok && missing.value.needsHumanReview).toBe(true);
  });

  it("noma'lum agent nomlari, bo'sh va matn bo'lmagan da'volar tashlanadi", () => {
    const outcome = parseMentorReply(200, reply({ agents_used: ["linguistics", "hacker", "linguistics", 5], unsourced_claims: ["A", "", 3, "B"] }));
    expect(outcome.ok && outcome.value.agents).toEqual(["linguistics"]);
    expect(outcome.ok && outcome.value.unsourcedClaims).toEqual(["A", "B"]);
  });

  it("xizmat holatlari foydalanuvchi uchun sababga aylanadi, ichki matn chiqmaydi", () => {
    expect(parseMentorReply(503, { detail: "prompt_not_approved" })).toEqual({ ok: false, reason: "not_approved" });
    expect(parseMentorReply(503, { detail: "ai_not_ready" })).toEqual({ ok: false, reason: "unavailable" });
    expect(parseMentorReply(429, { detail: "budget_exceeded" })).toEqual({ ok: false, reason: "limited" });
    // Bepul AI tarifining umumiy kunlik kvotasi tugagan — alohida, tushunarli xabar.
    expect(parseMentorReply(429, { detail: "ai_quota_exhausted" })).toEqual({ ok: false, reason: "quota" });
    expect(parseMentorReply(502, { detail: "provider_unavailable" })).toEqual({ ok: false, reason: "unavailable" });
    expect(parseMentorReply(401, null)).toEqual({ ok: false, reason: "unavailable" });
    expect(parseMentorReply(422, { detail: [] })).toEqual({ ok: false, reason: "invalid" });
  });

  it("200 lekin javob matni yo'q yoki buzilgan — invalid", () => {
    expect(parseMentorReply(200, null)).toEqual({ ok: false, reason: "invalid" });
    expect(parseMentorReply(200, "<html>")).toEqual({ ok: false, reason: "invalid" });
    expect(parseMentorReply(200, reply({ answer: "  " }))).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("mentor sozlamalari", () => {
  const base = { SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_0123456789abcdef" };

  it("daraja faqat ruxsat etilgan qiymatlardan", () => {
    expect(["beginner", "intermediate", "advanced"].every(isMentorLevel)).toBe(true);
    expect(isMentorLevel("expert")).toBe(false);
  });

  it("AI manzili va sir ixtiyoriy; sir qisqa bo'lsa muhit rad etiladi", () => {
    expect(parseServerEnv(base).AI_SERVICE_URL).toBeUndefined();
    expect(parseServerEnv({ ...base, AI_SERVICE_URL: "http://127.0.0.1:8000", AI_INTERNAL_SECRET: "x".repeat(32) }).AI_SERVICE_URL).toBe("http://127.0.0.1:8000");
    expect(() => parseServerEnv({ ...base, AI_INTERNAL_SECRET: "qisqa" })).toThrow();
    expect(() => parseServerEnv({ ...base, AI_SERVICE_URL: "ftp://ai" })).toThrow();
  });
});

describe("parseAiHealth", () => {
  const health = { status: "ok", service: "pilla-ai", ready: true, internal_auth: "configured", primary: "ollama", fallback: null, draft_prompts_allowed: true };

  it("ishlayotgan xizmat: provayder nomi, qoralama promptlar, imzo", () => {
    expect(parseAiHealth(200, health)).toEqual({ state: "ready", primary: "ollama", fallback: null, draftPrompts: true, internalAuth: true });
    expect(parseAiHealth(200, { ...health, ready: false, internal_auth: "not_configured", primary: null })).toEqual({
      state: "not_ready",
      primary: null,
      fallback: null,
      draftPrompts: true,
      internalAuth: false,
    });
  });

  it("noma'lum provayder nomi ko'rsatilmaydi; boshqa xizmat yoki xato — ishlamayapti", () => {
    expect(parseAiHealth(200, { ...health, primary: "<script>" })).toMatchObject({ primary: null });
    expect(parseAiHealth(200, { ...health, service: "other" })).toEqual({ state: "down" });
    expect(parseAiHealth(503, health)).toEqual({ state: "down" });
    expect(parseAiHealth(200, null)).toEqual({ state: "down" });
  });
});
