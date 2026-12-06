import { authIdentifier, DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, callFunction, createAuthUser, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * Admin emailsiz hisob ochadi (supabase/migrations/20261208110000_admin_created_accounts.sql): faol profil, rol (Admin emas),
 * bir martalik faollashtirish kodi (D-56 kodlari, 7 kun) — foydalanuvchi parolni shu kod bilan o'zi o'rnatadi.
 */
const CREATE_ACCOUNT = {
  p_user_id: 'uuid',
  p_username: 'text',
  p_phone: 'text',
  p_first_name: 'text',
  p_last_name: 'text',
  p_patronymic: 'text',
  p_role: 'text',
  p_locale: 'text',
} as const;

describe('Admin emailsiz hisob ochadi', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null): Promise<string> => {
    const id = await createProfile(db, { status: 'active' });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  /** Auth hisobi, GoTrue kabi yaratilgan vaqti bilan (sinov sxemasida standart qiymat yo'q). */
  const authUser = async (email: string) => {
    const id = await createAuthUser(db, email);
    await db.query('update auth.users set created_at = now() where id = $1', [id]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);

  let phoneCounter = 0;
  const account = (overrides: Record<string, unknown> = {}) => {
    phoneCounter += 1;
    return {
      p_username: `ali_${randomUUID().slice(0, 8)}`,
      p_phone: `+99891${String(1_000_000 + phoneCounter)}`,
      p_first_name: ' Ali ',
      p_last_name: 'Valiyev',
      p_patronymic: '  ',
      p_role: 'student',
      p_locale: 'ru',
      ...overrides,
    };
  };
  /** Server ishi: Auth hisobi (username manzili bilan), keyin Admin seansi bilan profil. Faollashtirish kodini qaytaradi. */
  const create = async (adminId: string, overrides: Record<string, unknown> = {}, aal: 'aal1' | 'aal2' = 'aal2') => {
    const values = account(overrides);
    const id = (overrides.p_user_id as string | undefined) ?? (await authUser(authIdentifier(values.p_username)));
    const [row] = await as(
      adminId,
      () => callFunction<{ result: string }>(db, 'admin_create_account', CREATE_ACCOUNT, { ...values, p_user_id: id }),
      aal,
    );
    return { id, code: row!.result, ...values };
  };
  const canManage = (userId: string, aal: 'aal1' | 'aal2' = 'aal2') =>
    as(userId, () => db.query<{ ok: boolean }>('select public.can_manage_users() as ok'), aal).then((r) => r[0]!.ok);
  const consume = (username: string, code: string) =>
    asRole(db, { role: 'service_role' }, () =>
      db.query<{ id: string | null }>('select public.consume_recovery_code($1, $2)::text as id', [username, code]),
    ).then((r) => r[0]!.id);

  it("faol profil (emailsiz), rol va audit; ism tozalanadi, bo'sh otasining ismi — null", async () => {
    const admin = await member('admin');
    const created = await create(admin, { p_role: 'expert' });
    const [profile] = await db.query<Record<string, unknown>>(
      'select username, status::text, locale, first_name, last_name, patronymic, email from public.profiles where id = $1',
      [created.id],
    );
    expect(profile).toEqual({
      username: created.p_username,
      status: 'active',
      locale: 'ru',
      first_name: 'Ali',
      last_name: 'Valiyev',
      patronymic: null,
      email: null,
    });
    const roles = await db.query<{ role_code: string; granted_by: string }>(
      'select role_code, granted_by::text from public.user_roles where user_id = $1 and revoked_at is null',
      [created.id],
    );
    expect(roles).toEqual([{ role_code: 'expert', granted_by: admin }]);
    const [audit] = await db.query<{ actor_id: string; metadata: Record<string, unknown> }>(
      "select actor_id::text, metadata from public.audit_logs where action = 'users.created' and entity_id = $1",
      [created.id],
    );
    expect(audit).toEqual({ actor_id: admin, metadata: { role: 'expert', without_email: true } });
  });

  it("faollashtirish kodi: 12 belgi, bazada faqat xesh, 7 kun; bir marta ishlatiladi; yangi «Tiklash kodi» uni bekor qiladi", async () => {
    const admin = await member('admin');
    const created = await create(admin);
    expect(created.code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    const [stored] = await db.query<{ code_hash: string; days: number; created_by: string }>(
      `select code_hash, round(extract(epoch from expires_at - created_at) / 86400)::int as days, created_by::text
       from private.recovery_codes where user_id = $1`,
      [created.id],
    );
    expect(stored!.days).toBe(7);
    expect(stored!.created_by).toBe(admin);
    expect(stored!.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored!.code_hash).not.toContain(created.code.replace(/-/g, ''));

    expect(await consume(created.p_username, created.code.toLowerCase())).toBe(created.id);
    expect(await consume(created.p_username, created.code)).toBeNull();

    // Ikkinchi hisob: Admin yangi kod bersa, faollashtirish kodi endi ishlamaydi.
    const other = await create(admin);
    const fresh = await as(admin, () => db.query<{ code: string }>('select public.create_recovery_code($1) as code', [other.id])).then(
      (r) => r[0]!.code,
    );
    expect(await consume(other.p_username, other.code)).toBeNull();
    expect(await consume(other.p_username, fresh)).toBe(other.id);
  });

  it('faqat users.manage ruxsati (aal2) bilan: talaba, ekspert, tech_admin, rolsiz va aal1 Admin — PL001; can_manage_users shunga mos', async () => {
    const admin = await member('admin');
    expect(await canManage(admin)).toBe(true);
    expect(await canManage(admin, 'aal1')).toBe(false);
    for (const role of ['student', 'expert', 'tech_admin', null]) {
      const caller = await member(role);
      expect(await canManage(caller)).toBe(false);
      expect((await expectFailure(db, () => create(caller))).code).toBe(DATABASE_ERRORS.notFound);
    }
    expect((await expectFailure(db, () => create(admin, {}, 'aal1'))).code).toBe(DATABASE_ERRORS.notFound);
  });

  it("Admin roli va noma'lum rol berilmaydi (PL002); til faqat uz/ru/en", async () => {
    const admin = await member('admin');
    for (const role of ['admin', 'rektor', null]) {
      expect(await expectFailure(db, () => create(admin, { p_role: role }))).toMatchObject({
        code: DATABASE_ERRORS.invalidState,
        hint: 'role',
      });
    }
    expect((await expectFailure(db, () => create(admin, { p_locale: 'de' }))).hint).toBe('locale');
  });

  it("Auth yozuvi shu username manzili bilan, yangi va profilsiz bo'lishi shart: mavjud hisobga profil yopishtirib bo'lmaydi", async () => {
    const admin = await member('admin');
    const stranger = await authUser('begona@example.test');
    expect((await expectFailure(db, () => create(admin, { p_user_id: stranger }))).code).toBe(DATABASE_ERRORS.identityMismatch);

    const values = account();
    const stale = await authUser(authIdentifier(values.p_username));
    await db.query("update auth.users set created_at = now() - interval '11 minutes' where id = $1", [stale]);
    expect((await expectFailure(db, () => create(admin, { ...values, p_user_id: stale }))).code).toBe(DATABASE_ERRORS.identityMismatch);

    const existing = await createProfile(db, { status: 'active' });
    const [{ username }] = (await db.query<{ username: string }>('select username from public.profiles where id = $1', [existing])) as [
      { username: string },
    ];
    await db.query('update auth.users set email = $2, created_at = now() where id = $1', [existing, authIdentifier(username)]);
    expect((await expectFailure(db, () => create(admin, { p_user_id: existing, p_username: username }))).code).toBe(
      DATABASE_ERRORS.identityMismatch,
    );
  });

  it("takroriy login yo'q: band username Auth darajasida (katta-kichik harf farqsiz) ushlanadi, band telefon — PL011", async () => {
    const admin = await member('admin');
    const first = await create(admin);
    // Texnik manzil username'dan kichik harfda hosil bo'ladi: ikkinchi Auth hisobi yaratilmaydi, profilgacha yetib bormaydi.
    expect(authIdentifier(first.p_username.toUpperCase())).toBe(authIdentifier(first.p_username));
    expect((await expectFailure(db, () => authUser(authIdentifier(first.p_username.toUpperCase())))).code).toBe('23505');
    expect((await expectFailure(db, () => create(admin, { p_phone: first.p_phone }))).code).toBe(DATABASE_ERRORS.phoneTaken);
  });

  it("muvaffaqiyatsiz urinish iz qoldirmaydi: profil, rol, kod va audit yo'q", async () => {
    const admin = await member('admin');
    const first = await create(admin);
    const values = account({ p_phone: first.p_phone });
    const id = await authUser(authIdentifier(values.p_username));
    await expectFailure(db, () => create(admin, { ...values, p_user_id: id }));
    const [counts] = await db.query<{ profiles: number; roles: number; codes: number; audits: number }>(
      `select (select count(*)::int from public.profiles where id = $1) as profiles,
              (select count(*)::int from public.user_roles where user_id = $1) as roles,
              (select count(*)::int from private.recovery_codes where user_id = $1) as codes,
              (select count(*)::int from public.audit_logs where entity_id = $1::text) as audits`,
      [id],
    );
    expect(counts).toEqual({ profiles: 0, roles: 0, codes: 0, audits: 0 });
  });
});
