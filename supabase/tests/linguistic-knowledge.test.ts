import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L moduli — Lingvistik bilimlarni mustahkamlash (supabase/migrations/20261205100000_linguistic_knowledge.sql), L-1:
 * ma'ruza va mashqlar (Admin/biriktirilgan Expert qoralama, Admin nashr — D-62), talaba mashqi va izohli javob,
 * xatolar daftari, o'zlashtirish. To'g'ri javoblar talabaga javob berguncha hech qanday yo'l bilan ko'rinmaydi.
 */
const MODULE = 'linguistic_knowledge';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const INVALID = '22023';

describe('L moduli: lingvistik bilimlar', () => {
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
    const outsider = await member('expert');
    const student = await member('student');
    const peer = await member('student');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id").then((r) => r[0]!.id);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, expert, outsider, student, peer };
  };
  const saveLecture = (id: string | null, revision: number | null, section = 'phonetics', title = "Unli tovushlar", body = "Unli tovushlar og'iz bo'shlig'ida to'siqsiz hosil bo'ladi.") =>
    db.query<{ id: string; revision: number }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [id, revision, section, title, body, 0, '', 'expert', '', null]).then((r) => r[0]!);
  type Ex = { section?: string; kind?: string; prompt?: string; options?: unknown; answer?: unknown; explanation?: string; difficulty?: number; source_type?: string; source_ref?: string; audience?: string };
  const saveExercise = (id: string | null, revision: number | null, e: Ex = {}) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        id,
        revision,
        e.section ?? 'phonetics',
        e.kind ?? 'single',
        e.prompt ?? "Qaysi tovush unli?",
        JSON.stringify(e.options ?? ['b', 'o', 'k']),
        JSON.stringify(e.answer ?? 1),
        e.explanation ?? "«o» — unli: havo og'iz bo'shlig'ida to'siqqa uchramaydi.",
        e.difficulty ?? 1,
        e.source_type ?? 'expert',
        e.source_ref ?? '',
        e.audience ?? 'practice',
        null,
        null,
      ])
      .then((r) => r[0]!);
  const publish = (kind: 'lecture' | 'exercise', id: string) => db.query(`select public.lg_set_${kind}_status($1, 'published')`, [id]);
  const answer = (id: string, value: unknown) =>
    db.query<{ correct: boolean; correct_answer: unknown; explanation: string }>('select * from public.lg_answer($1, $2)', [id, JSON.stringify(value)]).then((r) => r[0]!);
  const visible = (table: string) => db.query<{ id: string }>(`select id from public.${table} order by created_at`).then((r) => r.map((row) => row.id));

  it("ma'ruza: Admin va biriktirilgan Expert qoralama yaratadi, faqat Admin nashr qiladi; talaba faqat nashr qilinganini ko'radi", async () => {
    const w = await world();
    const byExpert = await as(w.expert, () => saveLecture(null, null));
    expect((await expectFailure(db, () => as(w.outsider, () => saveLecture(null, null)))).code).toBe(NOT_FOUND);
    expect((await expectFailure(db, () => as(w.student, () => saveLecture(null, null)))).code).toBe(NOT_FOUND);
    expect(await as(w.student, () => visible('lg_lectures'))).toEqual([]);
    expect((await expectFailure(db, () => as(w.expert, () => publish('lecture', byExpert.id)))).code).toBe(NOT_FOUND);
    await as(w.admin, () => publish('lecture', byExpert.id));
    expect(await as(w.student, () => visible('lg_lectures'))).toEqual([byExpert.id]);
    expect(await as(w.outsider, () => visible('lg_lectures'))).toEqual([byExpert.id]);
    // Nashr qilingani tahrirlanmaydi; qoralamaga qaytarilgach tahrirlanadi, lekin o'chirilmaydi (bir marta nashr qilingan).
    const [row] = await as(w.admin, () => db.query<{ revision: number }>('select revision from public.lg_lectures where id = $1', [byExpert.id]));
    expect((await expectFailure(db, () => as(w.expert, () => saveLecture(byExpert.id, row!.revision)))).code).toBe(INVALID_STATE);
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'draft')", [byExpert.id]));
    expect(await as(w.student, () => visible('lg_lectures'))).toEqual([]);
    expect((await expectFailure(db, () => as(w.admin, () => db.query('select public.lg_delete_lecture($1)', [byExpert.id])))).code).toBe(INVALID_STATE);
    // Hech qachon nashr qilinmagan qoralama o'chiriladi.
    const fresh = await as(w.expert, () => saveLecture(null, null, 'syntax', "Gap bo'laklari"));
    await as(w.expert, () => db.query('select public.lg_delete_lecture($1)', [fresh.id]));
    expect(await db.query<{ n: number }>('select count(*)::int as n from public.audit_logs where action like $1', ['linguistics.lecture_%']).then((r) => r[0]!.n)).toBeGreaterThanOrEqual(5);
  });

  it("eskirgan reviziya rad etiladi; noto'g'ri bo'lim, nom va matn maydon nomi bilan", async () => {
    const w = await world();
    const lecture = await as(w.admin, () => saveLecture(null, null));
    await as(w.admin, () => saveLecture(lecture.id, lecture.revision, 'phonetics', 'Unli tovushlar (2)'));
    const stale = await expectFailure(db, () => as(w.admin, () => saveLecture(lecture.id, lecture.revision)));
    expect([stale.code, stale.hint]).toEqual([INVALID_STATE, 'stale']);
    expect((await expectFailure(db, () => as(w.admin, () => saveLecture(null, null, 'grammar')))).hint).toBe('section');
    expect((await expectFailure(db, () => as(w.admin, () => saveLecture(null, null, 'phonetics', 'ab')))).hint).toBe('title');
    expect((await expectFailure(db, () => as(w.admin, () => saveLecture(null, null, 'phonetics', 'Mavzu', '   ')))).hint).toBe('body');
  });

  it("mashq: variantlar va to'g'ri javob mosligi, manba belgisi — rasmiy va litsenziyali manba havolasiz saqlanmaydi", async () => {
    const w = await world();
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise(null, null, { answer: 5 })))).hint).toBe('answer');
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise(null, null, { options: ['yolg‘iz'] })))).hint).toBe('options');
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise(null, null, { kind: 'multiple', answer: [2, 0] })))).hint).toBe('answer');
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise(null, null, { kind: 'text', options: [], answer: [] })))).hint).toBe('answer');
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise(null, null, { source_type: 'official_open' })))).hint).toBe('source_ref');
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise(null, null, { source_type: 'licensed', source_ref: ' ' })))).hint).toBe('source_ref');
    expect((await expectFailure(db, () => as(w.admin, () => saveExercise(null, null, { source_type: 'bmba_official' })))).hint).toBe('source_type');
    const ok = await as(w.admin, () => saveExercise(null, null, { source_type: 'official_open', source_ref: 'https://uzbmb.uz/namuna' }));
    expect(ok.revision).toBe(0);
  });

  it("to'g'ri javob talabaga ko'rinmaydi: kalitlar jadvaliga huquq yo'q, muharrir funksiyasi rad etadi, mashq qatorida javob yo'q", async () => {
    const w = await world();
    const ex = await as(w.admin, () => saveExercise(null, null));
    await as(w.admin, () => publish('exercise', ex.id));
    expect((await expectFailure(db, () => as(w.student, () => db.query('select * from public.lg_exercise_keys')))).code).toBe('42501');
    expect((await expectFailure(db, () => as(w.student, () => db.query('select public.lg_exercise_key($1)', [ex.id])))).code).toBe(NOT_FOUND);
    const [row] = await as(w.student, () => db.query<Record<string, unknown>>('select id, prompt, options from public.lg_exercises where id = $1', [ex.id]));
    expect(Object.keys(row!)).not.toContain('answer');
    // L-3: izoh ustuniga huquq yo'q — `select *` ham rad etiladi (izoh faqat javobdan keyin).
    expect((await expectFailure(db, () => as(w.student, () => db.query('select * from public.lg_exercises where id = $1', [ex.id])))).code).toBe('42501');
    expect(await as(w.expert, () => db.query<{ key: unknown }>('select public.lg_exercise_key($1) as key', [ex.id]).then((r) => r[0]!.key))).toBe(1);
    expect((await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select count(*) from public.lg_exercises')))).code).toBe('42501');
  });

  it("javob: noto'g'ri — kalit va izoh qaytadi, xatolar daftariga tushadi; to'g'ri javobdan keyin daftardan chiqadi; o'zlashtirish hisoblanadi", async () => {
    const w = await world();
    const single = await as(w.admin, () => saveExercise(null, null));
    const multi = await as(w.admin, () => saveExercise(null, null, { kind: 'multiple', prompt: "Qaysilari unli?", options: ['a', 'b', 'o', 'k'], answer: [0, 2] }));
    const draft = await as(w.admin, () => saveExercise(null, null, { prompt: 'Hali nashr qilinmagan' }));
    await as(w.admin, () => publish('exercise', single.id));
    await as(w.admin, () => publish('exercise', multi.id));

    const wrong = await as(w.student, () => answer(single.id, 0));
    expect(wrong).toEqual({ correct: false, correct_answer: 1, explanation: "«o» — unli: havo og'iz bo'shlig'ida to'siqqa uchramaydi." });
    expect((await as(w.student, () => answer(multi.id, [0]))).correct).toBe(false);
    expect((await as(w.student, () => answer(multi.id, [0, 2]))).correct).toBe(true);
    const mistakes = await as(w.student, () => db.query<{ exercise_id: string; wrong_count: number }>('select exercise_id, wrong_count from public.lg_mistakes()'));
    expect(mistakes).toEqual([{ exercise_id: single.id, wrong_count: 1 }]);
    const progress = await as(w.student, () => db.query<{ section: string; published: number; attempted: number; mastered: number }>("select * from public.lg_progress() where section = 'phonetics'"));
    expect(progress).toEqual([{ section: 'phonetics', published: 2, attempted: 2, mastered: 1 }]);

    expect((await as(w.student, () => answer(single.id, 1))).correct).toBe(true);
    expect(await as(w.student, () => db.query('select * from public.lg_mistakes()'))).toEqual([]);
    expect((await as(w.student, () => db.query<{ mastered: number }>("select mastered from public.lg_progress() where section = 'phonetics'")))[0]!.mastered).toBe(2);
    expect(await as(w.student, () => db.query<{ section: string }>('select section from public.lg_progress()').then((r) => r.length))).toBe(11);

    // Boshqa talaba bu javoblarni ko'rmaydi; qoralama mashqqa javob berib bo'lmaydi; javob shakli turga mos bo'lishi kerak.
    expect(await as(w.peer, () => visible('lg_attempts'))).toEqual([]);
    expect((await expectFailure(db, () => as(w.student, () => answer(draft.id, 1)))).code).toBe(NOT_FOUND);
    expect((await expectFailure(db, () => as(w.student, () => answer(single.id, [1])))).hint).toBe('answer');
    expect((await expectFailure(db, () => as(w.student, () => answer(multi.id, [2, 0])))).hint).toBe('answer');
  });

  it("matnli javob: katta-kichik harf, bo'shliqlar va tutuq belgisi farqi hisobga olinmaydi", async () => {
    const w = await world();
    const ex = await as(w.admin, () => saveExercise(null, null, { kind: 'text', prompt: "«Kitob» so'zi qaysi turkumga kiradi?", options: [], answer: ['ot', 'ot turkumi'] }));
    const ap = await as(w.admin, () => saveExercise(null, null, { kind: 'text', prompt: "Ona tilimiz nomi", options: [], answer: ["o'zbek tili"] }));
    await as(w.admin, () => publish('exercise', ex.id));
    await as(w.admin, () => publish('exercise', ap.id));
    expect((await as(w.student, () => answer(ex.id, '  OT   turkumi '))).correct).toBe(true);
    expect((await as(w.student, () => answer(ap.id, 'Oʻzbek  tili'))).correct).toBe(true);
    expect((await as(w.student, () => answer(ap.id, 'fe’l'))).correct).toBe(false);
  });

  it("faol bo'lmagan hisob javob bera olmaydi va hech narsa ko'rmaydi; daqiqasiga 20 tadan ortiq javob rad etiladi", async () => {
    const w = await world();
    const ex = await as(w.admin, () => saveExercise(null, null));
    await as(w.admin, () => publish('exercise', ex.id));
    const blocked = await member('student', 'blocked');
    expect((await expectFailure(db, () => as(blocked, () => answer(ex.id, 1)))).code).toBe(NOT_FOUND);
    expect(await as(blocked, () => visible('lg_exercises'))).toEqual([]);
    for (let index = 0; index < 20; index += 1) await as(w.student, () => answer(ex.id, index % 2));
    const limited = await expectFailure(db, () => as(w.student, () => answer(ex.id, 1)));
    expect([limited.code, limited.hint]).toEqual([INVALID_STATE, 'rate']);
  });

  it("API rollari jadvallarga to'g'ridan-to'g'ri yoza olmaydi", async () => {
    const w = await world();
    const ex = await as(w.admin, () => saveExercise(null, null));
    for (const sql of [
      "update public.lg_exercises set status = 'published'",
      "insert into public.lg_attempts (exercise_id, student_id, answer, correct) values ('" + ex.id + "', '" + w.student + "', '1', true)",
      "update public.lg_exercise_keys set answer = '0'",
      'delete from public.lg_lectures',
    ]) {
      expect((await expectFailure(db, () => as(w.admin, () => db.query(sql)))).code).toBe('42501');
    }
    expect((await expectFailure(db, () => as(w.admin, () => db.query("select public.lg_set_exercise_status($1, 'archived')", [ex.id])))).code).toBe(INVALID_STATE);
  });
});
