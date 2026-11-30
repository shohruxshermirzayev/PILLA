import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * `audit_logs` — faqat qo'shiladigan jurnal (apps/api/test/database.e2e-spec.ts, "audit_logs").
 * Har bir eski testning yangi tizimdagi o'rni: docs/M2_REPORT.md §3.
 */
describe('audit_logs', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const log = (action: string, actorId: string | null = null) =>
    db.query<{ id: string }>(
      'insert into public.audit_logs (actor_id, action) values ($1, $2) returning id::text',
      [actorId, action],
    );

  it("yozuv qo'shiladi; tizim amalida bajaruvchi bo'sh bo'lishi mumkin", async () => {
    const actor = await createProfile(db);
    const [byUser] = await log('auth.login', actor);
    const [bySystem] = await log('system.cleanup');
    expect(byUser?.id).toMatch(UUID_V7);

    const rows = await db.query<{ has_actor: boolean; metadata: string; has_time: boolean }>(
      `select actor_id is not null as has_actor, metadata::text, created_at is not null as has_time
       from public.audit_logs where id in ($1, $2) order by has_actor`,
      [byUser!.id, bySystem!.id],
    );
    expect(rows).toEqual([
      { has_actor: false, metadata: '{}', has_time: true },
      { has_actor: true, metadata: '{}', has_time: true },
    ]);
  });

  it('yozuvlar yozilish tartibida raqamlanadi: bir tranzaksiyadagi bir xil vaqtli yozuvlar ham tartibli', async () => {
    const actions = ['auth.login', 'users.blocked', 'users.unblocked', 'users.role_granted', 'users.role_revoked', 'auth.logout'];
    const ids: string[] = [];
    for (const action of actions) ids.push((await log(action))[0]!.id);

    const rows = await db.query<{ action: string; seq: string; created_at: string }>(
      'select action, seq::text, created_at::text from public.audit_logs where id = any($1::uuid[]) order by seq',
      [ids],
    );
    expect(rows.map((row) => row.action)).toEqual(actions);
    // Vaqt hammasida bir xil (tranzaksiya boshlangan vaqt) — tartibni faqat `seq` beradi.
    expect(new Set(rows.map((row) => row.created_at)).size).toBe(1);
    const numbers = rows.map((row) => BigInt(row.seq));
    for (let index = 1; index < numbers.length; index += 1) expect(numbers[index]! > numbers[index - 1]!).toBe(true);
  });

  it("tartib raqamini qo'lda berib bo'lmaydi", async () => {
    const failure = await expectFailure(db, () =>
      db.query("insert into public.audit_logs (action, seq) values ('auth.login', 1)"),
    );
    // 428C9: GENERATED ALWAYS ustuniga qiymat yozib bo'lmaydi.
    expect(failure.code).toBe('428C9');
  });

  it("yozuvni o'zgartirib bo'lmaydi", async () => {
    const [entry] = await log('auth.login');
    const failure = await expectFailure(db, () =>
      db.query("update public.audit_logs set action = 'auth.logout' where id = $1", [entry!.id]),
    );
    expect(failure.code).toBe(SQLSTATE.restrictViolation);
    expect(failure.message).toContain('append-only');
  });

  it("yozuvni o'chirib bo'lmaydi", async () => {
    const [entry] = await log('auth.login');
    const failure = await expectFailure(db, () => db.query('delete from public.audit_logs where id = $1', [entry!.id]));
    expect(failure.code).toBe(SQLSTATE.restrictViolation);
    expect(failure.message).toContain('append-only');
  });

  it("jadvalni tozalab bo'lmaydi", async () => {
    await log('auth.login');
    const failure = await expectFailure(db, () => db.query('truncate public.audit_logs'));
    expect(failure.code).toBe(SQLSTATE.restrictViolation);
    expect(failure.message).toContain('append-only');
  });

  it.each(['login', 'Auth.Login', 'auth.', 'auth login'])(
    'amal nomi "soha.amal" ko\'rinishida bo\'lishi shart: %s',
    async (action) => {
      const failure = await expectFailure(db, () => log(action));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
      expect(failure.message).toContain('audit_logs_action_format');
    },
  );

  it.each(['auth.login', 'users.role_granted', 'registrations.review.approved'])(
    'to\'g\'ri amal nomi qabul qilinadi: %s',
    async (action) => {
      await expect(log(action)).resolves.toHaveLength(1);
    },
  );

  it("auditda izi bor foydalanuvchi yozuvini bazadan o'chirib bo'lmaydi", async () => {
    const actor = await createProfile(db);
    await log('auth.login', actor);
    const failure = await expectFailure(db, () => db.query('delete from public.profiles where id = $1', [actor]));
    expect(failure.code).toBe(SQLSTATE.foreignKeyViolation);
  });
});
