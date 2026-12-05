import { DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/** Saqlash muddati va anonimlashtirish mexanizmi (supabase/migrations/20261201100000_data_retention.sql, B-05). */
const HASH = 'a'.repeat(64);

describe('shaxsiy ma\'lumotni saqlash va anonimlashtirish', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, status = 'active') => {
    const id = await createProfile(db, { status });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const asServer = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const asUser = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  const event = (userId: string | null, type: string, ageDays: number) =>
    db.query(
      `insert into public.security_events (user_id, event_type, device_hash, user_agent, ip, metadata, created_at)
       values ($1, $2, $3, 'UA', '203.0.113.5', '{"sabab": "x"}', now() - make_interval(days => $4))`,
      [userId, type, HASH, ageDays],
    );
  const purge = (interval: string) =>
    asServer(() => db.query<{ result: number }>('select public.purge_security_events($1::interval) as result', [interval])).then((r) => r[0]!.result);
  const anonymize = (id: string) => db.query('select public.anonymize_profile($1)', [id]);
  const auditOf = (action: string) =>
    db.query<{ actor_id: string | null; entity_id: string | null; metadata: Record<string, unknown> }>(
      'select actor_id::text, entity_id, metadata from public.audit_logs where action = $1',
      [action],
    );

  describe('security_events: faqat shaxsiy maydonlarni tozalash', () => {
    it("egasi (jadval egasi) ham boshqa maydonni o'zgartira, o'chira yoki TRUNCATE qila olmaydi", async () => {
      const user = await member('student');
      await event(user, 'login_failed', 1);
      for (const sql of [
        "update public.security_events set event_type = 'boshqa_tur'",
        "update public.security_events set user_id = null",
        "update public.security_events set created_at = now()",
        "update public.security_events set ip = '198.51.100.1'",
        "update public.security_events set user_agent = 'yangi'",
        "update public.security_events set metadata = '{\"a\": 1}'",
        'delete from public.security_events',
        'truncate public.security_events',
      ]) {
        expect((await expectFailure(db, () => db.query(sql))).code, sql).toBe(SQLSTATE.restrictViolation);
      }
    });

    it("ip, brauzer, xesh va tafsilotni bo'shatishga ruxsat bor, hodisaning izi qoladi", async () => {
      const user = await member('student');
      await event(user, 'login_failed', 1);
      await db.query("update public.security_events set ip = null, user_agent = null, device_hash = null, metadata = '{}'");
      const [row] = await db.query<Record<string, unknown>>('select event_type, user_id::text, ip, user_agent, device_hash, metadata from public.security_events');
      expect(row).toEqual({ event_type: 'login_failed', user_id: user, ip: null, user_agent: null, device_hash: null, metadata: {} });
    });
  });

  describe('purge_security_events', () => {
    it("muddatdan eski qatorlarning shaxsiy maydonlarini tozalaydi, yangilarini va izini saqlaydi; son qaytadi; audit yoziladi", async () => {
      const user = await member('student');
      await event(user, 'login_failed', 40);
      await event(user, 'new_device_login', 40);
      await event(user, 'rate_limited', 5);
      await event(null, 'login_failed', 90);

      expect(await purge('30 days')).toBe(3);
      const rows = await db.query<{ event_type: string; ip: string | null; user_agent: string | null; device_hash: string | null }>(
        'select event_type, host(ip) as ip, user_agent, device_hash from public.security_events order by seq',
      );
      expect(rows.map((r) => [r.event_type, r.ip, r.user_agent, r.device_hash])).toEqual([
        ['login_failed', null, null, null],
        ['new_device_login', null, null, null],
        ['rate_limited', '203.0.113.5', 'UA', HASH],
        ['login_failed', null, null, null],
      ]);
      expect(await auditOf('security_events.purged')).toEqual([{ actor_id: null, entity_id: null, metadata: { older_than: '30 days', count: 3 } }]);
    });

    it("qayta chaqirish 0 qaytaradi (allaqachon tozalangan); audit yana yoziladi", async () => {
      const user = await member('student');
      await event(user, 'login_failed', 40);
      expect(await purge('30 days')).toBe(1);
      expect(await purge('30 days')).toBe(0);
      expect(await auditOf('security_events.purged')).toHaveLength(2);
    });

    it("noto'g'ri muddat rad etiladi: nol, manfiy, null", async () => {
      for (const value of ["0 days", "-1 day"]) {
        expect((await expectFailure(db, () => purge(value))).code).toBe('22023');
      }
      const failure = await expectFailure(db, () => asServer(() => db.query('select public.purge_security_events(null)')));
      expect(failure.code).toBe('22023');
    });

    it.each(['anon', 'authenticated'] as const)('%s roli (Admin ham) chaqira olmaydi: faqat server', async (role) => {
      const admin = await member('admin');
      const failure = await expectFailure(db, () =>
        asRole(db, { role, userId: admin, claims: { aal: 'aal2' } }, () => db.query("select public.purge_security_events('30 days')")),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe('anonymize_profile', () => {
    const fullProfile = async () => {
      const id = await createProfile(db, { status: 'active' });
      await db.query(
        `update public.profiles set first_name = 'Ali', last_name = 'Valiyev', patronymic = 'Karim ogli', institution_other = 'Biror institut',
           faculty_name = 'Filologiya', specialization_name = 'Ona tili', course_year = 3, group_name = '3-A', study_form = 'evening', birth_date = '2003-05-01',
           birth_place = 'Namangan', email = 'ali@example.test', email_verified_at = now() where id = $1`,
        [id],
      );
      return id;
    };
    const personal = (id: string) =>
      db.query<Record<string, unknown>>(
        `select status, username, phone, first_name, last_name, patronymic, institution_id, institution_other, faculty_name,
                specialization_name, course_year, group_name, study_form, birth_date, birth_place, email, email_verified_at, deleted_at is not null as has_deleted_at
         from public.profiles where id = $1`,
        [id],
      ).then((r) => r[0]!);

    it("Admin shaxsiy maydonlarni qaytarib bo'lmas tozalaydi, holat 'deleted', username almashtiriladi", async () => {
      const admin = await member('admin');
      const user = await fullProfile();
      await asUser(admin, () => anonymize(user));
      const row = await personal(user);
      expect(row).toMatchObject({
        status: 'deleted',
        username: `deleted_${user.replaceAll('-', '').slice(0, 20)}`,
        phone: null, first_name: null, last_name: null, patronymic: null, institution_id: null, institution_other: null,
        faculty_name: null, specialization_name: null, course_year: null, group_name: null, study_form: null, birth_date: null, birth_place: null,
        email: null, email_verified_at: null, has_deleted_at: true,
      });
      expect(await auditOf('users.anonymized')).toEqual([{ actor_id: admin, entity_id: user, metadata: {} }]);
    });

    it("eski username va telefon bo'shaydi: ularni boshqa hisob qayta ishlata oladi", async () => {
      const admin = await member('admin');
      const user = await fullProfile();
      const [old] = await db.query<{ username: string; phone: string }>('select username, phone from public.profiles where id = $1', [user]);
      await asUser(admin, () => anonymize(user));
      const other = await createProfile(db, { status: 'active' });
      await db.query('update public.profiles set username = $2, phone = $3 where id = $1', [other, old!.username, old!.phone]);
    });

    it("seanslar, tanish qurilmalar, email va tiklash tokenlari o'chadi; hodisalarning shaxsiy maydonlari tozalanadi; boshqaning ma'lumoti qoladi", async () => {
      const admin = await member('admin');
      const user = await fullProfile();
      const other = await member('student');
      for (const id of [user, other]) {
        await db.query('insert into auth.sessions (id, user_id) values (gen_random_uuid(), $1)', [id]);
        await db.query('insert into private.known_devices (user_id, device_hash) values ($1, $2)', [id, HASH]);
        await db.query(
          "insert into private.email_tokens (user_id, purpose, email, token_hash, expires_at) values ($1, 'verify', 'a@example.test', $2, now() + interval '1 day')",
          [id, id.replaceAll('-', '').repeat(2).slice(0, 64)],
        );
        await db.query(
          "insert into private.recovery_codes (user_id, code_hash, created_by, expires_at) values ($1, $2, $3, now() + interval '1 day')",
          [id, HASH, admin],
        );
        await event(id, 'login_failed', 1);
      }
      await asUser(admin, () => anonymize(user));
      for (const table of ['auth.sessions', 'private.known_devices', 'private.email_tokens', 'private.recovery_codes']) {
        const [mine] = await db.query<{ n: number }>(`select count(*)::int as n from ${table} where user_id = $1`, [user]);
        const [theirs] = await db.query<{ n: number }>(`select count(*)::int as n from ${table} where user_id = $1`, [other]);
        expect([table, mine!.n, theirs!.n]).toEqual([table, 0, 1]);
      }
      const events = await db.query<{ user_id: string; ip: string | null }>('select user_id::text, host(ip) as ip from public.security_events order by seq');
      expect(events).toEqual([{ user_id: user, ip: null }, { user_id: other, ip: '203.0.113.5' }]);
    });

    it("rollar va vaqtinchalik to'liq kirish ruxsatlari bekor qilinadi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await fullProfile();
      await db.query(
        "insert into public.sensitive_access_grants (grantee_id, subject_id, reason, granted_by, expires_at) values ($1, $2, 'yetarlicha uzun sabab', $3, now() + interval '1 hour')",
        [tech, subject, admin],
      );
      await db.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [subject]);
      await asUser(admin, () => anonymize(subject));
      const roles = await db.query<{ revoked: boolean }>('select revoked_at is not null as revoked from public.user_roles where user_id = $1', [subject]);
      expect(roles).toEqual([{ revoked: true }]);
      const grants = await db.query<{ revoked: boolean }>('select revoked_at is not null as revoked from public.sensitive_access_grants');
      expect(grants).toEqual([{ revoked: true }]);
    });

    it("server (service_role) ham anonimlashtira oladi; audit bajaruvchisiz yoziladi", async () => {
      const user = await fullProfile();
      await asServer(() => anonymize(user));
      expect((await personal(user)).status).toBe('deleted');
      expect(await auditOf('users.anonymized')).toEqual([{ actor_id: null, entity_id: user, metadata: {} }]);
    });

    it("o'zini anonimlashtirib bo'lmaydi (PL003); mavjud bo'lmagan hisob PL001; allaqachon anonim PL002", async () => {
      const admin = await member('admin');
      await member('admin');
      expect((await expectFailure(db, () => asUser(admin, () => anonymize(admin)))).code).toBe(DATABASE_ERRORS.ownAccount);
      expect((await expectFailure(db, () => asUser(admin, () => anonymize(randomUUID())))).code).toBe(DATABASE_ERRORS.notFound);
      const user = await member('student');
      await asUser(admin, () => anonymize(user));
      expect((await expectFailure(db, () => asUser(admin, () => anonymize(user)))).code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("oxirgi faol Adminni anonimlashtirib bo'lmaydi (PL004, hech narsa o'zgarmaydi); boshqa Admin bo'lsa mumkin", async () => {
      const server = async (id: string) => asServer(() => anonymize(id));
      const only = await member('admin');
      const failure = await expectFailure(db, () => server(only));
      expect(failure.code).toBe(DATABASE_ERRORS.lastAdmin);
      expect((await personal(only)).status).toBe('active');
      const second = await member('admin');
      await server(only);
      expect((await personal(only)).status).toBe('deleted');
      expect((await expectFailure(db, () => server(second))).code).toBe(DATABASE_ERRORS.lastAdmin);
    });

    it("Admin bo'lmaganlar, aal1 Admin va anon anonimlashtira olmaydi", async () => {
      const user = await fullProfile();
      for (const [role, aal] of [['admin', 'aal1'], ['tech_admin', 'aal2'], ['expert', 'aal2'], ['student', 'aal2']] as const) {
        const actor = await member(role);
        const failure = await expectFailure(db, () => asUser(actor, () => anonymize(user), aal));
        expect(failure.code, role).toBe(DATABASE_ERRORS.notFound);
      }
      const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => anonymize(user)));
      expect(anon.code).toBe(SQLSTATE.insufficientPrivilege);
      expect((await personal(user)).status).toBe('active');
    });
  });
});
