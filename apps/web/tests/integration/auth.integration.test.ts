import { apiConfig, type ApiConfig, removeTestAccounts, request as apiRequest } from "@pilla/supabase/test-support/api";
import { authIdentifier } from "@pilla/shared";
import { combineChunks, createChunks, stringFromBase64URL, stringToBase64URL } from "@supabase/ssr";
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Server kodi haqiqiy Supabase bilan (Auth + REST API + baza): ro'yxatdan o'tish, kirish, chiqish va
 * seansni yangilash. Birlik testlari (`tests/unit/auth`) mantiqni soxta mijozlar bilan tekshiradi; bu yerda
 * esa haqiqiy xizmatlarning javoblari — xato kodlari, cookie'lar, tokenlar — kutilganidek ekani sinaladi.
 *
 * Faqat ishlab turgan Supabase'da yuradi. Sinov hisoblari va urinishlar hisoblagichi oxirida tozalanadi.
 */
const config = apiConfig();

/** Xotiradagi cookie ombori — Next.js `cookies()` o'rnida. */
function memoryCookies(initial: { name: string; value: string }[] = []) {
  const values = new Map(initial.map((cookie) => [cookie.name, cookie.value]));
  const written: { name: string; value: string; options?: Record<string, unknown> }[] = [];
  return {
    written,
    values,
    getAll: () => [...values].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      written.push({ name, value, options });
      if (value === "" || options?.maxAge === 0) values.delete(name);
      else values.set(name, value);
    },
  };
}

