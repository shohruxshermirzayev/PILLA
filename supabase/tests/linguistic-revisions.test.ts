import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L-1 kontent tarixi (supabase/migrations/20261208130000_linguistic_revisions.sql): qoralama tahrirlanganda almashtirilgan
 * versiyaning to'liq mazmuni (mashqda — to'g'ri javob ham) saqlanadi; holat o'zgarishi tarixga tushmaydi; tarixni faqat
 * Admin va biriktirilgan Expert o'qiydi; jadval API rollariga yopiq; nashr qilinmagan qoralama o'chirilsa tarix ham o'chadi.
 */
const NOT_FOUND = 'PL001';
const INVALID = '22023';
const MODULE = 'linguistic_knowledge';

type Revision = {
  revision: number;
  content: Record<string, unknown>;
  changed: string[];
  status: string;
  edited_by_name: string | null;
  expert_reviewed_at: string | null;
  expert_name: string | null;
  replaced_by_name: string | null;
};

describe('L-1 kontent tarixi', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, name?: [string, string]) => {
    const id = await createProfile(db, { status: 'active' });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    if (name) await db.query('update public.profiles set last_name = $2, first_name = $3 where id = $1', [id, name[0], name[1]]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>) => asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2' } }, action);
  const fails = async (action: () => Promise<unknown>, code: string, hint?: string) => {
    const failure = await expectFailure(db, action);
    expect(failure.code).toBe(code);
    if (hint) expect(failure.hint).toBe(hint);
  };
  const world = async () => {
    const admin = await member('admin', ['Rahimov', 'Anvar']);
    const expert = await member('expert', ['Karimova', 'Nodira']);
    const outsider = await member('expert');
    const student = await member('student');
    const [inst] = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id");
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst!.id, MODULE]));
    return { admin, expert, outsider, student };
  };
  const saveLecture = (id: string | null, revision: number | null, title: string, body: string) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [
        id, revision, 'alphabet', title, body, 0, 'Talaba alifbodagi harflarni ajrata oladi.', 'ai', '', null,
      ])
      .then((r) => r[0]!);
  const saveExercise = (id: string | null, revision: number | null, prompt: string, answer: number) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        id, revision, 'alphabet', 'single', prompt, JSON.stringify(['sh', 'st']), JSON.stringify(answer), 'Izoh.', 1, 'ai', '', 'practice', null, null,
      ])
      .then((r) => r[0]!);
  const history = (user: string, kind: string, id: string) =>
    as(user, () => db.query<Revision>('select * from public.lg_revision_history($1, $2)', [kind, id]));

  it("tahrirda oldingi versiya to'liq saqlanadi (kim, qachon, ekspert belgisi); holat o'zgarishi tarixga tushmaydi", async () => {
    const w = await world();
    const v0 = await as(w.expert, () => saveLecture(null, null, 'Alifbo', "## Alifbo\nBirinchi matn."));
    expect(await history(w.expert, 'lecture', v0.id)).toEqual([]);

    await as(w.expert, () => db.query('select public.lg_set_expert_review($1, $2, true)', ['lecture', v0.id]));
    const v1 = await as(w.admin, () => saveLecture(v0.id, v0.revision, 'Alifbo (tahrir)', "## Alifbo\nIkkinchi matn."));
    const [first] = await history(w.admin, 'lecture', v0.id);
    expect(first).toMatchObject({
      revision: v0.revision,
      status: 'draft',
      edited_by_name: 'Karimova Nodira',
      expert_name: 'Karimova Nodira',
      replaced_by_name: 'Rahimov Anvar',
    });
    expect(first!.expert_reviewed_at).not.toBeNull();
    expect(first!.content).toMatchObject({ title: 'Alifbo', body: "## Alifbo\nBirinchi matn.", section: 'alphabet', source_type: 'ai' });
    // Xizmat ustunlari mazmunga kirmaydi.
    for (const key of ['id', 'status', 'revision', 'updated_by', 'updated_at', 'expert_reviewed_by']) expect(first!.content).not.toHaveProperty(key);

    // Nashr va qoralamaga qaytarish reviziyani oshiradi, lekin matn o'zgarmagan — tarixga yozilmaydi.
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'published')", [v0.id]));
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'draft')", [v0.id]));
    expect(await history(w.expert, 'lecture', v0.id)).toHaveLength(1);

    const current = (await db.query<{ revision: number }>('select revision from public.lg_lectures where id = $1', [v0.id]))[0]!.revision;
    expect(current).toBeGreaterThan(v1.revision);
    await as(w.expert, () => saveLecture(v0.id, current, 'Alifbo (uchinchi)', "## Alifbo\nUchinchi matn."));
    const all = await history(w.expert, 'lecture', v0.id);
    expect(all.map((row) => row.content.title)).toEqual(['Alifbo (tahrir)', 'Alifbo']);
    // Ikkinchi versiya nashr qilingan edi, so'ng qoralamaga qaytgan: tahrir paytidagi holat — draft.
    expect(all[0]).toMatchObject({ revision: current, status: 'draft', edited_by_name: 'Rahimov Anvar', expert_name: null });
    // O'zgargan maydonlar: har versiya o'zidan keyingisi bilan (eng yangisi — joriy kontent bilan) solishtiriladi.
    expect(all.map((row) => row.changed)).toEqual([
      ['body', 'title'],
      ['body', 'title'],
    ]);
  });

  it("mashq: eski to'g'ri javob ham saqlanadi", async () => {
    const w = await world();
    const v0 = await as(w.expert, () => saveExercise(null, null, 'Qaysi harf birikmasi bitta tovushni bildiradi?', 0));
    await as(w.expert, () => saveExercise(v0.id, v0.revision, 'Qaysi birikma bitta tovush?', 1));
    const [old] = await history(w.expert, 'exercise', v0.id);
    expect(old!.content).toMatchObject({ prompt: 'Qaysi harf birikmasi bitta tovushni bildiradi?', options: ['sh', 'st'], answer: 0, audience: 'practice' });
    const [key] = await db.query<{ answer: number }>('select answer from public.lg_exercise_keys where exercise_id = $1', [v0.id]);
    expect(key!.answer).toBe(1);
    expect(old!.changed).toEqual(['answer', 'prompt']);
  });

  it("yozma topshiriq ham; tarixni begona Expert, talaba o'qimaydi; jadval API rollariga yopiq; noto'g'ri tur — xato", async () => {
    const w = await world();
    const [task] = await as(w.expert, () =>
      db.query<{ id: string; revision: number }>("select * from public.lg_save_essay_task(null, null, 'text', null, 'Ona tilim', 'Ona tili haqida qisqa insho yozing.', '', 5, 50)"),
    );
    await as(w.expert, () =>
      db.query("select * from public.lg_save_essay_task($1, $2, 'text', null, 'Ona tilim', 'Ona tili haqida 50 soʻzli insho yozing.', '', 5, 50)", [task!.id, task!.revision]),
    );
    const [old] = await history(w.admin, 'essay_task', task!.id);
    expect(old!.content).toMatchObject({ title: 'Ona tilim', prompt: 'Ona tili haqida qisqa insho yozing.' });

    await fails(() => history(w.outsider, 'essay_task', task!.id), NOT_FOUND);
    await fails(() => history(w.student, 'essay_task', task!.id), NOT_FOUND);
    await fails(() => history(w.admin, 'lesson', task!.id), INVALID, 'kind');
    await fails(() => as(w.admin, () => db.query('select * from public.lg_revisions')), '42501');
    await fails(() => as(w.expert, () => db.query("insert into public.lg_revisions (entity_kind, entity_id, revision, content, status, edited_at) values ('lecture', gen_random_uuid(), 99, '{}', 'draft', now())")), '42501');
  });

  it("nashr qilinmagan qoralama o'chirilsa — tarixi ham o'chadi", async () => {
    const w = await world();
    const v0 = await as(w.expert, () => saveLecture(null, null, 'Vaqtinchalik', 'Matn bir.'));
    await as(w.expert, () => saveLecture(v0.id, v0.revision, 'Vaqtinchalik 2', 'Matn ikki.'));
    expect(await db.query('select 1 from public.lg_revisions where entity_id = $1', [v0.id])).toHaveLength(1);
    await as(w.expert, () => db.query('select public.lg_delete_lecture($1)', [v0.id]));
    expect(await db.query('select 1 from public.lg_revisions where entity_id = $1', [v0.id])).toEqual([]);
  });
});
