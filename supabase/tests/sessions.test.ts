import { DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  callFunction,
  createProfile,
  createTestDatabase,
  expectFailure,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

/** Seanslar: ro'yxat va masofadan tugatish (supabase/migrations/20261130160000_sessions.sql, AUTH-09). */
describe('seanslar', () => {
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

  interface SessionInput {
    userAgent?: string;
    ip?: string;
    aal?: 'aal1' | 'aal2';
    createdAt?: string;
    refreshedAt?: string;
    notAfter?: string;
  }
  const addSession = async (userId: string, input: SessionInput = {}): Promise<string> => {
    const id = randomUUID();
    await db.query(
      `insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at, not_after, user_agent, ip, aal)
       values ($1, $2, coalesce($3::timestamptz, now()), coalesce($3::timestamptz, now()), $4::timestamp, $5::timestamptz, $6, $7::inet, $8::auth.aal_level)`,
      [id, userId, input.createdAt ?? null, input.refreshedAt ?? null, input.notAfter ?? null, input.userAgent ?? null, input.ip ?? null, input.aal ?? 'aal1'],
    );
    return id;
  };
  const sessionIds = async (userId: string) =>
    (await db.query<{ id: string }>('select id::text from auth.sessions where user_id = $1 order by id', [userId])).map((r) => r.id);
  const auditOf = (action: string) =>
    db.query<{ actor_id: string; entity_id: string; metadata: Record<string, unknown> }>(
      'select actor_id::text, entity_id, metadata from public.audit_logs where action = $1',
      [action],
    );

  const asUser = <T>(userId: string, action: () => Promise<T>, claims: Record<string, unknown> = {}) =>
    asRole(db, { role: 'authenticated', userId, claims }, action);
  const asAdmin = <T>(adminId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId: adminId, claims: { aal } }, action);

  const listMine = () =>
    db.query<{
      id: string;
      created_at: Date;
      last_active_at: Date;
      expires_at: Date | null;
      user_agent: string | null;
      ip: string | null;
      aal: string;
      is_current: boolean;
    }>('select * from public.list_my_sessions()');
  const endMine = (sessionId: string) => callFunction(db, 'end_my_session', { p_session_id: 'uuid' }, { p_session_id: sessionId });
  const endOthers = () => callFunction<{ result: number }>(db, 'end_my_other_sessions', {}, {}).then((rows) => rows[0]!.result);
  const adminEnd = (userId: string) =>
    callFunction<{ result: number }>(db, 'admin_end_user_sessions', { p_user_id: 'uuid' }, { p_user_id: userId }).then((rows) => rows[0]!.result);

  describe("o'z seanslari ro'yxati (list_my_sessions)", () => {
    it("faqat o'z seanslarini qaytaradi: qurilma, manzil, daraja, muddat; joriy seans belgilanadi", async () => {
      const user = await member('student');
      const other = await member('student');
      const current = await addSession(user, {
        userAgent: 'Firefox/130',
        ip: '203.0.113.7',
        aal: 'aal2',
        createdAt: '2026-11-01T10:00:00Z',
        refreshedAt: '2026-11-02 08:30:00',
        notAfter: '2026-12-01T10:00:00Z',
      });
      const old = await addSession(user, { userAgent: 'Safari/17', createdAt: '2026-10-01T10:00:00Z' });
      await addSession(other, { userAgent: 'Boshqaning brauzeri' });

      const rows = await asUser(user, listMine, { session_id: current });
      expect(rows.map((r) => r.id)).toEqual([current, old]);
      expect(rows[0]).toMatchObject({ user_agent: 'Firefox/130', ip: '203.0.113.7', aal: 'aal2', is_current: true });
      expect(rows[0]!.last_active_at.toISOString()).toBe('2026-11-02T08:30:00.000Z');
      expect(rows[0]!.expires_at!.toISOString()).toBe('2026-12-01T10:00:00.000Z');
      expect(rows[1]).toMatchObject({ user_agent: 'Safari/17', ip: null, aal: 'aal1', is_current: false, expires_at: null });
      // Yangilanmagan seansning faolligi — yaratilgan vaqt.
      expect(rows[1]!.last_active_at.toISOString()).toBe('2026-10-01T10:00:00.000Z');
    });

    it("JWT da seans kaliti bo'lmasa hech biri joriy deb belgilanmaydi", async () => {
      const user = await member('student');
      await addSession(user);
      const rows = await asUser(user, listMine);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.is_current).toBe(false);
    });

    it("tasdiqlanmagan hisob ham o'z seanslarini ko'radi, boshqaning seansini ko'rmaydi", async () => {
      const pending = await member(null, 'pending');
      const admin = await member('admin');
      await addSession(pending);
      await addSession(admin);
      expect(await asUser(pending, listMine)).toHaveLength(1);
    });

    it("Admin ham bu funksiya orqali faqat o'zinikini ko'radi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await addSession(user);
      expect(await asAdmin(admin, listMine)).toEqual([]);
    });

    it("anon roli chaqira olmaydi", async () => {
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, listMine));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("seansi bo'lmagan foydalanuvchiga bo'sh ro'yxat", async () => {
      const user = await member('student');
      expect(await asUser(user, listMine)).toEqual([]);
    });
  });

  describe("o'z seansini tugatish (end_my_session)", () => {
    it("tanlangan seans o'chadi, qolganlari saqlanadi; audit yoziladi", async () => {
      const user = await member('student');
      const keep = await addSession(user);
      const drop = await addSession(user);
      await asUser(user, () => endMine(drop), { session_id: keep });
      expect(await sessionIds(user)).toEqual([keep]);
      expect(await auditOf('sessions.ended')).toEqual([{ actor_id: user, entity_id: user, metadata: { current: false } }]);
    });

    it("joriy seansni tugatish ("+"chiqish"+") audit'da joriy deb belgilanadi", async () => {
      const user = await member('student');
      const current = await addSession(user);
      await asUser(user, () => endMine(current), { session_id: current });
      expect(await sessionIds(user)).toEqual([]);
      expect(await auditOf('sessions.ended')).toEqual([{ actor_id: user, entity_id: user, metadata: { current: true } }]);
    });

    it("boshqaning seansi va mavjud bo'lmagan seans bir xil xato beradi; hech narsa o'chmaydi", async () => {
      const user = await member('student');
      const other = await member('student');
      const foreign = await addSession(other);
      for (const target of [foreign, randomUUID()]) {
        const failure = await expectFailure(db, () => asUser(user, () => endMine(target)));
        expect(failure.code).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await sessionIds(other)).toEqual([foreign]);
      expect(await auditOf('sessions.ended')).toEqual([]);
    });

    it("Admin ham bu funksiya orqali boshqaning seansini tugata olmaydi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const session = await addSession(user);
      const failure = await expectFailure(db, () => asAdmin(admin, () => endMine(session)));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
      expect(await sessionIds(user)).toEqual([session]);
    });

    it("anon roli chaqira olmaydi", async () => {
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => endMine(randomUUID())));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe("boshqa seanslarni tugatish (end_my_other_sessions)", () => {
    it("joriydan boshqa hamma o'z seanslari o'chadi, soni qaytadi, boshqalarniki qoladi", async () => {
      const user = await member('student');
      const other = await member('student');
      const current = await addSession(user);
      await addSession(user);
      await addSession(user);
      const foreign = await addSession(other);

      expect(await asUser(user, endOthers, { session_id: current })).toBe(2);
      expect(await sessionIds(user)).toEqual([current]);
      expect(await sessionIds(other)).toEqual([foreign]);
      expect(await auditOf('sessions.ended_others')).toEqual([{ actor_id: user, entity_id: user, metadata: { count: 2 } }]);
    });

    it("boshqa seans bo'lmasa 0 qaytadi va audit yozilmaydi", async () => {
      const user = await member('student');
      const current = await addSession(user);
      expect(await asUser(user, endOthers, { session_id: current })).toBe(0);
      expect(await sessionIds(user)).toEqual([current]);
      expect(await auditOf('sessions.ended_others')).toEqual([]);
    });

    it("joriy seans noma'lum bo'lsa (da'vo yo'q yoki noto'g'ri) hech narsa o'chmaydi", async () => {
      const user = await member('student');
      const first = await addSession(user);
      const second = await addSession(user);
      for (const claims of [{}, { session_id: '' }, { session_id: 'uuid-emas' }] as Record<string, unknown>[]) {
        const failure = await expectFailure(db, () => asUser(user, endOthers, claims));
        expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
      }
      expect(await sessionIds(user)).toEqual([first, second].sort());
    });

    it("anon roli chaqira olmaydi", async () => {
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, endOthers));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe("Admin: foydalanuvchi seanslarini tugatish (admin_end_user_sessions)", () => {
    it("foydalanuvchining barcha seanslari o'chadi, boshqalarniki qoladi; audit Admin nomidan yoziladi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const other = await member('student');
      await addSession(user);
      await addSession(user);
      const adminSession = await addSession(admin);
      const foreign = await addSession(other);

      expect(await asAdmin(admin, () => adminEnd(user))).toBe(2);
      expect(await sessionIds(user)).toEqual([]);
      expect(await sessionIds(other)).toEqual([foreign]);
      expect(await sessionIds(admin)).toEqual([adminSession]);
      expect(await auditOf('sessions.ended_by_admin')).toEqual([{ actor_id: admin, entity_id: user, metadata: { count: 2 } }]);
    });

    it("seansi bo'lmagan foydalanuvchi uchun ham 0 qaytadi va Admin amali auditga yoziladi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      expect(await asAdmin(admin, () => adminEnd(user))).toBe(0);
      expect(await auditOf('sessions.ended_by_admin')).toEqual([{ actor_id: admin, entity_id: user, metadata: { count: 0 } }]);
    });

    it("bloklangan hisobning seanslarini ham tugatadi", async () => {
      const admin = await member('admin');
      const blocked = await member('student', 'blocked');
      await addSession(blocked);
      expect(await asAdmin(admin, () => adminEnd(blocked))).toBe(1);
    });

    it("o'z hisobi uchun rad etiladi (PL003)", async () => {
      const admin = await member('admin');
      const session = await addSession(admin);
      const failure = await expectFailure(db, () => asAdmin(admin, () => adminEnd(admin)));
      expect(failure.code).toBe(DATABASE_ERRORS.ownAccount);
      expect(await sessionIds(admin)).toEqual([session]);
    });

    it("mavjud bo'lmagan foydalanuvchi uchun PL001", async () => {
      const admin = await member('admin');
      const failure = await expectFailure(db, () => asAdmin(admin, () => adminEnd(randomUUID())));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
    });

    it("ikki bosqichli kirishsiz (aal1) Admin, Technical Administrator, Expert va Talaba ruxsatsiz (PL001)", async () => {
      const user = await member('student');
      const session = await addSession(user);
      const attempts: [string, string, 'aal1' | 'aal2'][] = [
        ['admin', 'admin', 'aal1'],
        ['tech_admin', 'tech_admin', 'aal2'],
        ['expert', 'expert', 'aal2'],
        ['student', 'student', 'aal2'],
      ];
      for (const [, role, aal] of attempts) {
        const actor = await member(role);
        const failure = await expectFailure(db, () => asAdmin(actor, () => adminEnd(user), aal));
        expect(failure.code).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await sessionIds(user)).toEqual([session]);
      expect(await auditOf('sessions.ended_by_admin')).toEqual([]);
    });

    it("anon roli chaqira olmaydi", async () => {
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => adminEnd(randomUUID())));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });
});
