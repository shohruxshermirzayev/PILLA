import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  callFunction,
  createProfile,
  createTestDatabase,
  enrollTotp,
  expectFailure,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

/**
 * Xodimlar uchun majburiy TOTP bayrog'i va tiklash kodlari (supabase/migrations/20261212110000_staff_mfa_required.sql).
 */
describe('staff_mfa_required va TOTP tiklash kodlari', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null) => {
    const id = await createProfile(db, { status: 'active' });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const asServer = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const setRequired = (enabled: boolean) =>
    asServer(() => callFunction(db, 'set_staff_mfa_required', { p_enabled: 'boolean' }, { p_enabled: enabled }));
  /** Admin ma'lumoti (users.read/all): TOTP holati va seans darajasiga qarab. */
  const overview = (userId: string, aal: 'aal1' | 'aal2', mfa: 'enrolled' | 'none' = 'none') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal }, mfa }, () => db.query('select public.admin_overview() as v'));
  const issue = (userId: string) =>
    asServer(() => db.query<{ code: string }>('select public.issue_mfa_recovery_codes($1) as code', [userId])).then((rows) =>
      rows.map((row) => row.code),
    );
  const consume = (userId: string, code: string) =>
    asServer(() =>
      callFunction<{ result: boolean }>(db, 'consume_mfa_recovery_code', { p_user_id: 'uuid', p_code: 'text' }, { p_user_id: userId, p_code: code }),
    ).then((rows) => rows[0]!.result);
  const events = (userId: string | null, type: string) =>
    db
      .query<{ n: number }>('select count(*)::int as n from public.security_events where user_id is not distinct from $1 and event_type = $2', [userId, type])
      .then((rows) => rows[0]!.n);

  it("bayroq standart o'chiq: TOTP yoqmagan Admin avvalgidek (D-67) parol bilan ishlaydi", async () => {
    const admin = await member('admin');
    const [flag] = await asRole(db, { role: 'authenticated', userId: admin }, () =>
      db.query<{ v: boolean }>('select public.staff_mfa_required() as v'),
    );
    expect(flag!.v).toBe(false);
    await expect(overview(admin, 'aal1')).resolves.toHaveLength(1);
  });

  it('bayroq yoqilgan: TOTP yoqmagan Admin rad etiladi; TOTP + aal2 bilan ishlaydi; oddiy talabaga ta\'sir qilmaydi', async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const student = await member('student');
    await setRequired(true);
    expect(await events(null, 'staff_mfa_required_on')).toBe(1);

    // admin_overview ruxsatsiz chaqiruvchiga «topilmadi» (PL001) deydi: bo'lim borligi oshkor qilinmaydi.
    expect((await expectFailure(db, () => overview(admin, 'aal1'))).code).toBe('PL001');
    // TOTP yoqilgan, lekin kod kiritilmagan seans — ham rad.
    expect((await expectFailure(db, () => overview(admin, 'aal1', 'enrolled'))).code).toBe('PL001');
    await enrollTotp(db, admin);
    await expect(overview(admin, 'aal2')).resolves.toHaveLength(1);

    // Expert ham `roles.requires_mfa`: TOTP'siz private.mfa_satisfied() false; talabaga ta'sir yo'q.
    const satisfied = async (userId: string) => {
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: 'authenticated', sub: userId, aal: 'aal1' })]);
      return (await db.query<{ v: boolean }>('select private.mfa_satisfied() as v'))[0]!.v;
    };
    expect(await satisfied(expert)).toBe(false);
    expect(await satisfied(student)).toBe(true);
    await setRequired(false);
    expect(await satisfied(expert)).toBe(true);
  });

  it("bayroqni faqat server o'zgartiradi", async () => {
    const admin = await member('admin');
    await enrollTotp(db, admin);
    const failure = await expectFailure(db, () =>
      asRole(db, { role: 'authenticated', userId: admin, claims: { aal: 'aal2' } }, () =>
        callFunction(db, 'set_staff_mfa_required', { p_enabled: 'boolean' }, { p_enabled: false }),
      ),
    );
    expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    for (const role of ['anon', 'authenticated'] as const) {
      const direct = await expectFailure(db, () => asRole(db, { role, userId: admin }, () => db.query('select * from private.security_flags')));
      expect(direct.code).toBe(SQLSTATE.insufficientPrivilege);
    }
  });

  it("tiklash kodlari: faqat TOTP yoqilganda, 10 ta, faqat xeshi saqlanadi, bir martalik, ishlatilsa qolganlari ham bekor", async () => {
    const admin = await member('admin');
    expect((await expectFailure(db, () => issue(admin))).code).toBe('55000');
    await enrollTotp(db, admin);

    const codes = await issue(admin);
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/);
    const stored = await db.query<{ code_hash: string }>('select code_hash from private.mfa_recovery_codes where user_id = $1', [admin]);
    expect(stored).toHaveLength(10);
    expect(JSON.stringify(stored)).not.toContain(codes[0]!.replaceAll('-', ''));
    expect(await events(admin, 'mfa_recovery_codes_issued')).toBe(1);

    const [remaining] = await asRole(db, { role: 'authenticated', userId: admin, claims: { aal: 'aal2' } }, () =>
      db.query<{ n: number }>('select public.my_mfa_recovery_codes_remaining() as n'),
    );
    expect(remaining!.n).toBe(10);

    expect(await consume(admin, 'ffff-ffff-ffff-ffff')).toBe(false);
    expect(await consume(admin, 'notogri kod')).toBe(false);
    expect(await events(admin, 'mfa_recovery_code_failed')).toBe(1);
    // Bo'sh joy, tire va katta harf e'tiborsiz.
    expect(await consume(admin, ` ${codes[3]!.toUpperCase().replaceAll('-', ' ')} `)).toBe(true);
    expect(await events(admin, 'mfa_recovery_code_used')).toBe(1);
    expect(await consume(admin, codes[3]!)).toBe(false);
    expect(await consume(admin, codes[4]!)).toBe(false);

    // Qayta berish eskilarini bekor qiladi.
    const fresh = await issue(admin);
    const again = await issue(admin);
    expect(await consume(admin, fresh[0]!)).toBe(false);
    expect(await consume(admin, again[0]!)).toBe(true);
  });

  it('kod funksiyalari API rollariga yopiq', async () => {
    const admin = await member('admin');
    await enrollTotp(db, admin);
    for (const role of ['anon', 'authenticated'] as const) {
      const identity = { role, userId: admin, claims: { aal: 'aal2' } };
      expect((await expectFailure(db, () => asRole(db, identity, () => db.query('select public.issue_mfa_recovery_codes($1)', [admin])))).code).toBe(
        SQLSTATE.insufficientPrivilege,
      );
      expect(
        (await expectFailure(db, () => asRole(db, identity, () => db.query("select public.consume_mfa_recovery_code($1, 'x')", [admin])))).code,
      ).toBe(SQLSTATE.insufficientPrivilege);
      expect((await expectFailure(db, () => asRole(db, identity, () => db.query('select * from private.mfa_recovery_codes')))).code).toBe(
        SQLSTATE.insufficientPrivilege,
      );
    }
  });

  it("rollback hammasini olib tashlaydi va TOTP ixtiyoriyga qaytadi; migratsiya qayta qo'llanadi", async () => {
    const run = async (file: string) => {
      const sql = readFileSync(new URL(file, import.meta.url), 'utf8');
      let current: string[] = [];
      let quoted = false;
      for (const line of sql.split('\n')) {
        if (!quoted && (line.trim() === '' || line.trim().startsWith('--'))) continue;
        current.push(line);
        if ((line.match(/\$\$/g) ?? []).length % 2 === 1) quoted = !quoted;
        if (!quoted && line.trimEnd().endsWith(';')) {
          await db.query(current.join('\n'));
          current = [];
        }
      }
    };
    const objects = () =>
      db
        .query<{ name: string }>(
          `select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and p.proname in ('staff_mfa_required', 'set_staff_mfa_required', 'has_mfa_role',
              'issue_mfa_recovery_codes', 'consume_mfa_recovery_code', 'my_mfa_recovery_codes_remaining', 'mfa_recovery_code_hash')
           union all select 'tbl:' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'private' and c.relname in ('security_flags', 'mfa_recovery_codes') and c.relkind = 'r'
           order by 1`,
        )
        .then((rows) => rows.map((row) => row.name));
    const before = await objects();
    expect(before).toHaveLength(8 + 2);
    await run('../rollback/20261212110000_staff_mfa_required.down.sql');
    expect(await objects()).toEqual([]);
    const admin = await member('admin');
    await expect(overview(admin, 'aal1')).resolves.toHaveLength(1);
    await run('../migrations/20261212110000_staff_mfa_required.sql');
    expect(await objects()).toEqual(before);
  });
});
