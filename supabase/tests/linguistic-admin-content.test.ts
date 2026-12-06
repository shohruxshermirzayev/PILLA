import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L-1 kontentini Admin boshqaradi (supabase/migrations/20261210100000_linguistic_admin_content.sql, D-76): bo'limlar bazada
 * (qo'shish, tahrir, arxiv, bo'sh bo'limni o'chirish), kichik mavzular, tartib (tarix va ekspert belgisiga tegmaydi),
 * «ekspert ko'rigida» holati, tarixdan tiklash (ma'ruza, mashq kaliti bilan, yozma topshiriq, test savollari bilan),
 * test tarixi, yozma topshiriqni o'chirish va qaytarish (rollback).
 */
const NOT_FOUND = 'PL001';
const STATE = 'PL002';
const INVALID = '22023';
const MODULE = 'linguistic_knowledge';
const SECTIONS = ['alphabet', 'phonetics', 'orthography', 'lexicology', 'morphemics', 'word_formation', 'morphology', 'syntax', 'punctuation', 'text', 'methodology'];

describe("L-1 kontentini Admin boshqaradi", () => {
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
  const one = <T>(rows: T[]) => rows[0]!;
  const saveLecture = (id: string | null, revision: number | null, title: string, body: string, opts: { section?: string; parent?: string | null; position?: number } = {}) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)', [
        id, revision, opts.section ?? 'alphabet', title, body, opts.position ?? 0, '', 'ai', '', null, opts.parent ?? null,
      ])
      .then(one);
  const saveExercise = (id: string | null, revision: number | null, prompt: string, answer: number, lecture: string | null = null, audience = 'practice') =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        id, revision, 'alphabet', 'single', prompt, JSON.stringify(['sh', 'st']), JSON.stringify(answer), 'Izoh.', 1, 'ai', '', audience, lecture, null,
      ])
      .then(one);
  const setStatus = (kind: 'lecture' | 'exercise' | 'test' | 'essay_task', id: string, status: string) =>
    db.query(`select public.lg_set_${kind}_status($1, $2)`, [id, status]);
  const revisionOf = async (table: string, id: string) => one(await db.query<{ revision: number }>(`select revision from public.${table} where id = $1`, [id])).revision;
  const history = (user: string, kind: string, id: string) =>
    as(user, () => db.query<{ revision: number; content: Record<string, unknown> }>('select revision, content from public.lg_revision_history($1, $2)', [kind, id]));

  it("bo'limlar bazada: 11 ta ko'chirildi; Admin qo'shadi, tahrirlaydi, arxivlaydi, bo'sh bo'limni o'chiradi; boshqalar — yo'q", async () => {
    const w = await world();
    const listed = await as(w.student, () => db.query<{ code: string }>('select code from public.lg_sections order by position, code'));
    expect(listed.map((r) => r.code)).toEqual(SECTIONS);
    expect(one(await db.query<{ s: string[] }>('select private.lg_sections() as s')).s).toEqual(SECTIONS);

    const title = { uz: '  Adabiyot  ', ru: 'Литература', en: '', 'uz-Cyrl': 'Адабиёт' };
    await fails(() => as(w.expert, () => db.query('select public.lg_save_section($1, $2, $3, $4, true)', ['adabiyot', title, {}, 12])), NOT_FOUND);
    await fails(() => as(w.admin, () => db.query('select public.lg_save_section($1, $2, $3, $4, true)', ['Ad abiyot', title, {}, 12])), INVALID, 'code');
    await fails(() => as(w.admin, () => db.query('select public.lg_save_section($1, $2, $3, $4, true)', ['adabiyot', { ru: 'Литература' }, {}, 12])), INVALID, 'title');
    await fails(() => as(w.admin, () => db.query('select public.lg_save_section($1, $2, $3, $4, true)', ['adabiyot', { uz: 'Adabiyot', de: 'x' }, {}, 12])), INVALID, 'title');
    await fails(() => as(w.admin, () => db.query('select public.lg_save_section($1, $2, $3, $4, true)', ['syntax', title, {}, 12])), INVALID, 'code_taken');
    await as(w.admin, () => db.query('select public.lg_save_section($1, $2, $3, $4, true)', ['adabiyot', title, { uz: "Badiiy matn tahlili" }, 12]));
    const [row] = await db.query<{ title: Record<string, string>; description: Record<string, string> }>("select title, description from public.lg_sections where code = 'adabiyot'");
    expect(row!.title).toEqual({ uz: 'Adabiyot', ru: 'Литература', 'uz-Cyrl': 'Адабиёт' }); // bo'sh qiymat olib tashlandi, bo'shliq kesildi
    expect(one(await db.query<{ s: string[] }>('select private.lg_sections() as s')).s.at(-1)).toBe('adabiyot');

    // Yangi bo'limga kontent yoziladi; bo'sh bo'lmagan bo'lim o'chirilmaydi, arxivlanadi.
    const lecture = await as(w.expert, () => saveLecture(null, null, 'Badiiy matn', 'Matn.', { section: 'adabiyot' }));
    await fails(() => as(w.admin, () => db.query("select public.lg_delete_section('adabiyot')")), STATE, 'in_use');
    await fails(() => as(w.expert, () => db.query("select public.lg_set_section_status('adabiyot', 'archived')")), NOT_FOUND);
    await as(w.admin, () => db.query("select public.lg_set_section_status('adabiyot', 'archived')"));
    expect(one(await db.query<{ s: string[] }>('select private.lg_sections() as s')).s).toEqual(SECTIONS);
    // Arxivdagi bo'lim: talabaga ko'rinmaydi, yangi kontent yozilmaydi; muharrir ko'radi.
    expect(await as(w.student, () => db.query("select 1 from public.lg_sections where code = 'adabiyot'"))).toHaveLength(0);
    expect(await as(w.expert, () => db.query("select 1 from public.lg_sections where code = 'adabiyot'"))).toHaveLength(1);
    await fails(() => as(w.expert, () => saveLecture(null, null, 'Yana mavzu', 'Matn.', { section: 'adabiyot' })), INVALID, 'section');

    // Admin ro'yxati sonlar bilan; bo'sh bo'lim o'chiriladi.
    const manage = await as(w.admin, () => db.query<{ code: string; status: string; lectures: number }>('select code, status, lectures from public.lg_sections_manage()'));
    expect(manage.find((r) => r.code === 'adabiyot')).toEqual({ code: 'adabiyot', status: 'archived', lectures: 1 });
    await fails(() => as(w.expert, () => db.query('select * from public.lg_sections_manage()')), NOT_FOUND);
    await as(w.expert, () => db.query('select public.lg_delete_lecture($1)', [lecture.id]));
    await as(w.admin, () => db.query("select public.lg_delete_section('adabiyot')"));
    expect(await db.query("select 1 from public.lg_sections where code = 'adabiyot'")).toHaveLength(0);
    // Tashqi kalit: yo'q bo'limga to'g'ridan-to'g'ri yozib bo'lmaydi.
    const kept = await as(w.expert, () => saveLecture(null, null, 'Alifbo', 'Matn.'));
    await fails(() => db.query("update public.lg_lectures set section = 'adabiyot' where id = $1", [kept.id]), '23503');

    const actions = await db.query<{ action: string }>("select action from public.audit_logs where action like 'linguistics.section_%' order by seq");
    expect(actions.map((r) => r.action)).toEqual(['linguistics.section_created', 'linguistics.section_status', 'linguistics.section_deleted']);
  });

  it("arxivdagi bo'limda chop etilgan kontent bo'lmaydi: chop etilgani bor bo'lim arxivlanmaydi, arxivdagisiga chop etilmaydi", async () => {
    const w = await world();
    await as(w.admin, () => db.query('select public.lg_save_section($1, $2, $3, $4, true)', ['adabiyot', { uz: 'Adabiyot' }, {}, 12]));
    const lecture = await as(w.expert, () => saveLecture(null, null, 'Badiiy matn', 'Matn.', { section: 'adabiyot' }));
    await as(w.admin, () => setStatus('lecture', lecture.id, 'published'));
    // Talabaga ko'rinish faqat «published» holatiga qaraydi — shuning uchun arxivlashdan oldin kontent qoralamaga qaytadi.
    await fails(() => as(w.admin, () => db.query("select public.lg_set_section_status('adabiyot', 'archived')")), STATE, 'published');
    expect(one(await db.query<{ status: string }>("select status from public.lg_sections where code = 'adabiyot'")).status).toBe('active');
    await as(w.admin, () => setStatus('lecture', lecture.id, 'draft'));
    await as(w.admin, () => db.query("select public.lg_set_section_status('adabiyot', 'archived')"));
    expect(await as(w.student, () => db.query('select 1 from public.lg_lectures where id = $1', [lecture.id]))).toHaveLength(0);
    // Arxivdagi bo'limga chop etib bo'lmaydi — na funksiya orqali, na jadvalga to'g'ridan-to'g'ri.
    await fails(() => as(w.admin, () => setStatus('lecture', lecture.id, 'published')), STATE, 'section_archived');
    await fails(() => db.query("update public.lg_lectures set status = 'published', published_at = now() where id = $1", [lecture.id]), STATE, 'section_archived');
    // Bo'lim qayta faollashsa — chop etiladi.
    await as(w.admin, () => db.query("select public.lg_set_section_status('adabiyot', 'active')"));
    await as(w.admin, () => setStatus('lecture', lecture.id, 'published'));
    expect(await as(w.student, () => db.query('select 1 from public.lg_lectures where id = $1', [lecture.id]))).toHaveLength(1);
  });

  it("kichik mavzular: ota — shu bo'limdagi yuqori darajali mavzu; bir daraja; ota o'chirilmaydi; talaba ro'yxatida otadan keyin", async () => {
    const w = await world();
    const parent = await as(w.expert, () => saveLecture(null, null, 'Unlilar', 'Matn.', { position: 1 }));
    const other = await as(w.expert, () => saveLecture(null, null, 'Undoshlar', 'Matn.', { position: 2 }));
    const child = await as(w.expert, () => saveLecture(null, null, 'Lablangan unlilar', 'Matn.', { parent: parent.id, position: 1 }));
    await fails(() => as(w.expert, () => saveLecture(null, null, 'Boshqa bo‘lim', 'Matn.', { section: 'phonetics', parent: parent.id })), INVALID, 'parent');
    await fails(() => as(w.expert, () => saveLecture(null, null, 'Ikkinchi daraja', 'Matn.', { parent: child.id })), INVALID, 'parent');
    await fails(() => as(w.expert, () => saveLecture(parent.id, parent.revision, 'Unlilar', 'Matn.', { parent: other.id })), INVALID, 'parent');
    await fails(() => as(w.expert, () => saveLecture(parent.id, parent.revision, 'Unlilar', 'Matn.', { section: 'phonetics' })), INVALID, 'section');
    await fails(() => as(w.expert, () => db.query('select public.lg_delete_lecture($1)', [parent.id])), STATE, 'children');

    for (const id of [parent.id, other.id, child.id]) await as(w.admin, () => setStatus('lecture', id, 'published'));
    const topics = await as(w.student, () => db.query<{ lecture_id: string; parent_id: string | null }>('select lecture_id, parent_id from public.lg_topics()'));
    expect(topics).toEqual([
      { lecture_id: parent.id, parent_id: null },
      { lecture_id: child.id, parent_id: parent.id },
      { lecture_id: other.id, parent_id: null },
    ]);
  });

  it("tartib: Admin mavzu va mashqlarni tartiblaydi; tarixga yozilmaydi, ekspert belgisi qoladi; yangi mashq oxiriga", async () => {
    const w = await world();
    const lecture = await as(w.expert, () => saveLecture(null, null, 'Alifbo', 'Matn.'));
    const a = await as(w.expert, () => saveExercise(null, null, 'Birinchi savol', 0, lecture.id));
    const b = await as(w.expert, () => saveExercise(null, null, 'Ikkinchi savol', 1, lecture.id));
    const c = await as(w.expert, () => saveExercise(null, null, 'Uchinchi savol', 0, lecture.id));
    const loose = await as(w.expert, () => saveExercise(null, null, 'Mavzusiz savol', 0));
    const order = () => db.query<{ id: string; position: number }>('select id, position from public.lg_exercises where lecture_id = $1 order by position', [lecture.id]);
    expect((await order()).map((r) => r.position)).toEqual([1, 2, 3]);

    await as(w.expert, () => db.query("select public.lg_set_expert_review('exercise', $1, true)", [a.id]));
    await fails(() => as(w.expert, () => db.query("select public.lg_reorder('exercise', $1)", [[c.id, a.id, b.id]])), NOT_FOUND);
    await fails(() => as(w.admin, () => db.query("select public.lg_reorder('exercise', $1)", [[c.id, loose.id]])), INVALID, 'ids');
    await fails(() => as(w.admin, () => db.query("select public.lg_reorder('exercise', $1)", [[c.id, c.id]])), INVALID, 'ids');
    await fails(() => as(w.admin, () => db.query("select public.lg_reorder('exercise', $1)", [['not-a-uuid']])), INVALID, 'ids');
    const before = await revisionOf('lg_exercises', a.id);
    await as(w.admin, () => db.query("select public.lg_reorder('exercise', $1)", [[c.id, a.id, b.id]]));
    expect((await order()).map((r) => r.id)).toEqual([c.id, a.id, b.id]);
    // Reviziya oshdi (ochiq muharrir eskirganini biladi), lekin tarix va ekspert belgisi o'zgarmadi.
    expect(await revisionOf('lg_exercises', a.id)).toBe(before + 1);
    expect(await history(w.admin, 'exercise', a.id)).toEqual([]);
    expect(one(await db.query<{ at: string | null }>('select expert_reviewed_at as at from public.lg_exercises where id = $1', [a.id])).at).not.toBeNull();
    // Eskirgan muharrir saqlay olmaydi.
    await fails(() => as(w.expert, () => saveExercise(a.id, before, 'Birinchi savol (tahrir)', 0, lecture.id)), STATE, 'stale');

    // Bo'limlar tartibi.
    await as(w.admin, () => db.query("select public.lg_reorder('section', $1)", [['text', 'alphabet']]));
    expect(one(await db.query<{ s: string[] }>('select private.lg_sections() as s')).s.slice(0, 3)).toEqual(['text', 'alphabet', 'phonetics']);
    expect(await db.query("select 1 from public.audit_logs where action = 'linguistics.reordered'")).toHaveLength(2);
  });

  it("«ekspert ko'rigida»: muharrir qoralama ↔ ko'rik; nashr faqat Admin; talabaga ko'rinmaydi; ko'rikda tahrir yo'q", async () => {
    const w = await world();
    const lecture = await as(w.expert, () => saveLecture(null, null, 'Alifbo', 'Matn.'));
    await as(w.expert, () => setStatus('lecture', lecture.id, 'review'));
    expect(await as(w.student, () => db.query('select 1 from public.lg_lectures where id = $1', [lecture.id]))).toHaveLength(0);
    await fails(() => as(w.expert, () => saveLecture(lecture.id, lecture.revision + 1, 'Alifbo 2', 'Matn.')), STATE);
    await fails(() => as(w.expert, () => setStatus('lecture', lecture.id, 'published')), NOT_FOUND);
    await fails(() => as(w.outsider, () => setStatus('lecture', lecture.id, 'draft')), NOT_FOUND);
    await as(w.admin, () => setStatus('lecture', lecture.id, 'published'));
    expect(await as(w.student, () => db.query('select 1 from public.lg_lectures where id = $1', [lecture.id]))).toHaveLength(1);
    await fails(() => as(w.admin, () => setStatus('lecture', lecture.id, 'review')), STATE);

    // Yozma topshiriq va mashq ham.
    const task = one(await as(w.expert, () => db.query<{ id: string }>('select * from public.lg_save_essay_task(null, null, $1, null, $2, $3, $4, 50, 300)', ['text', 'Mening maktabim', 'Maktabingiz haqida yozing.', ''])));
    await as(w.expert, () => setStatus('essay_task', task.id, 'review'));
    await fails(() => as(w.expert, () => setStatus('essay_task', task.id, 'published')), NOT_FOUND);
    const exercise = await as(w.expert, () => saveExercise(null, null, 'Savol matni', 0));
    await as(w.expert, () => setStatus('exercise', exercise.id, 'review'));
    await as(w.admin, () => setStatus('exercise', exercise.id, 'published'));
    const overview = one(await as(w.admin, () => db.query<{ o: { sections: { section: string; lectures_draft: number }[] } }>('select public.lg_admin_overview() as o')));
    expect(overview.o).toBeTruthy();
  });

  it("tarixdan tiklash: ma'ruza, mashq (kaliti bilan), yozma topshiriq; faqat qoralama; eskirish nazorati; ekspert belgisi o'chadi", async () => {
    const w = await world();
    const v0 = await as(w.expert, () => saveLecture(null, null, 'Alifbo', 'Birinchi matn.'));
    const v1 = await as(w.expert, () => saveLecture(v0.id, v0.revision, 'Alifbo (2)', 'Ikkinchi matn.'));
    await as(w.expert, () => db.query("select public.lg_set_expert_review('lecture', $1, true)", [v0.id]));
    await fails(() => as(w.student, () => db.query("select public.lg_restore_revision('lecture', $1, $2, $3)", [v0.id, v0.revision, v1.revision])), NOT_FOUND);
    await fails(() => as(w.admin, () => db.query("select public.lg_restore_revision('lecture', $1, $2, $3)", [v0.id, v0.revision, v0.revision])), STATE, 'stale');
    await fails(() => as(w.admin, () => db.query("select public.lg_restore_revision('lecture', $1, 999, $2)", [v0.id, v1.revision])), NOT_FOUND);
    const restored = one(await as(w.admin, () => db.query<{ r: number }>("select public.lg_restore_revision('lecture', $1, $2, $3) as r", [v0.id, v0.revision, v1.revision]))).r;
    const [row] = await db.query<{ title: string; body: string; revision: number; expert_reviewed_at: string | null }>('select title, body, revision, expert_reviewed_at from public.lg_lectures where id = $1', [v0.id]);
    expect(row).toEqual({ title: 'Alifbo', body: 'Birinchi matn.', revision: restored, expert_reviewed_at: null });
    // Almashtirilgan (tiklashdan oldingi) versiya ham tarixda.
    expect((await history(w.admin, 'lecture', v0.id)).map((r) => [r.revision, r.content.title])).toEqual([[v1.revision, 'Alifbo (2)'], [v0.revision, 'Alifbo']]);
    expect(await db.query("select 1 from public.audit_logs where action = 'linguistics.revision_restored'")).toHaveLength(1);
    // Nashrdagi kontent — avval qoralamaga.
    await as(w.admin, () => setStatus('lecture', v0.id, 'published'));
    await fails(() => as(w.admin, () => db.query("select public.lg_restore_revision('lecture', $1, $2, $3)", [v0.id, v1.revision, restored + 1])), STATE);

    // Mashq: to'g'ri javob ham tiklanadi.
    const e0 = await as(w.expert, () => saveExercise(null, null, 'Qaysi biri to‘g‘ri?', 0));
    const e1 = await as(w.expert, () => saveExercise(e0.id, e0.revision, 'Qaysi biri to‘g‘ri? (tahrir)', 1));
    await as(w.admin, () => db.query("select public.lg_restore_revision('exercise', $1, $2, $3)", [e0.id, e0.revision, e1.revision]));
    expect(one(await db.query<{ answer: unknown }>('select answer from public.lg_exercise_keys where exercise_id = $1', [e0.id])).answer).toBe(0);
    expect(one(await db.query<{ prompt: string }>('select prompt from public.lg_exercises where id = $1', [e0.id])).prompt).toBe('Qaysi biri to‘g‘ri?');

    // Yozma topshiriq.
    const t0 = one(await as(w.expert, () => db.query<{ id: string; revision: number }>('select * from public.lg_save_essay_task(null, null, $1, null, $2, $3, $4, 50, 300)', ['text', 'Mening maktabim', 'Maktabingiz haqida yozing.', ''])));
    const t1 = one(await as(w.expert, () => db.query<{ id: string; revision: number }>('select * from public.lg_save_essay_task($1, $2, $3, null, $4, $5, $6, 80, 400)', [t0.id, t0.revision, 'text', 'Mening shahrim', 'Shahringiz haqida yozing.', ''])));
    await as(w.expert, () => db.query("select public.lg_restore_revision('essay_task', $1, $2, $3)", [t0.id, t0.revision, t1.revision]));
    expect(one(await db.query('select title, min_words, max_words from public.lg_essay_tasks where id = $1', [t0.id]))).toEqual({ title: 'Mening maktabim', min_words: 50, max_words: 300 });
  });

  it("test tarixi: savollar ro'yxati bilan; tiklash tartibni qaytaradi; nashr qilinmagan test o'chirilsa tarix ham o'chadi", async () => {
    const w = await world();
    const ids: string[] = [];
    for (const prompt of ['Test savoli bir', 'Test savoli ikki']) {
      const e = await as(w.expert, () => saveExercise(null, null, prompt, 0, null, 'test'));
      await as(w.admin, () => setStatus('exercise', e.id, 'published'));
      ids.push(e.id);
    }
    const saveTest = (id: string | null, revision: number | null, title: string, items: string[]) =>
      db.query<{ id: string; revision: number }>('select * from public.lg_save_test($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [id, revision, title, '', 'practice', null, items, 'alphabet', null, null]).then(one);
    const v0 = await as(w.expert, () => saveTest(null, null, 'Alifbo testi', ids));
    const same = await as(w.expert, () => saveTest(v0.id, v0.revision, 'Alifbo testi', ids));
    expect(await history(w.admin, 'test', v0.id)).toEqual([]); // o'zgarishsiz saqlash tarixga tushmaydi
    const v2 = await as(w.expert, () => saveTest(v0.id, same.revision, 'Alifbo testi', [ids[1]!, ids[0]!]));
    const h = await history(w.admin, 'test', v0.id);
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ revision: same.revision, content: { title: 'Alifbo testi', items: ids } });
    await as(w.admin, () => db.query("select public.lg_restore_revision('test', $1, $2, $3)", [v0.id, same.revision, v2.revision]));
    const items = await db.query<{ exercise_id: string }>('select exercise_id from public.lg_test_items where test_id = $1 order by position', [v0.id]);
    expect(items.map((r) => r.exercise_id)).toEqual(ids);
    await as(w.expert, () => db.query('select public.lg_delete_test($1)', [v0.id]));
    expect(await db.query("select 1 from public.lg_revisions where entity_kind = 'test' and entity_id = $1", [v0.id])).toHaveLength(0);
  });

  it("yozma topshiriqni o'chirish: faqat hech qachon nashr qilinmagan qoralama; boshqalar — yo'q", async () => {
    const w = await world();
    const create = (title: string) =>
      as(w.expert, () => db.query<{ id: string }>('select * from public.lg_save_essay_task(null, null, $1, null, $2, $3, $4, 50, 300)', ['text', title, 'Mavzu bo‘yicha yozing.', ''])).then(one);
    const draft = await create('Qoralama topshiriq');
    await fails(() => as(w.outsider, () => db.query('select public.lg_delete_essay_task($1)', [draft.id])), NOT_FOUND);
    await fails(() => as(w.student, () => db.query('select public.lg_delete_essay_task($1)', [draft.id])), NOT_FOUND);
    await as(w.expert, () => db.query('select public.lg_delete_essay_task($1)', [draft.id]));
    expect(await db.query('select 1 from public.lg_essay_tasks where id = $1', [draft.id])).toHaveLength(0);
    const published = await create('Nashr qilingan topshiriq');
    await as(w.admin, () => setStatus('essay_task', published.id, 'published'));
    await as(w.admin, () => setStatus('essay_task', published.id, 'draft'));
    await fails(() => as(w.admin, () => db.query('select public.lg_delete_essay_task($1)', [published.id])), STATE);
    expect(await db.query("select 1 from public.audit_logs where action = 'linguistics.essay_task_deleted'")).toHaveLength(1);
  });

  it("qaytarish (rollback) avvalgi sxemani tiklaydi, migratsiya qayta qo'llanadi", async () => {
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
    const objects = () =>
      db
        .query<{ name: string }>(
          `select 'fn:' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and p.proname like 'lg\\_%'
           union all select 'col:' || table_name || '.' || column_name from information_schema.columns
            where table_schema = 'public' and table_name like 'lg\\_%'
           union all select 'con:' || conname || ':' || pg_get_constraintdef(oid) from pg_constraint where conrelid::regclass::text like 'lg\\_%'
           order by 1`,
        )
        .then((rows) => rows.map((row) => row.name));
    // Keyingi migratsiya (yozuv variantlari, 20261211100000) saqlash funksiyasini o'raydi — avval u qaytariladi, oxirida qayta qo'llanadi.
    await run('../rollback/20261211100000_linguistic_scripts.down.sql');
    const after = await objects();
    await run('../rollback/20261210100000_linguistic_admin_content.down.sql');
    const before = await objects();
    expect(before).not.toContain('col:lg_sections.code');
    expect(before).toContain('con:lg_lectures_section:CHECK ((section = ANY (private.lg_sections())))');
    expect(before).toContain('fn:lg_save_lecture(p_id uuid, p_revision integer, p_section text, p_title text, p_body text, p_position integer, p_objective text, p_source_type text, p_source_ref text, p_code text)');
    await run('../migrations/20261210100000_linguistic_admin_content.sql');
    expect(await objects()).toEqual(after);
    await run('../migrations/20261211100000_linguistic_scripts.sql');
  });
});
