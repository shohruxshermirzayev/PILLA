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

/** Parolni Admin yordamida tiklash (supabase/migrations/20261130150000_password_recovery.sql, D-55). */
const CODE = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

describe('parolni tiklash kodlari', () => {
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
  const usernameOf = async (id: string) =>
    (await db.query<{ username: string }>('select username from public.profiles where id = $1', [id]))[0]!.username;
  const asAdmin = <T>(adminId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId: adminId, claims: { aal } }, action);
  const createCode = (userId: string) =>
    callFunction<{ result: string }>(db, 'create_recovery_code', { p_user_id: 'uuid' }, { p_user_id: userId }).then(
      (rows) => rows[0]!.result,
    );
  const consume = (username: string, code: string) =>
    asRole(db, { role: 'service_role' }, () =>
      callFunction<{ result: string | null }>(db, 'consume_recovery_code', { p_username: 'text', p_code: 'text' }, { p_username: username, p_code: code }),
    ).then((rows) => rows[0]!.result);

  describe('kod yaratish (create_recovery_code)', () => {
    it("Admin kod yaratadi: XXXX-XXXX-XXXX, bazada faqat xeshi, 24 soat amal qiladi, auditga yoziladi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const code = await asAdmin(admin, () => createCode(user));
      expect(code).toMatch(CODE);

      const rows = await db.query<{ code_hash: string; created_by: string; hours: number; used: boolean }>(
        `select code_hash, created_by::text, round(extract(epoch from expires_at - created_at) / 3600)::int as hours,
                used_at is not null as used
         from private.recovery_codes where user_id = $1`,
        [user],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ created_by: admin, hours: 24, used: false });
      expect(rows[0]!.code_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(rows)).not.toContain(code.replaceAll('-', ''));

      const audit = await db.query('select action, actor_id::text, metadata from public.audit_logs where entity_id = $1', [user]);
      expect(audit).toEqual([{ action: 'users.recovery_code_created', actor_id: admin, metadata: {} }]);
    });

    it("har safar yangi kod; avvalgi ishlatilmagan kod bekor bo'ladi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const first = await asAdmin(admin, () => createCode(user));
      const second = await asAdmin(admin, () => createCode(user));
      expect(second).not.toBe(first);
      const username = await usernameOf(user);
      expect(await consume(username, first)).toBeNull();
      expect(await consume(username, second)).toBe(user);
    });

    it("tasdiqlanmagan va ma'lumot so'ralgan ariza egasiga ham kod beriladi", async () => {
      const admin = await member('admin');
      for (const status of ['pending', 'info_requested']) {
        const user = await member(null, status);
        expect(await asAdmin(admin, () => createCode(user))).toMatch(CODE);
      }
    });

    it.each(['blocked', 'rejected', 'deleted'])('%s hisobga kod berilmaydi', async (status) => {
      const admin = await member('admin');
      const user = await member(null, status);
      const failure = await expectFailure(db, () => asAdmin(admin, () => createCode(user)));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("Admin o'zi uchun kod yarata olmaydi", async () => {
      const admin = await member('admin');
      const failure = await expectFailure(db, () => asAdmin(admin, () => createCode(admin)));
      expect(failure.code).toBe(DATABASE_ERRORS.ownAccount);
    });

    it("ruxsati yo'q foydalanuvchi kod yarata olmaydi; javob \"topilmadi\"", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const outsiders: [string, string, 'aal1' | 'aal2'][] = [
        ["Admin, TOTP'siz seans", admin, 'aal1'],
        ['Student', await member('student'), 'aal2'],
        ['Expert', await member('expert'), 'aal2'],
        ['Technical Administrator', await member('tech_admin'), 'aal2'],
      ];
      for (const [label, id, aal] of outsiders) {
        const failure = await expectFailure(db, () => asAdmin(id, () => createCode(user), aal));
        expect(failure.code, label).toBe(DATABASE_ERRORS.notFound);
      }
      const missing = await expectFailure(db, () => asAdmin(admin, () => createCode(randomUUID())));
      expect(missing.code).toBe(DATABASE_ERRORS.notFound);
    });

    it.each(['anon', 'service_role'] as const)('%s roli kod yarata olmaydi', async (role) => {
      const user = await member('student');
      const failure = await expectFailure(db, () => asRole(db, { role }, () => createCode(user)));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe('kodni ishlatish (consume_recovery_code)', () => {
    it("to'g'ri kod bir marta ishlaydi: foydalanuvchi kaliti qaytadi, kod ishlatilgan deb belgilanadi, audit yoziladi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const code = await asAdmin(admin, () => createCode(user));
      const username = await usernameOf(user);
      expect(await consume(username, code)).toBe(user);
      expect(await consume(username, code)).toBeNull();
      const audit = await db.query<{ action: string; actor_id: string }>(
        "select action, actor_id::text from public.audit_logs where entity_id = $1 and action = 'users.password_recovered'",
        [user],
      );
      expect(audit).toEqual([{ action: 'users.password_recovered', actor_id: user }]);
    });

    it("kod yozilishi erkin: kichik harf, bo'shliq va chiziqchasiz ham qabul qilinadi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const code = await asAdmin(admin, () => createCode(user));
      const loose = ` ${code.toLowerCase().replaceAll('-', ' ')} `;
      expect(await consume((await usernameOf(user)).toUpperCase(), loose)).toBe(user);
    });

    it("boshqa foydalanuvchining kodi, noto'g'ri kod va mavjud bo'lmagan foydalanuvchi — bir xil bo'sh javob", async () => {
      const admin = await member('admin');
      const first = await member('student');
      const second = await member('student');
      const code = await asAdmin(admin, () => createCode(first));
      expect(await consume(await usernameOf(second), code)).toBeNull();
      expect(await consume(await usernameOf(first), 'AAAA-BBBB-CCCC')).toBeNull();
      expect(await consume('mavjud_emas', code)).toBeNull();
      // To'g'ri juftlik hali ham ishlaydi: noto'g'ri urinishlar kodni bekor qilmaydi.
      expect(await consume(await usernameOf(first), code)).toBe(first);
    });

    it("muddati o'tgan kod ishlamaydi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const code = await asAdmin(admin, () => createCode(user));
      await db.query(
        "update private.recovery_codes set created_at = now() - interval '2 days', expires_at = now() - interval '1 day' where user_id = $1",
        [user],
      );
      expect(await consume(await usernameOf(user), code)).toBeNull();
    });

    it("kod berilgandan keyin hisob bloklansa, kod ishlamaydi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const code = await asAdmin(admin, () => createCode(user));
      await db.query("update public.profiles set status = 'blocked' where id = $1", [user]);
      expect(await consume(await usernameOf(user), code)).toBeNull();
    });

    it.each(['anon', 'authenticated'] as const)('%s roli kodni ishlata olmaydi: faqat server', async (role) => {
      const failure = await expectFailure(db, () =>
        asRole(db, { role }, () =>
          callFunction(db, 'consume_recovery_code', { p_username: 'text', p_code: 'text' }, { p_username: 'kimdir', p_code: 'AAAA-BBBB-CCCC' }),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe('seanslarni tugatish (revoke_user_sessions)', () => {
    it("foydalanuvchining barcha seanslari o'chiriladi, boshqalarniki qoladi", async () => {
      const user = await member('student');
      const other = await member('student');
      await db.query(
        'insert into auth.sessions (id, user_id) values (gen_random_uuid(), $1), (gen_random_uuid(), $1), (gen_random_uuid(), $2)',
        [user, other],
      );
      await asRole(db, { role: 'service_role' }, () =>
        callFunction(db, 'revoke_user_sessions', { p_user_id: 'uuid' }, { p_user_id: user }),
      );
      const rows = await db.query<{ user_id: string }>('select user_id::text from auth.sessions where user_id = any($1::uuid[])', [
        [user, other],
      ]);
      expect(rows).toEqual([{ user_id: other }]);
    });

    it.each(['anon', 'authenticated'] as const)('%s roli seanslarni tugata olmaydi', async (role) => {
      const user = await member('student');
      const failure = await expectFailure(db, () =>
        asRole(db, { role, userId: user }, () => callFunction(db, 'revoke_user_sessions', { p_user_id: 'uuid' }, { p_user_id: user })),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });
});
