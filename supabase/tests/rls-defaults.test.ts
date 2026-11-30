import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/**
 * Standart himoya (docs/DATABASE_SCHEMA.md §1): har bir jadvalda RLS yoqilgan; siyosat va aniq
 * GRANT berilmaguncha jadval API rollari uchun yopiq.
 *
 * Bu testlar yangi jadval qo'shilganda ham ishlaydi: `public` sxemasidagi har bir jadvalni tekshiradi.
 */
describe('standart himoya: RLS va ruxsatlar', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  it('public sxemasidagi har bir jadvalda RLS yoqilgan', async () => {
    const rows = await db.query<{ table_name: string; rls: boolean }>(
      `select c.relname as table_name, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') order by c.relname`,
    );
    expect(rows.map((row) => row.table_name)).toEqual(
      expect.arrayContaining(['audit_logs', 'permissions', 'profiles', 'role_permissions', 'roles', 'user_roles']),
    );
    expect(rows.filter((row) => !row.rls)).toEqual([]);
  });

  it("API rollarida hech qaysi jadvalga avtomatik huquq yo'q: o'qish, yozish, tozalash va boshqalar (K-11)", async () => {
    // Supabase standart holatda API rollariga TRUNCATE, REFERENCES, TRIGGER va MAINTAIN huquqlarini beradi;
    // ular birinchi migratsiyada olib tashlangan. Kerakli huquq har bir jadvalga aniq GRANT bilan beriladi (M4).
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s on %s', r.rolname, p.privilege, c.relname) as grant
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']) as p(privilege)
       where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
         and has_table_privilege(r.rolname, c.oid, p.privilege)
       order by 1`,
    );
    expect(rows.map((row) => row.grant)).toEqual([]);
  });

  it("API rollarida hech qaysi ketma-ketlikka avtomatik huquq yo'q", async () => {
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s on %s', r.rolname, p.privilege, c.relname) as grant
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) as p(privilege)
       where n.nspname = 'public' and c.relkind = 'S'
         and has_sequence_privilege(r.rolname, c.oid, p.privilege)
       order by 1`,
    );
    expect(rows.map((row) => row.grant)).toEqual([]);
  });

  it.each(['anon', 'authenticated'])("%s roli jadvalni tozalay olmaydi (TRUNCATE RLS'ga bo'ysunmaydi)", async (role) => {
    await db.query(`set local role ${role}`);
    for (const table of ['profiles', 'roles', 'permissions', 'role_permissions', 'user_roles']) {
      const failure = await expectFailure(db, () => db.query(`truncate public.${table} cascade`));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    }
  });

  it("anonim so'rov (anon) hech qaysi jadvalni o'qiy olmaydi", async () => {
    await createProfile(db);
    await db.query('set local role anon');
    for (const table of ['profiles', 'roles', 'permissions', 'role_permissions', 'user_roles', 'audit_logs']) {
      const failure = await expectFailure(db, () => db.query(`select 1 from public.${table} limit 1`));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    }
  });

  it("anonim so'rov profil yarata olmaydi va audit jurnaliga yoza olmaydi", async () => {
    await db.query('set local role anon');
    const profile = await expectFailure(db, () =>
      db.query("insert into public.profiles (id, username, phone) values (gen_random_uuid(), 'begona', '+998901234567')"),
    );
    expect(profile.code).toBe(SQLSTATE.insufficientPrivilege);
    const audit = await expectFailure(db, () => db.query("insert into public.audit_logs (action) values ('auth.login')"));
    expect(audit.code).toBe(SQLSTATE.insufficientPrivilege);
  });
});
