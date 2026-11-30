import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  createAuthUser,
  createProfile,
  createTestDatabase,
  expectFailure,
  migrationFiles,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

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

  it('Auth foydalanuvchisining email manzili yagona', async () => {
    // Username'ning yagonaligi shunga tayanadi: har bir username bitta texnik manzilga aylanadi (D-45).
    const id = await createAuthUser(db, 'yagona@users.pilla.invalid');
    expect(id).toEqual(expect.any(String));
    const failure = await expectFailure(db, () => createAuthUser(db, 'yagona@users.pilla.invalid'));
    expect(failure.code).toBe(SQLSTATE.uniqueViolation);
    expect(failure.message).toContain('users_email_partial_key');
  });

  it("auth.sessions jadvali bor: foydalanuvchi seanslarini o'chirish mumkin", async () => {
    const id = await createAuthUser(db);
    await db.query('insert into auth.sessions (id, user_id) values (gen_random_uuid(), $1), (gen_random_uuid(), $1)', [id]);
    await db.query('delete from auth.sessions where user_id = $1', [id]);
    const [row] = await db.query<{ total: number }>('select count(*)::int as total from auth.sessions where user_id = $1', [id]);
    expect(row!.total).toBe(0);
  });

  it("auth.sessions da seanslar ro'yxati o'qiydigan ustunlar bor (qurilma, manzil, daraja, muddat, faollik)", async () => {
    const rows = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'auth' and table_name = 'sessions' and column_name = any($1::text[])",
      [['user_agent', 'ip', 'aal', 'not_after', 'refreshed_at']],
    );
    expect(rows.map((r) => r.column_name).sort()).toEqual(['aal', 'ip', 'not_after', 'refreshed_at', 'user_agent']);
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

  describe('test yordamchilari', () => {
    it("asRole: so'rov API roli va so'rov egasi nomidan bajariladi, keyin avvalgi holat tiklanadi", async () => {
      const id = await createAuthUser(db);
      const [before] = await db.query<{ who: string }>('select current_user::text as who');

      const inside = await asRole(db, { role: 'authenticated', userId: id, claims: { aal: 'aal2' } }, async () => {
        const [row] = await db.query<{ who: string; uid: string; role: string; aal: string }>(
          "select current_user::text as who, auth.uid()::text as uid, auth.role() as role, auth.jwt() ->> 'aal' as aal",
        );
        return row;
      });
      expect(inside).toEqual({ who: 'authenticated', uid: id, role: 'authenticated', aal: 'aal2' });

      const [after] = await db.query<{ who: string; uid: string | null }>(
        'select current_user::text as who, auth.uid()::text as uid',
      );
      expect(after).toEqual({ who: before!.who, uid: null });
    });

    it("asRole: anonim so'rovda so'rov egasi yo'q", async () => {
      const row = await asRole(db, { role: 'anon' }, async () => {
        const [result] = await db.query<{ who: string; uid: string | null }>(
          'select current_user::text as who, auth.uid()::text as uid',
        );
        return result;
      });
      expect(row).toEqual({ who: 'anon', uid: null });
    });

    it("expectFailure: kutilgan xatodan keyin test shu tranzaksiyada davom etadi", async () => {
      const failure = await expectFailure(db, () => db.query('select 1 / 0'));
      expect(failure.code).toBe('22012');
      const [row] = await db.query<{ ok: number }>('select 1 as ok');
      expect(row?.ok).toBe(1);
    });

    it("expectFailure: xato bo'lmasa testni yiqitadi", async () => {
      await expect(expectFailure(db, () => db.query('select 1'))).rejects.toThrow(/Baza xatosi kutilgan edi/);
    });

    // Quyidagi ikki test birga ishlaydi: birinchisi yozuv qoldiradi, ikkinchisi u bekor qilinganini tekshiradi.
    it("testlar orasida iz qolmaydi (1/2): yozuv qo'shiladi", async () => {
      await createProfile(db, { username: 'iz_qolmaydi' });
      const [row] = await db.query<{ total: number }>(
        "select count(*)::int as total from public.profiles where username = 'iz_qolmaydi'",
      );
      expect(row?.total).toBe(1);
    });

    it("testlar orasida iz qolmaydi (2/2): oldingi testning yozuvi yo'q va shu qiymat yana ishlatiladi", async () => {
      const [row] = await db.query<{ total: number }>(
        "select count(*)::int as total from public.profiles where username = 'iz_qolmaydi'",
      );
      expect(row?.total).toBe(0);
      await expect(createProfile(db, { username: 'iz_qolmaydi' })).resolves.toBeTypeOf('string');
    });

    it("API roli nomidan bajarilgan so'rov huquqsiz amalni bajara olmaydi", async () => {
      const id = await createProfile(db);
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'authenticated', userId: id }, () =>
          db.query("insert into public.audit_logs (action) values ('auth.login')"),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  it('migratsiya fayllari versiya bo\'yicha tartiblangan va takrorlanmaydi', () => {
    const versions = migrationFiles().map((migration) => migration.version);
    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions).size).toBe(versions.length);
    expect(versions.every((version) => /^\d{14}$/.test(version))).toBe(true);
    expect([...versions].sort()).toEqual(versions);
  });
});
