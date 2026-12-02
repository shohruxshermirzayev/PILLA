import { apiConfig, type ApiConfig, removeTestAccounts } from "@pilla/supabase/test-support/api";
import { authIdentifier } from "@pilla/shared";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFirstAdmin, validateFirstAdmin } from "../../scripts/create-first-admin.mjs";
import { databaseLookup, isLocalSupabase, setAdminPassword } from "../../scripts/set-admin-password.mjs";

/** Birinchi Admin buyrug'i (D-48) haqiqiy Supabase bilan. Bazada faol Admin bo'lmasligi kerak. */
const config = apiConfig();

describe.skipIf(!config)("birinchi Admin buyrug'i: haqiqiy Supabase bilan", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(4).toString("hex");
  const password = `Kitob-${randomBytes(9).toString("base64url")}`;
  const created: string[] = [];
  let firstAdmin: { userId: string; username: string } | null = null;
  let database: pg.Client;
  const admin = () => createClient(api.url, api.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const input = (label: string, overrides: Partial<Parameters<typeof createFirstAdmin>[1]> = {}) => ({
    username: `first_${label}_${suffix}`,
    firstName: "Anvar",
    lastName: "Karimov",
    phone: `+99877${String(Number.parseInt(suffix.slice(0, 5), 16) % 1_000_000).padStart(6, "0")}${label.length % 10}`,
    password,
    ...overrides,
  });

  beforeAll(async () => {
    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();
    const { rows } = await database.query<{ total: number }>("select private.active_admin_count() as total");
    if (rows[0]!.total > 0) throw new Error("Bazada faol Admin bor: bu test toza bazani talab qiladi (supabase db reset)");
  });

  afterAll(async () => {
    if (!database) return;
    try {
      await removeTestAccounts(database, api, created);
    } finally {
      await database.end();
    }
  });

  it("yaroqsiz qiymatlar Auth'ga yuborilmasdan rad etiladi", async () => {
    expect(validateFirstAdmin(input("v", { username: "admin" }))).toBe("username: reserved");
    expect(validateFirstAdmin(input("v", { password: "1234567890" }))).toBe("password: too_common");
    expect(validateFirstAdmin(input("v", { phone: "123" }))).toBe("phone: invalid");
    expect(validateFirstAdmin(input("v", { firstName: " " }))).toBe("firstName: required");
    const result = await createFirstAdmin(admin(), input("v", { password: "1234567890" }));
    expect(result).toEqual({ ok: false, reason: "invalid", detail: "password: too_common" });
  });

  it("faol Admin yo'q bo'lsa: Admin yaratiladi, u username va parol bilan kira oladi; ikkinchi marta ishlamaydi", async () => {
    const first = await createFirstAdmin(admin(), input("one"));
    expect(first).toMatchObject({ ok: true, username: `first_one_${suffix}` });
    if (!first.ok) return;
    created.push(first.userId);
    firstAdmin = { userId: first.userId, username: first.username };

    const { rows } = await database.query(
      `select p.status::text, ur.role_code from public.profiles p join public.user_roles ur on ur.user_id = p.id where p.id = $1`,
      [first.userId],
    );
    expect(rows).toEqual([{ status: "active", role_code: "admin" }]);

    const session = createClient(api.url, api.publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const signedIn = await session.auth.signInWithPassword({ email: authIdentifier(first.username), password });
    expect(signedIn.error).toBeNull();
    expect(signedIn.data.user?.id).toBe(first.userId);

    const second = await createFirstAdmin(admin(), input("two"));
    expect(second).toEqual({ ok: false, reason: "admin_exists" });
    // Ikkinchi urinishning Auth hisobi qaytarib o'chirilgan.
    const leftover = await database.query("select 1 from auth.users where email = $1", [authIdentifier(`first_two_${suffix}`)]);
    expect(leftover.rowCount).toBe(0);
  });

  it("admin:password: faqat lokal, faqat faol Admin; yangi parol bilan kiriladi, eskisi bilan emas", async () => {
    expect(firstAdmin).not.toBeNull();
    if (!firstAdmin) return;
    const signIn = (username: string, secret: string) =>
      createClient(api.url, api.publicKey, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({
        email: authIdentifier(username),
        password: secret,
      });
    const next = `Daftar-${randomBytes(9).toString("base64url")}`;

    expect(isLocalSupabase("http://127.0.0.1:54321")).toBe(true);
    expect(isLocalSupabase("https://abc.supabase.co")).toBe(false);
    expect(await setAdminPassword(admin(), "https://abc.supabase.co", databaseLookup(database), firstAdmin.username, next)).toEqual({ ok: false, reason: "not_local" });
    expect(await setAdminPassword(admin(), api.url, databaseLookup(database), firstAdmin.username, "1234567890")).toEqual({
      ok: false,
      reason: "invalid_password",
      detail: "too_common",
    });
    expect(await setAdminPassword(admin(), api.url, databaseLookup(database), `yoq_${suffix}`, next)).toEqual({ ok: false, reason: "not_found" });

    // Admin bo'lmagan faol hisob: paroli o'zgartirilmaydi.
    const member = await admin().auth.admin.createUser({ email: authIdentifier(`member_${suffix}`), password, email_confirm: true });
    const memberId = member.data.user!.id;
    created.push(memberId);
    await database.query("insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', 'Aziza', 'Karimova')", [
      memberId,
      `member_${suffix}`,
      `+99878${String(Number.parseInt(suffix.slice(0, 5), 16) % 1_000_000).padStart(6, "0")}9`,
    ]);
    expect(await setAdminPassword(admin(), api.url, databaseLookup(database), `member_${suffix}`, next)).toEqual({ ok: false, reason: "not_admin" });
    expect((await signIn(`member_${suffix}`, password)).error).toBeNull();

    // Admin: username katta harf bilan ham topiladi; yangi parol ishlaydi, eski parol — yo'q.
    expect(await setAdminPassword(admin(), api.url, databaseLookup(database), firstAdmin.username.toUpperCase(), next)).toEqual({ ok: true, username: firstAdmin.username });
    expect((await signIn(firstAdmin.username, next)).error).toBeNull();
    expect((await signIn(firstAdmin.username, password)).error?.code).toBe("invalid_credentials");
  });
});
