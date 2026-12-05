import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L moduli, L-3 (supabase/migrations/20261205120000_linguistic_topics.sql): 11 bo'lim, mavzu (maqsad, manba, kod),
 * mashq → mavzu, yangi turlar (tartiblash, bo'sh joy, so'zni belgilash), o'qish progressi, sinov doirasi,
 * kalitni yashirish qoidasi va Admin monitoringi.
 */
const MODULE = 'linguistic_knowledge';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const INVALID = '22023';

type Item = { exercise_id: string; correct?: boolean; correct_answer?: unknown; explanation?: string; hidden?: boolean };

describe('L moduli: mavzular, yangi mashq turlari va monitoring (L-3)', () => {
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
  type Lec = { id?: string | null; revision?: number | null; section?: string; title?: string; objective?: string; source_type?: string; source_ref?: string; code?: string | null; position?: number };
  const saveLecture = (l: Lec = {}) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [
        l.id ?? null,
        l.revision ?? null,
        l.section ?? 'alphabet',
        l.title ?? "O'zbek lotin alifbosi",
        "## Alifbo\nO'zbek alifbosi lotin yozuviga asoslangan.",
        l.position ?? 0,
        l.objective ?? 'Talaba alifbodagi harflar va harf birikmalarini ajrata oladi.',
        l.source_type ?? 'ai',
        l.source_ref ?? '',
        l.code ?? null,
      ])
      .then((r) => r[0]!);
  type Ex = { id?: string | null; revision?: number | null; section?: string; kind?: string; prompt?: string; options?: unknown; answer?: unknown; audience?: string; lecture?: string | null; code?: string | null };
  const saveExercise = (e: Ex = {}) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        e.id ?? null,
        e.revision ?? null,
        e.section ?? 'alphabet',
        e.kind ?? 'single',
        e.prompt ?? 'Qaysi harf birikmasi bitta tovushni bildiradi?',
        JSON.stringify(e.options ?? ['sh', 'st', 'sk']),
        JSON.stringify(e.answer ?? 0),
        'Izoh.',
        1,
        'ai',
        '',
        e.audience ?? 'practice',
        e.lecture ?? null,
        e.code ?? null,
      ])
      .then((r) => r[0]!);
  const publish = (kind: 'lecture' | 'exercise' | 'test', id: string) => db.query(`select public.lg_set_${kind}_status($1, 'published')`, [id]);
  const publishedExercise = async (admin: string, e: Ex = {}) => {
    const row = await as(admin, () => saveExercise(e));
    await as(admin, () => publish('exercise', row.id));
    return row.id;
  };
  const saveTest = (items: string[], purpose = 'practice', scope: { section?: string | null; lecture?: string | null; code?: string | null } = {}, title = 'Alifbo: mavzu testi') =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_test($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [
        null,
        null,
        title,
        '',
        purpose,
        null,
        items,
        scope.section ?? null,
        scope.lecture ?? null,
        scope.code ?? null,
      ])
      .then((r) => r[0]!);
  const answer = (id: string, value: unknown) =>
    db.query<{ correct: boolean; correct_answer: unknown }>('select * from public.lg_answer($1, $2)', [id, JSON.stringify(value)]).then((r) => r[0]!);
  const start = (test: string) => db.query<{ id: string }>('select public.lg_start_test($1) as id', [test]).then((r) => r[0]!.id);
  const submit = (id: string, answers: Record<string, unknown>) => db.query('select * from public.lg_submit_test($1, $2)', [id, JSON.stringify(answers)]);
  const attemptItems = (id: string) => db.query<{ a: { items: Item[] } }>('select public.lg_test_attempt($1) as a', [id]).then((r) => r[0]!.a.items);

  it("11 bo'lim o'quv tartibida; mavzu: maqsad, manba belgisi va kod tekshiriladi; bog'langan mashqi bor mavzu bo'limini o'zgartirmaydi", async () => {
    const w = await world();
    const [sections] = await db.query<{ s: string[] }>('select private.lg_sections() as s');
    expect(sections!.s).toEqual(['alphabet', 'phonetics', 'orthography', 'lexicology', 'morphemics', 'word_formation', 'morphology', 'syntax', 'punctuation', 'text', 'methodology']);
    for (const section of ['alphabet', 'text', 'methodology']) {
      expect((await as(w.expert, () => saveLecture({ section, code: null }))).id).toBeTruthy();
    }
    const bad = (l: Lec) => expectFailure(db, () => as(w.expert, () => saveLecture(l)));
    expect((await bad({ objective: 'x'.repeat(1001) })).hint).toBe('objective');
    expect((await bad({ source_type: 'official' })).hint).toBe('source_type');
    expect((await bad({ source_type: 'official_open', source_ref: '' })).hint).toBe('source_ref');
    expect((await bad({ code: 'l-01 03' })).hint).toBe('code');
    const lecture = await as(w.expert, () => saveLecture({ code: 'L-01-01', source_type: 'official_open', source_ref: 'Imlo qoidalari, 1995' }));
    expect((await bad({ code: 'L-01-01' })).hint).toBe('code');
    const [row] = await as(w.expert, () =>
      db.query<{ objective: string; source_type: string; source_ref: string; code: string }>('select objective, source_type, source_ref, code from public.lg_lectures where id = $1', [lecture.id]),
    );
    expect(row).toEqual({ objective: 'Talaba alifbodagi harflar va harf birikmalarini ajrata oladi.', source_type: 'official_open', source_ref: 'Imlo qoidalari, 1995', code: 'L-01-01' });
    // Mashq faqat o'z bo'limidagi mavzuga bog'lanadi; bog'langan mashqi bor mavzu boshqa bo'limga ko'chmaydi.
    expect((await expectFailure(db, () => as(w.expert, () => saveExercise({ section: 'phonetics', lecture: lecture.id })))).hint).toBe('lecture');
    await as(w.expert, () => saveExercise({ lecture: lecture.id, code: 'L-01-01-Q01' }));
    expect((await expectFailure(db, () => as(w.expert, () => saveExercise({ code: 'L-01-01-Q01' })))).hint).toBe('code');
    const moved = await expectFailure(db, () => as(w.expert, () => saveLecture({ id: lecture.id, revision: lecture.revision, section: 'phonetics', code: 'L-01-01', source_type: 'official_open', source_ref: 'Imlo qoidalari, 1995' })));
    expect([moved.code, moved.hint]).toEqual([INVALID, 'section']);
  });

  it("tartiblash: barcha bo'laklar takrorsiz; bir xil harflar o'rni almashsa ham to'g'ri; noto'g'ri tartib — xato", async () => {
    const w = await world();
    const bad = (e: Ex) => expectFailure(db, () => as(w.admin, () => saveExercise({ kind: 'ordering', prompt: "Harflardan so'z tuzing", ...e })));
    expect((await bad({ options: ['a'], answer: [0] })).hint).toBe('options');
    expect((await bad({ options: Array.from({ length: 13 }, (_, i) => `b${i}`), answer: Array.from({ length: 13 }, (_, i) => i) })).hint).toBe('options');
    expect((await bad({ options: ['b', 'a'], answer: [0, 0] })).hint).toBe('answer');
    expect((await bad({ options: ['b', 'a'], answer: [1] })).hint).toBe('answer');
    // «maktab»: variantlar aralash tartibda saqlanadi, kalit — to'g'ri tartibdagi indekslar.
    const options = ['t', 'a', 'b', 'm', 'a', 'k'];
    const id = await publishedExercise(w.admin, { kind: 'ordering', prompt: "Harflardan so'z tuzing", options, answer: [3, 1, 5, 0, 4, 2] });
    expect((await as(w.student, () => answer(id, [3, 1, 5, 0, 4, 2]))).correct).toBe(true);
    expect((await as(w.student, () => answer(id, [3, 4, 5, 0, 1, 2]))).correct).toBe(true);
    expect((await as(w.student, () => answer(id, [3, 1, 0, 5, 4, 2]))).correct).toBe(false);
    for (const shape of [[3, 1, 5, 0, 4], [3, 3, 5, 0, 4, 2], [3, 1, 5, 0, 4, 6], 'maktab']) {
      expect((await expectFailure(db, () => as(w.student, () => answer(id, shape)))).hint).toBe('answer');
    }
  });

  it("bo'sh joy: savoldagi ___ soni bo'sh joylar soniga teng; har bo'sh joyga bir nechta javob; katta-kichik harf va bo'shliq hisobga olinmaydi", async () => {
    const w = await world();
    const prompt = "Kitob___ o'qidim, daftar___ yozdim.";
    const bad = (e: Ex) => expectFailure(db, () => as(w.admin, () => saveExercise({ kind: 'fill', section: 'morphology', prompt, ...e })));
    expect((await bad({ options: { blanks: 3 }, answer: [['ni'], ['ga'], ['x']] })).hint).toBe('prompt');
    expect((await bad({ prompt: "Bo'sh joy yo'q.", options: { blanks: 1 }, answer: [['ni']] })).hint).toBe('prompt');
    expect((await bad({ options: { blanks: 2, extra: 1 }, answer: [['ni'], ['ga']] })).hint).toBe('options');
    expect((await bad({ options: { blanks: 2 }, answer: [['ni']] })).hint).toBe('answer');
    expect((await bad({ options: { blanks: 2 }, answer: [['ni'], []] })).hint).toBe('answer');
    expect((await bad({ options: { blanks: 2 }, answer: ['ni', 'ga'] })).hint).toBe('answer');
    const id = await publishedExercise(w.admin, { kind: 'fill', section: 'morphology', prompt, options: { blanks: 2 }, answer: [['ni'], ['ga', 'ni']] });
    expect((await as(w.student, () => answer(id, [' NI ', 'ga']))).correct).toBe(true);
    expect((await as(w.student, () => answer(id, ['ni', 'ni']))).correct).toBe(true);
    expect((await as(w.student, () => answer(id, ['ni', 'da']))).correct).toBe(false);
    expect((await as(w.student, () => answer(id, ['ni', '']))).correct).toBe(false);
    for (const shape of [['ni'], ['', ''], 'ni', [1, 2]]) {
      expect((await expectFailure(db, () => as(w.student, () => answer(id, shape)))).hint).toBe('answer');
    }
  });

  it("so'zni belgilash: kerakli so'zlar to'liq va ortiqchasiz belgilanishi kerak", async () => {
    const w = await world();
    const tokens = ['Bugun', 'maktabga', 'erta', 'bordim.'];
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise({ kind: 'words', options: ['bitta'], answer: [0] })))).hint).toBe('options');
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise({ kind: 'words', options: tokens, answer: [] })))).hint).toBe('answer');
    const id = await publishedExercise(w.admin, { kind: 'words', section: 'syntax', prompt: "Gapdagi hollarni belgilang", options: tokens, answer: [0, 2] });
    expect((await as(w.student, () => answer(id, [0, 2]))).correct).toBe(true);
    expect((await as(w.student, () => answer(id, [0]))).correct).toBe(false);
    expect((await as(w.student, () => answer(id, [0, 1, 2]))).correct).toBe(false);
    expect((await expectFailure(db, () => as(w.student, () => answer(id, [2, 0])))).hint).toBe('answer');
  });

  it("mavzu progressi: talaba nashr qilingan mavzuni «o'rganildi» deb belgilaydi; mavzu mashqlari va o'zlashtirish; boshqalar ko'rmaydi", async () => {
    const w = await world();
    const first = await as(w.admin, () => saveLecture({ position: 1, title: 'Alifbo tarkibi' }));
    const second = await as(w.admin, () => saveLecture({ position: 2, title: 'Harf birikmalari' }));
    const methodology = await as(w.admin, () => saveLecture({ section: 'methodology', title: 'Savod o‘rgatish davrlari' }));
    const draft = await as(w.admin, () => saveLecture({ title: 'Qoralama mavzu' }));
    for (const id of [methodology.id, second.id, first.id]) await as(w.admin, () => publish('lecture', id));
    const linked = await publishedExercise(w.admin, { lecture: first.id });
    await publishedExercise(w.admin, { lecture: first.id, prompt: "Sinov uchun: qaysi harf birikmasi bitta tovush?", audience: 'test' });
    await publishedExercise(w.admin, { lecture: first.id, prompt: 'Ikkinchi mashq: «ng» nechta tovush?', options: ['bitta', 'ikkita'], answer: 0 });
    await as(w.admin, async () => publish('test', (await saveTest([linked], 'practice', { lecture: first.id })).id));

    type Topic = { lecture_id: string; section: string; sort_order: number; done: boolean; exercises: number; attempted: number; mastered: number; tests: number };
    const topics = (userId: string) => as(userId, () => db.query<Topic>('select lecture_id, section, sort_order, done, exercises, attempted, mastered, tests from public.lg_topics()'));
    expect((await topics(w.student)).map((t) => t.lecture_id)).toEqual([first.id, second.id, methodology.id]);
    expect((await topics(w.student))[0]).toMatchObject({ done: false, exercises: 2, attempted: 0, mastered: 0, tests: 1 });

    await as(w.student, () => db.query('select public.lg_mark_lecture($1, true)', [first.id]));
    await as(w.student, () => db.query('select public.lg_mark_lecture($1, true)', [first.id]));
    await as(w.student, () => answer(linked, 0));
    expect((await topics(w.student))[0]).toMatchObject({ done: true, attempted: 1, mastered: 1 });
    expect((await topics(w.peer))[0]).toMatchObject({ done: false, attempted: 0 });
    expect(await as(w.peer, () => db.query('select lecture_id from public.lg_lecture_progress'))).toEqual([]);
    expect((await as(w.student, () => db.query<{ lecture_id: string }>('select lecture_id from public.lg_lecture_progress'))).map((r) => r.lecture_id)).toEqual([first.id]);

    expect((await expectFailure(db, () => as(w.student, () => db.query('select public.lg_mark_lecture($1, true)', [draft.id])))).code).toBe(NOT_FOUND);
    await as(w.student, () => db.query('select public.lg_mark_lecture($1, false)', [first.id]));
    expect((await topics(w.student))[0]!.done).toBe(false);
    const blocked = await member('student', 'blocked');
    expect((await expectFailure(db, () => as(blocked, () => db.query('select public.lg_mark_lecture($1, true)', [first.id])))).code).toBe(NOT_FOUND);
    expect(await topics(blocked)).toEqual([]);
    expect((await expectFailure(db, () => as(w.student, () => db.query('insert into public.lg_lecture_progress (student_id, lecture_id) values ($1, $2)', [w.student, second.id])))).code).toBe('42501');
  });

  it("sinov doirasi: mavzu testi bo'limni mavzudan oladi; bo'lim testi; noto'g'ri bo'lim yoki mavzu rad etiladi; ro'yxatda doira ko'rinadi", async () => {
    const w = await world();
    const lecture = await as(w.admin, () => saveLecture({ section: 'punctuation', title: 'Vergul' }));
    await as(w.admin, () => publish('lecture', lecture.id));
    const item = await publishedExercise(w.admin, { section: 'punctuation' });
    const topicTest = await as(w.expert, () => saveTest([item], 'practice', { lecture: lecture.id, code: 'L-08-01-T' }));
    const sectionTest = await as(w.expert, () => saveTest([item], 'diagnostic', { section: 'punctuation' }, "Punktuatsiya: bo'lim yakuniy testi"));
    const general = await as(w.expert, () => saveTest([item], 'practice', {}, 'Umumiy nazorat'));
    expect((await expectFailure(db, () => as(w.expert, () => saveTest([item], 'practice', { section: 'syntax', lecture: lecture.id })))).hint).toBe('section');
    expect((await expectFailure(db, () => as(w.expert, () => saveTest([item], 'practice', { section: 'grammar' })))).hint).toBe('section');
    expect((await expectFailure(db, () => as(w.expert, () => saveTest([item], 'practice', { lecture: w.student })))).hint).toBe('lecture');
    expect((await expectFailure(db, () => as(w.expert, () => saveTest([item], 'practice', { code: 'L-08-01-T' })))).hint).toBe('code');
    for (const id of [topicTest.id, sectionTest.id, general.id]) await as(w.admin, () => publish('test', id));
    const rows = await as(w.student, () =>
      db.query<{ id: string; section: string | null; lecture_id: string | null; lecture_title: string | null }>('select id, section, lecture_id, lecture_title from public.lg_tests_overview()'),
    );
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId[topicTest.id]).toMatchObject({ section: 'punctuation', lecture_id: lecture.id, lecture_title: 'Vergul' });
    expect(byId[sectionTest.id]).toMatchObject({ section: 'punctuation', lecture_id: null });
    expect(byId[general.id]).toMatchObject({ section: null, lecture_id: null });
  });

  it("kalit va natija yashiriladi: kirish/chiqish sinovi savoli faqat «sinov» doirasida; topshirilmagan (qoralamadagi ham) yakuniy sinov bor ekan ball va to'g'ri/noto'g'ri ko'rinmaydi; ustunlar API'ga yopiq", async () => {
    const w = await world();
    const shared = await publishedExercise(w.admin, { audience: 'test' });
    const practiceItem = await publishedExercise(w.admin, { prompt: "Qaysi harf o'zbek alifbosida yo'q?", options: ['c', 'q', 'x'], answer: 0 });

    // Bo'lim mashqi (talaba uni oldindan yechishi mumkin) kirish/chiqish sinoviga qo'yilmaydi.
    const audience = await expectFailure(db, () => as(w.admin, () => saveTest([practiceItem], 'pre', {}, 'Kirish sinovi')));
    expect([audience.code, audience.hint]).toEqual([INVALID_STATE, 'test_audience']);
    // «Faqat sinov» mashqi mashq sifatida umuman tekshirilmaydi.
    expect((await expectFailure(db, () => as(w.student, () => answer(shared, 0)))).code).toBe(NOT_FOUND);

    // Kirish sinovi nashr qilingan, chiqish sinovi hali qoralama (savol bo'lishadi). Mashq sinovi bilan bo'lishish — yo'q.
    const pre = await as(w.admin, () => saveTest([shared], 'pre', {}, 'Kirish sinovi'));
    const post = await as(w.admin, () => saveTest([shared], 'post', {}, 'Chiqish sinovi'));
    const practice = await as(w.admin, () => saveTest([shared, practiceItem], 'practice', {}, 'Mashq sinovi'));
    await as(w.admin, () => publish('test', pre.id));
    const sharedFailure = await expectFailure(db, () => as(w.admin, () => publish('test', practice.id)));
    expect([sharedFailure.code, sharedFailure.hint]).toEqual([INVALID_STATE, 'shared']);

    await as(w.student, async () => submit(await start(pre.id), { [shared]: 0 }));
    const preAttempt = await as(w.student, () => db.query<{ id: string }>('select id from public.lg_test_attempts where test_id = $1', [pre.id]).then((r) => r[0]!.id));
    type Attempt = { score: number | null; total: number | null; result_hidden: boolean; items: Item[] };
    const attempt = (id: string) => as(w.student, () => db.query<{ a: Attempt }>('select public.lg_test_attempt($1) as a', [id]).then((r) => r[0]!.a));
    // Chiqish sinovi (qoralama bo'lsa ham) topshirilmagan: ball ham, to'g'ri/noto'g'ri ham, kalit ham yo'q — faqat o'z javobi.
    const hiddenResult = await attempt(preAttempt);
    expect(hiddenResult).toMatchObject({ score: null, total: null, result_hidden: true });
    expect(hiddenResult.items[0]).toMatchObject({ answer: 0, hidden: true });
    for (const key of ['correct', 'correct_answer', 'explanation']) expect(hiddenResult.items[0]).not.toHaveProperty(key);
    const [card] = await as(w.student, () => db.query<{ last_score: number | null; submitted: number }>('select last_score, submitted from public.lg_tests_overview() where id = $1', [pre.id]));
    expect(card).toEqual({ last_score: null, submitted: 1 });
    expect(await as(w.student, () => db.query('select score, total from public.lg_my_attempts()'))).toEqual([{ score: null, total: null }]);
    // Takroriy topshirish chaqiruvi ham ballni qaytarmaydi.
    expect(await as(w.student, () => db.query('select * from public.lg_submit_test($1, null)', [preAttempt]))).toEqual([{ score: null, total: null }]);
    // Natija ustunlari jadvaldan to'g'ridan-to'g'ri o'qilmaydi.
    for (const sql of ['select score from public.lg_test_attempts', 'select total from public.lg_test_attempts', 'select * from public.lg_test_attempts', 'select correct from public.lg_test_answers']) {
      expect((await expectFailure(db, () => as(w.student, () => db.query(sql)))).code).toBe('42501');
    }
    expect(await as(w.student, () => db.query('select answer from public.lg_test_answers'))).toEqual([{ answer: 0 }]);

    // Chiqish sinovi nashr qilinib topshirilgach — ikkala natija to'liq ochiladi.
    await as(w.admin, () => publish('test', post.id));
    await as(w.student, async () => submit(await start(post.id), { [shared]: 1 }));
    const open = await attempt(preAttempt);
    expect(open).toMatchObject({ score: 1, total: 1, result_hidden: false });
    expect(await as(w.student, () => db.query('select * from public.lg_submit_test($1, null)', [preAttempt]))).toEqual([{ score: 1, total: 1 }]);
    expect(open.items[0]).toMatchObject({ correct: true, correct_answer: 0, explanation: 'Izoh.' });
    expect(await as(w.student, () => db.query('select title, score, total from public.lg_my_attempts() order by title'))).toEqual([
      { title: 'Chiqish sinovi', score: 0, total: 1 },
      { title: 'Kirish sinovi', score: 1, total: 1 },
    ]);
    // «Faqat sinov» savoli boshqa talabaga ham mashq sifatida ochilmaydi.
    expect((await expectFailure(db, () => as(w.peer, () => answer(shared, 0)))).code).toBe(NOT_FOUND);

    // Faqat qoralamadagi kirish sinovi boshqa natijalarni yashirmaydi: diagnostika savoli qoralama sinovda ham bo'lsa.
    const diagItem = await publishedExercise(w.admin, { audience: 'test', prompt: 'Alifboda nechta unli harf bor?', options: ['5', '6', '7'], answer: 1 });
    await as(w.admin, () => saveTest([diagItem], 'pre', {}, 'Qoralama kirish sinovi'));
    const diagnostic = await as(w.admin, () => saveTest([diagItem], 'diagnostic', {}, 'Diagnostika'));
    await as(w.admin, () => publish('test', diagnostic.id));
    const diagAttempt = await as(w.student, () => start(diagnostic.id));
    await as(w.student, () => submit(diagAttempt, { [diagItem]: 1 }));
    expect(await attempt(diagAttempt)).toMatchObject({ score: 1, total: 1, result_hidden: false });

    // Ochiq urinish: ikki mashq sinovi bir savolni bo'lishadi; ikkinchisi ochiq ekan, birinchisi natijasi yashirin.
    const other = await publishedExercise(w.admin, { prompt: 'Qaysi biri unli?', options: ['a', 'b'], answer: 0 });
    const third = await publishedExercise(w.admin, { prompt: 'Qaysi biri undosh?', options: ['o', 'd'], answer: 1 });
    const one = await as(w.admin, () => saveTest([other, third], 'practice', {}, 'Mashq sinovi 1'));
    const two = await as(w.admin, () => saveTest([third], 'practice', {}, 'Mashq sinovi 2'));
    await as(w.admin, () => publish('test', one.id));
    await as(w.admin, () => publish('test', two.id));
    const first = await as(w.student, () => start(one.id));
    const second = await as(w.student, () => start(two.id));
    await as(w.student, () => submit(first, { [other]: 0, [third]: 1 }));
    // Yakunlashda ochiq urinishdagi savol xatolar daftariga (lg_attempts) ko'chirilmaydi — faqat ochiq savol.
    const copied = await as(w.student, () => db.query<{ exercise_id: string }>('select exercise_id from public.lg_attempts'));
    expect(copied.map((r) => r.exercise_id)).toEqual([other]);
    const during = await attempt(first);
    expect(during).toMatchObject({ score: null, result_hidden: true });
    expect(during.items.every((item) => item.hidden === true && !('correct_answer' in item))).toBe(true);
    // Ochiq urinishdagi savolning javobi xatolar daftariga ham, mashq sifatida ham ochilmaydi.
    expect((await expectFailure(db, () => as(w.student, () => answer(third, 1)))).hint).toBe('in_test');
    await as(w.student, () => submit(second, { [third]: 1 }));
    const after = await attempt(first);
    expect(after).toMatchObject({ score: 2, total: 2, result_hidden: false });
    expect(after.items.find((i) => i.exercise_id === other)).toMatchObject({ correct_answer: 0 });
  });

  it("nashr paytida ham tekshiriladi: savol keyin «mashq»ga o'tkazilsa kirish sinovi nashr qilinmaydi; tartiblash javobida 1.0 kabi kasr indeks rad etiladi", async () => {
    const w = await world();
    // Savol kirish sinoviga (qoralama) qo'shiladi, keyin qoralamaga qaytarilib «mashq»ga o'zgartiriladi va qayta nashr qilinadi.
    const item = await as(w.admin, () => saveExercise({ audience: 'test' }));
    await as(w.admin, () => publish('exercise', item.id));
    const pre = await as(w.admin, () => saveTest([item.id], 'pre'));
    await as(w.admin, () => db.query("select public.lg_set_exercise_status($1, 'draft')", [item.id]));
    const [current] = await as(w.admin, () => db.query<{ revision: number }>('select revision from public.lg_exercises where id = $1', [item.id]));
    await as(w.admin, () => saveExercise({ id: item.id, revision: current!.revision, audience: 'practice' }));
    await as(w.admin, () => publish('exercise', item.id));
    const failure = await expectFailure(db, () => as(w.admin, () => publish('test', pre.id)));
    expect([failure.code, failure.hint]).toEqual([INVALID_STATE, 'test_audience']);

    const id = await publishedExercise(w.admin, { kind: 'ordering', prompt: "Harflardan so'z tuzing", options: ['t', 'o', 'n'], answer: [2, 1, 0] });
    for (const raw of ['[2, 1, 0.0]', '[2.0, 1, 0]', '[2, 1, 1e0]']) {
      const bad = await expectFailure(db, () => as(w.student, () => db.query('select * from public.lg_answer($1, $2::jsonb)', [id, raw])));
      expect([bad.code, bad.hint]).toEqual(['22023', 'answer']);
    }
    expect((await as(w.student, () => answer(id, [2, 1, 0]))).correct).toBe(true);
  });

  it("Admin monitoringi: bo'limlar kesimida kontent va javoblar, talabalar o'zlashtirishi; Admin'dan boshqasiga yopiq", async () => {
    const w = await world();
    const lecture = await as(w.admin, () => saveLecture());
    await as(w.admin, () => publish('lecture', lecture.id));
    await as(w.admin, () => saveLecture({ title: 'Qoralama mavzu' }));
    const a = await publishedExercise(w.admin, { lecture: lecture.id });
    const b = await publishedExercise(w.admin, { prompt: 'Ikkinchi savol: «ch» nechta tovush?', options: ['bitta', 'ikkita'], answer: 0 });
    await as(w.student, () => answer(a, 1));
    await as(w.student, () => answer(a, 0));
    await as(w.student, () => answer(b, 1));
    await as(w.student, () => db.query('select public.lg_mark_lecture($1, true)', [lecture.id]));
    await as(w.peer, () => answer(b, 0));
    const test = await as(w.admin, () => saveTest([a, b]));
    await as(w.admin, () => publish('test', test.id));
    await as(w.peer, async () => submit(await start(test.id), { [a]: 0, [b]: 1 }));

    type Overview = {
      sections: { section: string; lectures_published: number; lectures_draft: number; exercises_published: number; answers: number; correct: number; learners: number }[];
      totals: { learners: number; active_7d: number; tests_submitted: number; average_test_percent: number };
      students: { id: string; username: string; answered: number; mastered: number; accuracy: number; topics_done: number; tests_submitted: number; test_percent: number | null }[];
    };
    const [{ o }] = (await as(w.admin, () => db.query<{ o: Overview }>('select public.lg_admin_overview() as o'))) as [{ o: Overview }];
    expect(o.sections).toHaveLength(11);
    expect(o.sections[0]).toMatchObject({ section: 'alphabet', lectures_published: 1, lectures_draft: 1, exercises_published: 2, answers: 6, correct: 3, learners: 2 });
    expect(o.totals).toMatchObject({ learners: 2, active_7d: 2, tests_submitted: 1, average_test_percent: 50 });
    const student = o.students.find((s) => s.id === w.student)!;
    expect(student).toMatchObject({ answered: 2, mastered: 1, accuracy: 33, topics_done: 1, tests_submitted: 0, test_percent: null });
    expect(student.username).toMatch(/^[a-z]/);
    expect(o.students.find((s) => s.id === w.peer)).toMatchObject({ tests_submitted: 1, test_percent: 50 });
    for (const user of [w.expert, w.student]) {
      expect((await expectFailure(db, () => as(user, () => db.query('select public.lg_admin_overview()')))).code).toBe(NOT_FOUND);
    }
  });

  it("izoh jadvaldan o'qilmaydi (kirish/chiqish sinovi savolining izohi oldindan ochilmaydi); muharrir — funksiya orqali", async () => {
    const w = await world();
    const exercise = await publishedExercise(w.admin);
    const testItem = await publishedExercise(w.admin, { audience: 'test' });
    const pre = await as(w.admin, () => saveTest([testItem], 'pre'));
    await as(w.admin, () => publish('test', pre.id));
    // Talaba: mashq qatori ko'rinadi, izoh ustuni — yo'q (ustun huquqi), `select *` ham rad etiladi.
    expect(await as(w.student, () => db.query('select id, prompt from public.lg_exercises where id = $1', [exercise]))).toHaveLength(1);
    for (const sql of ['select explanation from public.lg_exercises where id = $1', 'select * from public.lg_exercises where id = $1']) {
      expect((await expectFailure(db, () => as(w.student, () => db.query(sql, [exercise])))).code).toBe('42501');
    }
    // «Faqat sinov» mashqining qatori ham talabaga ko'rinmaydi.
    expect(await as(w.student, () => db.query('select id from public.lg_exercises where id = $1', [testItem]))).toEqual([]);
    for (const id of [exercise, testItem]) {
      expect((await expectFailure(db, () => as(w.student, () => db.query('select public.lg_exercise_explanation($1)', [id])))).code).toBe(NOT_FOUND);
    }
    // Muharrir (Admin va biriktirilgan Expert) izohni funksiya orqali oladi; yo'q mashq — PL001.
    for (const editor of [w.admin, w.expert]) {
      const [row] = await as(editor, () => db.query<{ e: string }>('select public.lg_exercise_explanation($1) as e', [testItem]));
      expect(row!.e).toBe('Izoh.');
    }
    expect((await expectFailure(db, () => as(w.admin, () => db.query('select public.lg_exercise_explanation($1)', ['00000000-0000-4000-8000-000000000000'])))).code).toBe(NOT_FOUND);
    // Topshirilgandan keyin (boshqa yashiruvchi sinov yo'q) talaba izohni natijada oladi.
    const attempt = await as(w.student, () => start(pre.id));
    await as(w.student, () => submit(attempt, { [testItem]: 0 }));
    const [item] = await as(w.student, () => attemptItems(attempt));
    expect(item!.explanation).toBe('Izoh.');
  });
});
