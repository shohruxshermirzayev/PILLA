import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { completeEmailRecovery, emailRecoveryLink, requestEmailRecovery } from "@/lib/auth/email-recovery";
import { RATE_LIMITS } from "@/lib/auth/rate-limit";
import type { MailMessage } from "@/lib/email/mailer";
import { fakeAdminClient, fakeLimiter } from "../../support/fake-auth";

/** Parolni email orqali o'zi tiklash (src/lib/auth/email-recovery.ts). */
const IP = "203.0.113.7";
const TOKEN = "ab".repeat(32);
const USER_ID = "0191d2f0-7b5e-7c1a-9f3e-0123456789ab";
const SITE = "https://pilla.example.uz";
const PASSWORD = "Kitob-daftar-7";

function fakeMail(options: { fail?: boolean } = {}) {
  const sent: MailMessage[] = [];
  return {
    sent,
    mailer: {
      async send(message: MailMessage) {
        if (options.fail) throw Object.assign(new Error("smtp down"), { code: "ECONNECTION" });
        sent.push(message);
      },
    },
  };
}
const compose = ({ link, username }: { link: string; username: string }) => ({ to: "", subject: "tiklash", text: `${username} ${link}` });

describe("email orqali tiklash: havola so'rash", () => {
  let logged: string[];
  /** Javobdan keyin bajariladigan vazifalar (serverda `after()`); test ularni javob qaytgandan keyin o'zi ishga tushiradi. */
  let deferred: (() => Promise<void>)[];
  const flush = async () => {
    for (const task of deferred.splice(0)) await task();
  };
  beforeEach(() => {
    logged = [];
    deferred = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
  });
  afterEach(() => vi.restoreAllMocks());

  const deps = (admin: ReturnType<typeof fakeAdminClient>, mail = fakeMail(), limiter = fakeLimiter()) => ({
    admin: admin.client,
    limiter,
    clientIp: IP,
    mailer: mail.mailer,
    siteUrl: SITE,
    locale: "uz",
    compose,
    defer: (task: () => Promise<void>) => void deferred.push(task),
  });

  it("tasdiqlangan emailli hisob: havola faqat SITE_URL dan, token # qismida, xat egasining emailiga", async () => {
    const admin = fakeAdminClient({
      rpc: { issue_email_recovery: { data: [{ token: TOKEN, email: "aziza@example.uz" }] }, email_recovery_username: { data: "aziza_k" } },
    });
    const mail = fakeMail();
    const result = await requestEmailRecovery(deps(admin, mail), { identifier: "  Aziza_K " });
    expect(result).toEqual({ ok: true, value: { sent: true } });
    expect(admin.calls[0]).toMatchObject({ method: "rpc:issue_email_recovery", args: { p_identifier: "aziza_k" } });
    // Xat javob qaytgandan keyin yuboriladi.
    expect(mail.sent).toEqual([]);
    await flush();
    expect(mail.sent).toEqual([{ to: "aziza@example.uz", subject: "tiklash", text: `aziza_k ${SITE}/uz/recover/email#token=${TOKEN}` }]);
    expect(logged.join("\n")).not.toContain(TOKEN);
  });

  it("hisob yo'q yoki email tasdiqlanmagan: javob bir xil, xat yuborilmaydi", async () => {
    const admin = fakeAdminClient({ rpc: { issue_email_recovery: { data: [] } } });
    const mail = fakeMail();
    expect(await requestEmailRecovery(deps(admin, mail), { identifier: "yoq@example.uz" })).toEqual({ ok: true, value: { sent: true } });
    expect(deferred).toEqual([]);
    expect(mail.sent).toEqual([]);
  });

  it("pochta yoki SITE_URL sozlanmagan: EMAIL_UNAVAILABLE, bazaga murojaat va «yuborildi» yo'q", async () => {
    const admin = fakeAdminClient();
    expect(await requestEmailRecovery({ ...deps(admin), mailer: null }, { identifier: "aziza_k" })).toEqual({ ok: false, code: "EMAIL_UNAVAILABLE" });
    expect(await requestEmailRecovery({ ...deps(admin), siteUrl: null }, { identifier: "aziza_k" })).toEqual({ ok: false, code: "EMAIL_UNAVAILABLE" });
    expect(admin.calls).toEqual([]);
  });

  it("xat yuborilmadi (SMTP xatosi): javob baribir bir xil (hisob oshkor bo'lmaydi), jurnalda faqat texnik kod", async () => {
    const admin = fakeAdminClient({
      rpc: { issue_email_recovery: { data: [{ token: TOKEN, email: "aziza@example.uz" }] }, email_recovery_username: { data: "aziza_k" } },
    });
    const result = await requestEmailRecovery(deps(admin, fakeMail({ fail: true })), { identifier: "aziza_k" });
    expect(result).toEqual({ ok: true, value: { sent: true } });
    await flush();
    expect(logged).toEqual(["[pilla-web] auth.email_recovery.mail_failed code=ECONNECTION"]);
  });

  it("username topilmadi (token shu orada eskirgan): fon vazifasi xat yubormaydi, tashlamaydi", async () => {
    const admin = fakeAdminClient({
      rpc: { issue_email_recovery: { data: [{ token: TOKEN, email: "aziza@example.uz" }] }, email_recovery_username: { data: null } },
    });
    const mail = fakeMail();
    expect(await requestEmailRecovery(deps(admin, mail), { identifier: "aziza_k" })).toEqual({ ok: true, value: { sent: true } });
    await flush();
    expect(mail.sent).toEqual([]);
    expect(logged).toEqual(["[pilla-web] auth.email_recovery.lookup code=missing"]);
  });

  it("bo'sh qiymat — maydon xatosi; chegaralar: IP va hisob bo'yicha, hisob bor-yo'qligidan qat'i nazar", async () => {
    const admin = fakeAdminClient({ rpc: { issue_email_recovery: { data: [] } } });
    expect(await requestEmailRecovery(deps(admin), { identifier: "   " })).toMatchObject({ ok: false, code: "INVALID_INPUT", fields: { identifier: "required" } });

    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.emailRecoveryAccount, "aziza_k", RATE_LIMITS.emailRecoveryAccount.limit);
    const limited = await requestEmailRecovery(deps(admin, fakeMail(), limiter), { identifier: "Aziza_K" });
    expect(limited).toMatchObject({ ok: false, code: "RATE_LIMITED" });

    const broken = fakeLimiter();
    broken.breakDown();
    expect(await requestEmailRecovery(deps(admin, fakeMail(), broken), { identifier: "aziza_k" })).toEqual({ ok: false, code: "UNAVAILABLE" });
  });

  it("havola yasash: oxiridagi / olib tashlanadi", () => {
    expect(emailRecoveryLink("https://pilla.uz/", "ru", TOKEN)).toBe(`https://pilla.uz/ru/recover/email#token=${TOKEN}`);
  });

  it("umumiy tarmoq (universitet NAT): manzil chegarasi ko'paytuvchi bilan", async () => {
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.emailRecoveryIp, IP, RATE_LIMITS.emailRecoveryIp.limit);
    const admin = fakeAdminClient();
    const request = () => requestEmailRecovery({ ...deps(admin, fakeMail(), limiter), ipLimitScale: 20 }, { identifier: "aziza_k" });
    expect(await request()).not.toMatchObject({ code: "RATE_LIMITED" });
    limiter.set(RATE_LIMITS.emailRecoveryIp, IP, RATE_LIMITS.emailRecoveryIp.limit * 20);
    expect(await request()).toMatchObject({ ok: false, code: "RATE_LIMITED" });
  });
});

