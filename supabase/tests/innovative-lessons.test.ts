import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * I moduli — Fanlararo integratsiya (supabase/migrations/20261204100000_innovative_lessons.sql). Birinchi versiya
 * AI'siz (D-63): talaba integratsiyalashgan dars rejasini tuzadi va topshiradi; Admin yoki modulga biriktirilgan
 * Expert tasdiqlaydi yoki izoh bilan qaytaradi. Har bir topshirilgan versiya qarori bilan saqlanadi
 * (20261204110000_il_lesson_versions.sql).
 */
const MODULE = 'innovative_lessons';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const INVALID = '22023';
const CHECK = '23514';

const stage = (overrides: Record<string, unknown> = {}) => ({ title: 'Kirish', minutes: 5, activities: 'Savol-javob', methods: ['brainstorming'], ...overrides });
const lesson = (overrides: Partial<{ title: string; grade: number; subjects: string[]; topic: string; objective: string; competencies: string[]; stages: unknown[]; materials: unknown[] }> = {}) => ({
  title: 'Tabiat va matematika',
  grade: 3,
  subjects: ['mathematics', 'natural_science'],
  topic: 'Fasllar',
  objective: "O'quvchilar fasllarni sanash va solishtirish orqali kuzatish ko'nikmasini rivojlantiradi.",
  competencies: ['Kuzatish', 'Hisoblash'],
  stages: [stage(), stage({ title: 'Guruh ishi', minutes: 20, methods: ['group_work', 'venn_diagram'] })],
  materials: [{ title: 'Darslik', url: 'https://example.org/darslik', note: '12-bet' }],
  ...overrides,
});

