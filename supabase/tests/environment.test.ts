import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAuthUser, createTestDatabase, migrationFiles, type TestDatabase } from './support/database.js';

/**
 * Muhit shartnomasi: migratsiyalar va testlar Supabase'ning qaysi qismlariga tayanadi.
 *
 * Bu testlar ikkala muhitda bir xil o'tishi shart: haqiqiy Supabase'da ular Supabase taqdim etgan
 * narsani, jarayon ichidagi bazada esa uning o'rnini bosuvchini (`support/supabase-shim.sql`)
 * tekshiradi. Shu orqali o'rnini bosuvchi haqiqiy muhitga mosligi nazorat qilinadi (D-32).
 */
describe('Muhit: Supabase taqdim etadigan qismlar', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  it('API rollari bor: anon, authenticated, service_role', async () => {
    const rows = await db.query<{ rolname: string; bypass: boolean }>(
      `select rolname, rolbypassrls as bypass from pg_roles
       where rolname in ('anon', 'authenticated', 'service_role') order by rolname`,
    );
    expect(rows).toEqual([
      { rolname: 'anon', bypass: false },
      { rolname: 'authenticated', bypass: false },
      { rolname: 'service_role', bypass: true },
    ]);
  });

  it("auth.users jadvali bor va unga yozuv qo'shish mumkin", async () => {
    const id = await createAuthUser(db);
    const rows = await db.query<{ id: string; email: string }>('select id::text, email::text from auth.users where id = $1', [id]);
    expect(rows).toEqual([{ id, email: `test-${id}@example.test` }]);
  });

  it("auth.uid(), auth.role() va auth.jwt() so'rov egasini request.jwt.claims dan o'qiydi", async () => {
    const id = await createAuthUser(db);
    const claims = JSON.stringify({ sub: id, role: 'authenticated', aal: 'aal1' });
    await db.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    const [row] = await db.query<{ uid: string; role: string; aal: string }>(
      "select auth.uid()::text as uid, auth.role() as role, auth.jwt() ->> 'aal' as aal",
    );
    expect(row).toEqual({ uid: id, role: 'authenticated', aal: 'aal1' });
  });

  it("so'rov egasi ko'rsatilmagan bo'lsa auth.uid() bo'sh qaytadi", async () => {
    await db.query("select set_config('request.jwt.claims', '', true)");
    const [row] = await db.query<{ uid: string | null }>('select auth.uid()::text as uid');
    expect(row?.uid).toBeNull();
  });

  it('API rollari public sxemasidan foydalana oladi (jadvalga kirish alohida GRANT bilan)', async () => {
    const rows = await db.query<{ role: string; usage: boolean }>(
      `select r as role, has_schema_privilege(r, 'public', 'usage') as usage
       from unnest(array['anon', 'authenticated', 'service_role']) as r order by r`,
    );
    expect(rows.every((row) => row.usage)).toBe(true);
  });

  it('migratsiya fayllari versiya bo\'yicha tartiblangan va takrorlanmaydi', () => {
    const versions = migrationFiles().map((migration) => migration.version);
    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions).size).toBe(versions.length);
    expect(versions.every((version) => /^\d{14}$/.test(version))).toBe(true);
    expect([...versions].sort()).toEqual(versions);
  });
});
