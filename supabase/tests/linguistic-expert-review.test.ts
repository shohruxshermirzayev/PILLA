import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L-1 ekspert ko'rigi belgisi (supabase/migrations/20261207170000_linguistic_expert_review.sql): faqat L moduliga
 * biriktirilgan Expert qo'yadi va olib tashlaydi (Admin ham, talaba ham emas); tahrirdan keyin belgi o'chadi, nashr va
 * arxiv uni o'chirmaydi; arxivdagiga qo'yilmaydi; har amal auditda.
 */
const NOT_FOUND = 'PL001';
const STATE = 'PL002';
const INVALID = '22023';
const MODULE = 'linguistic_knowledge';

describe('L-1 ekspert koʻrigi belgisi', () => {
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
  const as = <T>(userId: string, action: () => Promise<T>) => asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2' } }, action);
  const fails = async (action: () => Promise<unknown>, code: string, hint?: string) => {
    const failure = await expectFailure(db, action);
    expect(failure.code).toBe(code);
    if (hint) expect(failure.hint).toBe(hint);
  };
  const world = async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const outsider = await member('expert');
    const student = await member('student');
    const [inst] = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id");
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst!.id, MODULE]));
    return { admin, expert, outsider, student };
  };
  const saveLecture = (id: string | null, revision: number | null, title = "O'zbek lotin alifbosi") =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [
        id,
        revision,
        'alphabet',
        title,
        "## Alifbo\nO'zbek alifbosi lotin yozuviga asoslangan.",
        0,
        'Talaba alifbodagi harflarni ajrata oladi.',
        'ai',
        '',
        null,
      ])
      .then((r) => r[0]!);
  const mark = (user: string, kind: string, id: string, reviewed = true) =>
    as(user, () => db.query<{ at: string | null }>('select public.lg_set_expert_review($1, $2, $3) as at', [kind, id, reviewed]).then((r) => r[0]!.at));
  const state = (table: string, id: string) =>
    db.query<{ by: string | null; at: string | null; revision: number }>(`select expert_reviewed_by as by, expert_reviewed_at as at, revision from public.${table} where id = $1`, [id]).then((r) => r[0]!);

  it("biriktirilgan Expert belgilaydi; Admin, begona Expert va talaba — yo'q; reviziya oshmaydi", async () => {
    const w = await world();
    const lecture = await as(w.expert, () => saveLecture(null, null));
    await fails(() => mark(w.admin, 'lecture', lecture.id), NOT_FOUND);
    await fails(() => mark(w.outsider, 'lecture', lecture.id), NOT_FOUND);
    await fails(() => mark(w.student, 'lecture', lecture.id), NOT_FOUND);
    await fails(() => mark(w.expert, 'lesson', lecture.id), INVALID, 'kind');
    await fails(() => mark(w.expert, 'lecture', '00000000-0000-4000-8000-000000000000'), NOT_FOUND);

    expect(await mark(w.expert, 'lecture', lecture.id)).not.toBeNull();
    const marked = await state('lg_lectures', lecture.id);
    expect(marked).toMatchObject({ by: w.expert, revision: lecture.revision });
    expect(marked.at).not.toBeNull();
    // Muharrir oynasi eskirmaydi: shu reviziya bilan saqlash ishlaydi (va belgini o'chiradi — matn o'zgardi).
    await as(w.expert, () => saveLecture(lecture.id, lecture.revision, "O'zbek lotin alifbosi (tahrir)"));
    expect(await state('lg_lectures', lecture.id)).toMatchObject({ by: null, at: null });

    // Olib tashlash.
    await mark(w.expert, 'lecture', lecture.id);
    expect(await mark(w.expert, 'lecture', lecture.id, false)).toBeNull();
    expect(await state('lg_lectures', lecture.id)).toMatchObject({ by: null, at: null });
  });

  it("nashr va arxiv belgini o'chirmaydi; arxivdagiga belgi qo'yilmaydi; yozma topshiriq va mashqda ham ishlaydi", async () => {
    const w = await world();
    const lecture = await as(w.admin, () => saveLecture(null, null));
    await mark(w.expert, 'lecture', lecture.id);
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'published')", [lecture.id]));
    expect((await state('lg_lectures', lecture.id)).by).toBe(w.expert);
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'archived')", [lecture.id]));
    expect((await state('lg_lectures', lecture.id)).by).toBe(w.expert);
    await fails(() => mark(w.expert, 'lecture', lecture.id, false), STATE, 'archived');

    const [task] = await as(w.expert, () =>
      db.query<{ id: string }>("select * from public.lg_save_essay_task(null, null, 'text', null, 'Ona tilim', 'Ona tili haqida qisqa insho yozing.', '', 5, 50)"),
    );
    await mark(w.expert, 'essay_task', task!.id);
    expect((await state('lg_essay_tasks', task!.id)).by).toBe(w.expert);

    const [exercise] = await as(w.expert, () =>
      db.query<{ id: string }>('select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        null, null, 'alphabet', 'single', 'Qaysi harf birikmasi bitta tovushni bildiradi?', JSON.stringify(['sh', 'st']), JSON.stringify(0), 'Izoh.', 1, 'ai', '', 'practice', null, null,
      ]),
    );
    await mark(w.expert, 'exercise', exercise!.id);
    // Talaba ham, Expert ham belgini mashq jadvalidan o'qiy oladi (ustun huquqi ochilgan), izoh esa yopiq qoladi.
    const seen = await as(w.expert, () => db.query<{ expert_reviewed_by: string }>('select expert_reviewed_by from public.lg_exercises where id = $1', [exercise!.id]));
    expect(seen).toEqual([{ expert_reviewed_by: w.expert }]);
    const hidden = await expectFailure(db, () => as(w.expert, () => db.query('select explanation from public.lg_exercises')));
    expect(hidden.code).toBe('42501');
  });

  it('har amal auditda (kim, nima)', async () => {
    const w = await world();
    const lecture = await as(w.expert, () => saveLecture(null, null));
    await mark(w.expert, 'lecture', lecture.id);
    await mark(w.expert, 'lecture', lecture.id, false);
    const rows = await db.query<{ action: string; actor_id: string }>(
      "select action, actor_id from public.audit_logs where action like 'linguistics.expert_review%' order by created_at, action",
    );
    expect(rows.map((r) => r.action).sort()).toEqual(['linguistics.expert_review_removed', 'linguistics.expert_reviewed']);
    expect(rows.every((r) => r.actor_id === w.expert)).toBe(true);
  });

  it("rollback hammasini olib tashlaydi, migratsiya qayta qo'llanadi", async () => {
    const objects = () =>
      db
        .query<{ name: string }>(
          `select 'fn:' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and p.proname in ('lg_set_expert_review', 'lg_is_expert', 'lg_clear_expert_review')
           union all select 'col:' || c.relname || '.' || a.attname from pg_attribute a join pg_class c on c.oid = a.attrelid
            where a.attname like 'expert_review%' and not a.attisdropped and c.relname like 'lg_%'
           union all select 'trg:' || t.tgname from pg_trigger t where t.tgname like '%clear_expert_review'
           order by 1`,
        )
        .then((rows) => rows.map((row) => row.name));
    const run = async (file: string) => {
      const sql = readFileSync(new URL(file, import.meta.url), 'utf8');
      let current: string[] = [];
      let quoted = false;
      for (const line of sql.split('\n')) {
        if (!quoted && (line.trim() === '' || line.trim().startsWith('--'))) continue;
        current.push(line);
        if ((line.match(/\$\$/g) ?? []).length % 2 === 1) quoted = !quoted;
        if (!quoted && line.trimEnd().endsWith(';')) {
          await db.query(current.join('\n'));
          current = [];
        }
      }
    };
    const before = await objects();
    expect(before).toHaveLength(3 + 8 + 4);
    await run('../rollback/20261207170000_linguistic_expert_review.down.sql');
    expect(await objects()).toEqual([]);
    await run('../migrations/20261207170000_linguistic_expert_review.sql');
    expect(await objects()).toEqual(before);
  });
});