describe('I moduli: integratsiyalashgan dars rejalari', () => {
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
    const other = await member('expert');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"I universiteti\"}') returning id").then((r) => r[0]!.id);
    const author = await member('student');
    const peer = await member('student');
    await db.query('update public.profiles set institution_id = $2 where id = any($1::uuid[])', [[author, peer], inst]);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, expert, other, author, peer };
  };
  const save = (id: string | null, revision: number | null, l = lesson()) =>
    db
      .query<{ id: string; revision: number }>('select * from public.il_save_lesson($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [
        id, revision, l.title, l.grade, l.subjects, l.topic, l.objective, l.competencies, JSON.stringify(l.stages), JSON.stringify(l.materials),
      ])
      .then((r) => r[0]!);
  const submit = (id: string, revision: number) => db.query<{ r: number }>('select public.il_submit_lesson($1, $2) as r', [id, revision]).then((r) => r[0]!.r);
  const review = (id: string, decision: string, comment: string | null) => db.query('select public.il_review_lesson($1, $2, $3)', [id, decision, comment]);
  const visibleIds = () => db.query<{ id: string }>('select id from public.il_lessons order by created_at').then((r) => r.map((row) => row.id));
  const audit = (action: string) => db.query<{ n: number }>('select count(*)::int as n from public.audit_logs where action = $1', [action]).then((r) => r[0]!.n);

  it("muallif reja yaratadi va tahrirlaydi; boshqalar qoralamani ko'rmaydi (Admin ham)", async () => {
    const w = await world();
    const created = await as(w.author, () => save(null, null));
    expect(created.revision).toBe(0);
    const updated = await as(w.author, () => save(created.id, 0, lesson({ title: 'Yangilangan nom' })));
    expect(updated.revision).toBe(1);
    expect(await as(w.author, () => visibleIds())).toEqual([created.id]);
    for (const viewer of [w.peer, w.admin, w.expert]) expect(await as(viewer, () => visibleIds())).toEqual([]);
    expect(await audit('integration.lesson_created')).toBe(1);
  });

  it("eskirgan reviziya bilan saqlash rad etiladi (boshqa oynada o'zgartirilgan)", async () => {
    const w = await world();
    const created = await as(w.author, () => save(null, null));
    await as(w.author, () => save(created.id, 0));
    const failure = await expectFailure(db, () => as(w.author, () => save(created.id, 0)));
    expect(failure.code).toBe(INVALID_STATE);
  });

  it.each([
    ['title', lesson({ title: 'ab' })],
    ['grade', lesson({ grade: 12 })],
    ['subjects', lesson({ subjects: ['mathematics'] })],
    ['subjects', lesson({ subjects: ['mathematics', 'mathematics'] })],
    ['subjects', lesson({ subjects: ['mathematics', 'astrology'] })],
    ['stages', lesson({ stages: [stage({ minutes: 0 })] })],
    ['stages', lesson({ stages: [stage({ methods: ['magic'] })] })],
    ['stages', lesson({ stages: [stage({ extra: 1 })] })],
    ['materials', lesson({ materials: [{ title: 'Havola', url: 'javascript:alert(1)' }] })],
    ['competencies', lesson({ competencies: [''] })],
  ])("noto'g'ri qiymat — maydon nomi bilan rad etiladi (%s)", async (field, value) => {
    const w = await world();
    const failure = await expectFailure(db, () => as(w.author, () => save(null, null, value)));
    expect(failure.code).toBe(INVALID);
    expect(failure.hint).toBe(field);
  });

  it("jadvalga to'g'ridan-to'g'ri yozib bo'lmaydi; cheklovlar funksiyasiz ham amal qiladi", async () => {
    const w = await world();
    const direct = await expectFailure(db, () => as(w.author, () => db.query("insert into public.il_lessons (author_id, title, grade, subjects) values ($1, 'Reja', 3, '{mathematics,music}')", [w.author])));
    expect(direct.code).toBe('42501');
    const constraint = await expectFailure(db, () => db.query("insert into public.il_lessons (author_id, title, grade, subjects) values ($1, 'Reja', 3, '{mathematics}')", [w.author]));
    expect(constraint.code).toBe(CHECK);
  });

  it('topshirish: maqsad va kamida bitta bosqich shart; keyin tahrirlab bo‘lmaydi', async () => {
    const w = await world();
    const empty = await as(w.author, () => save(null, null, lesson({ stages: [] })));
    expect((await expectFailure(db, () => as(w.author, () => submit(empty.id, 0)))).hint).toBe('stages');
    const vague = await as(w.author, () => save(null, null, lesson({ objective: 'qisqa' })));
    expect((await expectFailure(db, () => as(w.author, () => submit(vague.id, 0)))).hint).toBe('objective');

    const ok = await as(w.author, () => save(null, null));
    expect(await as(w.author, () => submit(ok.id, 0))).toBe(1);
    expect((await expectFailure(db, () => as(w.author, () => save(ok.id, 1)))).code).toBe(INVALID_STATE);
    expect((await expectFailure(db, () => as(w.author, () => db.query('select public.il_delete_lesson($1)', [ok.id])))).code).toBe(INVALID_STATE);
    expect(await audit('integration.lesson_submitted')).toBe(1);
  });

  it("topshirilgan rejani Admin va biriktirilgan Expert ko'radi; biriktirilmagan Expert va boshqa talaba ko'rmaydi", async () => {
    const w = await world();
    const ok = await as(w.author, () => save(null, null));
    await as(w.author, () => submit(ok.id, 0));
    expect(await as(w.admin, () => visibleIds())).toEqual([ok.id]);
    expect(await as(w.expert, () => visibleIds())).toEqual([ok.id]);
    expect(await as(w.other, () => visibleIds())).toEqual([]);
    expect(await as(w.peer, () => visibleIds())).toEqual([]);
  });

  it('qaytarish izohsiz mumkin emas; qaytarilgan reja tahrirlanadi va qayta topshiriladi; tasdiqlangan o‘zgarmaydi', async () => {
    const w = await world();
    const ok = await as(w.author, () => save(null, null));
    await as(w.author, () => submit(ok.id, 0));
    expect((await expectFailure(db, () => as(w.expert, () => review(ok.id, 'returned', 'qisqa')))).hint).toBe('comment');
    await as(w.expert, () => review(ok.id, 'returned', "Bosqichlarda fanlar bog'lanishini aniqroq yozing."));
    const [returned] = await as(w.author, () => db.query<{ status: string; review_comment: string; revision: number }>('select status, review_comment, revision from public.il_lessons'));
    expect(returned).toMatchObject({ status: 'returned', review_comment: "Bosqichlarda fanlar bog'lanishini aniqroq yozing." });

    const edited = await as(w.author, () => save(ok.id, returned!.revision, lesson({ topic: 'Fasllar va sonlar' })));
    await as(w.author, () => submit(ok.id, edited.revision));
    await as(w.admin, () => review(ok.id, 'approved', null));
    const [approved] = await as(w.author, () => db.query<{ status: string; reviewed_by: string }>('select status, reviewed_by::text from public.il_lessons'));
    expect(approved).toEqual({ status: 'approved', reviewed_by: w.admin });
    expect((await expectFailure(db, () => as(w.author, () => save(ok.id, 99)))).code).toBe(INVALID_STATE);
    expect((await expectFailure(db, () => as(w.admin, () => review(ok.id, 'returned', 'Yana bir bor ko‘rib chiqing.')))).code).toBe(INVALID_STATE);
    expect(await audit('integration.lesson_reviewed')).toBe(2);
  });

  it("o'z rejasini ko'rib chiqib bo'lmaydi; biriktirilmagan Expert ko'rib chiqa olmaydi (bir xil 'topilmadi')", async () => {
    const w = await world();
    const own = await as(w.admin, () => save(null, null));
    await as(w.admin, () => submit(own.id, 0));
    expect((await expectFailure(db, () => as(w.admin, () => review(own.id, 'approved', null)))).code).toBe(NOT_FOUND);
    const ok = await as(w.author, () => save(null, null));
    await as(w.author, () => submit(ok.id, 0));
    expect((await expectFailure(db, () => as(w.other, () => review(ok.id, 'approved', null)))).code).toBe(NOT_FOUND);
    expect((await expectFailure(db, () => as(w.peer, () => review(ok.id, 'approved', null)))).code).toBe(NOT_FOUND);
  });

  it("qoralamani faqat muallif o'chiradi; boshqa foydalanuvchi va faol bo'lmagan hisob hech narsa qila olmaydi", async () => {
    const w = await world();
    const draft = await as(w.author, () => save(null, null));
    expect((await expectFailure(db, () => as(w.peer, () => db.query('select public.il_delete_lesson($1)', [draft.id])))).code).toBe(NOT_FOUND);
    await as(w.author, () => db.query('select public.il_delete_lesson($1)', [draft.id]));
    expect(await as(w.author, () => visibleIds())).toEqual([]);
    expect(await audit('integration.lesson_deleted')).toBe(1);

    const pending = await member('student', 'pending');
    expect((await expectFailure(db, () => as(pending, () => save(null, null)))).code).toBe(NOT_FOUND);
  });

  it('API rollari jadvalga yoza olmaydi va anon hech narsa ko‘rmaydi', async () => {
    const w = await world();
    const ok = await as(w.author, () => save(null, null));
    await as(w.author, () => submit(ok.id, 0));
    const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select count(*) from public.il_lessons')));
    expect(anon.code).toBe('42501');
    const update = await expectFailure(db, () => as(w.author, () => db.query("update public.il_lessons set status = 'approved'")));
    expect(update.code).toBe('42501');
  });

  it("versiyalar: har topshirish o'zgarmas nusxa, qaror shu versiyaga yoziladi; ko'rish huquqi rejaning o'zidek", async () => {
    const w = await world();
    const versions = (userId: string) =>
      as(userId, () =>
        db.query<{ version: number; topic: string; decision: string | null; review_comment: string | null; reviewed_by: string | null }>(
          "select version, content->>'topic' as topic, decision, review_comment, reviewed_by::text from public.il_lesson_versions order by version",
        ),
      );
    const draft = await as(w.author, () => save(null, null));
    expect(await versions(w.author)).toEqual([]);

    await as(w.author, () => submit(draft.id, 0));
    expect(await versions(w.author)).toEqual([{ version: 1, topic: 'Fasllar', decision: null, review_comment: null, reviewed_by: null }]);
    await as(w.expert, () => review(draft.id, 'returned', "Bosqichlarda fanlar bog'lanishini aniqroq yozing."));
    const [returned] = await as(w.author, () => db.query<{ revision: number }>('select revision from public.il_lessons'));
    const edited = await as(w.author, () => save(draft.id, returned!.revision, lesson({ topic: 'Fasllar va sonlar' })));
    await as(w.author, () => submit(draft.id, edited.revision));
    await as(w.admin, () => review(draft.id, 'approved', null));

    const expected = [
      { version: 1, topic: 'Fasllar', decision: 'returned', review_comment: "Bosqichlarda fanlar bog'lanishini aniqroq yozing.", reviewed_by: w.expert },
      { version: 2, topic: 'Fasllar va sonlar', decision: 'approved', review_comment: null, reviewed_by: w.admin },
    ];
    // Muallif, Admin va biriktirilgan Expert — ikkala versiya; boshqa talaba va biriktirilmagan Expert — hech narsa.
    expect(await versions(w.author)).toEqual(expected);
    expect(await versions(w.admin)).toEqual(expected);
    expect(await versions(w.expert)).toEqual(expected);
    expect(await versions(w.peer)).toEqual([]);
    expect(await versions(w.other)).toEqual([]);

    // Yozish faqat trigger orqali: to'g'ridan-to'g'ri o'zgartirish, qo'shish va o'chirish rad etiladi; anon ko'rmaydi.
    for (const sql of [
      "update public.il_lesson_versions set content = '{}'::jsonb",
      "delete from public.il_lesson_versions",
      `insert into public.il_lesson_versions (lesson_id, version, content) values ('${draft.id}', 3, '{}'::jsonb)`,
    ]) {
      expect((await expectFailure(db, () => as(w.author, () => db.query(sql)))).code).toBe('42501');
    }
    expect((await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select count(*) from public.il_lesson_versions')))).code).toBe('42501');
  });
});
