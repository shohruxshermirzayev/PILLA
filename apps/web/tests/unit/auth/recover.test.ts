import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RATE_LIMITS } from "@/lib/auth/rate-limit";
import { recoverPassword } from "@/lib/auth/recover";
import { fakeAdminClient, fakeLimiter } from "../../support/fake-auth";

const USER_ID = "0191d2f0-7b5e-7c1a-9f3e-0123456789ab";
const IP = "203.0.113.7";
const CODE = "ABCD-EFGH-JKLM";
const PASSWORD = "Kitob-daftar-7";
const form = { username: " Aziza_K ", code: CODE, password: PASSWORD, passwordConfirm: PASSWORD };

describe("parolni tiklash kodi bilan yangilash", () => {
  let logged: string[];

  beforeEach(() => {
    logged = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("to'g'ri kod: parol yangilanadi va barcha seanslar tugatiladi", async () => {
    const admin = fakeAdminClient({ rpc: { consume_recovery_code: { data: USER_ID } } });
    const result = await recoverPassword({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form);
    expect(result).toEqual({ ok: true, value: { userId: USER_ID } });
    expect(admin.calls.map((call) => call.method)).toEqual(["rpc:consume_recovery_code", "updateUserById", "rpc:revoke_user_sessions"]);
    expect(admin.calls[0]!.args).toEqual({ p_username: "aziza_k", p_code: CODE });
    expect(admin.calls[1]!.args).toEqual({ id: USER_ID, attributes: { password: PASSWORD } });
    expect(admin.calls[2]!.args).toEqual({ p_user_id: USER_ID });
  });

  it("bo'sh maydonlar va mos kelmagan parol: kod ishlatilmaydi", async () => {
    const admin = fakeAdminClient();
    const empty = await recoverPassword({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, {});
    expect(empty).toMatchObject({ ok: false, code: "INVALID_INPUT", fields: { username: "required", code: "required", password: "required" } });
    const mismatch = await recoverPassword({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, { ...form, passwordConfirm: "boshqa" });
    expect(mismatch).toMatchObject({ ok: false, code: "INVALID_INPUT", fields: { passwordConfirm: "mismatch" } });
    expect(admin.calls).toEqual([]);
  });

  it("zaif parol kodni ishlatib yubormaydi", async () => {
    const admin = fakeAdminClient();
    const short = await recoverPassword({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, { ...form, password: "qisqa", passwordConfirm: "qisqa" });
    expect(short).toMatchObject({ ok: false, code: "INVALID_INPUT", fields: { password: "too_short" } });
    const sameAsName = await recoverPassword(
      { admin: admin.client, limiter: fakeLimiter(), clientIp: IP },
      { ...form, password: "aziza_k2004", passwordConfirm: "aziza_k2004" },
    );
    expect(sameAsName).toMatchObject({ ok: false, fields: { password: "same_as_username" } });
    expect(admin.calls).toEqual([]);
  });

  it("noto'g'ri, eskirgan yoki begona kod: bir xil javob, urinish sanaladi, parol o'zgarmaydi", async () => {
    const admin = fakeAdminClient({ rpc: { consume_recovery_code: { data: null } } });
    const limiter = fakeLimiter();
    const result = await recoverPassword({ admin: admin.client, limiter, clientIp: IP }, form);
    expect(result).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    expect(admin.calls.map((call) => call.method)).toEqual(["rpc:consume_recovery_code"]);
    expect(limiter.counts.get(`${RATE_LIMITS.recoverAccount.name}|aziza_k`)).toBe(1);
    expect(limiter.counts.get(`${RATE_LIMITS.recoverIp.name}|${IP}`)).toBe(1);
  });

  it("shaklan mumkin bo'lmagan kod yoki username: bazaga murojaat yo'q, javob odatdagidek", async () => {
    const admin = fakeAdminClient();
    const limiter = fakeLimiter();
    const shortCode = await recoverPassword({ admin: admin.client, limiter, clientIp: IP }, { ...form, code: "ABCD-EFGH" });
    const badName = await recoverPassword({ admin: admin.client, limiter, clientIp: IP }, { ...form, username: "1x" });
    expect(shortCode).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    expect(badName).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    expect(admin.calls).toEqual([]);
  });

  it("hisob chegarasiga yetilgan: to'g'ri kod ham tekshirilmaydi", async () => {
    const admin = fakeAdminClient({ rpc: { consume_recovery_code: { data: USER_ID } } });
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.recoverAccount, "aziza_k", RATE_LIMITS.recoverAccount.limit);
    const result = await recoverPassword({ admin: admin.client, limiter, clientIp: IP }, form);
    expect(result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect((result as { retryAfterSeconds?: number }).retryAfterSeconds).toBeGreaterThan(0);
    expect(admin.calls).toEqual([]);
  });

  it("manzil chegarasidan oshgan: kod tekshirilmaydi", async () => {
    const admin = fakeAdminClient({ rpc: { consume_recovery_code: { data: USER_ID } } });
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.recoverIp, IP, RATE_LIMITS.recoverIp.limit);
    const result = await recoverPassword({ admin: admin.client, limiter, clientIp: IP }, form);
    expect(result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(admin.calls).toEqual([]);
  });

  it("umumiy tarmoq (universitet NAT): manzil chegarasi ko'paytuvchi bilan", async () => {
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.recoverIp, IP, RATE_LIMITS.recoverIp.limit);
    const admin = fakeAdminClient({ rpc: { consume_recovery_code: { data: USER_ID } } });
    expect(await recoverPassword({ admin: admin.client, limiter, clientIp: IP, ipLimitScale: 20 }, form)).not.toMatchObject({ code: "RATE_LIMITED" });
    expect(admin.calls.length).toBeGreaterThan(0);
    limiter.set(RATE_LIMITS.recoverIp, IP, RATE_LIMITS.recoverIp.limit * 20);
    const blocked = fakeAdminClient({ rpc: { consume_recovery_code: { data: USER_ID } } });
    expect(await recoverPassword({ admin: blocked.client, limiter, clientIp: IP, ipLimitScale: 20 }, form)).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(blocked.calls).toEqual([]);
  });

  it("hisoblagich ishlamasa amal bajarilmaydi", async () => {
    const admin = fakeAdminClient({ rpc: { consume_recovery_code: { data: USER_ID } } });
    const limiter = fakeLimiter();
    limiter.breakDown();
    const result = await recoverPassword({ admin: admin.client, limiter, clientIp: IP }, form);
    expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
    expect(admin.calls).toEqual([]);
  });

  it("baza xatosi: UNAVAILABLE, jurnalga faqat texnik kod (username, kod, parolsiz)", async () => {
    const admin = fakeAdminClient({ rpc: { consume_recovery_code: { error: { code: "XX000", message: "aziza_k ABCD" }, status: 500 } } });
    const result = await recoverPassword({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form);
    expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
    const log = logged.join("\n");
    expect(log).toContain("auth.recover.consume");
    for (const secret of ["aziza_k", "ABCD", PASSWORD, IP]) expect(log).not.toContain(secret);
  });

  it("Auth parolni yangilay olmasa: UNAVAILABLE, seanslarga tegilmaydi", async () => {
    const admin = fakeAdminClient({
      rpc: { consume_recovery_code: { data: USER_ID } },
      updateUserById: { error: { status: 500, code: "unexpected_failure" } },
    });
    const result = await recoverPassword({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form);
    expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
    expect(admin.calls.map((call) => call.method)).toEqual(["rpc:consume_recovery_code", "updateUserById"]);
  });

  it("seanslarni tugatish yiqilsa: bir marta qayta uriniladi; parol o'rnatilgani uchun javob muvaffaqiyatli, xato jurnalda", async () => {
    const admin = fakeAdminClient({
      rpc: { consume_recovery_code: { data: USER_ID }, revoke_user_sessions: { error: { code: "XX000" }, status: 500 } },
    });
    const result = await recoverPassword({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form);
    expect(result).toEqual({ ok: true, value: { userId: USER_ID } });
    expect(admin.calls.filter((call) => call.method === "rpc:revoke_user_sessions")).toHaveLength(2);
    expect(logged.join("\n")).toContain("auth.recover.revoke_sessions");
  });
});
