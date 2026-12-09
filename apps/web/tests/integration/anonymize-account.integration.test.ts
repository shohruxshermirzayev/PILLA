import { apiConfig, type ApiConfig, createAuthAccount, removeTestAccounts, signIn } from "@pilla/supabase/test-support/api";
import { authIdentifier } from "@pilla/shared";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { anonymizeAccount } from "../../src/lib/auth/anonymize-account";

/**
 * Hisobni o'chirish (audit H3) — HAQIQIY Supabase bilan (faqat lokal sinov steki yoki CI): baza (`anonymize_profile`),
 * Auth (yumshoq o'chirish — kirib bo'lmaydi) va Storage (`private-videos/<id>/` fayllari haqiqatan o'chadi).
 * Seans o'rniga service_role (bazada ruxsat etilgan yo'l); Admin ruxsati va aal2 PGlite testlarida tekshiriladi.
 */
const config = apiConfig();

describe.skipIf(!config)("hisobni anonimlashtirish: haqiqiy Auth va Storage bilan", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(4).toString("hex");
  const password = `Kitob-${randomBytes(9).toString("base64url")}`;
  const username = `an_user_${suffix}`;
  const ids: string[] = [];
  let database: pg.Client;
  let userId = "";
  const service = () => createClient(api.url, api.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

  beforeAll(async () => {
    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();
    userId = await createAuthAccount(api, authIdentifier(username), password);
    ids.push(userId);
    const phone = `+99897${String(Number.parseInt(suffix.slice(0, 5), 16) % 100_000).padStart(5, "0")}01`;
    await database.query("insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', 'Sinov', 'Foydalanuvchi')", [userId, username, phone]);
    for (const name of ["dars-1.mp4", "dars-2.mp4"]) {
      const { error } = await service().storage.from("private-videos").upload(`${userId}/${name}`, new Uint8Array(64), { contentType: "video/mp4" });
      expect(error).toBeNull();
    }
  });

  afterAll(async () => {
    if (!database) return;
    try {
      await removeTestAccounts(database, api, ids);
    } finally {
      await database.end();
    }
  });

  it("profil anonim, kirib bo'lmaydi, yopiq videolar Storage'dan o'chadi; qayta bosish xavfsiz", async () => {
    await expect(signIn(api, authIdentifier(username), password)).resolves.toEqual(expect.any(String));
    const logs: string[] = [];
    const deps = { session: service(), admin: service(), log: (event: string) => logs.push(event) };
    expect(await anonymizeAccount(deps, userId)).toEqual({ ok: true, videosRemoved: 2 });

    const profile = await database.query("select status, username, phone, first_name, last_name, email from public.profiles where id = $1", [userId]);
    expect(profile.rows[0]).toMatchObject({ status: "deleted", phone: null, first_name: null, last_name: null, email: null });
    expect(profile.rows[0].username).not.toBe(username);
    await expect(signIn(api, authIdentifier(username), password)).rejects.toThrow();
    const stored = await database.query("select count(*)::int as n from storage.objects where bucket_id = 'private-videos' and split_part(name, '/', 1) = $1", [userId]);
    expect(stored.rows[0].n).toBe(0);
    const auth = await database.query("select email, deleted_at from auth.users where id = $1", [userId]);
    expect(auth.rows[0]?.deleted_at ?? "deleted").not.toBeNull();
    expect(JSON.stringify(auth.rows)).not.toContain(username);

    // Ikkinchi bosish: profil allaqachon anonim — faqat tozalash, xatosiz.
    expect(await anonymizeAccount(deps, userId)).toEqual({ ok: true, videosRemoved: 0 });
    expect(logs).toEqual([]);
  });
});
