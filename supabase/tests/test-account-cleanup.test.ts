import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CLEANUP_STEPS, plannedCleanup } from './support/api.js';
import { createProfile, createTestDatabase, type TestDatabase } from './support/database.js';

/** Sinov hisoblarini tozalash (support/api.ts): yangi jadvallar ixtiyoriy — migratsiyasi qo'llanmagan bazada ham yiqilmaydi. */
describe('sinov hisoblarini tozalash', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const existingTables = async () => {
    const found = new Set<string>();
    for (const step of CLEANUP_STEPS) {
      const [row] = await db.query<{ found: boolean }>('select to_regclass($1) is not null as found', [step.table]);
      if (row!.found) found.add(step.table);
    }
    return found;
  };
  const run = async (ids: string[]) => {
    const steps = plannedCleanup(await existingTables());
    for (const step of steps.filter((s) => s.guarded)) await db.query(`alter table ${step.table} disable trigger user`);
    for (const step of steps) await db.query(step.sql, [ids]);
    return steps;
  };
  const profileCount = (id: string) => db.query<{ n: number }>('select count(*)::int as n from public.profiles where id = $1', [id]).then((r) => r[0]!.n);

  it("barcha migratsiyalar qo'llangan bazada hamma qadam bajariladi va hisob izsiz o'chadi", async () => {
    const id = await createProfile(db, { status: 'active' });
    await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, 'admin']);
    await db.query("insert into public.security_events (user_id, event_type) values ($1, 'login_failed')", [id]);
    await db.query('insert into private.known_devices (user_id, device_hash) values ($1, $2)', [id, 'a'.repeat(64)]);
    await db.query("insert into public.audit_logs (actor_id, action) values ($1, 'auth.login')", [id]);

    const steps = await run([id]);
    expect(steps).toHaveLength(CLEANUP_STEPS.length);
    expect(await profileCount(id)).toBe(0);
    expect(await db.query('select 1 from public.security_events where user_id = $1', [id])).toEqual([]);
    expect(await db.query('select 1 from public.audit_logs where actor_id = $1', [id])).toEqual([]);
  });

  it("ixtiyoriy jadval yo'q bo'lsa (migratsiyasi qo'llanmagan) shu qadam o'tkazib yuboriladi, qolganlari ishlaydi", async () => {
    const id = await createProfile(db, { status: 'active' });
    await db.query('drop view public.security_events_masked');
    await db.query('drop table public.security_events');
    await db.query('drop table public.sensitive_access_grants');
    await db.query('drop table private.email_tokens');

    const steps = await run([id]);
    const tables = steps.map((s) => s.table);
    for (const missing of ['public.security_events', 'public.sensitive_access_grants', 'private.email_tokens']) {
      expect(tables).not.toContain(missing);
    }
    expect(tables).toContain('private.known_devices');
    expect(await profileCount(id)).toBe(0);
  });

  it("majburiy jadval yo'q bo'lsa tozalash xato bilan to'xtaydi", () => {
    expect(() => plannedCleanup(new Set(['public.audit_logs']))).toThrow(/Majburiy jadval/);
  });
});
