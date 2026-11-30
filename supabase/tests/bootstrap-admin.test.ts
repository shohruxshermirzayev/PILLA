import { authIdentifier, DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  callFunction,
  createAuthUser,
  createProfile,
  createTestDatabase,
  expectFailure,
  nextNumber,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

/** Birinchi Admin (supabase/migrations/20261130140000_bootstrap_admin.sql, D-48). */
const BOOTSTRAP = {
  p_user_id: 'uuid',
  p_username: 'text',
  p_phone: 'text',
  p_first_name: 'text',
  p_last_name: 'text',
} as const;

describe('birinchi Admin (bootstrap_admin)', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const candidate = async (overrides: Record<string, unknown> = {}) => {
    const n = nextNumber();
    const values = {
      p_username: `bosh_admin_${randomUUID().slice(0, 8)}`,
      p_phone: `+99890${String(2_000_000 + n)}`,
      p_first_name: '  Anvar ',
      p_last_name: 'Karimov',
      ...overrides,
    };
    const id = await createAuthUser(db, authIdentifier(String(values.p_username)));
    return { id, values: { p_user_id: id, ...values } };
  };
  const bootstrap = (values: Record<string, unknown>) =>
    asRole(db, { role: 'service_role' }, () => callFunction(db, 'bootstrap_admin', BOOTSTRAP, values));

  it("faol Admin yo'q bo'lsa: faol profil, Admin roli va audit yozuvi yaratiladi", async () => {
    const { id, values } = await candidate();
    await bootstrap(values);
    const [profile] = await db.query(
      'select username, status::text, first_name, last_name from public.profiles where id = $1',
      [id],
    );
    expect(profile).toEqual({ username: values.p_username, status: 'active', first_name: 'Anvar', last_name: 'Karimov' });
    const roles = await db.query('select role_code, granted_by from public.user_roles where user_id = $1', [id]);
    expect(roles).toEqual([{ role_code: 'admin', granted_by: null }]);
    const audit = await db.query('select action, actor_id::text from public.audit_logs where entity_id = $1', [id]);
    expect(audit).toEqual([{ action: 'users.admin_bootstrapped', actor_id: id }]);
  });

  it("faol Admin bor bo'lsa ishlamaydi: ikkinchi Adminni faqat Admin tayinlaydi", async () => {
    const first = await candidate();
    await bootstrap(first.values);
    const second = await candidate();
    const failure = await expectFailure(db, () => bootstrap(second.values));
    expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
    const [row] = await db.query<{ total: number }>('select count(*)::int as total from public.profiles where id = $1', [
      second.id,
    ]);
    expect(row!.total).toBe(0);
  });

  it("faqat bloklangan yoki tasdiqlanmagan Admin bo'lsa — faol Admin yo'q hisoblanadi", async () => {
    const blocked = await createProfile(db, { status: 'blocked' });
    await db.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [blocked]);
    const { values } = await candidate();
    await bootstrap(values);
    const [row] = await db.query<{ total: number }>('select private.active_admin_count() as total');
    expect(row!.total).toBe(1);
  });

  it("Auth hisobi foydalanuvchi nomiga mos kelmasa ishlamaydi", async () => {
    const { values } = await candidate();
    const failure = await expectFailure(db, () => bootstrap({ ...values, p_username: 'boshqa_nom' }));
    expect(failure.code).toBe(DATABASE_ERRORS.identityMismatch);
  });

  it('band telefon alohida kod bilan rad etiladi', async () => {
    await createProfile(db, { phone: '+998907000001' });
    const { values } = await candidate({ p_phone: '+998907000001' });
    const failure = await expectFailure(db, () => bootstrap(values));
    expect(failure.code).toBe(DATABASE_ERRORS.phoneTaken);
  });

  it.each(['anon', 'authenticated'] as const)('%s roli chaqira olmaydi: faqat server', async (role) => {
    const { values } = await candidate();
    const failure = await expectFailure(db, () =>
      asRole(db, { role, userId: String(values.p_user_id) }, () => callFunction(db, 'bootstrap_admin', BOOTSTRAP, values)),
    );
    expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
  });

  it("yaratilgan Admin TOTP'siz seansda Admin huquqlariga ega emas", async () => {
    const { id, values } = await candidate();
    await bootstrap(values);
    await createProfile(db);
    const visible = (aal: 'aal1' | 'aal2') =>
      asRole(db, { role: 'authenticated', userId: id, claims: { aal } }, () =>
        db.query<{ total: number }>('select count(*)::int as total from public.profiles'),
      ).then((rows) => rows[0]!.total);
    expect(await visible('aal1')).toBe(1);
    expect(await visible('aal2')).toBeGreaterThanOrEqual(2);
  });
});
