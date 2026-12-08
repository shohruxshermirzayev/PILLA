import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RATE_LIMITS } from "@/lib/auth/rate-limit";
import { registerAccount } from "@/lib/auth/register";
import { normalizeSignupCode, requestSignupCode, signupTicketEmail, verifySignupCode } from "@/lib/auth/signup-email";
import type { MailMessage } from "@/lib/email/mailer";
import { fakeAdminClient, fakeLimiter } from "../../support/fake-auth";

const IP = "203.0.113.7";
const TICKET = "a".repeat(64);

function fakeMailer(fail = false) {
  const sent: MailMessage[] = [];
  return {
    sent,
    mailer: {
      async send(message: MailMessage) {
        if (fail) throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ESOCKET" });
        sent.push(message);
      },
    },
  };
}

const compose = (kind: "code" | "taken", data: { code?: string }): MailMessage => ({
  to: "",
  subject: kind,
  text: kind === "code" ? `kod ${data.code}` : "hisobingiz bor",
});

describe("ro'yxatdan o'tish: email kodi (server qatlami)", () => {
  let logged: string[];
  beforeEach(() => {
    logged = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
  });
  afterEach(() => vi.restoreAllMocks());

  it("kod so'raladi: email me'yorlashtiriladi, xat shu manzilga kod bilan ketadi, IP hisoblanadi", async () => {
    const admin = fakeAdminClient({ rpc: { signup_email_issue: { data: [{ status: "sent", code: "042517", retry_after: null }] } } });
    const limiter = fakeLimiter();
    const mail = fakeMailer();
    const result = await requestSignupCode({ admin: admin.client, limiter, clientIp: IP, mailer: mail.mailer, compose }, { email: "  Aziza@Example.UZ " });
    expect(result).toEqual({ ok: true, value: { email: "aziza@example.uz" } });
    expect(admin.calls).toEqual([{ method: "rpc:signup_email_issue", args: { p_email: "aziza@example.uz" } }]);
    expect(mail.sent).toEqual([{ to: "aziza@example.uz", subject: "code", text: "kod 042517" }]);
    expect(limiter.calls).toEqual([`record:${RATE_LIMITS.signupEmailIp.name}|${IP}`]);
  });

  it("band email: kod emas, «hisobingiz bor» xati; sahifadagi javob «yuborildi» bilan bir xil (email borligi oshkor bo'lmaydi)", async () => {
    const admin = fakeAdminClient({ rpc: { signup_email_issue: { data: [{ status: "taken", code: null, retry_after: null }] } } });
    const mail = fakeMailer();
    const result = await requestSignupCode({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP, mailer: mail.mailer, compose }, { email: "band@example.uz" });
    expect(result).toEqual({ ok: true, value: { email: "band@example.uz" } });
    expect(mail.sent.map((message) => message.subject)).toEqual(["taken"]);
    expect(mail.sent[0]!.text).not.toMatch(/[0-9]{6}/);
  });

  it("noto'g'ri, bo'sh, texnik domenli email bazaga bormaydi", async () => {
    const admin = fakeAdminClient();
    const deps = { admin: admin.client, limiter: fakeLimiter(), clientIp: IP, mailer: fakeMailer().mailer, compose };
    expect(await requestSignupCode(deps, { email: "" })).toEqual({ ok: false, code: "INVALID_INPUT", fields: { email: "required" } });
    expect(await requestSignupCode(deps, { email: "emas-email" })).toEqual({ ok: false, code: "INVALID_INPUT", fields: { email: "invalid" } });
    expect(await requestSignupCode(deps, { email: "ali@users.pilla.invalid" })).toEqual({ ok: false, code: "INVALID_INPUT", fields: { email: "invalid" } });
    expect(admin.calls).toEqual([]);
  });

  it("chegara: bazadagi 60 soniya/soatiga 5 → RATE_LIMITED (qolgan vaqt bilan); IP chegarasi → bazaga bormaydi", async () => {
    const throttled = fakeAdminClient({ rpc: { signup_email_issue: { data: [{ status: "throttled", code: null, retry_after: 42 }] } } });
    const mail = fakeMailer();
    expect(await requestSignupCode({ admin: throttled.client, limiter: fakeLimiter(), clientIp: IP, mailer: mail.mailer, compose }, { email: "a@b.uz" })).toEqual({
      ok: false,
      code: "RATE_LIMITED",
      retryAfterSeconds: 42,
    });
    expect(mail.sent).toEqual([]);

    const admin = fakeAdminClient();
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.signupEmailIp, IP, RATE_LIMITS.signupEmailIp.limit);
    const result = await requestSignupCode({ admin: admin.client, limiter, clientIp: IP, mailer: mail.mailer, compose }, { email: "a@b.uz" });
    expect(result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(admin.calls).toEqual([]);
  });

  it("umumiy tarmoq (universitet NAT): kod so'rash va tekshirish chegarasi ko'paytuvchi bilan", async () => {
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.signupEmailIp, IP, RATE_LIMITS.signupEmailIp.limit);
    limiter.set(RATE_LIMITS.signupVerifyIp, IP, RATE_LIMITS.signupVerifyIp.limit);
    const admin = fakeAdminClient({ rpc: { signup_email_issue: { data: [{ status: "sent", code: "042517", retry_after: null }] } } });
    const deps = { admin: admin.client, limiter, clientIp: IP, ipLimitScale: 20, mailer: fakeMailer().mailer, compose };
    expect(await requestSignupCode(deps, { email: "a@b.uz" })).toMatchObject({ ok: true });
    expect(await verifySignupCode(deps, { email: "a@b.uz", code: "123456" })).not.toMatchObject({ code: "RATE_LIMITED" });
    limiter.set(RATE_LIMITS.signupEmailIp, IP, RATE_LIMITS.signupEmailIp.limit * 20);
    limiter.set(RATE_LIMITS.signupVerifyIp, IP, RATE_LIMITS.signupVerifyIp.limit * 20);
    expect(await requestSignupCode(deps, { email: "a@b.uz" })).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(await verifySignupCode(deps, { email: "a@b.uz", code: "123456" })).toMatchObject({ ok: false, code: "RATE_LIMITED" });
  });

  it("xat yuborilmasa yoki hisoblagich ishlamasa — UNAVAILABLE; jurnalda manzil ham, kod ham yo'q", async () => {
    const admin = fakeAdminClient({ rpc: { signup_email_issue: { data: [{ status: "sent", code: "123456", retry_after: null }] } } });
    const result = await requestSignupCode({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP, mailer: fakeMailer(true).mailer, compose }, { email: "maxfiy@example.uz" });
    expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
    expect(logged.join("\n")).not.toMatch(/maxfiy|123456/);

    const broken = fakeLimiter();
    broken.breakDown();
    expect(await requestSignupCode({ admin: admin.client, limiter: broken, clientIp: IP, mailer: fakeMailer().mailer, compose }, { email: "a@b.uz" })).toEqual({
      ok: false,
      code: "UNAVAILABLE",
    });
  });

  it("kod tekshiruvi: to'g'ri — chipta; noto'g'ri — qolgan urinishlar; eskirgan va yopilgan alohida", async () => {
    const run = async (row: unknown, code = "123 456") => {
      const admin = fakeAdminClient({ rpc: { signup_email_verify: { data: [row] } } });
      const result = await verifySignupCode({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, { email: "A@b.uz", code });
      return { result, calls: admin.calls };
    };
    const ok = await run({ status: "ok", ticket: TICKET, attempts_left: null });
    expect(ok.result).toEqual({ ok: true, value: { ticket: TICKET } });
    expect(ok.calls).toEqual([{ method: "rpc:signup_email_verify", args: { p_email: "a@b.uz", p_code: "123456" } }]);
    expect((await run({ status: "wrong", ticket: null, attempts_left: 3 })).result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { code: "wrong" }, attemptsLeft: 3 });
    expect((await run({ status: "expired", ticket: null, attempts_left: null })).result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { code: "expired" } });
    expect((await run({ status: "locked", ticket: null, attempts_left: 0 })).result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { code: "locked" } });
  });

  it("shakli noto'g'ri kod bazaga bormaydi (urinish yo'qolmaydi); IP chegarasi tekshiruvni to'xtatadi", async () => {
    const admin = fakeAdminClient();
    const deps = { admin: admin.client, limiter: fakeLimiter(), clientIp: IP };
    expect(await verifySignupCode(deps, { email: "a@b.uz", code: "" })).toEqual({ ok: false, code: "INVALID_INPUT", fields: { code: "required" } });
    expect(await verifySignupCode(deps, { email: "a@b.uz", code: "12345" })).toEqual({ ok: false, code: "INVALID_INPUT", fields: { code: "invalid" } });
    expect(await verifySignupCode(deps, { email: "a@b.uz", code: "12a456" })).toEqual({ ok: false, code: "INVALID_INPUT", fields: { code: "invalid" } });
    expect(admin.calls).toEqual([]);

    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.signupVerifyIp, IP, RATE_LIMITS.signupVerifyIp.limit);
    expect(await verifySignupCode({ ...deps, limiter }, { email: "a@b.uz", code: "123456" })).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(admin.calls).toEqual([]);
    expect(normalizeSignupCode(" 123-456 ")).toBe("123456");
  });

  it("chipta tekshiruvi: shakli noto'g'ri chipta bazaga bormaydi", async () => {
    const admin = fakeAdminClient({ rpc: { signup_ticket_email: { data: "a@b.uz" } } });
    expect(await signupTicketEmail(admin.client, "soxta")).toBeNull();
    expect(admin.calls).toEqual([]);
    expect(await signupTicketEmail(admin.client, TICKET)).toBe("a@b.uz");
  });
});

