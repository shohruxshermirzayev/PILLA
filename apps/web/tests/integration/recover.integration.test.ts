import { authIdentifier } from "@pilla/shared";
import { apiConfig, type ApiConfig, createAuthAccount, removeTestAccounts } from "@pilla/supabase/test-support/api";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Parolni tiklash (D-56) haqiqiy Supabase bilan: Admin kod yaratadi (bazadagi funksiya, Admin seansi nomidan),
 * foydalanuvchi kod bilan yangi parol o'rnatadi (server kodi), eski parol va eski seanslar ishlamay qoladi.
 * Faqat ishlab turgan Supabase'da yuradi; sinov hisoblari va hisoblagich oxirida tozalanadi.
 */
const config = apiConfig();

const memoryCookies = () => {
  const values = new Map<string, string>();
  return {
    getAll: () => [...values].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      if (value === "" || options?.maxAge === 0) values.delete(name);
      else values.set(name, value);
    },
  };
};

describe.skipIf(!config)("parolni tiklash: haqiqiy Supabase bilan", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(5).toString("hex");
  const startedAt = new Date();
  const created: string[] = [];
  let database: pg.Client;
  let counter = 0;
  let adminId = "";

  let recoverPassword: typeof import("@/lib/auth/recover").recoverPassword;
  let signInWithUsername: typeof import("@/lib/auth/sign-in").signInWithUsername;
  let createRateLimiter: typeof import("@/lib/auth/rate-limit").createRateLimiter;
  let RATE_LIMITS: typeof import("@/lib/auth/rate-limit").RATE_LIMITS;
  let createSupabaseAdminClient: typeof import("@/lib/supabase/admin").createSupabaseAdminClient;
  let createSupabaseServerClient: typeof import("@/lib/supabase/server").createSupabaseServerClient;

  const oldPassword = `Kitob-${randomBytes(9).toString("base64url")}`;
  const newPassword = `Daftar-${randomBytes(9).toString("base64url")}`;
  const nextIp = () => `192.0.2.${(counter += 1)}`;
  const phone = () => `+99896${String(Number.parseInt(suffix.slice(0, 5), 16) % 100_000).padStart(5, "0")}${String((counter += 1)).padStart(2, "0")}`;

  /** Foydalanuvchi: Auth hisobi va faol profil (ro'yxatdan o'tish va Admin qarori bu testning mavzusi emas). */
  const createUser = async (label: string, status = "active") => {
    const username = `rc_${label}_${suffix}`;
    const id = await createAuthAccount(api, authIdentifier(username), oldPassword);
    created.push(id);
    await database.query(
      "insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, $4::public.user_status, 'Sinov', 'Foydalanuvchi')",
      [id, username, phone(), status],
    );
    return { id, username };
  };

  /** Admin nomidan (aal2 seans) tiklash kodini yaratadi: ilova bajaradigan yo'lning aynan o'zi. */
  const adminCreatesCode = async (userId: string, actor = adminId): Promise<string> => {
    await database.query("begin");
    try {
      await database.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: actor, role: "authenticated", aal: "aal2" })]);
      await database.query("set local role authenticated");
      const { rows } = await database.query<{ code: string }>("select public.create_recovery_code($1::uuid) as code", [userId]);
      await database.query("commit");
      return rows[0]!.code;
    } catch (error) {
      await database.query("rollback");
      throw error;
    }
  };

  const recover = (username: string, code: string, overrides: Record<string, string> = {}, clientIp: string | null = nextIp()) => {
    const admin = createSupabaseAdminClient();
    return recoverPassword(
      { admin, limiter: createRateLimiter(admin), clientIp },
      { username, code, password: newPassword, passwordConfirm: newPassword, ...overrides },
    );
  };

  const signIn = async (username: string, secret: string) => {
    const admin = createSupabaseAdminClient();
    const cookies = memoryCookies();
    const result = await signInWithUsername(
      { session: createSupabaseServerClient(cookies), limiter: createRateLimiter(admin), clientIp: nextIp() },
      { username, password: secret },
    );
    return { result, cookies };
  };

  beforeAll(async () => {
    vi.stubEnv("SUPABASE_URL", api.url);
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", api.publicKey);
    vi.stubEnv("SUPABASE_SECRET_KEY", api.secretKey);
    ({ recoverPassword } = await import("@/lib/auth/recover"));
    ({ signInWithUsername } = await import("@/lib/auth/sign-in"));
    ({ createRateLimiter, RATE_LIMITS } = await import("@/lib/auth/rate-limit"));
    ({ createSupabaseAdminClient } = await import("@/lib/supabase/admin"));
    ({ createSupabaseServerClient } = await import("@/lib/supabase/server"));

    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();

    const adminName = `rc_admin_${suffix}`;
    adminId = await createAuthAccount(api, authIdentifier(adminName), oldPassword);
    created.push(adminId);
    await database.query("insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', 'Sinov', 'Admin')", [
      adminId,
      adminName,
      phone(),
    ]);
    await database.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [adminId]);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!database) return;
    try {
      // Tiklash kodlari hisoblarga tashqi kalit bilan bog'langan: avval ular (faqat shu test yaratganlari).
      await database.query("delete from private.recovery_codes where user_id = any($1::uuid[]) or created_by = any($1::uuid[])", [created]);
      await removeTestAccounts(database, api, created);
    } finally {
      try {
        await database.query("delete from private.rate_limits where window_start >= $1::timestamptz - interval '1 hour'", [startedAt.toISOString()]);
      } finally {
        await database.end();
      }
    }
  });

  it("kod bilan parol yangilanadi: yangi parol bilan kiriladi, eskisi va eski seans ishlamaydi", async () => {
    const user = await createUser("ok");
    const before = await signIn(user.username, oldPassword);
    expect(before.result.ok).toBe(true);
    const sessions = await database.query("select 1 from auth.sessions where user_id = $1", [user.id]);
    expect(sessions.rowCount).toBeGreaterThan(0);

    const code = await adminCreatesCode(user.id);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    // Foydalanuvchi kodni kichik harf va ajratuvchisiz yozishi mumkin.
    const result = await recover(`  ${user.username.toUpperCase()} `, code.replace(/-/g, "").toLowerCase());
    expect(result).toEqual({ ok: true, value: { userId: user.id } });

    expect((await signIn(user.username, newPassword)).result.ok).toBe(true);
    expect((await signIn(user.username, oldPassword)).result).toMatchObject({ ok: false, code: "INVALID_CREDENTIALS" });
    // Parol o'zgarishidan oldingi seanslar tugatilgan (yangi kirish bir seans qoldirdi).
    const after = await database.query("select 1 from auth.sessions where user_id = $1", [user.id]);
    expect(after.rowCount).toBe(1);
  });

  it("kod bir marta ishlaydi", async () => {
    const user = await createUser("once");
    const code = await adminCreatesCode(user.id);
    expect((await recover(user.username, code)).ok).toBe(true);
    expect(await recover(user.username, code, { password: `${newPassword}-2`, passwordConfirm: `${newPassword}-2` })).toEqual({
      ok: false,
      code: "INVALID_RECOVERY",
    });
    expect((await signIn(user.username, newPassword)).result.ok).toBe(true);
  });

  it("noto'g'ri kod, begona kod va mavjud bo'lmagan hisob: bir xil javob, parol o'zgarmaydi", async () => {
    const user = await createUser("wrong");
    const other = await createUser("other");
    const code = await adminCreatesCode(user.id);
    const otherCode = await adminCreatesCode(other.id);

    expect(await recover(user.username, "ABCD-EFGH-JKLM")).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    expect(await recover(user.username, otherCode)).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    expect(await recover(`rc_yoq_${suffix}`, code)).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    expect((await signIn(user.username, oldPassword)).result.ok).toBe(true);
    // Noto'g'ri urinishlar kodni bekor qilmaydi (D-56): to'g'ri kod hamon ishlaydi.
    expect((await recover(user.username, code)).ok).toBe(true);
  });

  it("yangi kod avvalgisini bekor qiladi", async () => {
    const user = await createUser("renew");
    const first = await adminCreatesCode(user.id);
    const second = await adminCreatesCode(user.id);
    expect(await recover(user.username, first)).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    expect((await recover(user.username, second)).ok).toBe(true);
  });

  it("eskirgan kod ishlamaydi", async () => {
    const user = await createUser("expired");
    const code = await adminCreatesCode(user.id);
    await database.query(
      "update private.recovery_codes set created_at = now() - interval '25 hours', expires_at = now() - interval '1 hour' where user_id = $1",
      [user.id],
    );
    expect(await recover(user.username, code)).toEqual({ ok: false, code: "INVALID_RECOVERY" });
  });

  it("bloklangan hisob uchun kod berilmaydi; o'zi uchun ham", async () => {
    const blocked = await createUser("blocked", "blocked");
    await expect(adminCreatesCode(blocked.id)).rejects.toMatchObject({ code: "PL002" });
    await expect(adminCreatesCode(adminId)).rejects.toMatchObject({ code: "PL003" });
  });

  it("zaif parol kodni ishlatib yubormaydi", async () => {
    const user = await createUser("weak");
    const code = await adminCreatesCode(user.id);
    expect(await recover(user.username, code, { password: "qisqa", passwordConfirm: "qisqa" })).toMatchObject({
      ok: false,
      code: "INVALID_INPUT",
      fields: { password: "too_short" },
    });
    expect((await recover(user.username, code)).ok).toBe(true);
  });

  it("noto'g'ri urinishlar chegarasi: hisob bo'yicha soatiga 10, keyin to'g'ri kod ham tekshirilmaydi", async () => {
    const user = await createUser("limit");
    const code = await adminCreatesCode(user.id);
    for (let attempt = 0; attempt < RATE_LIMITS.recoverAccount.limit; attempt += 1) {
      expect(await recover(user.username, "ABCD-EFGH-JKLM")).toEqual({ ok: false, code: "INVALID_RECOVERY" });
    }
    expect(await recover(user.username, code)).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect((await signIn(user.username, oldPassword)).result.ok).toBe(true);
  });
});
