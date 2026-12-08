import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RATE_LIMITS } from "@/lib/auth/rate-limit";
import { signInWithUsername } from "@/lib/auth/sign-in";
import { fakeLimiter, fakeSessionClient } from "../../support/fake-auth";

const USER_ID = "0191d2f0-7b5e-7c1a-9f3e-0123456789ab";
const IP = "203.0.113.7";
const invalidCredentials = { error: { status: 400, code: "invalid_credentials", name: "AuthApiError" } };

describe("username va parol bilan kirish", () => {
  let logged: string[];

  beforeEach(() => {
    logged = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("username Auth identifikatoriga aylantiriladi; to'g'ri parol bilan kiriladi", async () => {
    const session = fakeSessionClient({ userId: USER_ID });
    const limiter = fakeLimiter();
    const result = await signInWithUsername(
      { session: session.client, limiter, clientIp: IP },
      { username: "  Aziza_K ", password: "Kitob-daftar-7" },
    );
    expect(result).toEqual({ ok: true, value: { userId: USER_ID } });
    expect(session.attempts).toEqual([{ email: "aziza_k@users.pilla.invalid", password: "Kitob-daftar-7" }]);
  });

  it("parol o'zgartirilmasdan uzatiladi (bo'shliqlari bilan)", async () => {
    const session = fakeSessionClient({ userId: USER_ID });
    await signInWithUsername(
      { session: session.client, limiter: fakeLimiter(), clientIp: IP },
      { username: "aziza_k", password: "  Kitob daftar 7 " },
    );
    expect(session.attempts[0]!.password).toBe("  Kitob daftar 7 ");
  });

  it("muvaffaqiyatli kirish noto'g'ri urinish sifatida sanalmaydi", async () => {
    const limiter = fakeLimiter();
    await signInWithUsername(
      { session: fakeSessionClient({ userId: USER_ID }).client, limiter, clientIp: IP },
      { username: "aziza_k", password: "Kitob-daftar-7" },
    );
    expect(limiter.counts.get(`${RATE_LIMITS.signInAccount.name}|aziza_k`)).toBeUndefined();
    expect(limiter.counts.get(`${RATE_LIMITS.signInPair.name}|aziza_k|${IP}`)).toBeUndefined();
    // Manzil bo'yicha hisob barcha urinishlarni sanaydi.
    expect(limiter.counts.get(`${RATE_LIMITS.signInIp.name}|${IP}`)).toBe(1);
  });

  it("noto'g'ri parol: umumiy javob va urinish hisob hamda juftlik bo'yicha sanaladi", async () => {
    const limiter = fakeLimiter();
    const result = await signInWithUsername(
      { session: fakeSessionClient(invalidCredentials).client, limiter, clientIp: IP },
      { username: "aziza_k", password: "notogri-parol-1" },
    );
    expect(result).toEqual({ ok: false, code: "INVALID_CREDENTIALS" });
    expect(limiter.counts.get(`${RATE_LIMITS.signInAccount.name}|aziza_k`)).toBe(1);
    expect(limiter.counts.get(`${RATE_LIMITS.signInPair.name}|aziza_k|${IP}`)).toBe(1);
  });

  it("mavjud bo'lmagan username va noto'g'ri parol bir xil javob oladi", async () => {
    // Auth ikkala holatda ham bir xil xato qaytaradi; server ham ularni farqlamaydi.
    const deps = () => ({ session: fakeSessionClient(invalidCredentials).client, limiter: fakeLimiter(), clientIp: IP });
    const unknownUser = await signInWithUsername(deps(), { username: "yoq_foydalanuvchi", password: "Kitob-daftar-7" });
    const wrongPassword = await signInWithUsername(deps(), { username: "aziza_k", password: "notogri-parol-1" });
    expect(unknownUser).toEqual(wrongPassword);
  });

  it.each([
    ["username bo'sh", { username: "  ", password: "Kitob-daftar-7" }, { username: "required" }],
    ["parol bo'sh", { username: "aziza_k", password: "" }, { password: "required" }],
    ["ikkalasi yo'q", {}, { username: "required", password: "required" }],
    ["satr emas", { username: 5, password: ["x"] }, { username: "required", password: "required" }],
  ])("to'ldirilmagan forma (%s): Auth'ga so'rov yuborilmaydi", async (_label, raw, fields) => {
    const session = fakeSessionClient({ userId: USER_ID });
    const limiter = fakeLimiter();
    const result = await signInWithUsername({ session: session.client, limiter, clientIp: IP }, raw);
    expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields });
    expect(session.attempts).toEqual([]);
    expect(limiter.calls).toEqual([]);
  });

  it.each(["9aziza", "aziza karimova", "ab", "a".repeat(31), "admin", "азиза"])(
    "qoidaga mos kelmaydigan username %j: Auth'ga so'rov yuborilmaydi, javob odatdagidek",
    async (username) => {
      const session = fakeSessionClient({ userId: USER_ID });
      const result = await signInWithUsername(
        { session: session.client, limiter: fakeLimiter(), clientIp: IP },
        { username, password: "Kitob-daftar-7" },
      );
      expect(result).toEqual({ ok: false, code: "INVALID_CREDENTIALS" });
      expect(session.attempts).toEqual([]);
    },
  );

  it("72 baytdan uzun parol: bunday parolli hisob bo'lishi mumkin emas, Auth'ga yuborilmaydi", async () => {
    const session = fakeSessionClient({ userId: USER_ID });
    const result = await signInWithUsername(
      { session: session.client, limiter: fakeLimiter(), clientIp: IP },
      { username: "aziza_k", password: "x".repeat(10_000) },
    );
    expect(result).toEqual({ ok: false, code: "INVALID_CREDENTIALS" });
    expect(session.attempts).toEqual([]);
  });

  describe("urinishlar chegarasi", () => {
    it("bitta manzildan bitta hisobga 5 ta noto'g'ri urinishdan keyin to'g'ri parol ham qabul qilinmaydi", async () => {
      const limiter = fakeLimiter();
      const wrong = fakeSessionClient(invalidCredentials);
      for (let attempt = 1; attempt <= RATE_LIMITS.signInPair.limit; attempt += 1) {
        const result = await signInWithUsername(
          { session: wrong.client, limiter, clientIp: IP },
          { username: "aziza_k", password: `notogri-parol-${attempt}` },
        );
        expect(result.ok === false && result.code).toBe("INVALID_CREDENTIALS");
      }
      const right = fakeSessionClient({ userId: USER_ID });
      const blocked = await signInWithUsername(
        { session: right.client, limiter, clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(blocked).toMatchObject({ ok: false, code: "RATE_LIMITED" });
      expect(blocked.ok === false && blocked.retryAfterSeconds).toBeGreaterThan(0);
      expect(blocked.ok === false && blocked.retryAfterSeconds).toBeLessThanOrEqual(RATE_LIMITS.signInPair.windowSeconds);
      // Chegaraga yetilgach parol tekshirilmaydi: Auth'ga so'rov ketmaydi.
      expect(right.attempts).toEqual([]);
    });

    it("chegaraga yetgandan keyingi urinishlar hisobni oshirmaydi", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.signInPair, `aziza_k|${IP}`, RATE_LIMITS.signInPair.limit);
      limiter.set(RATE_LIMITS.signInAccount, "aziza_k", RATE_LIMITS.signInPair.limit);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await signInWithUsername(
          { session: fakeSessionClient(invalidCredentials).client, limiter, clientIp: IP },
          { username: "aziza_k", password: "notogri-parol-1" },
        );
      }
      expect(limiter.counts.get(`${RATE_LIMITS.signInAccount.name}|aziza_k`)).toBe(RATE_LIMITS.signInPair.limit);
    });

    it("boshqa manzildan o'sha hisobga va o'sha manzildan boshqa hisobga kirish ochiq qoladi", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.signInPair, `aziza_k|${IP}`, RATE_LIMITS.signInPair.limit);
      const fromOtherAddress = await signInWithUsername(
        { session: fakeSessionClient({ userId: USER_ID }).client, limiter, clientIp: "198.51.100.20" },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      const otherAccount = await signInWithUsername(
        { session: fakeSessionClient({ userId: USER_ID }).client, limiter, clientIp: IP },
        { username: "sardor.99", password: "Kitob-daftar-7" },
      );
      expect(fromOtherAddress.ok).toBe(true);
      expect(otherAccount.ok).toBe(true);
    });

    it("hisobga istalgan manzildan 20 ta noto'g'ri urinishdan keyin u vaqtincha yopiladi", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.signInAccount, "aziza_k", RATE_LIMITS.signInAccount.limit);
      const session = fakeSessionClient({ userId: USER_ID });
      const result = await signInWithUsername(
        { session: session.client, limiter, clientIp: "198.51.100.99" },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
      expect(session.attempts).toEqual([]);
    });

    it("bitta manzildan barcha urinishlar chegarasi: chegaradan oshgach kirish to'xtatiladi", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.signInIp, IP, RATE_LIMITS.signInIp.limit);
      const session = fakeSessionClient({ userId: USER_ID });
      const result = await signInWithUsername(
        { session: session.client, limiter, clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
      expect(session.attempts).toEqual([]);
    });

    it("umumiy tarmoq (universitet NAT): IP chegarasi ko'paytuvchi bilan, hisob chegaralari o'zgarmaydi", async () => {
      const limiter = fakeLimiter();
      const form = { username: "aziza_k", password: "Kitob-daftar-7" };
      const deps = () => ({ session: fakeSessionClient({ userId: USER_ID }).client, limiter, clientIp: IP, ipLimitScale: 20 });
      limiter.set(RATE_LIMITS.signInIp, IP, RATE_LIMITS.signInIp.limit);
      expect(await signInWithUsername(deps(), form)).toMatchObject({ ok: true });
      limiter.set(RATE_LIMITS.signInIp, IP, RATE_LIMITS.signInIp.limit * 20);
      expect(await signInWithUsername(deps(), form)).toMatchObject({ ok: false, code: "RATE_LIMITED" });
      // Bitta hisobga noto'g'ri parollar (terib topish) — umumiy tarmoqda ham odatdagi chegara.
      limiter.set(RATE_LIMITS.signInIp, IP, 0);
      limiter.set(RATE_LIMITS.signInAccount, "aziza_k", RATE_LIMITS.signInAccount.limit);
      expect(await signInWithUsername(deps(), form)).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    });

    it("chegaraning aynan o'zida (oxirgi ruxsat etilgan urinish) kirish hali mumkin", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.signInIp, IP, RATE_LIMITS.signInIp.limit - 1);
      limiter.set(RATE_LIMITS.signInPair, `aziza_k|${IP}`, RATE_LIMITS.signInPair.limit - 1);
      limiter.set(RATE_LIMITS.signInAccount, "aziza_k", RATE_LIMITS.signInAccount.limit - 1);
      const result = await signInWithUsername(
        { session: fakeSessionClient({ userId: USER_ID }).client, limiter, clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(result.ok).toBe(true);
    });

    it("manzil aniqlanmagan bo'lsa manzil bo'yicha hisob yuritilmaydi, hisob bo'yicha chegara ishlaydi", async () => {
      const limiter = fakeLimiter();
      await signInWithUsername(
        { session: fakeSessionClient(invalidCredentials).client, limiter, clientIp: null },
        { username: "aziza_k", password: "notogri-parol-1" },
      );
      expect([...limiter.counts.keys()].sort()).toEqual(
        [`${RATE_LIMITS.signInAccount.name}|aziza_k`, `${RATE_LIMITS.signInPair.name}|aziza_k`].sort(),
      );
    });

    it("username registri chegarani chetlab o'tishga yordam bermaydi", async () => {
      const limiter = fakeLimiter();
      for (const username of ["aziza_k", "AZIZA_K", " Aziza_K "]) {
        await signInWithUsername(
          { session: fakeSessionClient(invalidCredentials).client, limiter, clientIp: IP },
          { username, password: "notogri-parol-1" },
        );
      }
      expect(limiter.counts.get(`${RATE_LIMITS.signInAccount.name}|aziza_k`)).toBe(3);
    });

    it("hisoblagich ishlamasa kirish bajarilmaydi: parol tekshirilmaydi", async () => {
      const limiter = fakeLimiter();
      limiter.breakDown();
      const session = fakeSessionClient({ userId: USER_ID });
      const result = await signInWithUsername(
        { session: session.client, limiter, clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
      expect(session.attempts).toEqual([]);
    });
  });

  describe("Auth xizmati javoblari", () => {
    it.each([
      ["tarmoq xatosi", { name: "AuthRetryableFetchError", status: 0 }],
      ["holat kodi yo'q", { name: "AuthUnknownError" }],
      ["ichki xato", { status: 500, code: "unexpected_failure" }],
      ["xizmat yopiq", { status: 503 }],
    ])("%s: \"keyinroq urinib ko'ring\"; noto'g'ri urinish sifatida sanalmaydi", async (_label, error) => {
      const limiter = fakeLimiter();
      const result = await signInWithUsername(
        { session: fakeSessionClient({ error }).client, limiter, clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
      expect(limiter.counts.get(`${RATE_LIMITS.signInAccount.name}|aziza_k`)).toBeUndefined();
    });

    it("Auth o'zining urinishlar chegarasini qaytarsa — chegara javobi", async () => {
      const result = await signInWithUsername(
        { session: fakeSessionClient({ error: { status: 429, code: "over_request_rate_limit" } }).client, limiter: fakeLimiter(), clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(result).toEqual({ ok: false, code: "RATE_LIMITED" });
    });

    it.each([
      ["hisob Auth darajasida to'xtatilgan", { status: 400, code: "user_banned" }],
      ["email tasdiqlanmagan", { status: 400, code: "email_not_confirmed" }],
    ])("%s: sababi oshkor qilinmaydi — odatdagi javob", async (_label, error) => {
      const result = await signInWithUsername(
        { session: fakeSessionClient({ error }).client, limiter: fakeLimiter(), clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(result).toEqual({ ok: false, code: "INVALID_CREDENTIALS" });
    });

    it("jurnalga username, parol yoki manzil yozilmaydi", async () => {
      await signInWithUsername(
        { session: fakeSessionClient({ error: { status: 500, code: "unexpected_failure", message: "aziza_k Kitob-daftar-7" } }).client, limiter: fakeLimiter(), clientIp: IP },
        { username: "aziza_k", password: "Kitob-daftar-7" },
      );
      expect(logged).toHaveLength(1);
      expect(logged[0]).toContain("sign_in.unavailable");
      for (const secret of ["aziza_k", "Kitob-daftar-7", IP, "users.pilla.invalid"]) expect(logged[0]).not.toContain(secret);
    });
  });
});