describe("ariza email chiptasi bilan", () => {
  const form = {
    username: "aziza_k",
    password: "Kitob-daftar-7",
    passwordConfirm: "Kitob-daftar-7",
    phone: "90 123 45 67",
    firstName: "Aziza",
    lastName: "Karimova",
    patronymic: "Anvar qizi",
    institutionOther: "Universitet",
    facultyName: "Pedagogika fakulteti",
    specializationName: "Boshlang'ich ta'lim",
    groupName: "BT-21",
    courseYear: "2",
    studyForm: "full_time",
    email: "boshqa@example.uz",
    locale: "uz",
    termsAccepted: "on",
  };
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it("chipta yaroqsiz — Auth hisobi umuman yaratilmaydi", async () => {
    const admin = fakeAdminClient({ createUser: [{ id: "u1" }], rpc: { signup_ticket_email: { data: null } } });
    expect(await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form, TICKET)).toEqual({ ok: false, code: "EMAIL_NOT_VERIFIED" });
    expect(admin.calls.map((call) => call.method)).toEqual(["rpc:signup_ticket_email"]);
  });

  it("chipta yaroqli — formadagi email emas, chipta yuboriladi (email bazada chiptadan olinadi)", async () => {
    const admin = fakeAdminClient({ createUser: [{ id: "u1" }], rpc: { signup_ticket_email: { data: "aziza@example.uz" } } });
    const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form, TICKET);
    expect(result).toEqual({ ok: true, value: { userId: "u1", username: "aziza_k" } });
    const call = admin.calls.find((entry) => entry.method === "rpc:create_registration");
    expect(call?.args).toMatchObject({ p_email: null, p_signup_ticket: TICKET });
  });

  it("chipta oraliqda ishlatilgan bo'lsa (baza PL001 'ticket') — EMAIL_NOT_VERIFIED, Auth hisobi qaytarib olinadi", async () => {
    const admin = fakeAdminClient({
      createUser: [{ id: "u1" }],
      rpc: { signup_ticket_email: { data: "aziza@example.uz" }, create_registration: { error: { code: "PL001", hint: "ticket" } } },
    });
    expect(await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form, TICKET)).toEqual({ ok: false, code: "EMAIL_NOT_VERIFIED" });
    expect(admin.calls.map((call) => call.method)).toContain("deleteUser");
  });
});