describe("email orqali tiklash: yangi parol", () => {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());
  const form = { token: TOKEN.toUpperCase(), password: PASSWORD, passwordConfirm: PASSWORD };

  it("to'g'ri token: username bo'yicha parol tekshiriladi → token ishlatiladi → parol → seanslar tugatiladi", async () => {
    const admin = fakeAdminClient({ rpc: { email_recovery_username: { data: "aziza_k" }, consume_email_recovery: { data: USER_ID } } });
    const result = await completeEmailRecovery({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form);
    expect(result).toEqual({ ok: true, value: { userId: USER_ID } });
    expect(admin.calls.map((call) => call.method)).toEqual([
      "rpc:email_recovery_username",
      "rpc:consume_email_recovery",
      "updateUserById",
      "rpc:revoke_user_sessions",
    ]);
    expect(admin.calls[1]!.args).toEqual({ p_token: TOKEN });
    expect(admin.calls[2]!.args).toEqual({ id: USER_ID, attributes: { password: PASSWORD } });
  });

  it("username'ga o'xshash parol tokenni yoqmaydi (consume chaqirilmaydi)", async () => {
    const admin = fakeAdminClient({ rpc: { email_recovery_username: { data: "aziza_k" } } });
    const result = await completeEmailRecovery({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, { ...form, password: "aziza_k2004", passwordConfirm: "aziza_k2004" });
    expect(result).toMatchObject({ ok: false, code: "INVALID_INPUT", fields: { password: "same_as_username" } });
    expect(admin.calls.map((call) => call.method)).toEqual(["rpc:email_recovery_username"]);
  });

  it("qisqa parol yoki mos kelmagan tasdiq: bazaga murojaat yo'q", async () => {
    const admin = fakeAdminClient();
    const short = await completeEmailRecovery({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, { ...form, password: "qisqa", passwordConfirm: "qisqa" });
    expect(short).toMatchObject({ ok: false, fields: { password: "too_short" } });
    const mismatch = await completeEmailRecovery({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, { ...form, passwordConfirm: "boshqa-parol-1" });
    expect(mismatch).toMatchObject({ ok: false, fields: { passwordConfirm: "mismatch" } });
    expect(admin.calls).toEqual([]);
  });

  it("yaroqsiz, eskirgan yoki ishlatilgan token: RECOVERY_LINK_INVALID, parol o'zgarmaydi", async () => {
    const malformed = fakeAdminClient();
    expect(await completeEmailRecovery({ admin: malformed.client, limiter: fakeLimiter(), clientIp: IP }, { ...form, token: "xyz" })).toEqual({
      ok: false,
      code: "RECOVERY_LINK_INVALID",
    });
    expect(malformed.calls).toEqual([]);

    const expired = fakeAdminClient({ rpc: { email_recovery_username: { data: null } } });
    expect(await completeEmailRecovery({ admin: expired.client, limiter: fakeLimiter(), clientIp: IP }, form)).toEqual({ ok: false, code: "RECOVERY_LINK_INVALID" });
    expect(expired.calls.map((call) => call.method)).toEqual(["rpc:email_recovery_username"]);

    const raced = fakeAdminClient({ rpc: { email_recovery_username: { data: "aziza_k" }, consume_email_recovery: { data: null } } });
    expect(await completeEmailRecovery({ admin: raced.client, limiter: fakeLimiter(), clientIp: IP }, form)).toEqual({ ok: false, code: "RECOVERY_LINK_INVALID" });
    expect(raced.calls.map((call) => call.method)).not.toContain("updateUserById");
  });

  it("IP chegarasi", async () => {
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.emailRecoveryCompleteIp, IP, RATE_LIMITS.emailRecoveryCompleteIp.limit);
    const admin = fakeAdminClient();
    expect(await completeEmailRecovery({ admin: admin.client, limiter, clientIp: IP }, form)).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(admin.calls).toEqual([]);
  });

  it("umumiy tarmoq (universitet NAT): IP chegarasi ko'paytuvchi bilan", async () => {
    const limiter = fakeLimiter();
    limiter.set(RATE_LIMITS.emailRecoveryCompleteIp, IP, RATE_LIMITS.emailRecoveryCompleteIp.limit);
    const complete = () => completeEmailRecovery({ admin: fakeAdminClient().client, limiter, clientIp: IP, ipLimitScale: 20 }, form);
    expect(await complete()).not.toMatchObject({ code: "RATE_LIMITED" });
    limiter.set(RATE_LIMITS.emailRecoveryCompleteIp, IP, RATE_LIMITS.emailRecoveryCompleteIp.limit * 20);
    expect(await complete()).toMatchObject({ ok: false, code: "RATE_LIMITED" });
  });
});
