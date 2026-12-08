import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RATE_LIMITS } from "@/lib/auth/rate-limit";
import { registerAccount } from "@/lib/auth/register";
import { TERMS_VERSION } from "@/lib/legal";
import { fakeAdminClient, fakeLimiter } from "../../support/fake-auth";

const USER_ID = "0191d2f0-7b5e-7c1a-9f3e-0123456789ab";
const ORPHAN_ID = "0191d2f0-0000-7000-8000-00000000dead";
const IP = "203.0.113.7";

const form = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  username: " Aziza_K ",
  password: "Kitob-daftar-7",
  passwordConfirm: "Kitob-daftar-7",
  phone: "90 123 45 67",
  firstName: "Aziza",
  lastName: "Karimova",
  patronymic: "Anvar qizi",
  institutionId: "",
  institutionOther: "Farg'ona davlat universiteti",
  facultyName: "Pedagogika fakulteti",
  specializationName: "Boshlang'ich ta'lim",
  courseYear: "2",
  groupName: "BT-21",
  studyForm: "evening",
  birthDate: "",
  birthPlace: "",
  email: "Aziza@Example.uz",
  locale: "ru",
  termsAccepted: "on",
  ...overrides,
});

describe("ro'yxatdan o'tkazish", () => {
  let logged: string[];

  beforeEach(() => {
    logged = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Auth hisobi texnik manzil bilan yaratiladi, so'ng ariza: tekshirilgan va me'yorlashtirilgan qiymatlar bilan", async () => {
    const admin = fakeAdminClient({ createUser: [{ id: USER_ID }] });
    const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());

    expect(result).toEqual({ ok: true, value: { userId: USER_ID, username: "aziza_k" } });
    expect(admin.calls).toEqual([
      {
        method: "createUser",
        args: { email: "aziza_k@users.pilla.invalid", password: "Kitob-daftar-7", email_confirm: true },
      },
      {
        method: "rpc:create_registration",
        args: {
          p_user_id: USER_ID,
          p_username: "aziza_k",
          p_phone: "+998901234567",
          p_first_name: "Aziza",
          p_last_name: "Karimova",
          p_patronymic: "Anvar qizi",
          p_institution_id: null,
          p_institution_other: "Farg'ona davlat universiteti",
          p_faculty_name: "Pedagogika fakulteti",
          p_specialization_name: "Boshlang'ich ta'lim",
          p_course_year: 2,
          p_group_name: "BT-21",
          p_birth_date: null,
          p_birth_place: null,
          p_email: "aziza@example.uz",
          p_locale: "ru",
          p_study_form: "evening",
          p_signup_ticket: null,
          p_terms_version: TERMS_VERSION,
        },
      },
    ]);
  });

  it("parol faqat Auth'ga uzatiladi: ariza funksiyasiga va jurnalga tushmaydi", async () => {
    const admin = fakeAdminClient({ createUser: [{ id: USER_ID }], rpc: { create_registration: { error: { code: "XX000" }, status: 500 } } });
    await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
    const registration = admin.calls.find((call) => call.method === "rpc:create_registration");
    expect(JSON.stringify(registration)).not.toContain("Kitob-daftar-7");
    expect(logged.join("\n")).not.toContain("Kitob-daftar-7");
    expect(logged.join("\n")).not.toContain("aziza");
  });

  it("forma noto'g'ri to'ldirilgan bo'lsa hech qanday so'rov yuborilmaydi", async () => {
    const admin = fakeAdminClient();
    const limiter = fakeLimiter();
    const result = await registerAccount({ admin: admin.client, limiter, clientIp: IP }, form({ phone: "xato", courseYear: "9" }));
    expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { phone: "invalid", courseYear: "invalid" } });
    expect(admin.calls).toEqual([]);
    expect(limiter.calls).toEqual([]);
  });

  describe("ariza yaratilmasa Auth hisobi qaytarib olinadi", () => {
    it.each([
      ["telefon band", "PL011", "PHONE_TAKEN"],
      ["email band", "PL012", "EMAIL_TAKEN"],
      ["username band", "PL010", "USERNAME_TAKEN"],
    ])("%s: hisob o'chiriladi va aniq sabab qaytadi", async (_label, databaseCode, code) => {
      const admin = fakeAdminClient({ createUser: [{ id: USER_ID }], rpc: { create_registration: { error: { code: databaseCode } } } });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code });
      expect(admin.calls.map((call) => call.method)).toEqual(["createUser", "rpc:create_registration", "deleteUser"]);
      expect(admin.calls.at(-1)).toEqual({ method: "deleteUser", args: USER_ID });
    });

    it("tanlangan muassasa ma'lumotnomada yo'q: xato muassasa maydonida", async () => {
      const admin = fakeAdminClient({ createUser: [{ id: USER_ID }], rpc: { create_registration: { error: { code: "23503" } } } });
      const result = await registerAccount(
        { admin: admin.client, limiter: fakeLimiter(), clientIp: IP },
        form({ institutionId: "0191d2f0-7b5e-7c1a-9f3e-ffffffffffff", institutionOther: "" }),
      );
      expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { institutionId: "invalid" } });
      expect(admin.calls.at(-1)?.method).toBe("deleteUser");
    });

    it("baza ta'lim shaklini tanimasa (22023): xato ta'lim shakli maydonida, hisob o'chiriladi", async () => {
      const admin = fakeAdminClient({ createUser: [{ id: USER_ID }], rpc: { create_registration: { error: { code: "22023" } } } });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { studyForm: "invalid" } });
      expect(admin.calls.at(-1)).toEqual({ method: "deleteUser", args: USER_ID });
    });

    it("baza cheklovi buzilsa (server tekshiruvi ortda qolgan): umumiy xato, hisob o'chiriladi", async () => {
      const admin = fakeAdminClient({ createUser: [{ id: USER_ID }], rpc: { create_registration: { error: { code: "23514" } } } });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "INVALID_INPUT" });
      expect(admin.calls.at(-1)?.method).toBe("deleteUser");
      expect(logged[0]).toContain("register.constraint");
    });

    it.each([
      ["baza javob bermadi", { error: { code: "" }, status: 0 }, "UNAVAILABLE"],
      ["ichki xato", { error: { code: "XX000" }, status: 500 }, "UNAVAILABLE"],
      ["Auth hisobi username'ga mos emas", { error: { code: "PL005" }, status: 400 }, "INTERNAL"],
      ["noma'lum rad javobi", { error: { code: "42883" }, status: 404 }, "INTERNAL"],
    ])("%s: hisob o'chiriladi", async (_label, response, code) => {
      const admin = fakeAdminClient({ createUser: [{ id: USER_ID }], rpc: { create_registration: response } });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code });
      expect(admin.calls.at(-1)).toEqual({ method: "deleteUser", args: USER_ID });
    });

    it("hisobni o'chirish ham bajarilmasa bu jurnalga yoziladi; foydalanuvchiga asl sabab qaytadi", async () => {
      const admin = fakeAdminClient({
        createUser: [{ id: USER_ID }],
        rpc: { create_registration: { error: { code: "PL011" } } },
        deleteUser: { error: { status: 500, code: "unexpected_failure" } },
      });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "PHONE_TAKEN" });
      expect(logged.some((line) => line.includes("register.rollback_failed"))).toBe(true);
    });
  });

  describe("username band", () => {
    const emailExists = { error: { status: 422, code: "email_exists", name: "AuthApiError" } };

    it("profili bor hisob: username band; hech narsa o'chirilmaydi", async () => {
      const admin = fakeAdminClient({ createUser: [emailExists], rpc: { orphan_auth_user_id: { data: null } } });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "USERNAME_TAKEN" });
      expect(admin.calls.map((call) => call.method)).toEqual(["createUser", "rpc:orphan_auth_user_id"]);
      expect(admin.calls[1]!.args).toEqual({ p_username: "aziza_k" });
    });

    it("\"yetim\" hisob (avvalgi urinish yarim yo'lda uzilgan): o'chiriladi va ro'yxatdan o'tish davom etadi", async () => {
      const admin = fakeAdminClient({
        createUser: [emailExists, { id: USER_ID }],
        rpc: { orphan_auth_user_id: { data: ORPHAN_ID } },
      });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: true, value: { userId: USER_ID, username: "aziza_k" } });
      expect(admin.calls.map((call) => call.method)).toEqual([
        "createUser",
        "rpc:orphan_auth_user_id",
        "deleteUser",
        "createUser",
        "rpc:create_registration",
      ]);
      expect(admin.calls[2]).toEqual({ method: "deleteUser", args: ORPHAN_ID });
    });

    it("yetim hisob o'chirilgach ham band bo'lsa (boshqa so'rov ulgurgan): bir marta urinib, to'xtaydi", async () => {
      const admin = fakeAdminClient({ createUser: [emailExists], rpc: { orphan_auth_user_id: { data: ORPHAN_ID } } });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "USERNAME_TAKEN" });
      expect(admin.calls.filter((call) => call.method === "createUser")).toHaveLength(2);
      expect(admin.calls.filter((call) => call.method === "deleteUser")).toHaveLength(1);
    });

    it("yetim hisobni o'chirib bo'lmasa: username band", async () => {
      const admin = fakeAdminClient({
        createUser: [emailExists],
        rpc: { orphan_auth_user_id: { data: ORPHAN_ID } },
        deleteUser: { error: { status: 500 } },
      });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "USERNAME_TAKEN" });
      expect(admin.calls.filter((call) => call.method === "createUser")).toHaveLength(1);
    });
  });

  describe("Auth xizmati javoblari", () => {
    it.each([
      ["tarmoq xatosi", { name: "AuthRetryableFetchError", status: 0 }, "UNAVAILABLE"],
      ["ichki xato", { status: 500, code: "unexpected_failure" }, "UNAVAILABLE"],
      ["urinishlar chegarasi", { status: 429, code: "over_request_rate_limit" }, "RATE_LIMITED"],
      ["noma'lum rad javobi", { status: 400, code: "validation_failed" }, "INTERNAL"],
    ])("%s → %s; ariza yaratilmaydi", async (_label, error, code) => {
      const admin = fakeAdminClient({ createUser: [{ error }] });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code });
      expect(admin.calls.map((call) => call.method)).toEqual(["createUser"]);
    });

    it("Auth parolni zaif deb topsa: xato parol maydonida", async () => {
      const admin = fakeAdminClient({ createUser: [{ error: { status: 422, code: "weak_password" } }] });
      const result = await registerAccount({ admin: admin.client, limiter: fakeLimiter(), clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { password: "too_short" } });
    });
  });

  describe("urinishlar chegarasi", () => {
    it("har bir urinish manzil bo'yicha sanaladi", async () => {
      const limiter = fakeLimiter();
      await registerAccount({ admin: fakeAdminClient().client, limiter, clientIp: IP }, form());
      expect(limiter.counts.get(`${RATE_LIMITS.registerIp.name}|${IP}`)).toBe(1);
    });

    it("chegaradan oshgach hisob yaratilmaydi", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.registerIp, IP, RATE_LIMITS.registerIp.limit);
      const admin = fakeAdminClient();
      const result = await registerAccount({ admin: admin.client, limiter, clientIp: IP }, form());
      expect(result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
      expect(result.ok === false && result.retryAfterSeconds).toBeGreaterThan(0);
      expect(admin.calls).toEqual([]);
    });

    it("umumiy tarmoq (universitet NAT): chegara ko'paytuvchi bilan", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.registerIp, IP, RATE_LIMITS.registerIp.limit);
      const deps = () => ({ admin: fakeAdminClient().client, limiter, clientIp: IP, ipLimitScale: 20 });
      expect((await registerAccount(deps(), form())).ok).toBe(true);
      limiter.set(RATE_LIMITS.registerIp, IP, RATE_LIMITS.registerIp.limit * 20);
      expect(await registerAccount(deps(), form())).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    });

    it("chegaraning aynan o'zida (oxirgi ruxsat etilgan urinish) ro'yxatdan o'tish mumkin", async () => {
      const limiter = fakeLimiter();
      limiter.set(RATE_LIMITS.registerIp, IP, RATE_LIMITS.registerIp.limit - 1);
      const result = await registerAccount({ admin: fakeAdminClient().client, limiter, clientIp: IP }, form());
      expect(result.ok).toBe(true);
    });

    it("manzil aniqlanmagan bo'lsa hisob yuritilmaydi", async () => {
      const limiter = fakeLimiter();
      const result = await registerAccount({ admin: fakeAdminClient().client, limiter, clientIp: null }, form());
      expect(result.ok).toBe(true);
      expect(limiter.calls).toEqual([]);
    });

    it("hisoblagich ishlamasa hisob yaratilmaydi", async () => {
      const limiter = fakeLimiter();
      limiter.breakDown();
      const admin = fakeAdminClient();
      const result = await registerAccount({ admin: admin.client, limiter, clientIp: IP }, form());
      expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
      expect(admin.calls).toEqual([]);
    });
  });
});
