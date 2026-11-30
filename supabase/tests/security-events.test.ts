import { DATABASE_ERRORS } from '@pilla/shared';
import { createHash, randomUUID } from 'node:crypto';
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

/** Xavfsizlik hodisalari va tanish qurilmalar (supabase/migrations/20261130170000_security_events.sql, AUTH-10). */
const hashOf = (value: string) => createHash('sha256').update(value).digest('hex');
const INVALID_PARAMETER = '22023';

describe('xavfsizlik hodisalari', () => {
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
  const asUser = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal1') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);

  const record = (args: {
    userId: string | null;
    type: string;
    deviceHash?: string;
    userAgent?: string;
    ip?: string;
    metadata?: unknown;
  }) =>
    asServer(() =>
      callFunction<{ result: string }>(
        db,
        'record_security_event',
        { p_user_id: 'uuid', p_event_type: 'text', p_device_hash: 'text', p_user_agent: 'text', p_ip: 'text', p_metadata: 'jsonb' },
        {
          p_user_id: args.userId,
          p_event_type: args.type,
          ...(args.deviceHash !== undefined ? { p_device_hash: args.deviceHash } : {}),
          ...(args.userAgent !== undefined ? { p_user_agent: args.userAgent } : {}),
          ...(args.ip !== undefined ? { p_ip: args.ip } : {}),
          ...(args.metadata !== undefined ? { p_metadata: JSON.stringify(args.metadata) } : {}),
        },
      ),
    ).then((rows) => rows[0]!.result);
  const register = (userId: string | null, device: string, userAgent?: string, ip?: string) =>
    asServer(() =>
      callFunction<{ result: boolean }>(
        db,
        'register_device',
        { p_user_id: 'uuid', p_device_hash: 'text', p_user_agent: 'text', p_ip: 'text' },
        {
          p_user_id: userId,
          p_device_hash: device,
          ...(userAgent !== undefined ? { p_user_agent: userAgent } : {}),
          ...(ip !== undefined ? { p_ip: ip } : {}),
        },
      ),
    ).then((rows) => rows[0]!.result);
  const listMine = (limit?: number) =>
    db.query<{ id: string; event_type: string; created_at: Date; user_agent: string | null; ip: string | null }>(
      limit === undefined ? 'select * from public.list_my_security_events()' : `select * from public.list_my_security_events(${limit})`,
    );
  const stored = (userId: string | null) =>
    db.query<{ event_type: string; device_hash: string | null; user_agent: string | null; ip: string | null; metadata: unknown }>(
      `select event_type, device_hash, user_agent, host(ip) as ip, metadata
       from public.security_events where user_id is not distinct from $1 order by seq`,
      [userId],
    );

  describe('hodisa yozish (record_security_event)', () => {
    it('server hodisani yozadi va kalitini qaytaradi', async () => {
      const user = await member('student');
      const id = await record({
        userId: user,
        type: 'login_failed',
        deviceHash: hashOf('qurilma'),
        userAgent: 'Firefox/130',
        ip: '203.0.113.7',
        metadata: { reason: 'parol' },
      });
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      expect(await stored(user)).toEqual([
        { event_type: 'login_failed', device_hash: hashOf('qurilma'), user_agent: 'Firefox/130', ip: '203.0.113.7', metadata: { reason: 'parol' } },
      ]);
    });

    it("noma'lum hisobga urinish foydalanuvchisiz yoziladi", async () => {
      await record({ userId: null, type: 'login_failed' });
      expect(await stored(null)).toHaveLength(1);
    });

    it("mavjud bo'lmagan foydalanuvchi uchun PL001", async () => {
      const failure = await expectFailure(db, () => record({ userId: randomUUID(), type: 'login_failed' }));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
    });

    it.each([
      ['tur katta harfli', { type: 'Login_Failed' }],
      ['tur juda qisqa', { type: 'ab' }],
      ['tur bo\'sh joy bilan', { type: 'login failed' }],
      ['qurilma xeshi hex emas', { type: 'login_failed', deviceHash: 'abc' }],
      ['IP noto\'g\'ri', { type: 'login_failed', ip: 'manzil-emas' }],
      ['tafsilot obyekt emas', { type: 'login_failed', metadata: [1, 2] }],
      ['tafsilot juda katta', { type: 'login_failed', metadata: { x: 'a'.repeat(3000) } }],
      ['brauzer matni juda uzun', { type: 'login_failed', userAgent: 'a'.repeat(513) }],
    ] as const)('noto\'g\'ri qiymat rad etiladi: %s', async (_name, input) => {
      const user = await member('student');
      const failure = await expectFailure(db, () => record({ userId: user, ...input } as Parameters<typeof record>[0]));
      expect(failure.code).toBe(INVALID_PARAMETER);
      expect(await stored(user)).toEqual([]);
    });

    it.each(['anon', 'authenticated'] as const)('%s roli hodisa yoza olmaydi', async (role) => {
      const user = await member('student');
      const failure = await expectFailure(db, () =>
        asRole(db, { role, userId: user }, () =>
          callFunction(db, 'record_security_event', { p_user_id: 'uuid', p_event_type: 'text' }, { p_user_id: user, p_event_type: 'login_failed' }),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe('jadval himoyasi', () => {
    it("jadval faqat qo'shiladi: UPDATE, DELETE va TRUNCATE taqiqlangan (egasi uchun ham)", async () => {
      const user = await member('student');
      await record({ userId: user, type: 'login_failed' });
      for (const sql of [
        "update public.security_events set event_type = 'boshqa_tur'",
        'delete from public.security_events',
        'truncate public.security_events',
      ]) {
        const failure = await expectFailure(db, () => db.query(sql));
        expect(failure.code, sql).toBe(SQLSTATE.restrictViolation);
      }
    });

    it("API rollari to'g'ridan-to'g'ri yoza olmaydi", async () => {
      const user = await member('student');
      for (const role of ['anon', 'authenticated', 'service_role'] as const) {
        const failure = await expectFailure(db, () =>
          asRole(db, { role, userId: user }, () =>
            db.query("insert into public.security_events (user_id, event_type) values ($1, 'login_failed')", [user]),
          ),
        );
        expect(failure.code, role).toBe(SQLSTATE.insufficientPrivilege);
      }
    });

    it("Admin (aal2) hamma hodisani to'liq ko'radi; aal1 Admin, Expert va Talaba — hech narsani", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await record({ userId: user, type: 'login_failed', userAgent: 'UA', ip: '203.0.113.9' });
      const count = () => db.query<{ n: number }>('select count(*)::int as n from public.security_events').then((r) => r[0]!.n);
      expect(await asUser(admin, count, 'aal2')).toBe(1);
      expect(await asUser(admin, count, 'aal1')).toBe(0);
      expect(await asUser(user, count)).toBe(0);
      expect(await asUser(await member('expert'), count, 'aal2')).toBe(0);
    });

    it("Technical Administrator faqat niqoblangan ko'rinishni ko'radi: IP, brauzer, xesh va tafsilotsiz", async () => {
      const tech = await member('tech_admin');
      const user = await member('student');
      await record({ userId: user, type: 'login_failed', deviceHash: hashOf('x'), userAgent: 'UA', ip: '203.0.113.9', metadata: { a: 1 } });
      const columns = await asUser(tech, () =>
        db.query<{ column_name: string }>(
          "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'security_events_masked' order by ordinal_position",
        ),
      );
      expect(columns.map((c) => c.column_name)).toEqual(['id', 'user_id', 'event_type', 'created_at', 'seq']);
      const rows = await asUser(tech, () => db.query<{ event_type: string }>('select event_type from public.security_events_masked'));
      expect(rows).toEqual([{ event_type: 'login_failed' }]);
      const direct = await asUser(tech, () => db.query('select * from public.security_events'));
      expect(direct).toEqual([]);
    });

    it("Talaba niqoblangan ko'rinishdan ham hech narsa ko'rmaydi", async () => {
      const user = await member('student');
      await record({ userId: user, type: 'login_failed' });
      expect(await asUser(user, () => db.query('select * from public.security_events_masked'))).toEqual([]);
    });
  });

  describe('qurilmani ro\'yxatga olish (register_device)', () => {
    it("birinchi qurilma jim saqlanadi: ogohlantirish va hodisa yo'q", async () => {
      const user = await member('student');
      expect(await register(user, hashOf('birinchi'), 'UA-1', '203.0.113.1')).toBe(false);
      expect(await stored(user)).toEqual([]);
      const [row] = await db.query<{ n: number }>('select count(*)::int as n from private.known_devices where user_id = $1', [user]);
      expect(row!.n).toBe(1);
    });

    it("tanish qurilma qayta kirsa ogohlantirilmaydi, last_seen_at yangilanadi", async () => {
      const user = await member('student');
      await register(user, hashOf('birinchi'));
      await db.query("update private.known_devices set last_seen_at = now() - interval '5 days' where user_id = $1", [user]);
      expect(await register(user, hashOf('birinchi'))).toBe(false);
      const [row] = await db.query<{ fresh: boolean }>('select last_seen_at > now() - interval \'1 minute\' as fresh from private.known_devices where user_id = $1', [user]);
      expect(row!.fresh).toBe(true);
      expect(await stored(user)).toEqual([]);
    });

    it("ikkinchi yangi qurilma true qaytaradi va new_device_login hodisasini yozadi", async () => {
      const user = await member('student');
      await register(user, hashOf('birinchi'));
      expect(await register(user, hashOf('ikkinchi'), 'Safari/17', '203.0.113.2')).toBe(true);
      expect(await stored(user)).toEqual([
        { event_type: 'new_device_login', device_hash: hashOf('ikkinchi'), user_agent: 'Safari/17', ip: '203.0.113.2', metadata: {} },
      ]);
      // Endi u tanish: qayta kirish ogohlantirmaydi.
      expect(await register(user, hashOf('ikkinchi'))).toBe(false);
      expect(await stored(user)).toHaveLength(1);
    });

    it("qurilmalar foydalanuvchilar bo'yicha alohida", async () => {
      const first = await member('student');
      const second = await member('student');
      await register(first, hashOf('umumiy'));
      expect(await register(second, hashOf('umumiy'))).toBe(false);
    });

    it('bitta foydalanuvchiga 50 tagacha qurilma saqlanadi: eng eskisi chiqariladi', async () => {
      const user = await member('student');
      for (let i = 0; i < 51; i += 1) {
        await register(user, hashOf(`qurilma-${i}`));
        await db.query(
          "update private.known_devices set last_seen_at = now() - make_interval(mins => $2) where user_id = $1 and device_hash = $3",
          [user, 100 - i, hashOf(`qurilma-${i}`)],
        );
      }
      const rows = await db.query<{ device_hash: string }>('select device_hash from private.known_devices where user_id = $1', [user]);
      expect(rows).toHaveLength(50);
      // Eng eski ko'rilgan qurilma (qurilma-0) chiqarilgan, yangisi saqlangan.
      expect(rows.map((r) => r.device_hash)).not.toContain(hashOf('qurilma-0'));
      expect(rows.map((r) => r.device_hash)).toContain(hashOf('qurilma-50'));
    });

    it("noto'g'ri xesh, IP va mavjud bo'lmagan foydalanuvchi rad etiladi", async () => {
      const user = await member('student');
      expect((await expectFailure(db, () => register(user, 'xesh-emas'))).code).toBe(INVALID_PARAMETER);
      expect((await expectFailure(db, () => register(user, hashOf('a'), undefined, 'manzil-emas'))).code).toBe(INVALID_PARAMETER);
      expect((await expectFailure(db, () => register(randomUUID(), hashOf('a')))).code).toBe(DATABASE_ERRORS.notFound);
      expect((await expectFailure(db, () => register(null, hashOf('a')))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it.each(['anon', 'authenticated'] as const)('%s roli chaqira olmaydi', async (role) => {
      const user = await member('student');
      const failure = await expectFailure(db, () =>
        asRole(db, { role, userId: user }, () =>
          callFunction(db, 'register_device', { p_user_id: 'uuid', p_device_hash: 'text' }, { p_user_id: user, p_device_hash: hashOf('a') }),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("tanish qurilmalar jadvaliga API rollari kira olmaydi", async () => {
      const user = await member('student');
      await register(user, hashOf('a'));
      for (const role of ['anon', 'authenticated', 'service_role'] as const) {
        const failure = await expectFailure(db, () => asRole(db, { role, userId: user }, () => db.query('select * from private.known_devices')));
        expect(failure.code, role).toBe(SQLSTATE.insufficientPrivilege);
      }
    });
  });

  describe("o'z hodisalari ro'yxati (list_my_security_events)", () => {
    it("faqat o'zinikini qaytaradi, yangisi birinchi; xesh va tafsilot yo'q", async () => {
      const user = await member('student');
      const other = await member('student');
      await record({ userId: user, type: 'login_failed', deviceHash: hashOf('a'), userAgent: 'UA-1', ip: '203.0.113.1', metadata: { ichki: true } });
      await record({ userId: user, type: 'rate_limited', userAgent: 'UA-2' });
      await record({ userId: other, type: 'login_failed' });
      await record({ userId: null, type: 'login_failed' });

      const rows = await asUser(user, () => listMine());
      expect(rows.map((r) => r.event_type)).toEqual(['rate_limited', 'login_failed']);
      expect(rows[1]).toMatchObject({ user_agent: 'UA-1', ip: '203.0.113.1' });
      expect(Object.keys(rows[0]!).sort()).toEqual(['created_at', 'event_type', 'id', 'ip', 'user_agent']);
    });

    it('limit 1..200 oralig\'iga keltiriladi', async () => {
      const user = await member('student');
      for (let i = 0; i < 3; i += 1) await record({ userId: user, type: 'login_failed' });
      expect(await asUser(user, () => listMine(2))).toHaveLength(2);
      expect(await asUser(user, () => listMine(0))).toHaveLength(1);
      expect(await asUser(user, () => listMine(-5))).toHaveLength(1);
      expect(await asUser(user, () => listMine(100000))).toHaveLength(3);
    });

    it("Admin ham bu funksiya orqali faqat o'zinikini ko'radi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await record({ userId: user, type: 'login_failed' });
      expect(await asUser(admin, () => listMine(), 'aal2')).toEqual([]);
    });

    it('anon roli chaqira olmaydi', async () => {
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => listMine()));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });
});
