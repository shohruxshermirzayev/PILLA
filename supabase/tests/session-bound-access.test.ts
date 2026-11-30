import { DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/** Ruxsatlar seansga bog'langan (supabase/migrations/20261130210000_session_bound_access.sql): tugatilgan seans tokeni ruxsat olmaydi. */
describe('seansga bog\'langan ruxsatlar', () => {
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
  const addSession = async (userId: string) => {
    const id = randomUUID();
    await db.query('insert into auth.sessions (id, user_id) values ($1, $2)', [id, userId]);
    return id;
  };
  const endSession = (id: string) => db.query('delete from auth.sessions where id = $1', [id]);
  const as = <T>(userId: string, claims: Record<string, unknown>, action: () => Promise<T>) =>
    asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2', ...claims } }, action);
  // private sxemasiga API rollari kira olmaydi: funksiyalar token da'volari berilgan holda egasi nomidan chaqiriladi.
  const evaluate = async (userId: string, claims: Record<string, unknown>) => {
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: 'authenticated', sub: userId, aal: 'aal2', ...claims })]);
    try {
      const [row] = await db.query<{ active: boolean; permitted: boolean }>(
        "select private.is_active() as active, private.has_permission('users.manage', 'all') as permitted",
      );
      return row!;
    } finally {
      await db.query("select set_config('request.jwt.claims', '', true)");
    }
  };
  const visibleProfiles = () => db.query<{ n: number }>('select count(*)::int as n from public.profiles').then((r) => r[0]!.n);

  it("seans bor ekan is_active() va has_permission() amal qiladi; tugatilgach darhol false", async () => {
    const admin = await member('admin');
    const session = await addSession(admin);
    expect(await evaluate(admin, { session_id: session })).toEqual({ active: true, permitted: true });
    await endSession(session);
    expect(await evaluate(admin, { session_id: session })).toEqual({ active: false, permitted: false });
  });

  it("tugatilgan seans tokeni RLS orqali ma'lumot o'qiy olmaydi, boshqa seans esa o'qiydi", async () => {
    const admin = await member('admin');
    await member('student');
    const ended = await addSession(admin);
    const other = await addSession(admin);
    await endSession(ended);
    // Tugatilgan seans faqat o'z profilini ko'radi (egalik siyosati), Admin ruxsatiga tayanuvchi `users.read` ishlamaydi.
    expect(await as(admin, { session_id: ended }, visibleProfiles)).toBe(1);
    expect(await as(admin, { session_id: other }, visibleProfiles)).toBeGreaterThan(1);
  });

  it("tugatilgan seans tokeni bilan Admin funksiyasi PL001 beradi; boshqa seans bilan ishlaydi", async () => {
    const admin = await member('admin');
    const target = await member('student');
    const ended = await addSession(admin);
    const other = await addSession(admin);
    await endSession(ended);
    const call = () => db.query('select public.create_recovery_code($1)', [target]);
    expect((await expectFailure(db, () => as(admin, { session_id: ended }, call))).code).toBe(DATABASE_ERRORS.notFound);
    expect(await as(admin, { session_id: other }, call)).toHaveLength(1);
  });

  it("Admin boshqa foydalanuvchi seansini tugatsa, o'sha seans tokeni darhol ruxsatsiz qoladi", async () => {
    const admin = await member('admin');
    const victim = await member('student');
    const stolen = await addSession(victim);
    expect(await evaluate(victim, { session_id: stolen })).toMatchObject({ active: true });
    await as(admin, {}, () => db.query('select public.admin_end_user_sessions($1)', [victim]));
    expect(await evaluate(victim, { session_id: stolen })).toEqual({ active: false, permitted: false });
  });

  it("session_id da'vosisiz token avvalgidek ishlaydi (server va eski tokenlar)", async () => {
    const admin = await member('admin');
    expect(await evaluate(admin, {})).toEqual({ active: true, permitted: true });
    expect(await evaluate(admin, { session_id: '' })).toEqual({ active: true, permitted: true });
  });

  it("noto'g'ri formatdagi yoki boshqa foydalanuvchiga tegishli seans kaliti ruxsat bermaydi", async () => {
    const admin = await member('admin');
    const other = await member('student');
    const foreign = await addSession(other);
    expect(await evaluate(admin, { session_id: 'uuid-emas' })).toEqual({ active: false, permitted: false });
    expect(await evaluate(admin, { session_id: foreign })).toEqual({ active: false, permitted: false });
    expect(await evaluate(admin, { session_id: randomUUID() })).toEqual({ active: false, permitted: false });
  });

  it("o'z seanslarini boshqarish funksiyalari tugatilgan seans tokeni bilan ham o'z foydalanuvchisi uchun ishlaydi (hujjatlangan)", async () => {
    const user = await member('student');
    const ended = await addSession(user);
    const kept = await addSession(user);
    await endSession(ended);
    const rows = await as(user, { session_id: ended }, () => db.query<{ id: string }>('select id from public.list_my_sessions()'));
    expect(rows.map((r) => r.id)).toEqual([kept]);
  });
});
