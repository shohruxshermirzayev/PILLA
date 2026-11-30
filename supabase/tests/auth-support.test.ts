import { authIdentifier } from '@pilla/shared';
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  callFunction,
  createAuthUser,
  createTestDatabase,
  expectFailure,
  insertProfile,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

/**
 * Kirish va ro'yxatdan o'tish uchun server yordamchilari
 * (supabase/migrations/20261130130000_auth_support.sql): urinishlar hisoblagichi va "yetim" Auth hisobi.
 * Ikkalasini faqat server (`service_role`) chaqiradi.
 */
const RATE_LIMIT_HIT = { p_key: 'text', p_window_seconds: 'integer', p_cost: 'integer' } as const;
const INVALID_PARAMETER = '22023';

describe('server yordamchilari: urinishlar chegarasi va yetim hisob', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const asServer = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  /** Server kalitni shunday hisoblaydi: amal va subyektdan xesh. */
  const keyFor = (subject: string) => createHash('sha256').update(`test|${subject}|${randomUUID()}`).digest('hex');
  const hit = (key: string, windowSeconds = 900, cost?: number) =>
    callFunction<{ result: number }>(db, 'rate_limit_hit', RATE_LIMIT_HIT, {
      p_key: key,
      p_window_seconds: windowSeconds,
      ...(cost === undefined ? {} : { p_cost: cost }),
    }).then((rows) => rows[0]!.result);

  describe('urinishlar hisoblagichi (rate_limit_hit)', () => {
    it('har bir urinish hisobni bittaga oshiradi va joriy sonni qaytaradi', async () => {
      const key = keyFor('login');
      const counts = await asServer(async () => [await hit(key), await hit(key), await hit(key)]);
      expect(counts).toEqual([1, 2, 3]);
    });

    it("nol qiymat bilan chaqirilganda hisob o'zgarmaydi: faqat o'qiladi", async () => {
      const key = keyFor('login');
      const counts = await asServer(async () => [
        await hit(key, 900, 0),
        await hit(key),
        await hit(key),
        await hit(key, 900, 0),
        await hit(key, 900, 0),
      ]);
      expect(counts).toEqual([0, 1, 2, 2, 2]);
      const [row] = await db.query<{ total: number }>(
        'select count(*)::int as total from private.rate_limits where key = $1',
        [key],
      );
      expect(row!.total).toBe(1);
    });

    it("o'qish hech qanday yozuv qoldirmaydi", async () => {
      const key = keyFor('login');
      expect(await asServer(() => hit(key, 900, 0))).toBe(0);
      const [row] = await db.query<{ total: number }>(
        'select count(*)::int as total from private.rate_limits where key = $1',
        [key],
      );
      expect(row!.total).toBe(0);
    });

    it('bir chaqiruvda bir nechta urinish qo\'shish mumkin', async () => {
      const key = keyFor('login');
      expect(await asServer(async () => [await hit(key, 900, 3), await hit(key, 900, 2)])).toEqual([3, 5]);
    });

    it("turli kalitlar alohida sanaladi", async () => {
      const first = keyFor('aziza');
      const second = keyFor('sardor');
      const counts = await asServer(async () => [await hit(first), await hit(first), await hit(second)]);
      expect(counts).toEqual([1, 2, 1]);
    });

    it("bitta kalit turli uzunlikdagi oynalarda alohida sanaladi", async () => {
      const key = keyFor('login');
      const counts = await asServer(async () => [await hit(key, 60), await hit(key, 900), await hit(key, 60), await hit(key, 3600, 0)]);
      expect(counts).toEqual([1, 1, 2, 0]);
    });

    it("oyna belgilangan chegaraga tekislangan va hozirgi vaqtni o'z ichiga oladi", async () => {
      const key = keyFor('login');
      await asServer(() => hit(key, 900));
      const [row] = await db.query<{ aligned: boolean; contains_now: boolean }>(
        `select extract(epoch from window_start)::bigint % 900 = 0 as aligned,
                window_start <= now() and now() < window_start + interval '900 seconds' as contains_now
         from private.rate_limits where key = $1`,
        [key],
      );
      expect(row).toEqual({ aligned: true, contains_now: true });
    });

    it("yangi oyna ochilganda ikki kundan eski oynalar tozalanadi; yangilari qoladi", async () => {
      const old = keyFor('eski');
      const recent = keyFor('yaqinda');
      await db.query(
        `insert into private.rate_limits (key, window_seconds, window_start, count)
         values ($1, 900, now() - interval '3 days', 5), ($2, 900, now() - interval '1 day', 7)`,
        [old, recent],
      );
      await asServer(() => hit(keyFor('yangi')));
      const rows = await db.query<{ key: string }>('select key from private.rate_limits where key = any($1::text[])', [
        [old, recent],
      ]);
      expect(rows.map((row) => row.key)).toEqual([recent]);
    });

    it("kalit faqat xesh bo'lishi mumkin: username yoki IP manzil ochiq saqlanmaydi", async () => {
      for (const key of ['aziza_k', '10.0.0.7', 'login:aziza_k', 'A'.repeat(64), 'a'.repeat(63)]) {
        const failure = await expectFailure(db, () => asServer(() => hit(key)));
        expect(failure.code, key).toBe(SQLSTATE.checkViolation);
      }
    });

    it.each([
      ['oyna nol', 0, 1],
      ['oyna manfiy', -60, 1],
      ['oyna bir kundan uzun', 86_401, 1],
      ['qiymat manfiy', 900, -1],
      ['qiymat juda katta', 900, 1001],
    ])("noto'g'ri argument rad etiladi: %s", async (_label, windowSeconds, cost) => {
      const failure = await expectFailure(db, () => asServer(() => hit(keyFor('x'), windowSeconds, cost)));
      expect(failure.code).toBe(INVALID_PARAMETER);
    });

    it.each(['anon', 'authenticated'] as const)('%s roli hisoblagichni chaqira olmaydi: faqat server', async (role) => {
      const failure = await expectFailure(db, () => asRole(db, { role }, () => hit(keyFor('x'))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("API rollari hisoblagich jadvalini to'g'ridan-to'g'ri o'qiy olmaydi", async () => {
      for (const role of ['anon', 'authenticated', 'service_role'] as const) {
        const failure = await expectFailure(db, () => asRole(db, { role }, () => db.query('select 1 from private.rate_limits limit 1')));
        expect(failure.code, role).toBe(SQLSTATE.insufficientPrivilege);
      }
    });
  });

  describe('yetim Auth hisobi (orphan_auth_user_id)', () => {
    const orphanOf = (username: string) =>
      callFunction<{ result: string | null }>(db, 'orphan_auth_user_id', { p_username: 'text' }, { p_username: username }).then(
        (rows) => rows[0]!.result,
      );
    const uniqueUsername = () => `yetim_${randomUUID().slice(0, 8)}`;
    /** Auth hisobi, ko'rsatilgan vaqt oldin yaratilgan. */
    const createAuthUserAged = async (username: string, age: string) => {
      const id = await createAuthUser(db, authIdentifier(username));
      await db.query(`update auth.users set created_at = now() - $2::interval where id = $1`, [id, age]);
      return id;
    };

    it("profili yo'q, bir daqiqadan eski Auth hisobini qaytaradi", async () => {
      const username = uniqueUsername();
      const id = await createAuthUserAged(username, '2 minutes');
      expect(await asServer(() => orphanOf(username))).toBe(id);
    });

    it("harf registri va chetdagi bo'shliqlar natijaga ta'sir qilmaydi", async () => {
      const username = uniqueUsername();
      const id = await createAuthUserAged(username, '5 minutes');
      expect(await asServer(() => orphanOf(`  ${username.toUpperCase()} `))).toBe(id);
    });

    it("hozirgina yaratilgan hisob qaytarilmaydi: u bajarilayotgan ro'yxatdan o'tishga tegishli bo'lishi mumkin", async () => {
      const username = uniqueUsername();
      await createAuthUserAged(username, '30 seconds');
      expect(await asServer(() => orphanOf(username))).toBeNull();
    });

    it("profili bor hisob qaytarilmaydi", async () => {
      const username = uniqueUsername();
      const id = await createAuthUserAged(username, '1 hour');
      await insertProfile(db, id, { username });
      expect(await asServer(() => orphanOf(username))).toBeNull();
    });

    it("bunday username bilan hisob bo'lmasa bo'sh qaytadi", async () => {
      expect(await asServer(() => orphanOf(uniqueUsername()))).toBeNull();
    });

    it("boshqa manzilli Auth hisobi (texnik manzil emas) hech qachon qaytarilmaydi", async () => {
      const username = uniqueUsername();
      const id = await createAuthUser(db, `${username}@example.uz`);
      await db.query(`update auth.users set created_at = now() - interval '1 day' where id = $1`, [id]);
      expect(await asServer(() => orphanOf(username))).toBeNull();
    });

    it.each(['anon', 'authenticated'] as const)('%s roli bu funksiyani chaqira olmaydi: faqat server', async (role) => {
      const failure = await expectFailure(db, () => asRole(db, { role }, () => orphanOf('kimdir')));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });
});
