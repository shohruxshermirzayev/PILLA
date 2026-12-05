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

  it("P moduli: sinov Admini yaratgan dars, talabaning kuzatuvi, qaydi, topshirishi va bahosi birga o'chadi; boshqalar qoladi", async () => {
    const admin = await createProfile(db, { status: 'active' });
    const learner = await createProfile(db, { status: 'active' });
    const keeper = await createProfile(db, { status: 'active' });
    const structure = { sections: [{ code: 'goals', group: 'observation', title: { uz: 'M' }, indicators: [], analysis: { prompt: { uz: 'T' }, required: false, minChars: 0 }, evidence: { required: false, min: 0 } }] };
    const [map] = await db.query<{ id: string }>("insert into public.po_maps (code, version, title, structure, created_by) values ('cleanup_map', 1, '{\"uz\":\"X\"}', $1, $2) returning id", [structure, admin]);
    const [kept] = await db.query<{ id: string }>("insert into public.po_maps (code, version, title, structure, created_by) values ('cleanup_map', 2, '{\"uz\":\"X\"}', $1, $2) returning id", [structure, keeper]);
    const [lesson] = await db.query<{ id: string }>(
      "insert into public.po_lessons (title, subject, grade, topic, lesson_type, objective, map_id, created_by) values ('Dars', 'Ona tili', 1, 'Mavzu', 'combined', 'Maqsad matni uzun', $1, $2) returning id",
      [map!.id, admin],
    );
    const [obs] = await db.query<{ id: string }>('insert into public.po_observations (lesson_id, student_id) values ($1, $2) returning id', [lesson!.id, learner]);
    await db.query("insert into public.po_notes (observation_id, at_seconds, body) values ($1, 5, 'Qayd')", [obs!.id]);

    await run([admin, learner]);
    expect(await db.query('select 1 from public.po_lessons where id = $1', [lesson!.id])).toEqual([]);
    expect(await db.query('select 1 from public.po_observations where id = $1', [obs!.id])).toEqual([]);
    expect(await db.query('select 1 from public.po_maps where id = $1', [map!.id])).toEqual([]);
    expect(await db.query('select 1 from public.po_maps where id = $1', [kept!.id])).toEqual([{ '?column?': 1 }]);
    expect(await profileCount(admin)).toBe(0);
    expect(await profileCount(keeper)).toBe(1);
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
