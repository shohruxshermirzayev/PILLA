import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L moduli, L-2 (supabase/migrations/20261205110000_linguistic_tests.sql): moslashtirish mashqi, «faqat sinov» mashqlari,
 * sinovlar (qoralama → Admin nashri, vaqt chegarasi serverda, pre/post bir marta, natija va izohlar faqat yakunlangach),
 * sinov javoblarining xatolar daftariga tushishi, Admin statistikasi.
 */
const MODULE = 'linguistic_knowledge';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const INVALID = '22023';

type Attempt = {
  status: string;
  score: number | null;
  total: number | null;
  deadline: string | null;
  items: { exercise_id: string; kind: string; answer: unknown; correct?: boolean; correct_answer?: unknown; explanation?: string }[];
};

describe('L moduli: sinovlar va moslashtirish (L-2)', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, status = 'active') => {
    const id = await createProfile(db, { status });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>) => asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2' } }, action);
  const world = async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const student = await member('student');
    const peer = await member('student');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id").then((r) => r[0]!.id);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, expert, student, peer };
  };
  type Ex = { section?: string; kind?: string; prompt?: string; options?: unknown; answer?: unknown; explanation?: string; audience?: string };
  const saveExercise = (e: Ex = {}) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        null,
        null,
        e.section ?? 'phonetics',
        e.kind ?? 'single',
        e.prompt ?? 'Qaysi tovush unli?',
        JSON.stringify(e.options ?? ['b', 'o', 'k']),
        JSON.stringify(e.answer ?? 1),
        e.explanation ?? 'Izoh: «o» — unli.',
        1,
        'expert',
        '',
        e.audience ?? 'practice',
        null,
        null,
      ])
      .then((r) => r[0]!);
  const published = async (admin: string, e: Ex = {}) => {
    const row = await as(admin, () => saveExercise(e));
    await as(admin, () => db.query("select public.lg_set_exercise_status($1, 'published')", [row.id]));
    return row.id;
  };
  const saveTest = (id: string | null, revision: number | null, items: string[], purpose = 'practice', timeLimit: number | null = null, title = 'Fonetika: diagnostika') =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_test($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [id, revision, title, 'Tavsif', purpose, timeLimit, items, null, null, null])
      .then((r) => r[0]!);
  const setTest = (id: string, status: string) => db.query('select public.lg_set_test_status($1, $2)', [id, status]);
  const start = (test: string) => db.query<{ id: string }>('select public.lg_start_test($1) as id', [test]).then((r) => r[0]!.id);
  const attempt = (id: string) => db.query<{ a: Attempt }>('select public.lg_test_attempt($1) as a', [id]).then((r) => r[0]!.a);
  const saveAnswer = (id: string, exercise: string, value: unknown) => db.query('select public.lg_save_test_answer($1, $2, $3)', [id, exercise, value === null ? null : JSON.stringify(value)]);
  const submit = (id: string, answers: Record<string, unknown> | null = null) =>
    db.query<{ score: number; total: number }>('select * from public.lg_submit_test($1, $2)', [id, answers === null ? null : JSON.stringify(answers)]).then((r) => r[0]!);
  const answer = (id: string, value: unknown) => db.query<{ correct: boolean }>('select * from public.lg_answer($1, $2)', [id, JSON.stringify(value)]).then((r) => r[0]!);

  it("moslashtirish: variantlar shakli va kalit tekshiriladi; bir javob bir necha bandga mos kelishi mumkin; javob to'liq bo'lishi shart", async () => {
    const w = await world();
    const options = { left: ['kitob', 'yugurmoq', 'daftar'], right: ['fe’l', 'ot'] };
    const bad = (e: Ex) => expectFailure(db, () => as(w.admin, () => saveExercise({ kind: 'matching', prompt: "So'zni turkumiga moslang", ...e })));
    expect((await bad({ options: ['ot', 'fe’l'], answer: [0, 1] })).hint).toBe('options');
    expect((await bad({ options: { left: ['kitob'], right: ['ot', 'fe’l'] }, answer: [1] })).hint).toBe('options');
    expect((await bad({ options: { left: ['a', 'b'], right: ['ot', 'ot'] }, answer: [0, 1] })).hint).toBe('options');
    expect((await bad({ options: { ...options, extra: [] }, answer: [1, 0, 1] })).hint).toBe('options');
    expect((await bad({ options, answer: [1, 0] })).hint).toBe('answer');
    expect((await bad({ options, answer: [1, 0, 2] })).hint).toBe('answer');
    expect((await bad({ options, answer: [1, 0, 0.5] })).hint).toBe('answer');
    const id = await published(w.admin, { kind: 'matching', prompt: "So'zni turkumiga moslang", options, answer: [1, 0, 1] });

    expect((await as(w.student, () => answer(id, [1, 0, 0]))).correct).toBe(false);
    const ok = await as(w.student, () => db.query<{ correct: boolean; correct_answer: unknown }>('select * from public.lg_answer($1, $2)', [id, '[1, 0, 1]']).then((r) => r[0]!));
    expect(ok).toMatchObject({ correct: true, correct_answer: [1, 0, 1] });
    for (const shape of [[1, 0], [1, 0, 2], 1, 'ot']) {
      expect((await expectFailure(db, () => as(w.student, () => answer(id, shape)))).hint).toBe('answer');
    }
    const [row] = await as(w.student, () => db.query<{ options: unknown }>('select options from public.lg_exercises where id = $1', [id]));
    expect(row!.options).toEqual(options);
  });

  it("«faqat sinov» mashqi talabaga ko'rinmaydi, mashq sifatida javob berilmaydi va o'zlashtirishga kirmaydi; tahrirlovchi ko'radi", async () => {
    const w = await world();
    const practice = await published(w.admin);
    const hidden = await published(w.admin, { prompt: 'Sinov savoli: qaysi tovush jarangli?', audience: 'test' });
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise({ audience: 'exam' })))).hint).toBe('audience');
    const ids = (userId: string) => as(userId, () => db.query<{ id: string }>('select id from public.lg_exercises order by created_at').then((r) => r.map((x) => x.id)));
    expect(await ids(w.student)).toEqual([practice]);
    expect(await ids(w.expert)).toEqual([practice, hidden]);
    expect((await expectFailure(db, () => as(w.student, () => answer(hidden, 1)))).code).toBe(NOT_FOUND);
    const [progress] = await as(w.student, () => db.query<{ published: number }>("select published from public.lg_progress() where section = 'phonetics'"));
    expect(progress!.published).toBe(1);
  });

  it("sinov: Expert qoralama tuzadi (faqat nashr qilingan mashqlardan), nashrni Admin qiladi; savolsiz sinov nashr qilinmaydi; qoralama talabaga ko'rinmaydi", async () => {
    const w = await world();
    const a = await published(w.admin);
    const b = await published(w.admin, { prompt: 'Sinov savoli', audience: 'test' });
    const draft = await as(w.admin, () => saveExercise({ prompt: 'Qoralama mashq' }));
    expect((await expectFailure(db, () => as(w.expert, () => saveTest(null, null, [a, draft.id])))).hint).toBe('items');
    expect((await expectFailure(db, () => as(w.expert, () => saveTest(null, null, [a, a])))).hint).toBe('items');
    expect((await expectFailure(db, () => as(w.expert, () => saveTest(null, null, [a], 'final')))).hint).toBe('purpose');
    expect((await expectFailure(db, () => as(w.expert, () => saveTest(null, null, [a], 'practice', 301)))).hint).toBe('time_limit');
    expect((await expectFailure(db, () => as(w.expert, () => saveTest(null, null, [a], 'practice', null, 'ab')))).hint).toBe('title');
    expect((await expectFailure(db, () => as(w.student, () => saveTest(null, null, [a])))).code).toBe(NOT_FOUND);

    const empty = await as(w.expert, () => saveTest(null, null, []));
    expect([(await expectFailure(db, () => as(w.admin, () => setTest(empty.id, 'published')))).hint]).toEqual(['items']);
    const test = await as(w.expert, () => saveTest(empty.id, empty.revision, [b, a]));
    expect(await db.query<{ exercise_id: string; position: number }>('select exercise_id, position from public.lg_test_items where test_id = $1 order by position', [test.id])).toEqual([
      { exercise_id: b, position: 1 },
      { exercise_id: a, position: 2 },
    ]);
    expect((await expectFailure(db, () => as(w.expert, () => saveTest(test.id, empty.revision, [a])))).hint).toBe('stale');
    expect((await expectFailure(db, () => as(w.expert, () => setTest(test.id, 'published')))).code).toBe(NOT_FOUND);
    const overview = (userId: string) => as(userId, () => db.query<{ id: string; items: number; can_start: boolean }>('select id, items, can_start from public.lg_tests_overview()'));
    expect(await overview(w.student)).toEqual([]);
    expect(await as(w.student, () => db.query('select id from public.lg_tests'))).toEqual([]);
    expect((await expectFailure(db, () => as(w.student, () => start(test.id)))).code).toBe(NOT_FOUND);

    await as(w.admin, () => setTest(test.id, 'published'));
    expect(await overview(w.student)).toEqual([{ id: test.id, items: 2, can_start: true }]);
    // Nashr qilingan sinov tahrirlanmaydi; undagi mashq nashrdan olinmaydi.
    expect((await expectFailure(db, () => as(w.expert, () => saveTest(test.id, test.revision + 1, [a])))).code).toBe(INVALID_STATE);
    const inTest = await expectFailure(db, () => as(w.admin, () => db.query("select public.lg_set_exercise_status($1, 'draft')", [a])));
    expect([inTest.code, inTest.hint]).toEqual([INVALID_STATE, 'in_test']);
    expect(await db.query<{ n: number }>("select count(*)::int as n from public.audit_logs where action like 'linguistics.test_%'").then((r) => r[0]!.n)).toBeGreaterThanOrEqual(3);
  });

  it("urinish: savollar to'g'ri javobsiz; javob avtomatik saqlanadi; ochiq sinovdagi mashq tekshirilmaydi; yakunlangach ball, to'g'ri javob, izoh; xatolar daftari", async () => {
    const w = await world();
    const single = await published(w.admin, { explanation: 'Izoh: «o» unli.' });
    const text = await published(w.admin, { kind: 'text', prompt: '«Kitob» qaysi turkum?', options: [], answer: ['ot'] });
    const match = await published(w.admin, { kind: 'matching', prompt: 'Moslang', options: { left: ['kitob', 'yugurmoq'], right: ['fe’l', 'ot'] }, answer: [1, 0] });
    const hidden = await published(w.admin, { prompt: 'Faqat sinov', audience: 'test' });
    const test = await as(w.admin, () => saveTest(null, null, [single, text, match, hidden]));
    await as(w.admin, () => setTest(test.id, 'published'));

    const id = await as(w.student, () => start(test.id));
    expect(await as(w.student, () => start(test.id))).toBe(id);
    const open = await as(w.student, () => attempt(id));
    expect(open.status).toBe('in_progress');
    expect(open.deadline).toBeNull();
    expect(open.items.map((item) => item.exercise_id)).toEqual([single, text, match, hidden]);
    for (const item of open.items) expect(Object.keys(item)).not.toEqual(expect.arrayContaining(['correct_answer']));
    expect(JSON.stringify(open)).not.toContain('Izoh: «o» unli.');

    await as(w.student, () => saveAnswer(id, single, 0));
    await as(w.student, () => saveAnswer(id, single, 2));
    expect((await expectFailure(db, () => as(w.student, () => saveAnswer(id, match, [1])))).hint).toBe('answer');
    expect((await expectFailure(db, () => as(w.student, () => saveAnswer(id, hidden, 9)))).hint).toBe('answer');
    const other = await published(w.admin, { prompt: 'Sinovda yoʻq' });
    expect((await expectFailure(db, () => as(w.student, () => saveAnswer(id, other, 1)))).code).toBe(NOT_FOUND);
    expect((await as(w.student, () => attempt(id))).items[0]!.answer).toBe(2);
    // Sinov ochiq turganda undagi mashqni bo'lim sahifasida tekshirib bo'lmaydi; sinovda yo'q mashq — mumkin.
    const blocked = await expectFailure(db, () => as(w.student, () => answer(single, 1)));
    expect([blocked.code, blocked.hint]).toEqual([INVALID_STATE, 'in_test']);
    expect((await as(w.student, () => answer(other, 1))).correct).toBe(true);
    // Boshqa talaba bu urinishni ko'rmaydi va javob yoza olmaydi.
    expect((await expectFailure(db, () => as(w.peer, () => attempt(id)))).code).toBe(NOT_FOUND);
    expect((await expectFailure(db, () => as(w.peer, () => saveAnswer(id, single, 1)))).code).toBe(NOT_FOUND);
    expect(await as(w.peer, () => db.query('select id from public.lg_test_attempts'))).toEqual([]);
    expect(await as(w.peer, () => db.query('select attempt_id from public.lg_test_answers'))).toEqual([]);

    // Yakunlash: oxirgi javoblar birga yuboriladi (null — javobni olib tashlash).
    const result = await as(w.student, () => submit(id, { [text]: '  OT ', [match]: [1, 0], [hidden]: 1, [single]: null }));
    expect(result).toEqual({ score: 3, total: 4 });
    expect(await as(w.student, () => submit(id, { [single]: 1 }))).toEqual({ score: 3, total: 4 });
    const done = await as(w.student, () => attempt(id));
    expect(done.status).toBe('submitted');
    expect(done.items.map((item) => [item.correct, item.answer])).toEqual([
      [false, null],
      [true, '  OT '],
      [true, [1, 0]],
      [true, 1],
    ]);
    expect(done.items[0]).toMatchObject({ correct_answer: 1, explanation: 'Izoh: «o» unli.' });
    const after = await expectFailure(db, () => as(w.student, () => saveAnswer(id, single, 1)));
    expect([after.code, after.hint]).toEqual([INVALID_STATE, 'submitted']);
    // Mashq doirasidagi javoblar xatolar daftariga tushadi (javobsiz savol — yo'q); «faqat sinov» savoli — yo'q.
    const recorded = await as(w.student, () => db.query<{ exercise_id: string; correct: boolean }>('select exercise_id, correct from public.lg_attempts order by seq'));
    expect(recorded).toEqual([
      { exercise_id: other, correct: true },
      { exercise_id: text, correct: true },
      { exercise_id: match, correct: true },
    ]);
    // Endi mashqni bo'lim sahifasida tekshirish mumkin.
    expect((await as(w.student, () => answer(single, 0))).correct).toBe(false);
    expect(await as(w.student, () => db.query<{ exercise_id: string }>('select exercise_id from public.lg_mistakes()'))).toEqual([{ exercise_id: single }]);
  });

  it("vaqt chegarasi serverda: muddat o'tgach javob saqlanmaydi, urinish o'zi yakunlanadi (saqlangan javoblar hisoblanadi)", async () => {
    const w = await world();
    const a = await published(w.admin);
    const b = await published(w.admin, { prompt: 'Ikkinchi savol' });
    const test = await as(w.admin, () => saveTest(null, null, [a, b], 'diagnostic', 20));
    await as(w.admin, () => setTest(test.id, 'published'));
    const id = await as(w.student, () => start(test.id));
    const [timing] = await db.query<{ minutes: number }>('select extract(epoch from deadline - started_at) / 60 as minutes from public.lg_test_attempts where id = $1', [id]);
    expect(Number(timing!.minutes)).toBe(20);
    await as(w.student, () => saveAnswer(id, a, 1));
    // 15 soniyalik tarmoq kechikishi ichida hali qabul qilinadi.
    await db.query("update public.lg_test_attempts set deadline = now() - interval '10 seconds' where id = $1", [id]);
    await as(w.student, () => saveAnswer(id, b, 0));
    await db.query("update public.lg_test_attempts set deadline = now() - interval '1 minute' where id = $1", [id]);
    const late = await expectFailure(db, () => as(w.student, () => saveAnswer(id, b, 1)));
    expect([late.code, late.hint]).toEqual([INVALID_STATE, 'expired']);
    // Kechikkan yakunlash so'rovidagi javoblar e'tiborga olinmaydi.
    expect(await as(w.student, () => submit(id, { [b]: 1 }))).toEqual({ score: 1, total: 2 });

    // Ikkinchi urinish: sahifa ochilganda (yoki ro'yxatda) muddati o'tgan urinish o'zi yakunlanadi.
    const second = await as(w.student, () => start(test.id));
    expect(second).not.toBe(id);
    await db.query("update public.lg_test_attempts set deadline = now() - interval '1 minute' where id = $1", [second]);
    expect((await as(w.student, () => attempt(second))).status).toBe('submitted');
    const [row] = await as(w.student, () => db.query<{ submitted: number; active_attempt: string | null; last_score: number }>('select submitted, active_attempt, last_score from public.lg_tests_overview()'));
    expect(row).toEqual({ submitted: 2, active_attempt: null, last_score: 0 });
  });

  it("pre/post sinov bir marta topshiriladi; mashq sinovini qayta topshirish mumkin; soatiga 10 tadan ortiq urinish rad etiladi", async () => {
    const w = await world();
    // L-3: kirish/chiqish sinovi savoli — faqat «sinov» doirasidagi mashq va qayta topshiriladigan sinovda bo'lmaydi.
    const a = await published(w.admin, { audience: 'test' });
    const b = await published(w.admin);
    const pre = await as(w.admin, () => saveTest(null, null, [a], 'pre'));
    const practice = await as(w.admin, () => saveTest(null, null, [b], 'practice', null, 'Mashq sinovi'));
    await as(w.admin, () => setTest(pre.id, 'published'));
    await as(w.admin, () => setTest(practice.id, 'published'));
    await as(w.student, async () => submit(await start(pre.id), { [a]: 1 }));
    const once = await expectFailure(db, () => as(w.student, () => start(pre.id)));
    expect([once.code, once.hint]).toEqual([INVALID_STATE, 'once']);
    const [row] = await as(w.student, () => db.query<{ can_start: boolean }>('select can_start from public.lg_tests_overview() where id = $1', [pre.id]));
    expect(row!.can_start).toBe(false);
    for (let index = 0; index < 10; index += 1) await as(w.student, async () => submit(await start(practice.id)));
    const limited = await expectFailure(db, () => as(w.student, () => start(practice.id)));
    expect([limited.code, limited.hint]).toEqual([INVALID_STATE, 'rate']);
  });

  it("holatlar: urinishi bor sinov qoralamaga qaytmaydi (arxiv va qayta nashr — mumkin); nashr qilingan sinov o'chirilmaydi; statistika faqat Admin'ga", async () => {
    const w = await world();
    const a = await published(w.admin);
    const b = await published(w.admin, { prompt: 'Ikkinchi savol' });
    const test = await as(w.admin, () => saveTest(null, null, [a, b]));
    await as(w.admin, () => setTest(test.id, 'published'));
    await as(w.student, async () => submit(await start(test.id), { [a]: 1, [b]: 0 }));
    await as(w.peer, async () => submit(await start(test.id), { [a]: 1, [b]: 1 }));

    const back = await expectFailure(db, () => as(w.admin, () => setTest(test.id, 'draft')));
    expect([back.code, back.hint]).toEqual([INVALID_STATE, 'attempts']);
    await as(w.admin, () => setTest(test.id, 'archived'));
    // Arxivdagi sinov ro'yxatda yo'q, lekin talaba o'z natijasini ko'radi.
    expect(await as(w.student, () => db.query('select id from public.lg_tests_overview()'))).toEqual([]);
    expect(await as(w.student, () => db.query<{ id: string }>('select id from public.lg_tests'))).toEqual([{ id: test.id }]);
    expect((await expectFailure(db, () => as(w.student, () => start(test.id)))).code).toBe(NOT_FOUND);
    await as(w.admin, () => setTest(test.id, 'published'));
    expect((await expectFailure(db, () => as(w.admin, () => db.query('select public.lg_delete_test($1)', [test.id])))).code).toBe(INVALID_STATE);
    const fresh = await as(w.expert, () => saveTest(null, null, [a], 'practice', null, 'Oʻchiriladigan'));
    await as(w.expert, () => db.query('select public.lg_delete_test($1)', [fresh.id]));

    expect((await expectFailure(db, () => as(w.expert, () => db.query('select public.lg_test_stats($1)', [test.id])))).code).toBe(NOT_FOUND);
    const [stats] = await as(w.admin, () => db.query<{ s: Record<string, unknown> }>('select public.lg_test_stats($1) as s', [test.id]));
    expect(stats!.s).toMatchObject({ submitted: 2, in_progress: 0, students: 2, average_percent: 75 });
    expect((stats!.s.items as { correct: number; answered: number }[]).map((item) => [item.answered, item.correct])).toEqual([
      [2, 2],
      [2, 1],
    ]);
  });

  it("API rollari sinov jadvallariga to'g'ridan-to'g'ri yoza olmaydi; faol bo'lmagan hisob sinov boshlay olmaydi; noto'g'ri javob kaliti rad etiladi", async () => {
    const w = await world();
    const a = await published(w.admin);
    const test = await as(w.admin, () => saveTest(null, null, [a]));
    await as(w.admin, () => setTest(test.id, 'published'));
    const id = await as(w.student, () => start(test.id));
    for (const sql of [
      "update public.lg_tests set status = 'draft'",
      `insert into public.lg_test_items (test_id, exercise_id, position) values ('${test.id}', '${a}', 2)`,
      `update public.lg_test_attempts set score = 99 where id = '${id}'`,
      `insert into public.lg_test_answers (attempt_id, exercise_id, answer, correct) values ('${id}', '${a}', '1', true)`,
    ]) {
      expect((await expectFailure(db, () => as(w.student, () => db.query(sql)))).code).toBe('42501');
    }
    const blocked = await member('student', 'blocked');
    expect((await expectFailure(db, () => as(blocked, () => start(test.id)))).code).toBe(NOT_FOUND);
    expect(await as(blocked, () => db.query('select id from public.lg_tests_overview()'))).toEqual([]);
    expect((await expectFailure(db, () => as(w.student, () => submit(id, { 'not-a-uuid': 1 })))).code).toBe(INVALID);
    expect((await expectFailure(db, () => as(w.student, () => submit(id, { [a]: 'matn' })))).hint).toBe('answer');
  });
});
