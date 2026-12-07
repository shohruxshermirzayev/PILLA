import { DATABASE_ERRORS } from '@pilla/shared';
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, callFunction, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/** Email tasdiqlash va email orqali tiklash tokenlari (supabase/migrations/20261130190000_email_tokens.sql, AUTH-05, AUTH-07). */
const TOKEN = /^[0-9a-f]{64}$/;
const INVALID_PARAMETER = '22023';

describe('email tokenlari', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  interface Account {
    id: string;
    username: string;
    email: string;
  }
  const account = async (options: { email?: string | null; verified?: boolean; status?: string } = {}): Promise<Account> => {
    const id = await createProfile(db, { status: options.status ?? 'active' });
    const email = options.email === null ? null : (options.email ?? `kimdir-${randomUUID().slice(0, 8)}@example.test`);
    if (email) {
      await db.query('update public.profiles set email = $2, email_verified_at = $3 where id = $1', [
        id,
        email,
        options.verified ? new Date().toISOString() : null,
      ]);
    }
    const [row] = await db.query<{ username: string }>('select username from public.profiles where id = $1', [id]);
    return { id, username: row!.username, email: email ?? '' };
  };
  const asServer = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const issueVerification = (userId: string) =>
    asServer(() =>
      db.query<{ token: string; email: string }>('select * from public.issue_email_verification($1)', [userId]),
    );
  const issueRecovery = (identifier: string) =>
    asServer(() => db.query<{ token: string; email: string }>('select * from public.issue_email_recovery($1)', [identifier]));
  const confirm = (token: string) =>
    asServer(() => callFunction<{ result: string | null }>(db, 'confirm_email', { p_token: 'text' }, { p_token: token })).then((r) => r[0]!.result);
  const consume = (token: string) =>
    asServer(() => callFunction<{ result: string | null }>(db, 'consume_email_recovery', { p_token: 'text' }, { p_token: token })).then(
      (r) => r[0]!.result,
    );
  const valid = (token: string, purpose: string) =>
    asServer(() =>
      callFunction<{ result: boolean }>(db, 'email_token_valid', { p_token: 'text', p_purpose: 'text' }, { p_token: token, p_purpose: purpose }),
    ).then((r) => r[0]!.result);
  const auditOf = (action: string) =>
    db.query<{ actor_id: string | null; entity_id: string; metadata: Record<string, unknown> }>(
      'select actor_id::text, entity_id, metadata from public.audit_logs where action = $1',
      [action],
    );
  const verifiedAt = (id: string) =>
    db.query<{ at: Date | null }>('select email_verified_at as at from public.profiles where id = $1', [id]).then((r) => r[0]!.at);
  const expire = (token: string) =>
    db.query(
      "update private.email_tokens set created_at = now() - interval '3 days', expires_at = now() - interval '1 day' where token_hash = $1",
      [createHash('sha256').update(token).digest('hex')],
    );

  describe('tasdiqlash tokeni (issue_email_verification)', () => {
    it("64 belgili token va manzil qaytadi; bazada faqat xeshi, 24 soat amal qiladi", async () => {
      const user = await account();
      const [issued] = await issueVerification(user.id);
      expect(issued!.token).toMatch(TOKEN);
      expect(issued!.email).toBe(user.email);

      const rows = await db.query<{ token_hash: string; purpose: string; hours: number; email: string }>(
        `select token_hash, purpose, email, round(extract(epoch from expires_at - created_at) / 3600)::int as hours
         from private.email_tokens where user_id = $1`,
        [user.id],
      );
      expect(rows).toEqual([{ token_hash: createHash('sha256').update(issued!.token).digest('hex'), purpose: 'verify', email: user.email, hours: 24 }]);
      expect(JSON.stringify(rows)).not.toContain(issued!.token);
    });

    it("yangi token avvalgisini bekor qiladi", async () => {
      const user = await account();
      const [first] = await issueVerification(user.id);
      const [second] = await issueVerification(user.id);
      expect(second!.token).not.toBe(first!.token);
      expect(await confirm(first!.token)).toBeNull();
      expect(await confirm(second!.token)).toBe(user.id);
    });

    it("tasdiqlanmagan va ma'lumot so'ralgan ariza egasiga ham beriladi", async () => {
      for (const status of ['pending', 'info_requested']) {
        const user = await account({ status });
        expect(await issueVerification(user.id)).toHaveLength(1);
      }
    });

    it.each([
      ['email kiritilmagan', { email: null }],
      ['allaqachon tasdiqlangan', { verified: true }],
      ['bloklangan', { status: 'blocked' }],
      ['rad etilgan', { status: 'rejected' }],
    ])('%s hisob uchun PL002', async (_label, options) => {
      const user = await account(options);
      const failure = await expectFailure(db, () => issueVerification(user.id));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("mavjud bo'lmagan foydalanuvchi uchun PL001", async () => {
      const failure = await expectFailure(db, () => issueVerification(randomUUID()));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
    });
  });

  describe('emailni tasdiqlash (confirm_email)', () => {
    it("token bilan email tasdiqlanadi, token ishlatilgan bo'ladi, audit yoziladi", async () => {
      const user = await account();
      const [issued] = await issueVerification(user.id);
      expect(await valid(issued!.token, 'verify')).toBe(true);
      expect(await confirm(issued!.token)).toBe(user.id);
      expect(await verifiedAt(user.id)).not.toBeNull();
      expect(await valid(issued!.token, 'verify')).toBe(false);
      expect(await auditOf('users.email_verified')).toEqual([{ actor_id: user.id, entity_id: user.id, metadata: {} }]);
    });

    it("token bir marta ishlaydi", async () => {
      const user = await account();
      const [issued] = await issueVerification(user.id);
      expect(await confirm(issued!.token)).toBe(user.id);
      expect(await confirm(issued!.token)).toBeNull();
    });

    it("eskirgan, noto'g'ri va noto'g'ri formatdagi token bir xil bo'sh javob beradi; hech narsa o'zgarmaydi", async () => {
      const user = await account();
      const [issued] = await issueVerification(user.id);
      await expire(issued!.token);
      for (const token of [issued!.token, 'f'.repeat(64), 'qisqa', '', "'; drop table x; --"]) {
        expect(await confirm(token), token).toBeNull();
      }
      expect(await verifiedAt(user.id)).toBeNull();
    });

    it("token katta harf va bo'sh joyga chidamli", async () => {
      const user = await account();
      const [issued] = await issueVerification(user.id);
      expect(await confirm(`  ${issued!.token.toUpperCase()}\n`)).toBe(user.id);
    });

    it("profil emaili o'zgargan bo'lsa eski token yaroqsiz", async () => {
      const user = await account();
      const [issued] = await issueVerification(user.id);
      await db.query("update public.profiles set email = 'yangi@example.test' where id = $1", [user.id]);
      expect(await valid(issued!.token, 'verify')).toBe(false);
      expect(await confirm(issued!.token)).toBeNull();
      expect(await verifiedAt(user.id)).toBeNull();
    });

    it("bloklangan hisobning tokeni ishlamaydi", async () => {
      const user = await account();
      const [issued] = await issueVerification(user.id);
      await db.query("update public.profiles set status = 'blocked' where id = $1", [user.id]);
      expect(await confirm(issued!.token)).toBeNull();
    });

    it("tiklash tokeni bilan emailni tasdiqlab bo'lmaydi (maqsad aralashmaydi)", async () => {
      const user = await account({ verified: true });
      const [issued] = await issueRecovery(user.username);
      expect(await confirm(issued!.token)).toBeNull();
      expect(await valid(issued!.token, 'verify')).toBe(false);
    });
  });

  describe('tiklash tokeni egasi (email_recovery_username)', () => {
    const usernameFor = (token: string | null) =>
      asServer(() =>
        callFunction<{ result: string | null }>(db, 'email_recovery_username', { p_token: 'text' }, { p_token: token }),
      ).then((r) => r[0]!.result);

    it("amal qiladigan token uchun username; tokenni ishlatmaydi (keyin consume ishlaydi)", async () => {
      const user = await account({ verified: true });
      const [row] = await issueRecovery(user.email);
      expect(await usernameFor(row!.token)).toBe(user.username);
      expect(await usernameFor(row!.token)).toBe(user.username);
      expect(await consume(row!.token)).toBe(user.id);
      expect(await usernameFor(row!.token)).toBeNull();
    });

    it("null: noto'g'ri shakl, noma'lum, eskirgan, bekor qilingan token, email o'zgargan yoki tasdiq olib tashlangan", async () => {
      for (const token of [null, '', 'abc', 'Z'.repeat(64), '0'.repeat(64)]) expect(await usernameFor(token), String(token)).toBeNull();

      const expired = await account({ verified: true });
      const [e] = await issueRecovery(expired.username);
      await db.query("update private.email_tokens set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where user_id = $1", [expired.id]);
      expect(await usernameFor(e!.token)).toBeNull();

      const revoked = await account({ verified: true });
      const [first] = await issueRecovery(revoked.username);
      await issueRecovery(revoked.username);
      expect(await usernameFor(first!.token)).toBeNull();

      const changed = await account({ verified: true });
      const [c] = await issueRecovery(changed.username);
      await db.query("update public.profiles set email = 'boshqa-' || email where id = $1", [changed.id]);
      expect(await usernameFor(c!.token)).toBeNull();

      const unverified = await account({ verified: true });
      const [u] = await issueRecovery(unverified.username);
      await db.query('update public.profiles set email_verified_at = null where id = $1', [unverified.id]);
      expect(await usernameFor(u!.token)).toBeNull();
    });
  });

  describe('tiklash tokeni (issue_email_recovery)', () => {
    it("username yoki email bilan beriladi; 1 soat amal qiladi; hodisa yoziladi", async () => {
      const user = await account({ verified: true });
      for (const identifier of [user.username, `  ${user.username.toUpperCase()} `, user.email, user.email.toUpperCase()]) {
        const rows = await issueRecovery(identifier);
        expect(rows, identifier).toHaveLength(1);
        expect(rows[0]).toMatchObject({ email: user.email });
        expect(rows[0]!.token).toMatch(TOKEN);
      }
      const [row] = await db.query<{ hours: number }>(
        "select round(extract(epoch from expires_at - created_at) / 3600)::int as hours from private.email_tokens where user_id = $1 and revoked_at is null",
        [user.id],
      );
      expect(row!.hours).toBe(1);
      const events = await db.query<{ event_type: string }>('select event_type from public.security_events where user_id = $1', [user.id]);
      expect(events.map((e) => e.event_type)).toEqual(Array(4).fill('email_recovery_requested'));
    });

    it("mos hisob bo'lmasa bo'sh natija: tasdiqlanmagan email, emailsiz, bloklangan, noma'lum, bo'sh qiymat", async () => {
      const unverified = await account({ verified: false });
      const noEmail = await account({ email: null });
      const blocked = await account({ verified: true, status: 'blocked' });
      for (const identifier of [unverified.username, unverified.email, noEmail.username, blocked.username, blocked.email, 'yoq-odam', 'yoq@example.test', '', '   ']) {
        expect(await issueRecovery(identifier), identifier).toEqual([]);
      }
      expect(await db.query('select 1 from private.email_tokens')).toEqual([]);
      expect(await db.query('select 1 from public.security_events')).toEqual([]);
    });

    it("yangi token avvalgisini bekor qiladi", async () => {
      const user = await account({ verified: true });
      const [first] = await issueRecovery(user.username);
      const [second] = await issueRecovery(user.username);
      expect(await consume(first!.token)).toBeNull();
      expect(await consume(second!.token)).toBe(user.id);
    });

    it("tasdiqlash va tiklash tokenlari bir-birini bekor qilmaydi", async () => {
      const user = await account({ verified: false });
      const [verify] = await issueVerification(user.id);
      await confirm(verify!.token);
      const [recover] = await issueRecovery(user.username);
      expect(await valid(recover!.token, 'recover')).toBe(true);
    });
  });

  describe('tiklash tokenini ishlatish (consume_email_recovery)', () => {
    it("token bir marta ishlaydi, foydalanuvchi kaliti qaytadi, audit usul bilan yoziladi", async () => {
      const user = await account({ verified: true });
      const [issued] = await issueRecovery(user.username);
      expect(await valid(issued!.token, 'recover')).toBe(true);
      expect(await consume(issued!.token)).toBe(user.id);
      expect(await consume(issued!.token)).toBeNull();
      expect(await valid(issued!.token, 'recover')).toBe(false);
      expect(await auditOf('users.password_recovered')).toEqual([{ actor_id: user.id, entity_id: user.id, metadata: { method: 'email' } }]);
    });

    it("eskirgan, noto'g'ri token va boshqa maqsad tokeni ishlamaydi", async () => {
      const user = await account({ verified: true });
      const [issued] = await issueRecovery(user.username);
      await expire(issued!.token);
      expect(await consume(issued!.token)).toBeNull();
      expect(await consume('a'.repeat(64))).toBeNull();
      expect(await consume('')).toBeNull();

      const unverified = await account({ verified: false });
      const [verify] = await issueVerification(unverified.id);
      expect(await consume(verify!.token)).toBeNull();
    });

    it("email o'zgargan, tasdig'i olib tashlangan yoki hisob bloklangan bo'lsa ishlamaydi", async () => {
      for (const change of [
        "update public.profiles set email = 'boshqa@example.test' where id = $1",
        'update public.profiles set email_verified_at = null where id = $1',
        "update public.profiles set status = 'blocked' where id = $1",
      ]) {
        const user = await account({ verified: true });
        const [issued] = await issueRecovery(user.username);
        await db.query(change, [user.id]);
        expect(await consume(issued!.token), change).toBeNull();
        expect(await valid(issued!.token, 'recover'), change).toBe(false);
      }
    });
  });

  describe('ruxsatlar', () => {
    it("noma'lum maqsad 22023 bilan rad etiladi", async () => {
      const failure = await expectFailure(db, () => valid('a'.repeat(64), 'boshqa'));
      expect(failure.code).toBe(INVALID_PARAMETER);
    });

    it.each(['anon', 'authenticated'] as const)('%s roli hech bir funksiyani chaqira olmaydi', async (role) => {
      const user = await account({ verified: true });
      const calls = [
        'select public.issue_email_verification($1)',
        'select public.issue_email_recovery($2)',
        "select public.confirm_email('a')",
        "select public.consume_email_recovery('a')",
        "select public.email_token_valid('a', 'verify')",
        "select public.email_recovery_username('a')",
      ];
      for (const sql of calls) {
        const failure = await expectFailure(db, () =>
          asRole(db, { role, userId: user.id }, () => db.query(sql.replace('$2', "'x'"), sql.includes('$1') ? [user.id] : [])),
        );
        expect(failure.code, `${role}: ${sql}`).toBe(SQLSTATE.insufficientPrivilege);
      }
    });

    it("tokenlar jadvaliga API rollari kira olmaydi", async () => {
      for (const role of ['anon', 'authenticated', 'service_role'] as const) {
        const failure = await expectFailure(db, () => asRole(db, { role }, () => db.query('select * from private.email_tokens')));
        expect(failure.code, role).toBe(SQLSTATE.insufficientPrivilege);
      }
    });
  });
});
