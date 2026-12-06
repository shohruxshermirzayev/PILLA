import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * Admin dashboard (supabase/migrations/20261207120000_admin_overview.sql): faqat Admin (users.read/all), faqat sonlar.
 */
describe('admin_overview', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, extra: Record<string, unknown> = {}) => {
    const id = await createProfile(db, { status: 'active', ...extra });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const overview = (userId: string) =>
    asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2' } }, () =>
      db.query<{ v: Record<string, any> }>('select public.admin_overview() as v').then((r) => r[0]!.v),
    );

  it('Admin sonlarni ko\'radi: holatlar, rollar, sinov hisoblari, 14 kunlik faollik', async () => {
    const admin = await member('admin');
    await member('student');
    await member('student', { is_test_account: true });
    await createProfile(db, { status: 'pending' });
    await db.query("insert into public.audit_logs (actor_id, action) values ($1, 'test.event')", [admin]);

    const v = await overview(admin);
    expect(v.users.by_status.active).toBe(3);
    expect(v.users.by_status.pending).toBe(1);
    expect(v.users.test_accounts).toBe(1);
    expect(v.users.by_role.student).toBe(2);
    expect(v.users.by_role.admin).toBe(1);
    expect(v.users.active_7d).toBeGreaterThanOrEqual(1);
    expect(v.activity_14d).toHaveLength(14);
    expect(v.activity_14d.at(-1).events).toBeGreaterThanOrEqual(1);
    expect(v.modules.projects).toMatchObject({ orders: {}, test_orders: 0 });
    expect(v.chat).toMatchObject({ threads: {}, messages_7d: 0 });
    // Shaxsiy ma'lumot yo'q: ism, telefon, login chiqmaydi.
    expect(JSON.stringify(v)).not.toMatch(/username|phone|first_name/);
  });

  it("14 kunlik faollik Toshkent sanasi bo'yicha: seans vaqt mintaqasidan qat'i nazar oxirgi kun — Toshkentdagi bugun (20261207180000)", async () => {
    const admin = await member('admin');
    await db.query("insert into public.audit_logs (actor_id, action) values ($1, 'test.event')", [admin]);
    const [today] = await db.query<{ d: string }>("select ((now() at time zone 'Asia/Tashkent')::date)::text as d");
    // UTC−12 va UTC+14: kunning istalgan soatida ulardan kamida biri Toshkentdan boshqa sanada bo'ladi.
    for (const zone of ['Etc/GMT+12', 'Pacific/Kiritimati']) {
      await db.query(`set local timezone = '${zone}'`);
      const v = await overview(admin);
      expect(v.activity_14d.at(-1).day, zone).toBe(today!.d);
      expect(v.activity_14d.at(-1).events, zone).toBeGreaterThanOrEqual(1);
    }
  });

  it('talaba, Expert va anonim foydalanuvchi uchun yopiq', async () => {
    for (const role of ['student', 'expert', null]) {
      const id = await member(role);
      const failure = await expectFailure(db, () => overview(id));
      expect(failure.code).toBe('PL001');
    }
    const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select public.admin_overview()')));
    expect(anon.code).toBe('42501');
  });
});