describe.skipIf(!config)("kirish va ro'yxatdan o'tish: haqiqiy Supabase bilan", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(5).toString("hex");
  const startedAt = new Date();
  const created: string[] = [];
  let database: pg.Client;
  let counter = 0;

  // Modullar muhit o'rnatilgandan keyin yuklanadi (`serverEnv()` qiymatlarni birinchi chaqiruvda saqlaydi).
  let registerAccount: typeof import("@/lib/auth/register").registerAccount;
  let signInWithUsername: typeof import("@/lib/auth/sign-in").signInWithUsername;
  let signOut: typeof import("@/lib/auth/sign-out").signOut;
  let createRateLimiter: typeof import("@/lib/auth/rate-limit").createRateLimiter;
  let RATE_LIMITS: typeof import("@/lib/auth/rate-limit").RATE_LIMITS;
  let createSupabaseAdminClient: typeof import("@/lib/supabase/admin").createSupabaseAdminClient;
  let resolveMissingProfile: typeof import("@/lib/account").resolveMissingProfile;
  let createSupabaseServerClient: typeof import("@/lib/supabase/server").createSupabaseServerClient;
  let refreshSession: typeof import("@/lib/supabase/session-refresh").refreshSession;
  let SESSION_COOKIE_NAME: string;

  const password = `Kitob-${randomBytes(9).toString("base64url")}`;
  /** Har bir test o'z manzilidan "keladi": urinishlar hisobi testlar orasida aralashmaydi. */
  const nextIp = () => `198.51.100.${(counter += 1)}`;
  const nextPhone = () =>
    `+99897${String(Number.parseInt(suffix.slice(0, 5), 16) % 100_000).padStart(5, "0")}${String((counter += 1)).padStart(2, "0")}`;
  const usernameFor = (label: string) => `web_${label}_${suffix}`;

  const form = (username: string, overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
    username,
    password,
    passwordConfirm: password,
    phone: nextPhone(),
    firstName: "Aziza",
    lastName: "Karimova",
    patronymic: "Anvar qizi",
    institutionId: "",
    institutionOther: "Farg'ona davlat universiteti",
    facultyName: "Pedagogika fakulteti",
    specializationName: "Boshlang'ich ta'lim",
    courseYear: "2",
    groupName: "BT-21",
    studyForm: "full_time",
    birthDate: "",
    birthPlace: "",
    email: "",
    locale: "uz",
    termsAccepted: "on",
    ...overrides,
  });

  const deps = (clientIp: string | null = nextIp()) => {
    const admin = createSupabaseAdminClient();
    return { admin, limiter: createRateLimiter(admin), clientIp };
  };

  const register = async (label: string, overrides: Record<string, unknown> = {}) => {
    const username = usernameFor(label);
    const result = await registerAccount(deps(), form(username, overrides));
    if (!result.ok) throw new Error(`ro'yxatdan o'tkazilmadi (${label}): ${JSON.stringify(result)}`);
    created.push(result.value.userId);
    return result.value;
  };

  const signIn = async (username: string, secret: string, clientIp: string | null = nextIp()) => {
    const cookies = memoryCookies();
    const admin = createSupabaseAdminClient();
    const result = await signInWithUsername(
      { session: createSupabaseServerClient(cookies), limiter: createRateLimiter(admin), clientIp },
      { username, password: secret },
    );
    return { result, cookies };
  };

  const authUsers = async (username: string) =>
    (await database.query<{ id: string }>("select id::text from auth.users where email = $1", [authIdentifier(username)])).rows.map(
      (row) => row.id,
    );

  /** Cookie'dagi seansni o'qiydi (bo'laklarni birlashtirib). */
  const readSession = async (cookies: { values: Map<string, string> }) => {
    const encoded = await combineChunks(SESSION_COOKIE_NAME, (name) => cookies.values.get(name));
    if (!encoded) return null;
    return JSON.parse(stringFromBase64URL(encoded.slice("base64-".length))) as {
      access_token: string;
      refresh_token: string;
      expires_at: number;
      user?: { id: string };
    };
  };

  /** Seansni cookie'larga yozadi — kutubxona yozadigan ko'rinishda. */
  const sessionCookies = (session: unknown) =>
    createChunks(SESSION_COOKIE_NAME, `base64-${stringToBase64URL(JSON.stringify(session))}`);

  const requestWith = (cookies: { name: string; value: string }[]) =>
    new NextRequest("http://127.0.0.1:3000/uz", {
      headers: cookies.length > 0 ? { cookie: cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ") } : {},
    });

  beforeAll(async () => {
    vi.stubEnv("SUPABASE_URL", api.url);
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", api.publicKey);
    vi.stubEnv("SUPABASE_SECRET_KEY", api.secretKey);
    ({ registerAccount } = await import("@/lib/auth/register"));
    ({ signInWithUsername } = await import("@/lib/auth/sign-in"));
    ({ signOut } = await import("@/lib/auth/sign-out"));
    ({ createRateLimiter, RATE_LIMITS } = await import("@/lib/auth/rate-limit"));
    ({ createSupabaseAdminClient } = await import("@/lib/supabase/admin"));
    ({ resolveMissingProfile } = await import("@/lib/account"));
    ({ createSupabaseServerClient } = await import("@/lib/supabase/server"));
    ({ refreshSession } = await import("@/lib/supabase/session-refresh"));
    ({ SESSION_COOKIE_NAME } = await import("@/lib/supabase/session-cookie"));

    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!database) return;
    try {
      await removeTestAccounts(database, api, created);
    } finally {
      try {
        // Urinishlar hisoblagichi: shu test davomida ochilgan oynalar (eng uzun oyna — bir soat). Hisoblar
        // o'chirilmay qolsa ham tozalanadi.
        await database.query("delete from private.rate_limits where window_start >= $1::timestamptz - interval '1 hour'", [
          startedAt.toISOString(),
        ]);
      } finally {
        await database.end();
      }
    }
  });

  // -------------------------------------------------------------------------------------------
  describe("ro'yxatdan o'tish", () => {
    it("Auth hisobi va tasdiqlanmagan (pending) profil yaratiladi", async () => {
      const username = usernameFor("new");
      const result = await registerAccount(
        deps(),
        form(`  ${username.toUpperCase()} `, { birthDate: "2004-05-17", email: ` Web_${suffix}@Example.UZ `, locale: "ru", studyForm: "evening" }),
      );
      expect(result).toEqual({ ok: true, value: { userId: expect.any(String), username } });
      if (!result.ok) return;
      created.push(result.value.userId);

      const { rows } = await database.query(
        `select username, status::text, locale, first_name, course_year::int, study_form, birth_date::text, email, institution_other
         from public.profiles where id = $1`,
        [result.value.userId],
      );
      expect(rows).toEqual([
        {
          username,
          status: "pending",
          locale: "ru",
          first_name: "Aziza",
          course_year: 2,
          study_form: "evening",
          birth_date: "2004-05-17",
          email: `web_${suffix}@example.uz`,
          institution_other: "Farg'ona davlat universiteti",
        },
      ]);
      expect(await authUsers(username)).toEqual([result.value.userId]);
      const roles = await database.query("select 1 from public.user_roles where user_id = $1", [result.value.userId]);
      expect(roles.rowCount).toBe(0);
    });

    it("ma'lumotnomadagi muassasa bilan ro'yxatdan o'tish", async () => {
      const institution = await database.query<{ id: string }>("select id::text from public.institutions limit 1");
      const account = await register("inst", { institutionId: institution.rows[0]!.id, institutionOther: "" });
      const { rows } = await database.query(
        "select institution_id::text, institution_other from public.profiles where id = $1",
        [account.userId],
      );
      expect(rows).toEqual([{ institution_id: institution.rows[0]!.id, institution_other: null }]);
    });

    it("band username rad etiladi; ikkinchi Auth hisobi paydo bo'lmaydi", async () => {
      const first = await register("dup");
      const again = await registerAccount(deps(), form(first.username.toUpperCase()));
      expect(again).toEqual({ ok: false, code: "USERNAME_TAKEN" });
      expect(await authUsers(first.username)).toEqual([first.userId]);
    });

    it("band telefon rad etiladi va yaratilgan Auth hisobi qaytarib olinadi", async () => {
      const first = await register("phone1");
      const { rows } = await database.query<{ phone: string }>("select phone from public.profiles where id = $1", [first.userId]);
      const second = usernameFor("phone2");
      const result = await registerAccount(deps(), form(second, { phone: rows[0]!.phone }));
      expect(result).toEqual({ ok: false, code: "PHONE_TAKEN" });
      expect(await authUsers(second)).toEqual([]);
    });

    it("band email rad etiladi (harf registridan qat'i nazar) va Auth hisobi qaytarib olinadi", async () => {
      await register("mail1", { email: `band_${suffix}@example.uz` });
      const second = usernameFor("mail2");
      const result = await registerAccount(deps(), form(second, { email: `BAND_${suffix}@Example.uz` }));
      expect(result).toEqual({ ok: false, code: "EMAIL_TAKEN" });
      expect(await authUsers(second)).toEqual([]);
    });

    it("ma'lumotnomada yo'q muassasa: xato muassasa maydonida, Auth hisobi qaytarib olinadi", async () => {
      const username = usernameFor("badinst");
      const result = await registerAccount(
        deps(),
        form(username, { institutionId: "0191d2f0-7b5e-7c1a-9f3e-ffffffffffff", institutionOther: "" }),
      );
      expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { institutionId: "invalid" } });
      expect(await authUsers(username)).toEqual([]);
    });

    it("noto'g'ri to'ldirilgan forma: hech narsa yaratilmaydi", async () => {
      const username = usernameFor("invalid");
      const result = await registerAccount(deps(), form(username, { password: "1234567890", passwordConfirm: "1234567890" }));
      expect(result).toEqual({ ok: false, code: "INVALID_INPUT", fields: { password: "too_common" } });
      expect(await authUsers(username)).toEqual([]);
    });

    it("\"yetim\" Auth hisobi (avvalgi urinish yarim yo'lda uzilgan) tozalanadi va username qayta ishlatiladi", async () => {
      const username = usernameFor("orphan");
      const admin = createSupabaseAdminClient();
      const orphan = await admin.auth.admin.createUser({ email: authIdentifier(username), password, email_confirm: true });
      expect(orphan.error).toBeNull();
      const orphanId = orphan.data.user!.id;
      created.push(orphanId);
      // Hisob bir daqiqadan eski deb belgilanadi (haqiqatda shuncha vaqt o'tgan bo'lardi).
      await database.query("update auth.users set created_at = now() - interval '2 minutes' where id = $1", [orphanId]);

      const result = await registerAccount(deps(), form(username));
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      created.push(result.value.userId);
      expect(result.value.userId).not.toBe(orphanId);
      expect(await authUsers(username)).toEqual([result.value.userId]);
    });

    it("hozirgina yaratilgan profilsiz hisobga tegilmaydi: u bajarilayotgan boshqa ro'yxatdan o'tish bo'lishi mumkin", async () => {
      const username = usernameFor("young");
      const admin = createSupabaseAdminClient();
      const inProgress = await admin.auth.admin.createUser({ email: authIdentifier(username), password, email_confirm: true });
      created.push(inProgress.data.user!.id);

      const result = await registerAccount(deps(), form(username));
      expect(result).toEqual({ ok: false, code: "USERNAME_TAKEN" });
      expect(await authUsers(username)).toEqual([inProgress.data.user!.id]);
    });
  });

  // -------------------------------------------------------------------------------------------
  describe("kirish", () => {
    it("username va parol bilan kiriladi; seans HttpOnly cookie'ga yoziladi", async () => {
      const account = await register("login");
      const { result, cookies } = await signIn(` ${account.username.toUpperCase()} `, password);
      expect(result).toEqual({ ok: true, value: { userId: account.userId } });

      expect(cookies.written.length).toBeGreaterThan(0);
      for (const cookie of cookies.written) {
        expect(cookie.name === SESSION_COOKIE_NAME || cookie.name.startsWith(`${SESSION_COOKIE_NAME}.`), cookie.name).toBe(true);
        expect(cookie.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
      }
      const session = await readSession(cookies);
      expect(session?.user?.id).toBe(account.userId);
    });

    it("cookie'dagi seans bilan foydalanuvchi faqat o'z arizasini ko'radi (RLS)", async () => {
      const account = await register("own");
      await register("other");
      const { cookies } = await signIn(account.username, password);

      // Keyingi so'rov: yangi mijoz, o'sha cookie'lar.
      const client = createSupabaseServerClient(cookies);
      const claims = await client.auth.getClaims();
      expect(claims.data?.claims.sub).toBe(account.userId);
      const profiles = await client.from("profiles").select("id, status");
      expect(profiles.error).toBeNull();
      expect(profiles.data).toEqual([{ id: account.userId, status: "pending" }]);
    });

    it("noto'g'ri parol va mavjud bo'lmagan username bir xil javob oladi; cookie yozilmaydi", async () => {
      const account = await register("wrong");
      const wrongPassword = await signIn(account.username, `${password}-xato`);
      const unknownUser = await signIn(usernameFor("ghost"), password);
      expect(wrongPassword.result).toEqual({ ok: false, code: "INVALID_CREDENTIALS" });
      expect(unknownUser.result).toEqual(wrongPassword.result);
      expect(wrongPassword.cookies.written).toEqual([]);
      expect(unknownUser.cookies.written).toEqual([]);
    });

    it("bitta manzildan 5 ta noto'g'ri urinishdan keyin to'g'ri parol ham qabul qilinmaydi; boshqa manzildan kirish mumkin", async () => {
      const account = await register("limit");
      const ip = nextIp();
      for (let attempt = 1; attempt <= RATE_LIMITS.signInPair.limit; attempt += 1) {
        const { result } = await signIn(account.username, `notogri-parol-${attempt}`, ip);
        expect(result).toEqual({ ok: false, code: "INVALID_CREDENTIALS" });
      }
      const blocked = await signIn(account.username, password, ip);
      expect(blocked.result).toMatchObject({ ok: false, code: "RATE_LIMITED" });
      expect(blocked.cookies.written).toEqual([]);

      const elsewhere = await signIn(account.username, password, nextIp());
      expect(elsewhere.result.ok).toBe(true);
    });

    it("urinishlar bazada xesh kalit bilan saqlanadi: username va manzil ochiq yozilmaydi", async () => {
      const account = await register("hash");
      const ip = nextIp();
      await signIn(account.username, "notogri-parol-1", ip);
      const { rows } = await database.query<{ key: string }>(
        "select key from private.rate_limits where window_start >= $1::timestamptz - interval '1 hour'",
        [startedAt.toISOString()],
      );
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.key).toMatch(/^[0-9a-f]{64}$/);
        expect(row.key).not.toContain(account.username);
      }
    });
  });

  // -------------------------------------------------------------------------------------------
  describe("chiqish", () => {
    it("cookie'lar o'chiriladi va seans Auth'da tugatiladi: eski yangilash tokeni endi ishlamaydi", async () => {
      const account = await register("logout");
      const { cookies } = await signIn(account.username, password);
      const before = await readSession(cookies);
      expect(before?.refresh_token).toBeTruthy();

      await signOut(createSupabaseServerClient(cookies), cookies);
      expect(cookies.getAll()).toEqual([]);

      const refresh = await apiRequest<{ error_code?: string }>(api, "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: { refresh_token: before!.refresh_token },
      });
      expect(refresh.status).toBe(400);
    });
  });

  // -------------------------------------------------------------------------------------------
  describe("seansni yangilash (proxy)", () => {
    const setCookies = (response: NextResponse) => response.cookies.getAll();

    it("seans cookie'si bo'lmagan so'rovga tegilmaydi", async () => {
      const response = (await refreshSession(requestWith([{ name: "NEXT_LOCALE", value: "uz" }])))(NextResponse.next());
      expect(setCookies(response)).toEqual([]);
      expect(response.headers.get("cache-control")).toBeNull();
    });

    it("muddati o'tmagan seans o'zgartirilmaydi", async () => {
      const account = await register("fresh");
      const { cookies } = await signIn(account.username, password);
      const response = (await refreshSession(requestWith(cookies.getAll())))(NextResponse.next());
      expect(setCookies(response)).toEqual([]);
    });

    it("muddati o'tgan seans yangilanadi: yangi tokenlar so'rovga ham, javobga ham yoziladi", async () => {
      const account = await register("expired");
      const { cookies } = await signIn(account.username, password);
      const old = (await readSession(cookies))!;
      // Kirish tokenining muddati o'tgan deb belgilanadi; yangilash tokeni haqiqiy.
      const expired = sessionCookies({ ...old, expires_at: Math.floor(Date.now() / 1000) - 60 });

      const request = requestWith(expired);
      const response = (await refreshSession(request))(NextResponse.next());

      // Javob: brauzer uchun yangi cookie'lar, o'sha himoya sozlamalari bilan; keshlash taqiqlangan.
      const written = setCookies(response);
      expect(written.length).toBeGreaterThan(0);
      for (const cookie of written) expect(cookie).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
      expect(response.headers.get("cache-control")).toContain("no-store");

      // So'rov: shu so'rovdagi sahifa yangilangan seansni ko'radi.
      const forwarded = memoryCookies(request.cookies.getAll());
      const renewed = (await readSession(forwarded))!;
      expect(renewed.refresh_token).not.toBe(old.refresh_token);
      expect(renewed.expires_at).toBeGreaterThan(Math.floor(Date.now() / 1000));
      const claims = await createSupabaseServerClient(forwarded).auth.getClaims();
      expect(claims.data?.claims.sub).toBe(account.userId);

      // Javobdagi cookie'lar so'rovga yozilganlari bilan bir xil.
      expect(Object.fromEntries(written.map((cookie) => [cookie.name, cookie.value]))).toEqual(
        Object.fromEntries(forwarded.getAll().map((cookie) => [cookie.name, cookie.value])),
      );
    });

    it("tugatilgan seans (chiqilgan) yangilanmaydi: cookie'lar o'chiriladi", async () => {
      const account = await register("revoked");
      const { cookies } = await signIn(account.username, password);
      const old = (await readSession(cookies))!;
      const stale = sessionCookies({ ...old, expires_at: Math.floor(Date.now() / 1000) - 60 });
      await signOut(createSupabaseServerClient(cookies), cookies);

      const request = requestWith(stale);
      const response = (await refreshSession(request))(NextResponse.next());
      const written = setCookies(response);
      expect(written.length).toBeGreaterThan(0);
      for (const cookie of written) expect(cookie.value).toBe("");
      const claims = await createSupabaseServerClient(memoryCookies(request.cookies.getAll().filter((cookie) => cookie.value !== ""))).auth.getClaims();
      expect(claims.data?.claims).toBeUndefined();
    });

    it("buzilgan cookie dasturni yiqitmaydi; seans yo'q deb hisoblanadi", async () => {
      const request = requestWith([{ name: SESSION_COOKIE_NAME, value: "base64-bu-seans-emas" }]);
      const apply = await refreshSession(request);
      const response = apply(NextResponse.next());
      expect(response.status).toBe(200);
      const claims = await createSupabaseServerClient(memoryCookies(request.cookies.getAll())).auth.getClaims();
      expect(claims.data?.claims).toBeUndefined();
    });
  });

  // -------------------------------------------------------------------------------------------
  describe("profil topilmaganda sabab (hisob sahifasi)", () => {
    it("profilsiz hisob — `missing_profile`; Auth hisobi o'chirilgach o'sha seans — `stale_session`", async () => {
      const username = usernameFor("noprofile");
      const admin = createSupabaseAdminClient();
      const createdUser = await admin.auth.admin.createUser({ email: authIdentifier(username), password, email_confirm: true });
      const userId = createdUser.data.user!.id;
      created.push(userId);

      const { createClient } = await import("@supabase/supabase-js");
      const session = createClient(api.url, api.publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const signedIn = await session.auth.signInWithPassword({ email: authIdentifier(username), password });
      expect(signedIn.error).toBeNull();
      expect(await resolveMissingProfile(session.auth)).toBe("missing_profile");

      // Token imzosi hali to'g'ri (getClaims o'tadi), lekin Auth foydalanuvchini tanimaydi.
      expect((await admin.auth.admin.deleteUser(userId)).error).toBeNull();
      expect((await session.auth.getClaims()).data?.claims?.sub).toBe(userId);
      expect(await resolveMissingProfile(session.auth)).toBe("stale_session");
    });
  });
});
