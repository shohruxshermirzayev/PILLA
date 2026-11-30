import { apiConfig, type ApiConfig, removeTestAccounts } from "@pilla/supabase/test-support/api";
import { authIdentifier } from "@pilla/shared";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFirstAdmin, validateFirstAdmin } from "../../scripts/create-first-admin.mjs";

/** Birinchi Admin buyrug'i (D-48) haqiqiy Supabase bilan. Bazada faol Admin bo'lmasligi kerak. */
const config = apiConfig();

describe.skipIf(!config)("birinchi Admin buyrug'i: haqiqiy Supabase bilan", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(4).toString("hex");
  const password = `Kitob-${randomBytes(9).toString("base64url")}`;
  const created: string[] = [];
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
});
