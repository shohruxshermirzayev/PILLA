import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CLEANUP_STEPS, CLEANUP_TARGET_EXISTS_SQL, plannedCleanup } from './support/api.js';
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
      const [row] = await db.query<{ found: boolean }>(CLEANUP_TARGET_EXISTS_SQL, [step.table]);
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

  it("L-1: sinov Admini yaratgan bo'lim, ota va kichik mavzu, material va band qilingan yo'l birga o'chadi; asosiy bo'limlar qoladi", async () => {
    const admin = await createProfile(db, { status: 'active' });
    await db.query("insert into public.lg_sections (code, position, title, created_by, updated_by) values ('sinov_bolim', 50, '{\"uz\": \"Sinov\"}', $1, $1)", [admin]);
    await db.query("update public.lg_sections set updated_by = $1 where code = 'syntax'", [admin]);
    const [parent] = await db.query<{ id: string }>("insert into public.lg_lectures (section, title, body, source_type, created_by, updated_by) values ('sinov_bolim', 'Ota mavzu', 'Matn.', 'ai', $1, $1) returning id", [admin]);
    const [child] = await db.query<{ id: string }>("insert into public.lg_lectures (section, title, body, source_type, parent_id, created_by, updated_by) values ('sinov_bolim', 'Kichik mavzu', 'Matn.', 'ai', $2, $1, $1) returning id", [admin, parent!.id]);
    await db.query(
      "insert into public.lg_media (id, lecture_id, object_path, file_name, mime_type, size_bytes, sha256, uploaded_by) values (gen_random_uuid(), $1::uuid, $1::text || '/a.png', 'a.png', 'image/png', 10, repeat('a', 64), $2)",
      [child!.id, admin],
    );
    await db.query("insert into private.lg_media_uploads (object_path, lecture_id, user_id, size_bytes) values ($1::text || '/b.png', $1::uuid, $2, 10)", [parent!.id, admin]);

    await run([admin]);
    expect(await profileCount(admin)).toBe(0);
    expect(await db.query("select 1 from public.lg_sections where code = 'sinov_bolim'")).toEqual([]);
    expect(await db.query('select 1 from public.lg_lectures where id = any($1::uuid[])', [[parent!.id, child!.id]])).toEqual([]);
    expect(await db.query('select 1 from public.lg_media where lecture_id = $1', [child!.id])).toEqual([]);
    expect(await db.query<{ n: number }>('select count(*)::int as n from public.lg_sections')).toEqual([{ n: 11 }]);
  });

  it("A moduli: sinov Admini yaratgan davr, joy, talaba ishlari, fayl yozuvlari, izoh va baho birga o'chadi; boshqalar qoladi", async () => {
    const admin = await createProfile(db, { status: 'active' });
    const learner = await createProfile(db, { status: 'active' });
    const keeper = await createProfile(db, { status: 'active' });
    const [place] = await db.query<{ id: string }>("insert into public.pp_places (name, created_by) values ('Sinov maktabi', $1) returning id", [admin]);
    const [period] = await db.query<{ id: string }>("insert into public.pp_periods (title, academic_year, starts_on, ends_on, created_by) values ('Sinov davri', '2026-2027', current_date, current_date + 30, $1) returning id", [admin]);
    const [kept] = await db.query<{ id: string }>("insert into public.pp_periods (title, academic_year, starts_on, ends_on, created_by) values ('Qoladigan davr', '2026-2027', current_date, current_date + 30, $1) returning id", [keeper]);
    const [enrollment] = await db.query<{ id: string }>('insert into public.pp_enrollments (period_id, student_id, place_id, created_by) values ($1, $2, $3, $4) returning id', [period!.id, learner, place!.id, admin]);
    const [entry] = await db.query<{ id: string }>("insert into public.pp_entries (enrollment_id, entry_date, status) values ($1, current_date, 'accepted') returning id", [enrollment!.id]);
    await db.query("insert into public.pp_comments (enrollment_id, target_type, target_id, author_id, body) values ($1, 'entry', $2, $3, 'Yaxshi')", [enrollment!.id, entry!.id, admin]);
    const fileId = crypto.randomUUID();
    await db.query(
      "insert into public.pp_files (id, enrollment_id, uploaded_by, object_path, file_name, mime_type, size_bytes, sha256) values ($1, $2, $3, $4, 'reja.pdf', 'application/pdf', 10, repeat('a', 64))",
      [fileId, enrollment!.id, learner, `${enrollment!.id}/${fileId}.pdf`],
    );
    await db.query("insert into public.pp_attachments (target_type, target_id, file_id) values ('entry', $1, $2)", [entry!.id, fileId]);
    const [rubric] = await db.query<{ id: string }>("select id from public.pp_rubrics where code = 'practice-core' and version = 1");
    await db.query('insert into public.pp_assessments (enrollment_id, rubric_id, assessed_by) values ($1, $2, $3)', [enrollment!.id, rubric!.id, admin]);
    await db.query("insert into public.pp_events (enrollment_id, period_id, actor_id, event) values ($1, $2, $3, 'enrolled')", [enrollment!.id, period!.id, admin]);

    await run([admin, learner]);
    for (const table of ['pp_enrollments', 'pp_entries', 'pp_comments', 'pp_files', 'pp_attachments', 'pp_assessments', 'pp_places']) {
      expect(await db.query(`select 1 from public.${table}`)).toEqual([]);
    }
    expect(await db.query<{ id: string }>('select id from public.pp_periods').then((r) => r.map((x) => x.id))).toEqual([kept!.id]);
    expect(await db.query('select 1 from public.pp_rubrics where id = $1', [rubric!.id]).then((r) => r.length)).toBe(1);
    expect(await profileCount(admin)).toBe(0);
    expect(await profileCount(keeper)).toBe(1);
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

  it("L-1 yozma javoblar: sinov hisoblari yozgan topshiriq, javob va qaror birga o'chadi; boshqalarniki qoladi", async () => {
    const admin = await createProfile(db, { status: 'active' });
    const learner = await createProfile(db, { status: 'active' });
    const keeper = await createProfile(db, { status: 'active' });
    const task = (author: string, title: string) =>
      db
        .query<{ id: string }>(
          "insert into public.lg_essay_tasks (section, title, prompt, status, created_by, updated_by) values ('text', $2, 'Qisqa insho yozing, kamida bir gap.', 'published', $1, $1) returning id",
          [author, title],
        )
        .then((r) => r[0]!.id);
    const ours = await task(admin, 'Sinov topshirigi');
    const theirs = await task(keeper, 'Qoladigan topshiriq');
    await db.query(
      "insert into public.lg_essays (task_id, student_id, attempt, body, word_count, status, reviewer_id, reviewed_at, feedback) values ($1, $2, 1, 'matn', 1, 'returned', $3, now(), 'izoh')",
      [theirs, learner, keeper],
    );
    await db.query("insert into public.lg_essays (task_id, student_id, attempt, body, word_count) values ($1, $2, 1, 'matn', 1)", [ours, keeper]);

    await run([admin, learner]);
    expect(await profileCount(admin)).toBe(0);
    expect(await profileCount(learner)).toBe(0);
    expect(await db.query('select title from public.lg_essay_tasks where id = any($1::uuid[])', [[ours, theirs]])).toEqual([{ title: 'Qoladigan topshiriq' }]);
    expect(await db.query('select 1 from public.lg_essays')).toEqual([]);
    expect(await profileCount(keeper)).toBe(1);
  });

  it("L-1 ekspert belgisi: sinov Experti boshqaning kontentiga qo'ygan belgi olinadi, kontent qoladi; ustun yo'q bo'lsa qadam o'tkaziladi", async () => {
    const expert = await createProfile(db, { status: 'active' });
    const keeper = await createProfile(db, { status: 'active' });
    const [lecture] = await db.query<{ id: string }>(
      "insert into public.lg_lectures (section, title, body, created_by, updated_by, expert_reviewed_by, expert_reviewed_at) values ('alphabet', 'Alifbo', 'Matn', $1, $1, $2, now()) returning id",
      [keeper, expert],
    );
    await run([expert]);
    expect(await profileCount(expert)).toBe(0);
    expect(await db.query('select expert_reviewed_by, expert_reviewed_at from public.lg_lectures where id = $1', [lecture!.id])).toEqual([
      { expert_reviewed_by: null, expert_reviewed_at: null },
    ]);
    const exists = (target: string) => db.query<{ found: boolean }>(CLEANUP_TARGET_EXISTS_SQL, [target]).then((r) => r[0]!.found);
    expect(await exists('public.lg_lectures.expert_reviewed_by')).toBe(true);
    expect(await exists('public.lg_lectures.yoq_ustun')).toBe(false);
    expect(await exists('public.yoq_jadval')).toBe(false);
  });

  it("karta orqali to'lov: sinov xaridorining buyurtmasi, cheki va Admin qarori birga o'chadi; boshqaning cheki qoladi", async () => {
    const author = await createProfile(db, { status: 'active' });
    const buyer = await createProfile(db, { status: 'active' });
    const other = await createProfile(db, { status: 'active' });
    const project = await db
      .query<{ id: string }>("insert into public.pj_projects (owner_id, kind, title) values ($1, 'methodical_guide', 'Qo‘llanma') returning id", [author])
      .then((r) => r[0]!.id);
    const receipt = async (user: string, n: string) => {
      const order = await db
        .query<{ id: string }>("insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'card', false, $3) returning id", [user, project, `kalit${n}`.padEnd(32, n)])
        .then((r) => r[0]!.id);
      await db.query(
        "insert into public.pj_card_receipts (order_id, user_id, project_id, object_path, sha256, mime_type, size_bytes) values ($1, $2, $3, $4, $5, 'image/png', 1000)",
        [order, user, project, `${user}/${order}/${crypto.randomUUID()}.png`, n.repeat(64)],
      );
      return order;
    };
    await receipt(buyer, 'a');
    const kept = await receipt(other, 'b');

    await run([buyer]);
    expect(await db.query('select 1 from public.pj_card_receipts where user_id = $1', [buyer])).toEqual([]);
    expect(await db.query('select 1 from public.pj_orders where user_id = $1', [buyer])).toEqual([]);
    expect(await db.query('select 1 from public.pj_card_receipts where order_id = $1', [kept])).toHaveLength(1);
    expect(await profileCount(buyer)).toBe(0);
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
