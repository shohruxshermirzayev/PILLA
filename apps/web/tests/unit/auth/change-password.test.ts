import { describe, expect, it } from "vitest";
import { changePassword, type ChangePasswordDeps } from "@/lib/auth/change-password";
import { RATE_LIMITS } from "@/lib/auth/rate-limit";
import { fakeLimiter } from "../../support/fake-auth";

/** Kirgan foydalanuvchi parolini almashtirishi (src/lib/auth/change-password.ts). */
const USER = { id: "4c6d936b-eab3-4060-a3eb-006a411c6d9f", username: "aziza_k" };
const CURRENT = "Kitob-ochiq-2025";
const NEXT = "Daftar-yangi-2026";
const form = { currentPassword: CURRENT, password: NEXT, passwordConfirm: NEXT };

function deps(overrides: Partial<ChangePasswordDeps> = {}) {
  const calls: string[] = [];
  const limiter = fakeLimiter();
  const value: ChangePasswordDeps = {
    limiter,
    verifyPassword: async (password) => {
      calls.push("verify");
      return password === CURRENT ? "ok" : "invalid";
    },
    updatePassword: async () => {
      calls.push("update");
      return true;
    },
    endOtherSessions: async () => {
      calls.push("endOthers");
      return true;
    },
    ...overrides,
  };
  return { value, calls, limiter };
}

describe("parolni almashtirish", () => {
  it("to'g'ri joriy parol: yangi parol o'rnatiladi, boshqa seanslar tugatiladi", async () => {
    const d = deps();
    expect(await changePassword(d.value, USER, form)).toEqual({ ok: true, value: { otherSessionsEnded: true } });
    expect(d.calls).toEqual(["verify", "update", "endOthers"]);
  });

  it("maydonlar: bo'sh, qoidaga zid, joriy bilan bir xil, takror mos emas — Auth'ga murojaat yo'q", async () => {
    const check = async (raw: Record<string, string>, fields: Record<string, string>) => {
      const d = deps();
      expect(await changePassword(d.value, USER, raw)).toEqual({ ok: false, code: "INVALID_INPUT", fields });
      expect(d.calls).toEqual([]);
    };
    await check({}, { currentPassword: "required", password: "required", passwordConfirm: "required" });
    await check({ ...form, password: "qisqa", passwordConfirm: "qisqa" }, { password: "too_short" });
    await check({ ...form, password: "1234567890", passwordConfirm: "1234567890" }, { password: "too_common" });
    await check({ ...form, password: USER.username, passwordConfirm: USER.username }, { password: "too_short" });
    await check({ ...form, password: CURRENT, passwordConfirm: CURRENT }, { password: "same_as_current" });
    await check({ ...form, passwordConfirm: "Daftar-yangi-2027" }, { passwordConfirm: "mismatch" });
  });

  it("noto'g'ri joriy parol: parol o'zgarmaydi, urinish hisoblanadi", async () => {
    const d = deps();
    const result = await changePassword(d.value, USER, { ...form, currentPassword: "Notogri-parol-1" });
    expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { currentPassword: "invalid_current" } });
    expect(d.calls).toEqual(["verify"]);
    expect(d.limiter.counts.get(`${RATE_LIMITS.changePasswordAccount.name}|${USER.id}`)).toBe(1);
  });

  it("chegaraga yetilgan: joriy parol tekshirilmaydi ham — to'g'ri parol bilan ham", async () => {
    const d = deps();
    d.limiter.set(RATE_LIMITS.changePasswordAccount, USER.id, RATE_LIMITS.changePasswordAccount.limit);
    const result = await changePassword(d.value, USER, form);
    expect(result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(d.calls).toEqual([]);
  });

  it("haddan uzun joriy parol Auth'ga yuborilmaydi, lekin urinish sifatida hisoblanadi", async () => {
    const d = deps();
    const result = await changePassword(d.value, USER, { ...form, currentPassword: "x".repeat(100) });
    expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { currentPassword: "invalid_current" } });
    expect(d.calls).toEqual([]);
  });

  it("xizmat ishlamasa — UNAVAILABLE; parol o'zgargach seanslarni tugatib bo'lmasa — baribir muvaffaqiyat", async () => {
    expect(await changePassword(deps({ verifyPassword: async () => "unavailable" }).value, USER, form)).toEqual({ ok: false, code: "UNAVAILABLE" });
    expect(await changePassword(deps({ updatePassword: async () => false }).value, USER, form)).toEqual({ ok: false, code: "UNAVAILABLE" });
    const broken = deps();
    broken.limiter.breakDown();
    expect(await changePassword(broken.value, USER, form)).toEqual({ ok: false, code: "UNAVAILABLE" });
    expect(await changePassword(deps({ endOtherSessions: async () => false }).value, USER, form)).toEqual({
      ok: true,
      value: { otherSessionsEnded: false },
    });
  });
});
