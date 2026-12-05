import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, enrollTotp, expectFailure, SQLSTATE, viaStorageApi, type TestDatabase } from './support/database.js';

/**
 * A — Amaliyot moduli (supabase/migrations/20261206100000_practice_portfolio.sql): davr, joy, biriktirish, rahbar,
 * kundalik, darslar, topshiriqlar, fayllar, portfolio, yakuniy hisobot, mezonlar va baho, statistika, eksport, AI tayyorgarlik.
 * Talaba faqat o'zini, rahbar (biriktirilgan Expert) faqat o'z talabalarini ko'radi; rasmiy bahoni faqat Admin tasdiqlaydi.
 */
const MODULE = 'practice_portfolio';
const BUCKET = 'practice-files';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const OWN = 'PL003';
const INVALID = '22023';
const DENIED = SQLSTATE.insufficientPrivilege;
const PDF = 'application/pdf';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
/** Toshkent sanasiga nisbatan n kun oldin (baza «bugun»ni Toshkent bo'yicha oladi — private.tashkent_today). */
const daysAgo = (n: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() - n * 86_400_000));

const CRITERIA = [
  'practical_skills',
  'lesson_planning',
  'classroom_management',
  'pedagogical_methods',
  'working_with_students',
  'reflection',
  'documentation',
  'timeliness',
  'supervisor_final',
];
const allScores = (score: number) => Object.fromEntries(CRITERIA.map((code) => [code, score]));
const longText = (n: number) => 'a'.repeat(n);

describe('A: amaliyot va portfolio', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, extra: Record<string, unknown> = {}) => {
    const id = await createProfile(db, { status: 'active', ...extra });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>, aal = 'aal2') => asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  const service = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const one = <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => db.query<T>(sql, params).then((r) => r[0]!);
  const usernameOf = (id: string) => one<{ username: string }>('select username from public.profiles where id = $1', [id]).then((r) => r.username);
  const audit = (action: string) => one<{ n: number }>('select count(*)::int as n from public.audit_logs where action = $1', [action]).then((r) => r.n);

  const world = async () => {
    const inst = await one<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"A universiteti\"}') returning id").then((r) => r.id);
    const otherInst = await one<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"Boshqa universitet\"}') returning id").then((r) => r.id);
    const admin = await member('admin', { first_name: 'Aziza', last_name: 'Adminova' });
    const expert = await member('expert', { first_name: 'Rahbar', last_name: 'Rahbarov' });
    const expert2 = await member('expert');
    const student = await member('student', { institution_id: inst, course_year: 4, group_name: 'B-41', first_name: 'Bobur', last_name: 'Karimov' });
    const student2 = await member('student', { institution_id: inst, course_year: 4, group_name: 'B-41', first_name: 'Dilnoza', last_name: 'Rahimova' });
    const student3 = await member('student', { institution_id: inst, course_year: 3, group_name: 'B-31' });
    const outsider = await member('student', { institution_id: otherInst, course_year: 4, group_name: 'B-41' });
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { inst, otherInst, admin, expert, expert2, student, student2, student3, outsider };
  };

  const savePeriod = (
    userId: string,
    fields: Partial<{ id: string | null; revision: number | null; title: string; year: string; starts: string; ends: string; courses: number[]; inst: string | null; req: unknown }> = {},
  ) =>
    as(userId, () =>
      one<{ id: string; revision: number }>('select * from public.pp_save_period($1, $2, $3, $4, $5::date, $6::date, $7::smallint[], $8, $9::jsonb)', [
        fields.id ?? null,
        fields.revision ?? null,
        fields.title ?? 'Pedagogik amaliyot (4-kurs)',
        fields.year ?? '2026-2027',
        fields.starts ?? daysAgo(20),
        fields.ends ?? daysAgo(-40),
        fields.courses ?? [4],
        fields.inst === undefined ? null : fields.inst,
        JSON.stringify(fields.req ?? { min_diary_days: 10 }),
      ]),
    );
  const setStatus = (userId: string, period: string, status: string) => as(userId, () => db.query('select public.pp_set_period_status($1, $2)', [period, status]));
  const enroll = async (userId: string, period: string, student: string, supervisor: string | null = null) => {
    const username = await usernameOf(student);
    return as(userId, async () =>
      one<{ id: string }>('select public.pp_enroll_student($1, $2, null, $3, $4, $5, $6, $7, $8) as id', [
        period,
        username,
        '12-maktab',
        '4-A',
        'Gulnora Sobirova',
        'Boshlang‘ich sinf o‘qituvchisi',
        'full_time',
        supervisor,
      ]).then((r) => r.id),
    );
  };

  /** Ochiq davr, talaba biriktirilgan, rahbar — biriktirilgan Expert. */
  const setup = async () => {
    const w = await world();
    const period = await savePeriod(w.admin, { inst: w.inst });
    await setStatus(w.admin, period.id, 'open');
    const enrollment = await enroll(w.admin, period.id, w.student, w.expert);
    return { ...w, period: period.id, enrollment };
  };
  type Setup = Awaited<ReturnType<typeof setup>>;

  const saveEntry = (userId: string, enrollment: string, fields: Partial<{ id: string | null; revision: number | null; date: string; activities: string; reflection: string }> = {}) =>
    as(userId, () =>
      one<{ id: string; revision: number }>('select * from public.pp_save_entry($1, $2, $3, $4::date, $5, $6, $7, $8, $9)', [
        enrollment,
        fields.id ?? null,
        fields.revision ?? null,
        fields.date ?? daysAgo(1),
        '12-maktab, 4-A sinf',
        fields.activities ?? 'Ona tili darsini kuzatdim, ko‘rgazmali qurollar tayyorladim.',
        'O‘quvchilar guruhda faol ishlashdi.',
        'Dars rejasining birinchi qoralamasi tayyor.',
        fields.reflection ?? 'Vaqtni boshqarishni yaxshilashim kerak.',
      ]),
    );
  const submit = (userId: string, type: string, id: string, revision: number) =>
    as(userId, () => one<{ r: number }>('select public.pp_submit($1, $2, $3) as r', [type, id, revision]).then((r) => r.r));
  const review = (userId: string, type: string, id: string, revision: number, decision: string, note: string | null = null) =>
    as(userId, () => db.query('select public.pp_review($1, $2, $3, $4, $5)', [type, id, revision, decision, note]));
  const rowOf = <T extends Record<string, unknown> = { status: string; revision: number }>(table: string, id: string) => one<T>(`select * from public.${table} where id = $1`, [id]);
  const submittedEntry = async (s: Setup, date = daysAgo(1)) => {
    const e = await saveEntry(s.student, s.enrollment, { date });
    const revision = await submit(s.student, 'entry', e.id, e.revision);
    return { id: e.id, revision };
  };

  const storeObject = (path: string, mime = PDF, size = 2048) =>
    service(() =>
      db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint, 'mimetype', $4::text))", [BUCKET, path, size, mime]),
    );
  const register = (userId: string, path: string, mime = PDF, size = 2048) =>
    service(() => db.query('select public.pp_register_upload($1, $2, $3, $4, $5)', [userId, path, sha(path), mime, size]));
  const addFile = (userId: string, enrollment: string, fileId: string, path: string, name: string, kind = 'plan', minors = true) =>
    as(userId, () => db.query('select public.pp_add_file($1, $2, $3, $4, $5, $6)', [enrollment, fileId, path, name, kind, minors]));
  const uploadFile = async (userId: string, enrollment: string, opts: { ext?: string; mime?: string; size?: number; minors?: boolean; kind?: string } = {}) => {
    const ext = opts.ext ?? 'pdf';
    const mime = opts.mime ?? PDF;
    const fileId = randomUUID();
    const path = `${enrollment}/${fileId}.${ext}`;
    await storeObject(path, mime, opts.size ?? 2048);
    await register(userId, path, mime, opts.size ?? 2048);
    await addFile(userId, enrollment, fileId, path, `reja-${fileId.slice(0, 4)}.${ext}`, opts.kind ?? 'plan', opts.minors ?? true);
    return { fileId, path };
  };
  const visibleFiles = (userId: string) => as(userId, () => db.query<{ id: string }>('select id from public.pp_files').then((r) => r.map((x) => x.id)));

  const approvedRubric = async (adminId: string) => {
    const rubric = await one<{ id: string }>("select id from public.pp_rubrics where code = 'practice-core' and version = 1");
    await as(adminId, () => db.query('select public.pp_approve_rubric($1, $2)', [rubric.id, 'Mezonlar kafedra ekspertlari bilan ko‘rib chiqildi va tasdiqlandi (2026).']));
    return rubric.id;
  };
  const saveAssessment = (userId: string, enrollment: string, revision: number | null, rubric: string, scores: Record<string, unknown>, summary = 'Talaba amaliyotni yaxshi darajada o‘tdi, dars rejalari puxta.') =>
    as(userId, () =>
      one<{ r: number }>('select public.pp_save_assessment($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7) as r', [
        enrollment,
        revision,
        rubric,
        JSON.stringify(scores),
        JSON.stringify({ reflection: 'Refleksiya chuqur.' }),
        summary,
        'Sinfni boshqarish usullarini kengaytiring.',
      ]).then((r) => r.r),
    );
  const saveReport = (userId: string, enrollment: string, revision: number | null, sections: Record<string, unknown>) =>
    as(userId, () => one<{ r: number }>('select public.pp_save_report($1, $2, $3::jsonb) as r', [enrollment, revision, JSON.stringify(sections)]).then((r) => r.r));
  const fullReport = {
    summary: 'Amaliyot 12-maktabda 4-A sinfda o‘tdi, rahbar bilan haftalik uchrashuvlar.',
    activities: 'Darslar kuzatildi, uchta dars mustaqil o‘tildi, ko‘rgazmali qurollar tayyorlandi.',
    conclusions: 'Rejalashtirish ko‘nikmasi oshdi, sinfni boshqarish ustida ishlash kerak.',
  };
  const acceptedReport = async (s: Setup) => {
    const revision = await saveReport(s.student, s.enrollment, null, fullReport);
    const report = await one<{ id: string }>('select id from public.pp_reports where enrollment_id = $1', [s.enrollment]);
    const submittedRevision = await submit(s.student, 'report', report.id, revision);
    await review(s.expert, 'report', report.id, submittedRevision, 'accepted');
    return report.id;
  };

  // ---------------------------------------------------------------------------------------------------------------
  describe('Admin: joylar, davrlar, biriktirish, topshiriqlar, sozlama', () => {
    it('Admin amaliyot joyini yaratadi va tahrirlaydi; talaba va Expert yarata olmaydi; noto‘g‘ri nom rad etiladi', async () => {
      const w = await world();
      const save = (userId: string, id: string | null, name: string) =>
        as(userId, () => one<{ id: string }>('select public.pp_save_place($1, $2, $3, $4, $5, true) as id', [id, name, 'Toshkent', 'Chilonzor', '1-ko‘cha']).then((r) => r.id));
      const id = await save(w.admin, null, '12-umumta’lim maktabi');
      await save(w.admin, id, '12-maktab');
      expect((await rowOf<{ name: string }>('pp_places', id)).name).toBe('12-maktab');
      for (const who of [w.student, w.expert]) expect((await expectFailure(db, () => save(who, null, 'Maktab'))).code).toBe(NOT_FOUND);
      const bad = await expectFailure(db, () => save(w.admin, null, 'x'));
      expect([bad.code, bad.hint]).toEqual([INVALID, 'name']);
      expect(await audit('practice.place_saved')).toBe(2);
    });

    it('davr: o‘quv yili, sanalar va talablar tekshiriladi; eski versiyadan yozib bo‘lmaydi', async () => {
      const w = await world();
      for (const [fields, hint] of [
        [{ year: '2026-2028' }, 'academicYear'],
        [{ year: '26-27' }, 'academicYear'],
        [{ starts: '2026-10-10', ends: '2026-10-01' }, 'endsOn'],
        [{ courses: [7] }, 'courseYears'],
        [{ req: { unknown: 1 } }, 'requirements'],
        [{ req: { min_diary_days: 'ko‘p' } }, 'requirements'],
        [{ title: 'ab' }, 'title'],
      ] as const) {
        const failure = await expectFailure(db, () => savePeriod(w.admin, fields as Parameters<typeof savePeriod>[1]));
        expect([failure.code, failure.hint]).toEqual([INVALID, hint]);
      }
      const created = await savePeriod(w.admin);
      const updated = await savePeriod(w.admin, { id: created.id, revision: created.revision, title: 'Yangi nom: amaliyot' });
      expect(updated.revision).toBe(created.revision + 1);
      const stale = await expectFailure(db, () => savePeriod(w.admin, { id: created.id, revision: created.revision }));
      expect([stale.code, stale.hint]).toEqual([INVALID_STATE, 'revision']);
      expect((await expectFailure(db, () => savePeriod(w.expert))).code).toBe(NOT_FOUND);
    });

    it('davr holati: qoralama → ochiq → yopiq → (qayta ochiq) → arxiv; boshqa o‘tishlar rad etiladi; arxiv o‘zgarmaydi', async () => {
      const w = await world();
      const p = await savePeriod(w.admin);
      expect((await expectFailure(db, () => setStatus(w.admin, p.id, 'closed'))).hint).toBe('status');
      await setStatus(w.admin, p.id, 'open');
      await setStatus(w.admin, p.id, 'closed');
      await setStatus(w.admin, p.id, 'open');
      await setStatus(w.admin, p.id, 'closed');
      await setStatus(w.admin, p.id, 'archived');
      expect((await expectFailure(db, () => setStatus(w.admin, p.id, 'open'))).code).toBe(INVALID_STATE);
      const revision = (await rowOf('pp_periods', p.id)).revision;
      expect((await expectFailure(db, () => savePeriod(w.admin, { id: p.id, revision }))).hint).toBe('status');
      expect((await expectFailure(db, () => setStatus(w.student, p.id, 'open'))).code).toBe(NOT_FOUND);
      expect(await audit('practice.period_status')).toBe(5);
    });

    it('biriktirish username bo‘yicha: faqat davrga mos talaba; takror — rad; rahbar talabani qamrashi shart', async () => {
      const w = await world();
      const p = await savePeriod(w.admin, { inst: w.inst });
      const id = await enroll(w.admin, p.id, w.student, w.expert);
      expect((await rowOf<{ supervisor_id: string; study_form: string }>('pp_enrollments', id)).supervisor_id).toBe(w.expert);
      expect((await expectFailure(db, () => enroll(w.admin, p.id, w.student))).hint).toBe('duplicate');
      // Boshqa muassasa, boshqa kurs, talaba bo'lmagan foydalanuvchi.
      for (const who of [w.outsider, w.student3, w.expert2]) expect((await expectFailure(db, () => enroll(w.admin, p.id, who))).hint).toBe('username');
      // Biriktirilmagan Expert rahbar bo'la olmaydi.
      expect((await expectFailure(db, () => enroll(w.admin, p.id, w.student2, w.expert2))).hint).toBe('supervisor');
      expect((await expectFailure(db, () => enroll(w.expert, p.id, w.student2))).code).toBe(NOT_FOUND);
    });

    it('guruh bo‘yicha biriktirish: mos talabalar qo‘shiladi, allaqachon biriktirilgan va boshqa kurs o‘tkazib yuboriladi', async () => {
      const w = await world();
      const p = await savePeriod(w.admin, { inst: w.inst, courses: [4] });
      await enroll(w.admin, p.id, w.student);
      const group = (course: number | null, groupName: string | null, supervisor: string | null) =>
        as(w.admin, () =>
          one<{ added: number; skipped: number }>('select * from public.pp_enroll_group($1, $2, $3::smallint, $4, $5, null, $6)', [p.id, w.inst, course, groupName, 'part_time', supervisor]),
        );
      const result = await group(null, null, w.expert);
      // student — allaqachon, student3 — 3-kurs (davr 4-kurs uchun) => o'tkazib yuboriladi; student2 qo'shiladi.
      expect(result).toEqual({ added: 1, skipped: 2 });
      const rows = await db.query<{ student_id: string; supervisor_id: string | null; study_form: string }>(
        'select student_id, supervisor_id, study_form from public.pp_enrollments where period_id = $1 order by id',
        [p.id],
      );
      expect(rows.map((r) => r.student_id)).toEqual([w.student, w.student2]);
      expect(rows[1]).toMatchObject({ supervisor_id: w.expert, study_form: 'part_time' });
      expect(await group(4, 'B-41', null)).toEqual({ added: 0, skipped: 2 });
      expect((await expectFailure(db, () => group(9, null, null))).hint).toBe('courseYear');
      expect((await expectFailure(db, () => group(null, null, w.student2))).hint).toBe('supervisor');
    });

    it('biriktirishni tahrirlash: eski versiya rad etiladi; «yakunlangan» holat faqat baho tasdiqlanganda', async () => {
      const s = await setup();
      const update = (revision: number, status: string, supervisor: string | null = s.expert) =>
        as(s.admin, () =>
          one<{ r: number }>("select public.pp_update_enrollment($1, $2, null, '14-maktab', '3-B', 'Mentor', 'O‘qituvchi', 'evening', $3, $4) as r", [s.enrollment, revision, supervisor, status]).then(
            (r) => r.r,
          ),
        );
      const revision = await update(1, 'active');
      expect(revision).toBe(2);
      expect((await rowOf<{ study_form: string; place_other: string }>('pp_enrollments', s.enrollment)).study_form).toBe('evening');
      expect((await expectFailure(db, () => update(1, 'active'))).hint).toBe('revision');
      expect((await expectFailure(db, () => update(revision, 'completed'))).hint).toBe('status');
      expect((await expectFailure(db, () => update(revision, 'active', s.expert2))).hint).toBe('supervisor');
    });

    it('topshiriq: muddat davr ichida; Admin yaratadi, boshqalar yo‘q', async () => {
      const s = await setup();
      const save = (userId: string, due: string | null) =>
        as(userId, () => one<{ id: string }>("select public.pp_save_task(null, $1, 'Dars ishlanmasi', 'Bitta dars rejasini yuklang', 'document', $2::date, true, 'active') as id", [s.period, due]));
      await save(s.admin, daysAgo(-5));
      expect((await expectFailure(db, () => save(s.admin, '2020-01-01'))).hint).toBe('dueOn');
      expect((await expectFailure(db, () => save(s.expert, null))).code).toBe(NOT_FOUND);
      // Talaba davrdagi topshiriqni ko'radi.
      expect(await as(s.student, () => db.query('select id from public.pp_tasks')).then((r) => r.length)).toBe(1);
      expect(await as(s.outsider, () => db.query('select id from public.pp_tasks')).then((r) => r.length)).toBe(0);
    });

    it('sozlama: faqat settings.manage; chegaralar tekshiriladi; o‘qish faol foydalanuvchiga', async () => {
      const w = await world();
      const set = (userId: string, maxFile: number) => as(userId, () => db.query('select public.pp_set_settings(true, true, $1, 52428800, 50)', [maxFile]));
      await set(w.admin, 10485760);
      const settings = await as(w.student, () => one<{ max_file_bytes: string | number; video_enabled: boolean }>('select * from public.pp_settings()'));
      expect([Number(settings.max_file_bytes), settings.video_enabled]).toEqual([10485760, true]);
      expect((await expectFailure(db, () => set(w.admin, 10))).hint).toBe('maxFile');
      expect((await expectFailure(db, () => set(w.expert, 10485760))).code).toBe(NOT_FOUND);
      expect(await audit('settings.practice_changed')).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('ko‘rinish: talaba faqat o‘zini, rahbar faqat o‘z talabalarini', () => {
    it('qoralama davr talabaga ko‘rinmaydi; ochilgach ko‘rinadi; begona talaba hech narsani ko‘rmaydi', async () => {
      const w = await world();
      const p = await savePeriod(w.admin, { inst: w.inst });
      await enroll(w.admin, p.id, w.student, w.expert);
      const periods = (userId: string) => as(userId, () => db.query('select id from public.pp_periods')).then((r) => r.length);
      expect(await periods(w.student)).toBe(0);
      expect(await periods(w.expert)).toBe(0);
      expect(await periods(w.admin)).toBe(1);
      await setStatus(w.admin, p.id, 'open');
      expect(await periods(w.student)).toBe(1);
      expect(await periods(w.expert)).toBe(1);
      expect(await periods(w.student2)).toBe(0);
      expect(await periods(w.expert2)).toBe(0);
    });

    it('biriktirish: talaba o‘zini, rahbar o‘zinikini; biriktirish bekor qilinsa rahbar darhol ko‘rmaydi', async () => {
      const s = await setup();
      const other = await enroll(s.admin, s.period, s.student2, null);
      const ids = (userId: string) => as(userId, () => db.query<{ id: string }>('select id from public.pp_enrollments order by id').then((r) => r.map((x) => x.id)));
      expect(await ids(s.student)).toEqual([s.enrollment]);
      expect(await ids(s.student2)).toEqual([other]);
      expect(await ids(s.expert)).toEqual([s.enrollment]);
      expect(await ids(s.expert2)).toEqual([]);
      expect((await ids(s.admin)).sort()).toEqual([s.enrollment, other].sort());
      await db.query("update public.expert_assignments set revoked_at = now(), revoked_by = $2 where expert_id = $1 and module_code = 'practice_portfolio'", [s.expert, s.admin]);
      expect(await ids(s.expert)).toEqual([]);
    });

    it('TOTP yoqilgan talaba kodni kiritmaguncha (aal1) o‘z amaliyotini ko‘rmaydi va yoza olmaydi', async () => {
      const s = await setup();
      await enrollTotp(db, s.student);
      expect(await as(s.student, () => db.query('select id from public.pp_enrollments'), 'aal1').then((r) => r.length)).toBe(0);
      expect((await expectFailure(db, () => as(s.student, () => db.query("select public.pp_save_entry($1, null, null, current_date, '', 'faoliyat matni', '', '', '')", [s.enrollment]), 'aal1'))).code).toBe(NOT_FOUND);
    });

    it('jadvallarga to‘g‘ridan-to‘g‘ri yozish taqiqlangan (faqat funksiyalar orqali); anon funksiyani chaqira olmaydi', async () => {
      const s = await setup();
      for (const sql of [
        "insert into public.pp_entries (enrollment_id, entry_date) values ($1, current_date)",
        "update public.pp_enrollments set status = 'completed' where id = $1",
        'delete from public.pp_comments where enrollment_id = $1',
      ]) {
        expect((await expectFailure(db, () => as(s.student, () => db.query(sql, [s.enrollment])))).code).toBe(DENIED);
      }
      const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select public.pp_progress($1)', [s.enrollment])));
      expect(anon.code).toBe(DENIED);
      const register = await expectFailure(db, () => as(s.student, () => db.query('select public.pp_register_upload($1, $2, $3, $4, 1)', [s.student, `${s.enrollment}/${randomUUID()}.pdf`, sha('x'), PDF])));
      expect(register.code).toBe(DENIED);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('kundalik', () => {
    it('kundalik yoziladi; bir kunga bitta; sana davr ichida va kelajakda emas; uzun matn rad etiladi', async () => {
      const s = await setup();
      const e = await saveEntry(s.student, s.enrollment);
      expect(e.revision).toBe(1);
      expect((await expectFailure(db, () => saveEntry(s.student, s.enrollment))).hint).toBe('entryDate');
      for (const date of [daysAgo(-1), daysAgo(40)]) expect((await expectFailure(db, () => saveEntry(s.student, s.enrollment, { date }))).hint).toBe('entryDate');
      expect((await expectFailure(db, () => saveEntry(s.student, s.enrollment, { date: daysAgo(2), activities: longText(4001) }))).hint).toBe('activities');
      const updated = await saveEntry(s.student, s.enrollment, { id: e.id, revision: e.revision, reflection: 'Yangilangan xulosa' });
      expect(updated.revision).toBe(2);
      expect((await expectFailure(db, () => saveEntry(s.student, s.enrollment, { id: e.id, revision: 1 }))).hint).toBe('revision');
      // Boshqa talaba bu biriktirishga yoza olmaydi.
      expect((await expectFailure(db, () => saveEntry(s.student2, s.enrollment, { date: daysAgo(3) }))).code).toBe(NOT_FOUND);
    });

    it('«bugun» — Toshkent sanasi, server vaqt zonasidan qat’i nazar (20261207190000_tashkent_today)', async () => {
      const s = await setup();
      const { today, tomorrow } = await one<{ today: string; tomorrow: string }>(
        "select ((now() at time zone 'Asia/Tashkent')::date)::text as today, ((now() at time zone 'Asia/Tashkent')::date + 1)::text as tomorrow",
      );
      // UTC−12: `current_date` Toshkentdan bir kun orqada bo'lishi mumkin — Toshkentdagi bugungi yozuv baribir qabul qilinadi.
      await db.query("set local timezone = 'Etc/GMT+12'");
      expect((await saveEntry(s.student, s.enrollment, { date: today })).revision).toBe(1);
      // UTC+14: `current_date` Toshkentdan bir kun oldinda bo'lishi mumkin — Toshkentdagi ertangi sana baribir rad etiladi.
      await db.query("set local timezone = 'Pacific/Kiritimati'");
      expect((await expectFailure(db, () => saveEntry(s.student, s.enrollment, { date: tomorrow }))).hint).toBe('entryDate');
      await db.query("set local timezone = 'UTC'");
    });

    it('qoralama rahbar va Adminga ko‘rinmaydi; yuborilgach ko‘rinadi; bo‘sh kundalik yuborilmaydi', async () => {
      const s = await setup();
      const e = await saveEntry(s.student, s.enrollment, { activities: 'qisqa' });
      const count = (userId: string) => as(userId, () => db.query('select id from public.pp_entries')).then((r) => r.length);
      expect([await count(s.student), await count(s.expert), await count(s.admin)]).toEqual([1, 0, 0]);
      expect((await expectFailure(db, () => submit(s.student, 'entry', e.id, e.revision))).hint).toBe('incomplete');
      const full = await saveEntry(s.student, s.enrollment, { id: e.id, revision: e.revision });
      await submit(s.student, 'entry', full.id, full.revision);
      expect([await count(s.student), await count(s.expert), await count(s.admin), await count(s.expert2)]).toEqual([1, 1, 1, 0]);
      expect((await rowOf<{ status: string; submitted_at: string | null }>('pp_entries', e.id)).status).toBe('submitted');
    });

    it('rahbar sabab bilan qaytaradi (izoh talabaga ko‘rinadi), talaba tuzatib qayta yuboradi, rahbar tasdiqlaydi', async () => {
      const s = await setup();
      const e = await submittedEntry(s);
      expect((await expectFailure(db, () => saveEntry(s.student, s.enrollment, { id: e.id, revision: e.revision }))).hint).toBe('status');
      expect((await expectFailure(db, () => review(s.expert, 'entry', e.id, e.revision, 'returned', null))).hint).toBe('note');
      await review(s.expert, 'entry', e.id, e.revision, 'returned', 'Kuzatuv natijalarini batafsilroq yozing.');
      const returned = await rowOf<{ status: string; revision: number; decision_note: string }>('pp_entries', e.id);
      expect(returned).toMatchObject({ status: 'returned', decision_note: 'Kuzatuv natijalarini batafsilroq yozing.' });
      const comments = await as(s.student, () => db.query<{ body: string }>('select body from public.pp_comments'));
      expect(comments.map((c) => c.body)).toEqual(['Kuzatuv natijalarini batafsilroq yozing.']);
      const fixed = await saveEntry(s.student, s.enrollment, { id: e.id, revision: returned.revision });
      const resubmitted = await submit(s.student, 'entry', e.id, fixed.revision);
      await review(s.expert, 'entry', e.id, resubmitted, 'accepted');
      expect((await rowOf('pp_entries', e.id)).status).toBe('accepted');
      expect((await expectFailure(db, () => review(s.expert, 'entry', e.id, resubmitted + 1, 'accepted'))).hint).toBe('status');
      const events = await as(s.student, () => db.query<{ event: string }>("select event from public.pp_events where target_type = 'entry' order by seq"));
      expect(events.map((x) => x.event)).toEqual(['entry_created', 'submitted', 'returned', 'submitted', 'accepted']);
    });

    it('biriktirilmagan Expert ko‘rib chiqa olmaydi; talaba o‘z ishini baholay olmaydi; eski versiya bilan qaror rad etiladi', async () => {
      const s = await setup();
      const e = await submittedEntry(s);
      expect((await expectFailure(db, () => review(s.expert2, 'entry', e.id, e.revision, 'accepted'))).code).toBe(NOT_FOUND);
      expect((await expectFailure(db, () => review(s.student, 'entry', e.id, e.revision, 'accepted'))).code).toBe(OWN);
      expect((await expectFailure(db, () => review(s.admin, 'entry', e.id, e.revision - 1, 'accepted'))).hint).toBe('revision');
      await review(s.admin, 'entry', e.id, e.revision, 'accepted');
    });

    it('davr yopilsa talaba yoza olmaydi (ma’lumot saqlanadi); qayta ochilsa davom etadi', async () => {
      const s = await setup();
      await saveEntry(s.student, s.enrollment);
      await setStatus(s.admin, s.period, 'closed');
      expect((await expectFailure(db, () => saveEntry(s.student, s.enrollment, { date: daysAgo(2) }))).hint).toBe('period');
      expect(await as(s.student, () => db.query('select id from public.pp_entries')).then((r) => r.length)).toBe(1);
      await setStatus(s.admin, s.period, 'open');
      await saveEntry(s.student, s.enrollment, { date: daysAgo(2) });
    });

    it('faqat qoralama o‘chiriladi (yumshoq); yuborilgan kundalik o‘chirilmaydi; jadvaldan o‘chirish taqiqlangan', async () => {
      const s = await setup();
      const draft = await saveEntry(s.student, s.enrollment, { date: daysAgo(2) });
      const sent = await submittedEntry(s);
      await as(s.student, () => db.query("select public.pp_delete_draft('entry', $1)", [draft.id]));
      expect((await rowOf<{ deleted_at: string | null }>('pp_entries', draft.id)).deleted_at).not.toBeNull();
      expect((await expectFailure(db, () => as(s.student, () => db.query("select public.pp_delete_draft('entry', $1)", [sent.id])))).hint).toBe('status');
      // O'chirilgan kun qayta yoziladi.
      await saveEntry(s.student, s.enrollment, { date: daysAgo(2) });
      expect((await expectFailure(db, () => db.query('delete from public.pp_entries where id = $1', [sent.id]))).code).toBe(SQLSTATE.restrictViolation);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('darslar va topshiriqlar', () => {
    const saveLesson = (userId: string, enrollment: string, kind: string, planRef: string | null = null) =>
      as(userId, () =>
        one<{ id: string; revision: number }>(
          "select * from public.pp_save_lesson($1, null, null, $2, $3::date, '4-A', 'Ona tili', 'Ot so‘z turkumi', 'Kuzatuvchi', 'Dars bosqichlari yozildi va tahlil qilindi.', 'Tahlil', '', $4)",
          [enrollment, kind, daysAgo(1), planRef],
        ),
      );
    const ilLesson = (author: string, reviewer: string, status = 'approved') =>
      one<{ id: string }>(
        "insert into public.il_lessons (author_id, title, grade, subjects, status, submitted_at, reviewed_by, reviewed_at) values ($1, 'Ot so‘z turkumi: interfaol dars', 4, array['mathematics','natural_science'], $2, case when $2 = 'draft' then null else now() end, case when $2 = 'approved' then $3::uuid end, case when $2 = 'approved' then now() end) returning id",
        [author, status, reviewer],
      ).then((r) => r.id);

    it('kuzatilgan va o‘tilgan dars; o‘tilgan darsga I modulidagi o‘z rejasi bog‘lanadi (nomi nusxalanadi); begona reja rad etiladi', async () => {
      const s = await setup();
      await saveLesson(s.student, s.enrollment, 'observed');
      const plan = await ilLesson(s.student, s.admin);
      const taught = await saveLesson(s.student, s.enrollment, 'taught', plan);
      expect(await rowOf<{ plan_module: string; plan_title: string }>('pp_lessons', taught.id)).toMatchObject({
        plan_module: 'innovative_lessons',
        plan_title: 'Ot so‘z turkumi: interfaol dars',
      });
      const foreign = await ilLesson(s.student2, s.admin);
      expect((await expectFailure(db, () => saveLesson(s.student, s.enrollment, 'taught', foreign))).hint).toBe('plan');
      expect((await expectFailure(db, () => saveLesson(s.student, s.enrollment, 'observed', plan))).hint).toBe('plan');
      expect((await expectFailure(db, () => saveLesson(s.student, s.enrollment, 'lecture'))).hint).toBe('kind');
      const revision = await submit(s.student, 'lesson', taught.id, taught.revision);
      await review(s.expert, 'lesson', taught.id, revision, 'accepted');
    });

    const createTask = async (s: Setup, status = 'active', due: string | null = daysAgo(-5)) =>
      as(s.admin, () =>
        one<{ id: string }>("select public.pp_save_task(null, $1, 'Dars ishlanmasi', 'Bitta dars rejasini yuklang', 'document', $2::date, true, $3) as id", [s.period, due, status]).then((r) => r.id),
      );
    const saveSubmission = (userId: string, task: string, revision: number | null, body = 'Dars ishlanmasi ilova qilindi.') =>
      as(userId, () => one<{ id: string; revision: number; attempt: number }>('select * from public.pp_save_submission($1, $2, $3)', [task, revision, body]));

    it('topshiriq javobi: qaytarilgan urinish tarixda qoladi, tuzatish yangi urinish ochadi va fayllar ko‘chadi', async () => {
      const s = await setup();
      const task = await createTask(s);
      const first = await saveSubmission(s.student, task, null);
      expect(first.attempt).toBe(1);
      expect((await expectFailure(db, () => saveSubmission(s.student, task, null))).hint).toBe('revision');
      const file = await uploadFile(s.student, s.enrollment);
      await as(s.student, () => db.query("select public.pp_attach('submission', $1, $2)", [first.id, file.fileId]));
      const sent = await submit(s.student, 'submission', first.id, first.revision);
      expect((await expectFailure(db, () => saveSubmission(s.student, task, sent))).hint).toBe('status');
      await review(s.expert, 'submission', first.id, sent, 'returned', 'Baholash mezonlarini qo‘shing.');
      const returned = await rowOf<{ revision: number }>('pp_submissions', first.id);
      const second = await saveSubmission(s.student, task, returned.revision, 'Mezonlar qo‘shildi.');
      expect(second.attempt).toBe(2);
      expect(await db.query('select file_id from public.pp_attachments where target_id = $1', [second.id]).then((r) => r.length)).toBe(1);
      expect((await rowOf<{ status: string; body: string }>('pp_submissions', first.id))).toMatchObject({ status: 'returned', body: 'Dars ishlanmasi ilova qilindi.' });
      const sent2 = await submit(s.student, 'submission', second.id, second.revision);
      await review(s.expert, 'submission', second.id, sent2, 'accepted');
      const progress = await as(s.student, () => one<{ p: Record<string, unknown> }>('select public.pp_progress($1) as p', [s.enrollment]).then((r) => r.p));
      expect(progress).toMatchObject({ tasks_required: 1, tasks_accepted: 1, tasks_overdue: 0 });
    });

    it('yopilgan topshiriqqa javob yozilmaydi; boshqa davr topshirig‘iga javob — topilmadi', async () => {
      const s = await setup();
      const closed = await createTask(s, 'closed');
      expect((await expectFailure(db, () => saveSubmission(s.student, closed, null))).hint).toBe('task');
      const otherPeriod = await savePeriod(s.admin, { title: 'Boshqa amaliyot davri' });
      await setStatus(s.admin, otherPeriod.id, 'open');
      const foreignTask = await as(s.admin, () =>
        one<{ id: string }>("select public.pp_save_task(null, $1, 'Boshqa topshiriq', '', 'other', null, true, 'active') as id", [otherPeriod.id]).then((r) => r.id),
      );
      expect((await expectFailure(db, () => saveSubmission(s.student, foreignTask, null))).code).toBe(NOT_FOUND);
    });

    it('muddati o‘tgan va bajarilmagan majburiy topshiriq rivojlanishda va statistikada ko‘rinadi', async () => {
      const s = await setup();
      await createTask(s, 'active', daysAgo(2));
      const progress = await as(s.expert, () => one<{ p: Record<string, number> }>('select public.pp_progress($1) as p', [s.enrollment]).then((r) => r.p));
      expect(progress.tasks_overdue).toBe(1);
      const stats = await as(s.admin, () => db.query<{ tasks_overdue: string }>('select * from public.pp_stats($1)', [s.period]));
      expect(stats.map((r) => Number(r.tasks_overdue))).toEqual([1]);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('fayllar (yopiq Storage, server tekshiruvi)', () => {
    it('server qayd etgan yuklash talaba nomidan qo‘shiladi; boshqa foydalanuvchi yuklashi va noto‘g‘ri nom rad etiladi', async () => {
      const s = await setup();
      const { fileId } = await uploadFile(s.student, s.enrollment);
      expect(await rowOf<{ sha256: string; mime_type: string; uploaded_by: string }>('pp_files', fileId)).toMatchObject({ mime_type: PDF, uploaded_by: s.student });
      const otherId = randomUUID();
      const otherPath = `${s.enrollment}/${otherId}.pdf`;
      await storeObject(otherPath);
      // Server boshqa talaba nomidan bu amaliyot papkasiga yuklashni qayd eta olmaydi.
      expect((await expectFailure(db, () => register(s.student2, otherPath))).hint).toBe('file');
      expect((await expectFailure(db, () => addFile(s.student, s.enrollment, otherId, otherPath, 'reja.pdf'))).code).toBe(NOT_FOUND);
      const thirdId = randomUUID();
      const thirdPath = `${s.enrollment}/${thirdId}.pdf`;
      await storeObject(thirdPath);
      await register(s.student, thirdPath);
      expect((await expectFailure(db, () => addFile(s.student, s.enrollment, thirdId, thirdPath, 'reja.docx'))).hint).toBe('fileName');
      // Hajm yoki tur Storage metama'lumotiga mos kelmasa — qayd etilmaydi.
      const badPath = `${s.enrollment}/${randomUUID()}.pdf`;
      await storeObject(badPath, PDF, 100);
      expect((await expectFailure(db, () => register(s.student, badPath, PDF, 2048))).hint).toBe('file');
      expect(await audit('practice.file_added')).toBe(1);
    });

    it('video alohida yoqiladi va o‘z chegarasiga ega; pp_can_upload holatni aks ettiradi', async () => {
      const s = await setup();
      const canUpload = (userId: string, video: boolean) => as(userId, () => one<{ ok: boolean }>('select public.pp_can_upload($1, $2) as ok', [s.enrollment, video]).then((r) => r.ok));
      expect([await canUpload(s.student, false), await canUpload(s.student, true), await canUpload(s.student2, false)]).toEqual([true, false, false]);
      const videoId = randomUUID();
      const videoPath = `${s.enrollment}/${videoId}.mp4`;
      await storeObject(videoPath, 'video/mp4', 4096);
      await register(s.student, videoPath, 'video/mp4', 4096);
      expect((await expectFailure(db, () => addFile(s.student, s.enrollment, videoId, videoPath, 'dars.mp4', 'video'))).hint).toBe('video');
      await as(s.admin, () => db.query('select public.pp_set_settings(true, true, 20971520, 52428800, 100)'));
      expect(await canUpload(s.student, true)).toBe(true);
      await addFile(s.student, s.enrollment, videoId, videoPath, 'dars.mp4', 'video');
      // E'lon qilingan o'lcham chegaradan katta bo'lsa — Storage'ga yozilmasdan oldin rad etiladi.
      const sized = (video: boolean, size: number) => as(s.student, () => one<{ ok: boolean }>('select public.pp_can_upload($1, $2, $3) as ok', [s.enrollment, video, size]).then((r) => r.ok));
      expect([await sized(false, 20971520), await sized(false, 20971521), await sized(true, 52428800), await sized(true, 52428801)]).toEqual([true, false, true, false]);
      // Sozlama bucket chegarasidan (50 MiB) oshmaydi.
      for (const args of [[104857600, 52428800], [20971520, 2147483648]]) {
        expect((await expectFailure(db, () => as(s.admin, () => db.query('select public.pp_set_settings(true, true, $1, $2, 100)', args))))).toMatchObject({ code: '22023' });
      }
      await setStatus(s.admin, s.period, 'closed');
      expect(await canUpload(s.student, false)).toBe(false);
    });

    it('voyaga yetmaganlar belgisi: belgilanmagan fayl rahbarga ko‘rinmaydi (Adminga ko‘rinadi); rahbar yopadi, faqat Admin ochadi', async () => {
      const s = await setup();
      const hidden = await uploadFile(s.student, s.enrollment, { minors: false, ext: 'jpg', mime: 'image/jpeg', kind: 'photo' });
      expect(await visibleFiles(s.expert)).toEqual([]);
      expect(await visibleFiles(s.admin)).toEqual([hidden.fileId]);
      await as(s.student, () => db.query("select public.pp_update_file($1, 'photo', true)", [hidden.fileId]));
      expect(await visibleFiles(s.expert)).toEqual([hidden.fileId]);
      await as(s.expert, () => db.query("select public.pp_flag_file($1, true, 'Rasmda o‘quvchilar yuzi ko‘rinadi')", [hidden.fileId]));
      expect(await visibleFiles(s.expert)).toEqual([]);
      expect(await visibleFiles(s.student)).toEqual([hidden.fileId]);
      expect((await expectFailure(db, () => as(s.expert, () => db.query("select public.pp_flag_file($1, false, 'Qayta ochish so‘rovi')", [hidden.fileId])))).code).toBe(NOT_FOUND);
      await as(s.admin, () => db.query("select public.pp_flag_file($1, false, 'Rasm almashtirildi, ochildi')", [hidden.fileId]));
      expect(await visibleFiles(s.expert)).toEqual([hidden.fileId]);
      // Storage obyekti ham shu qoidaga bo'ysunadi.
      const objects = (userId: string) => as(userId, () => db.query('select name from storage.objects where bucket_id = $1', [BUCKET])).then((r) => r.length);
      expect([await objects(s.student), await objects(s.expert), await objects(s.student2), await objects(s.expert2)]).toEqual([1, 1, 0, 0]);
    });

    it('yuborilgan ishga biriktirilgan fayl olib tashlanmaydi; erkin fayl olib tashlanadi va obyektni uni yuklagan o‘chiradi', async () => {
      const s = await setup();
      const attached = await uploadFile(s.student, s.enrollment);
      const free = await uploadFile(s.student, s.enrollment);
      const e = await saveEntry(s.student, s.enrollment);
      await as(s.student, () => db.query("select public.pp_attach('entry', $1, $2)", [e.id, attached.fileId]));
      await submit(s.student, 'entry', e.id, e.revision);
      const remove = (userId: string, file: string) => as(userId, () => one<{ p: string }>('select public.pp_remove_file($1) as p', [file]).then((r) => r.p));
      expect((await expectFailure(db, () => remove(s.student, attached.fileId))).hint).toBe('attached');
      expect((await expectFailure(db, () => remove(s.student2, free.fileId))).code).toBe(NOT_FOUND);
      expect(await remove(s.student, free.fileId)).toBe(free.path);
      expect(await visibleFiles(s.student)).toEqual([attached.fileId]);
      const deleted = await as(s.student, () => viaStorageApi(db, () => db.query('delete from storage.objects where bucket_id = $1 and name = $2 returning name', [BUCKET, free.path])));
      expect(deleted.length).toBe(1);
      // Biriktirilgan (faol) faylning obyektini hech kim SQL orqali o'chira olmaydi.
      const kept = await as(s.student, () => viaStorageApi(db, () => db.query('delete from storage.objects where bucket_id = $1 and name = $2 returning name', [BUCKET, attached.path])));
      expect(kept.length).toBe(0);
    });

    it('fayl yozuvi o‘zgarmaydi (xesh, yo‘l) va o‘chirilmaydi', async () => {
      const s = await setup();
      const { fileId } = await uploadFile(s.student, s.enrollment);
      expect((await expectFailure(db, () => db.query("update public.pp_files set sha256 = repeat('0', 64) where id = $1", [fileId]))).code).toBe(SQLSTATE.restrictViolation);
      expect((await expectFailure(db, () => db.query('delete from public.pp_files where id = $1', [fileId]))).code).toBe(SQLSTATE.restrictViolation);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('portfolio va boshqa modullar bilan integratsiya', () => {
    it('portfolio: o‘z kundaligi va boshqa modullardagi yakunlangan ishi qo‘shiladi; begona yoki tugallanmagan ish rad etiladi', async () => {
      const s = await setup();
      const e = await submittedEntry(s);
      const save = (userId: string, type: string, source: string, module: string | null, title = 'Eng yaxshi kundalik yozuvim') =>
        as(userId, () => one<{ id: string; revision: number }>('select * from public.pp_save_portfolio_item($1, null, null, $2, $3, $4, $5, $6)', [s.enrollment, type, source, module, title, 'Izoh']));
      const fromEntry = await save(s.student, 'entry', e.id, null);
      expect((await expectFailure(db, () => save(s.student, 'entry', e.id, null))).hint).toBe('duplicate');
      const approved = await one<{ id: string }>(
        "insert into public.il_lessons (author_id, title, grade, subjects, status, submitted_at, reviewed_by, reviewed_at) values ($1, 'Tasdiqlangan reja', 4, array['mathematics','natural_science'], 'approved', now(), $2, now()) returning id",
        [s.student, s.admin],
      );
      const draft = await one<{ id: string }>(
        "insert into public.il_lessons (author_id, title, grade, subjects) values ($1, 'Qoralama reja', 4, array['mathematics','natural_science']) returning id",
        [s.student],
      );
      const items = await as(s.student, () => db.query<{ module_code: string; source_id: string; title: string }>('select * from public.pp_module_items($1)', [s.enrollment]));
      expect(items).toEqual([expect.objectContaining({ module_code: 'innovative_lessons', source_id: approved.id, title: 'Tasdiqlangan reja' })]);
      expect((await expectFailure(db, () => as(s.student2, () => db.query('select * from public.pp_module_items($1)', [s.enrollment])))).code).toBe(NOT_FOUND);
      const fromModule = await save(s.student, 'module', approved.id, 'innovative_lessons', 'Tasdiqlangan reja');
      expect((await expectFailure(db, () => save(s.student, 'module', draft.id, 'innovative_lessons'))).hint).toBe('source');
      const foreignEntry = await one<{ id: string }>("insert into public.pp_entries (enrollment_id, entry_date) values ($1, current_date) returning id", [
        await enroll(s.admin, s.period, s.student2),
      ]);
      expect((await expectFailure(db, () => save(s.student, 'entry', foreignEntry.id, null))).hint).toBe('source');
      // Tartib: ikkinchisi yuqoriga ko'tariladi.
      await as(s.student, () => db.query('select public.pp_move_portfolio_item($1, -1)', [fromModule.id]));
      const order = await as(s.student, () => db.query<{ id: string }>('select id from public.pp_portfolio_items order by position').then((r) => r.map((x) => x.id)));
      expect(order).toEqual([fromModule.id, fromEntry.id]);
      const sent = await submit(s.student, 'portfolio', fromEntry.id, fromEntry.revision);
      await review(s.expert, 'portfolio', fromEntry.id, sent, 'accepted');
      expect(await as(s.expert, () => db.query('select id from public.pp_portfolio_items')).then((r) => r.length)).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('yakuniy hisobot', () => {
    it('hisobot: noma’lum bo‘lim rad etiladi; to‘liq bo‘lmasa yuborilmaydi; har topshirishda o‘zgarmas versiya yoziladi', async () => {
      const s = await setup();
      expect((await expectFailure(db, () => saveReport(s.student, s.enrollment, null, { hack: 'x' }))).hint).toBe('sections');
      const r1 = await saveReport(s.student, s.enrollment, null, { summary: 'Qisqa' });
      const report = await one<{ id: string }>('select id from public.pp_reports where enrollment_id = $1', [s.enrollment]);
      expect(await as(s.expert, () => db.query('select id from public.pp_report_versions')).then((r) => r.length)).toBe(0);
      expect((await expectFailure(db, () => submit(s.student, 'report', report.id, r1))).hint).toBe('incomplete');
      const r2 = await saveReport(s.student, s.enrollment, r1, fullReport);
      const sent = await submit(s.student, 'report', report.id, r2);
      await review(s.expert, 'report', report.id, sent, 'returned', 'Xulosa qismini kengaytiring.');
      const returned = await rowOf<{ revision: number }>('pp_reports', report.id);
      const r3 = await saveReport(s.student, s.enrollment, returned.revision, { ...fullReport, suggestions: 'Amaliyot muddatini uzaytirish.' });
      const sent2 = await submit(s.student, 'report', report.id, r3);
      await review(s.expert, 'report', report.id, sent2, 'accepted');
      const versions = await as(s.student, () => db.query<{ version_no: number; decision: string }>('select version_no, decision from public.pp_report_versions order by version_no'));
      expect(versions).toEqual([
        { version_no: 1, decision: 'returned' },
        { version_no: 2, decision: 'accepted' },
      ]);
      const fail = await expectFailure(db, () => db.query("update public.pp_report_versions set sections = '{}' where report_id = $1", [report.id]));
      expect(fail.code).toBe(SQLSTATE.restrictViolation);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('mezonlar va baho (rasmiy natija — faqat inson tasdig‘i bilan)', () => {
    it('AI qoralama mezonlar to‘plami tasdiqlanmaguncha baholashda ishlatilmaydi; tasdiqlash ekspert xulosasini talab qiladi; tasdiqlangan to‘plam o‘zgarmaydi', async () => {
      const s = await setup();
      const rubric = await one<{ id: string; status: string; source: string }>("select id, status, source from public.pp_rubrics where code = 'practice-core'");
      expect(rubric).toMatchObject({ status: 'draft', source: 'ai_draft' });
      expect((await expectFailure(db, () => saveAssessment(s.expert, s.enrollment, null, rubric.id, allScores(3)))).hint).toBe('rubric');
      expect(await as(s.student, () => db.query('select id from public.pp_rubrics')).then((r) => r.length)).toBe(0);
      expect((await expectFailure(db, () => as(s.admin, () => db.query("select public.pp_approve_rubric($1, 'qisqa')", [rubric.id])))).hint).toBe('review');
      expect((await expectFailure(db, () => as(s.expert, () => db.query('select public.pp_approve_rubric($1, $2)', [rubric.id, longText(50)])))).code).toBe(NOT_FOUND);
      await approvedRubric(s.admin);
      expect(await as(s.student, () => db.query('select id from public.pp_rubrics')).then((r) => r.length)).toBe(1);
      expect((await expectFailure(db, () => db.query("update public.pp_rubrics set criteria = '[]' where id = $1", [rubric.id]))).code).toBe(SQLSTATE.restrictViolation);
    });

    it('yangi to‘plam: vaznlar yig‘indisi 100 va har mezonda 4 daraja; tasdiqlangan kodga yangi versiya ochiladi', async () => {
      const s = await setup();
      await approvedRubric(s.admin);
      const criteria = (weight: number) => [
        {
          code: 'skills',
          weight,
          title: { uz: 'Ko‘nikma' },
          levels: [1, 2, 3, 4].map((level) => ({ level, descriptor: { uz: `Daraja ${level} tavsifi` } })),
        },
      ];
      const save = (weight: number) =>
        as(s.admin, () => one<{ id: string }>("select public.pp_save_rubric(null, 'practice-core', $1::jsonb, $2::jsonb) as id", [JSON.stringify({ uz: 'Yangi to‘plam' }), JSON.stringify(criteria(weight))]).then((r) => r.id));
      expect((await expectFailure(db, () => save(90))).hint).toBe('criteria');
      const id = await save(100);
      expect(await rowOf<{ version: number; status: string; source: string }>('pp_rubrics', id)).toMatchObject({ version: 2, status: 'draft', source: 'manual' });
    });

    it('rahbar baholaydi → yuboradi; Admin hisobot qabul qilinmaguncha tasdiqlamaydi; qaytaradi; qayta yuborilgach tasdiqlaydi — amaliyot yakunlanadi', async () => {
      const s = await setup();
      const rubric = await approvedRubric(s.admin);
      expect((await expectFailure(db, () => saveAssessment(s.expert, s.enrollment, null, rubric, { ...allScores(3), timeliness: 5 }))).hint).toBe('scores');
      expect((await expectFailure(db, () => saveAssessment(s.expert, s.enrollment, null, rubric, { unknown: 3 }))).hint).toBe('scores');
      const partial = await saveAssessment(s.expert, s.enrollment, null, rubric, { practical_skills: 4 });
      expect((await one<{ percent: string | null }>('select percent from public.pp_assessments where enrollment_id = $1', [s.enrollment])).percent).toBeNull();
      expect((await expectFailure(db, () => as(s.expert, () => db.query('select public.pp_submit_assessment($1, $2)', [s.enrollment, partial])))).hint).toBe('incomplete');
      const full = await saveAssessment(s.expert, s.enrollment, partial, rubric, allScores(3));
      expect(Number((await one<{ percent: string }>('select percent from public.pp_assessments where enrollment_id = $1', [s.enrollment])).percent)).toBe(75);
      // Talaba qoralama va yuborilgan bahoni ko'rmaydi.
      expect(await as(s.student, () => db.query('select id from public.pp_assessments')).then((r) => r.length)).toBe(0);
      const submitted = await as(s.expert, () => one<{ r: number }>('select public.pp_submit_assessment($1, $2) as r', [s.enrollment, full]).then((r) => r.r));
      const confirm = (userId: string, revision: number, decision: string, note: string | null = null) =>
        as(userId, () => db.query('select public.pp_confirm_assessment($1, $2, $3, $4)', [s.enrollment, revision, decision, note]));
      expect((await expectFailure(db, () => confirm(s.expert, submitted, 'confirm'))).code).toBe(NOT_FOUND);
      expect((await expectFailure(db, () => confirm(s.admin, submitted, 'confirm'))).hint).toBe('report');
      expect((await expectFailure(db, () => confirm(s.admin, submitted, 'return', null))).hint).toBe('note');
      await confirm(s.admin, submitted, 'return', 'Refleksiya mezoni bo‘yicha izoh yozing.');
      const returned = await one<{ revision: number; status: string }>('select revision, status from public.pp_assessments where enrollment_id = $1', [s.enrollment]);
      expect(returned.status).toBe('returned');
      const again = await saveAssessment(s.expert, s.enrollment, returned.revision, rubric, { ...allScores(3), reflection: 4 });
      const resubmitted = await as(s.expert, () => one<{ r: number }>('select public.pp_submit_assessment($1, $2) as r', [s.enrollment, again]).then((r) => r.r));
      await acceptedReport(s);
      await confirm(s.admin, resubmitted, 'confirm');
      const final = await as(s.student, () => db.query<{ status: string; percent: string }>('select status, percent from public.pp_assessments'));
      expect(final).toEqual([{ status: 'confirmed', percent: '77.50' }]);
      expect((await rowOf('pp_enrollments', s.enrollment)).status).toBe('completed');
      expect((await expectFailure(db, () => saveAssessment(s.expert, s.enrollment, resubmitted + 1, rubric, allScores(4)))).hint).toBe('status');
      expect((await expectFailure(db, () => db.query("update public.pp_assessments set percent = 100 where enrollment_id = $1", [s.enrollment]))).code).toBe(SQLSTATE.restrictViolation);
      expect(await audit('practice.assessment_confirmed')).toBe(1);
    });

    it('o‘z amaliyotini hech kim baholay olmaydi: Expert ham talaba sifatida biriktirilgan bo‘lsa — PL003', async () => {
      const s = await setup();
      const rubric = await approvedRubric(s.admin);
      expect((await expectFailure(db, () => saveAssessment(s.student, s.enrollment, null, rubric, allScores(4)))).code).toBe(OWN);
      expect((await expectFailure(db, () => saveAssessment(s.expert2, s.enrollment, null, rubric, allScores(4)))).code).toBe(NOT_FOUND);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('izohlar, navbat, statistika, eksport', () => {
    it('izoh: talaba o‘z yuborilgan ishiga javob yozadi, tavsiya — faqat rahbar; takror va qoralamaga izoh rad etiladi; izoh o‘zgarmaydi', async () => {
      const s = await setup();
      const e = await submittedEntry(s);
      const draft = await saveEntry(s.student, s.enrollment, { date: daysAgo(3) });
      const comment = (userId: string, target: string | null, type = 'entry', kind = 'comment', body = 'Rahmat, tuzataman.') =>
        as(userId, () => one<{ id: string }>('select public.pp_add_comment($1, $2, $3, $4, $5) as id', [s.enrollment, type, target, kind, body]).then((r) => r.id));
      await comment(s.student, e.id);
      expect((await expectFailure(db, () => comment(s.student, e.id))).hint).toBe('duplicate');
      expect((await expectFailure(db, () => comment(s.student, e.id, 'entry', 'recommendation', 'Tavsiya'))).code).toBe(NOT_FOUND);
      expect((await expectFailure(db, () => comment(s.student, draft.id, 'entry', 'comment', 'Qoralama'))).code).toBe(NOT_FOUND);
      expect((await expectFailure(db, () => comment(s.student2, e.id, 'entry', 'comment', 'Begona'))).code).toBe(NOT_FOUND);
      const recommendation = await comment(s.expert, null, 'general', 'recommendation', 'Sinf rahbari bilan ko‘proq ishlang.');
      expect((await expectFailure(db, () => db.query("update public.pp_comments set body = 'boshqa' where id = $1", [recommendation]))).code).toBe(SQLSTATE.restrictViolation);
      expect(await as(s.student, () => db.query('select id from public.pp_comments')).then((r) => r.length)).toBe(2);
    });

    it('ko‘rib chiqish navbati: rahbar faqat o‘z talabalarining yuborilgan ishlarini, Admin hammasini ko‘radi', async () => {
      const s = await setup();
      await submittedEntry(s);
      const other = await enroll(s.admin, s.period, s.student2, null);
      const e2 = await saveEntry(s.student2, other);
      await submit(s.student2, 'entry', e2.id, e2.revision);
      const queue = (userId: string) => as(userId, () => db.query<{ enrollment_id: string; target_type: string; student_name: string }>('select * from public.pp_review_queue(null)'));
      expect((await queue(s.expert)).map((q) => q.enrollment_id)).toEqual([s.enrollment]);
      expect((await queue(s.admin)).length).toBe(2);
      expect(await queue(s.expert2)).toEqual([]);
      expect(await queue(s.student)).toEqual([]);
      expect((await queue(s.expert))[0]!.student_name).toBe('Karimov Bobur');
    });

    it('statistika: Admin davrdagi hammani, rahbar faqat o‘zinikini ko‘radi; eksport audit qilinadi; begona davr — topilmadi', async () => {
      const s = await setup();
      await enroll(s.admin, s.period, s.student2, null);
      const e = await submittedEntry(s);
      await review(s.expert, 'entry', e.id, e.revision, 'accepted');
      const stats = (userId: string, exportFlag = false) =>
        as(userId, () => db.query<{ student_id: string; username: string | null; entries_accepted: string | number; supervisor_name: string | null; place: string | null }>('select * from public.pp_stats($1, $2)', [s.period, exportFlag]));
      const adminRows = await stats(s.admin, true);
      expect(adminRows.length).toBe(2);
      const mine = adminRows.find((r) => r.student_id === s.student)!;
      expect([Number(mine.entries_accepted), mine.supervisor_name, mine.place]).toEqual([1, 'Rahbarov Rahbar', '12-maktab']);
      expect(mine.username).toBe(await usernameOf(s.student));
      // Rahbar loginni ko'rmaydi (faqat ism-familiya).
      expect((await stats(s.expert)).map((r) => [r.student_id, r.username])).toEqual([[s.student, null]]);
      expect(await stats(s.student)).toEqual([]);
      expect((await expectFailure(db, () => stats(s.expert2))).code).toBe(NOT_FOUND);
      expect(await audit('practice.exported')).toBe(1);
      // Audit yozadigan funksiya `stable` bo'lmasligi kerak: PostgREST uni faqat o'qish tranzaksiyasida chaqirardi.
      expect((await db.query<{ v: string }>("select provolatile as v from pg_proc where proname = 'pp_stats'"))[0]!.v).toBe('v');
    });

    it('talaba o‘z ma’lumotlarini yuklab oladi: faqat o‘ziniki, baho faqat tasdiqlangan bo‘lsa; audit yoziladi', async () => {
      const s = await setup();
      await submittedEntry(s);
      const other = await enroll(s.admin, s.period, s.student2, null);
      await saveEntry(s.student2, other, { activities: 'Ikkinchi talabaning maxfiy yozuvi, boshqalarga ko‘rinmasin.' });
      const data = await as(s.student, () => one<{ d: { practice: Array<Record<string, unknown>> } }>('select public.pp_my_export() as d').then((r) => r.d));
      expect(data.practice).toHaveLength(1);
      const first = data.practice[0]!;
      expect(first.entries).toHaveLength(1);
      expect(first.assessment).toBeNull();
      expect(JSON.stringify(data)).not.toContain('Ikkinchi talabaning');
      expect(await audit('practice.self_exported')).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('AI tayyorgarlik', () => {
    it('AI tavsiyasini faqat server yozadi; u hech qachon rasmiy emas; egasi va rahbar ko‘radi, begona — yo‘q', async () => {
      const s = await setup();
      const e = await submittedEntry(s);
      const record = () =>
        db.query<{ id: string }>("select public.pp_record_ai_feedback($1, $2, 'entry', $3, 'test-provider', 'test-model', 'diary_advice', '1', $4::jsonb) as id", [
          s.student,
          s.enrollment,
          e.id,
          JSON.stringify({ advice: 'Kuzatuvlarni aniq misollar bilan yozing.' }),
        ]);
      expect((await expectFailure(db, () => as(s.student, record))).code).toBe(DENIED);
      const [row] = await service(record);
      expect((await rowOf<{ official: boolean }>('pp_ai_feedback', row!.id)).official).toBe(false);
      expect((await expectFailure(db, () => db.query('update public.pp_ai_feedback set official = true where id = $1', [row!.id]))).code).toBe(SQLSTATE.restrictViolation);
      const seen = (userId: string) => as(userId, () => db.query('select id from public.pp_ai_feedback')).then((r) => r.length);
      expect([await seen(s.student), await seen(s.expert), await seen(s.student2), await seen(s.expert2)]).toEqual([1, 1, 0, 0]);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('qo‘shimcha chegaralar', () => {
    it('tarix (pp_events) faqat qo‘shiladi: o‘zgartirish va o‘chirish taqiqlangan', async () => {
      const s = await setup();
      const [event] = await db.query<{ id: string }>('select id from public.pp_events where enrollment_id = $1 limit 1', [s.enrollment]);
      expect((await expectFailure(db, () => db.query("update public.pp_events set event = 'boshqa' where id = $1", [event!.id]))).code).toBe(SQLSTATE.restrictViolation);
      expect((await expectFailure(db, () => db.query('delete from public.pp_events where id = $1', [event!.id]))).code).toBe(SQLSTATE.restrictViolation);
    });

    it('fayl biriktirish: begona fayl biriktirilmaydi; yuborilgan ishdan fayl ajratilmaydi; qoralamadan ajratiladi', async () => {
      const s = await setup();
      const other = await enroll(s.admin, s.period, s.student2, null);
      const foreign = await uploadFile(s.student2, other);
      const own = await uploadFile(s.student, s.enrollment);
      const e = await saveEntry(s.student, s.enrollment);
      const call = (fn: string, file: string) => as(s.student, () => db.query(`select public.${fn}('entry', $1, $2)`, [e.id, file]));
      expect((await expectFailure(db, () => call('pp_attach', foreign.fileId))).code).toBe(NOT_FOUND);
      await call('pp_attach', own.fileId);
      await call('pp_attach', own.fileId);
      expect(await db.query('select 1 from public.pp_attachments where target_id = $1', [e.id]).then((r) => r.length)).toBe(1);
      await call('pp_detach', own.fileId);
      await call('pp_attach', own.fileId);
      await submit(s.student, 'entry', e.id, e.revision);
      expect((await expectFailure(db, () => call('pp_detach', own.fileId))).hint).toBe('status');
    });

    it('qaytarilgan portfolio elementini talaba olib tashlay oladi; yuborilganini — yo‘q', async () => {
      const s = await setup();
      const e = await submittedEntry(s);
      const item = await as(s.student, () =>
        one<{ id: string; revision: number }>("select * from public.pp_save_portfolio_item($1, null, null, 'entry', $2, null, 'Kundalik', '')", [s.enrollment, e.id]),
      );
      const sent = await submit(s.student, 'portfolio', item.id, item.revision);
      const remove = () => as(s.student, () => db.query("select public.pp_delete_draft('portfolio', $1)", [item.id]));
      expect((await expectFailure(db, remove)).hint).toBe('status');
      await review(s.expert, 'portfolio', item.id, sent, 'returned', 'Boshqa ishni tanlang.');
      await remove();
      expect(await as(s.student, () => db.query('select id from public.pp_portfolio_items')).then((r) => r.length)).toBe(0);
    });

    it('rahbar talaba qoralamasini hech qanday yo‘l bilan o‘qiy olmaydi (navbat, rivojlanish, statistika)', async () => {
      const s = await setup();
      await saveEntry(s.student, s.enrollment, { activities: 'Maxfiy qoralama matni, hali yuborilmagan.' });
      expect(await as(s.expert, () => db.query('select * from public.pp_review_queue(null)'))).toEqual([]);
      const progress = await as(s.expert, () => one<{ p: { entries: unknown } }>('select public.pp_progress($1) as p', [s.enrollment]).then((r) => r.p));
      expect(progress.entries).toBeNull();
      const stats = await as(s.expert, () => db.query<{ entries_submitted: string | number }>('select * from public.pp_stats($1)', [s.period]));
      expect(stats.map((r) => Number(r.entries_submitted))).toEqual([0]);
    });

    it('izoh chastotasi cheklangan: soatiga 60 tadan ortiq izoh yozilmaydi', async () => {
      const s = await setup();
      for (let i = 0; i < 60; i += 1) {
        await db.query("insert into public.pp_comments (enrollment_id, target_type, author_id, body) values ($1, 'general', $2, $3)", [s.enrollment, s.expert, `Izoh ${i}`]);
      }
      const failure = await expectFailure(db, () => as(s.expert, () => db.query("select public.pp_add_comment($1, 'general', null, 'comment', 'Yana bir izoh')", [s.enrollment])));
      expect(failure.hint).toBe('rate');
    });

    it('qaytarilgan hisobotning ishchi nusxasi (tuzatilayotgan matn) rahbarga ko‘rinmaydi — faqat topshirilgan versiyalar', async () => {
      const s = await setup();
      const r1 = await saveReport(s.student, s.enrollment, null, fullReport);
      const report = await one<{ id: string }>('select id from public.pp_reports where enrollment_id = $1', [s.enrollment]);
      const reports = (userId: string) => as(userId, () => db.query('select id from public.pp_reports')).then((r) => r.length);
      expect(await reports(s.expert)).toBe(0);
      const sent = await submit(s.student, 'report', report.id, r1);
      expect(await reports(s.expert)).toBe(1);
      await review(s.expert, 'report', report.id, sent, 'returned', 'Xulosani kengaytiring.');
      expect(await reports(s.expert)).toBe(0);
      expect(await as(s.expert, () => db.query('select id from public.pp_report_versions')).then((r) => r.length)).toBe(1);
      expect(await reports(s.student)).toBe(1);
    });

    it('biriktirish kartochkasi: ism, joy, mentor va davr — faqat ko‘ra oladiganlarga; login qaytarilmaydi', async () => {
      const s = await setup();
      const card = (userId: string) => as(userId, () => one<{ c: Record<string, unknown> }>('select public.pp_enrollment_card($1) as c', [s.enrollment]).then((r) => r.c));
      const student = await card(s.student);
      expect(student).toMatchObject({ student_name: 'Karimov Bobur', supervisor_name: 'Rahbarov Rahbar', place_other: '12-maktab', mentor_name: 'Gulnora Sobirova', viewer: 'student' });
      expect(JSON.stringify(student)).not.toContain(await usernameOf(s.student));
      expect((await card(s.expert)).viewer).toBe('supervisor');
      expect((await card(s.admin)).viewer).toBe('admin');
      for (const who of [s.student2, s.expert2]) expect((await expectFailure(db, () => card(who))).code).toBe(NOT_FOUND);
      const experts = await as(s.admin, () => db.query<{ id: string }>('select id from public.pp_experts()'));
      expect(experts.map((e) => e.id)).toEqual([s.expert]);
      expect((await expectFailure(db, () => as(s.expert, () => db.query('select * from public.pp_experts()')))).code).toBe(NOT_FOUND);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('xavfsizlik ko‘rigi: tasdiqlanmagan baho, yopiq fayllar, vazifalar ajratilishi', () => {
    const events = (userId: string) =>
      as(userId, () => db.query<{ event: string; target_type: string | null; details: Record<string, unknown> }>('select event, target_type, details from public.pp_events where enrollment_id is not null'));
    const comments = (userId: string) => as(userId, () => db.query<{ target_type: string }>('select target_type from public.pp_comments'));

    it('talaba tasdiqlanmagan bahoni tarix va izohlar orqali ham bilmaydi; tasdiqlangach ko‘radi', async () => {
      const s = await setup();
      const rubric = await approvedRubric(s.admin);
      const revision = await saveAssessment(s.expert, s.enrollment, null, rubric, allScores(3));
      const submitted = await as(s.expert, () => one<{ r: number }>('select public.pp_submit_assessment($1, $2) as r', [s.enrollment, revision]).then((r) => r.r));
      const assessment = await one<{ id: string }>('select id from public.pp_assessments where enrollment_id = $1', [s.enrollment]);
      await as(s.expert, () => db.query("select public.pp_add_comment($1, 'assessment', $2, 'comment', 'Refleksiya bahosini muhokama qilaylik.')", [s.enrollment, assessment.id]));
      expect((await events(s.student)).filter((e) => e.target_type === 'assessment')).toEqual([]);
      expect((await comments(s.student)).filter((c) => c.target_type === 'assessment')).toEqual([]);
      const exported = await as(s.student, () => one<{ d: unknown }>('select public.pp_my_export() as d').then((r) => r.d));
      expect(JSON.stringify(exported)).not.toContain('Refleksiya bahosini');
      // Tarixda foiz yo'q (hatto rahbar uchun ham — foiz faqat baho yozuvida).
      expect((await events(s.expert)).find((e) => e.event === 'assessment_submitted')?.details).toEqual({});
      await acceptedReport(s);
      await as(s.admin, () => db.query("select public.pp_confirm_assessment($1, $2, 'confirm', null)", [s.enrollment, submitted]));
      expect((await events(s.student)).some((e) => e.event === 'assessment_confirmed')).toBe(true);
      expect((await comments(s.student)).filter((c) => c.target_type === 'assessment')).toHaveLength(1);
    });

    it('bahoni qo‘ygan Admin uni o‘zi tasdiqlay olmaydi (PL003); boshqa Admin tasdiqlaydi', async () => {
      const s = await setup();
      const admin2 = await member('admin');
      const rubric = await approvedRubric(s.admin);
      const revision = await saveAssessment(s.admin, s.enrollment, null, rubric, allScores(4));
      const submitted = await as(s.admin, () => one<{ r: number }>('select public.pp_submit_assessment($1, $2) as r', [s.enrollment, revision]).then((r) => r.r));
      await acceptedReport(s);
      const confirm = (userId: string) => as(userId, () => db.query("select public.pp_confirm_assessment($1, $2, 'confirm', null)", [s.enrollment, submitted]));
      expect((await expectFailure(db, () => confirm(s.admin))).code).toBe(OWN);
      await confirm(admin2);
      expect((await rowOf('pp_enrollments', s.enrollment)).status).toBe('completed');
    });

    it('rahbar tarixda yopiq fayllar nomini, qoralama yaratilishini va qoralama ilovalarini ko‘rmaydi', async () => {
      const s = await setup();
      const secret = await uploadFile(s.student, s.enrollment, { minors: false, ext: 'jpg', mime: 'image/jpeg', kind: 'photo' });
      const open = await uploadFile(s.student, s.enrollment);
      const draft = await saveEntry(s.student, s.enrollment, { date: daysAgo(4) });
      await as(s.student, () => db.query("select public.pp_attach('entry', $1, $2)", [draft.id, open.fileId]));
      const expertEvents = await events(s.expert);
      expect(expertEvents.filter((e) => e.target_type === 'file')).toHaveLength(1);
      expect(expertEvents.some((e) => e.event === 'entry_created')).toBe(false);
      expect(JSON.stringify(await events(s.student))).not.toContain('reja-');
      const attachments = (userId: string) => as(userId, () => db.query('select file_id from public.pp_attachments')).then((r) => r.length);
      expect([await attachments(s.student), await attachments(s.expert)]).toEqual([1, 0]);
      await submit(s.student, 'entry', draft.id, draft.revision);
      expect(await attachments(s.expert)).toBe(1);
      expect(secret.fileId).not.toBe(open.fileId);
    });

    it('rahbar yopgan faylni talaba olib tashlab, qayta yuklab rahbarga ko‘rsata olmaydi', async () => {
      const s = await setup();
      const fileId = randomUUID();
      const path = `${s.enrollment}/${fileId}.pdf`;
      await storeObject(path);
      await register(s.student, path);
      await addFile(s.student, s.enrollment, fileId, path, 'rasm.pdf');
      await as(s.expert, () => db.query("select public.pp_flag_file($1, true, 'O‘quvchilar ismi ko‘rinadi')", [fileId]));
      await as(s.student, () => db.query('select public.pp_remove_file($1)', [fileId]));
      // Xuddi shu baytlar (xesh yo'ldan hisoblanadi — shu yo'lni qayta qayd etamiz).
      await db.query('delete from private.pp_uploads where object_path = $1', [path]);
      const againId = randomUUID();
      const againPath = `${s.enrollment}/${againId}.pdf`;
      await storeObject(againPath);
      await service(() => db.query('select public.pp_register_upload($1, $2, $3, $4, $5)', [s.student, againPath, sha(path), PDF, 2048]));
      expect((await expectFailure(db, () => addFile(s.student, s.enrollment, againId, againPath, 'rasm.pdf'))).hint).toBe('hidden');
    });

    it('qaytarilgan topshiriq urinishi — tarix: qayta yuborilmaydi, fayl biriktirilmaydi va ajratilmaydi', async () => {
      const s = await setup();
      const task = await as(s.admin, () =>
        one<{ id: string }>("select public.pp_save_task(null, $1, 'Dars ishlanmasi', '', 'document', null, true, 'active') as id", [s.period]).then((r) => r.id),
      );
      const first = await as(s.student, () => one<{ id: string; revision: number }>("select * from public.pp_save_submission($1, null, 'Birinchi urinish matni')", [task]));
      const file = await uploadFile(s.student, s.enrollment);
      await as(s.student, () => db.query("select public.pp_attach('submission', $1, $2)", [first.id, file.fileId]));
      const sent = await submit(s.student, 'submission', first.id, first.revision);
      await review(s.expert, 'submission', first.id, sent, 'returned', 'Mezonlarni qo‘shing.');
      const returned = await rowOf<{ revision: number }>('pp_submissions', first.id);
      expect((await expectFailure(db, () => submit(s.student, 'submission', first.id, returned.revision))).hint).toBe('status');
      const other = await uploadFile(s.student, s.enrollment);
      expect((await expectFailure(db, () => as(s.student, () => db.query("select public.pp_attach('submission', $1, $2)", [first.id, other.fileId])))).hint).toBe('status');
      expect((await expectFailure(db, () => as(s.student, () => db.query("select public.pp_detach('submission', $1, $2)", [first.id, file.fileId])))).hint).toBe('status');
      expect((await expectFailure(db, () => as(s.student, () => db.query('select public.pp_remove_file($1)', [file.fileId])))).hint).toBe('attached');
    });

    it('yakunlangan amaliyot biriktirishi o‘zgartirilmaydi; qoralama davrdagi biriktirish talabaga ko‘rinmaydi', async () => {
      const s = await setup();
      await db.query("update public.pp_enrollments set status = 'completed' where id = $1", [s.enrollment]);
      const row = await rowOf<{ revision: number }>('pp_enrollments', s.enrollment);
      const update = () =>
        as(s.admin, () => db.query("select public.pp_update_enrollment($1, $2, null, '12-maktab', '4-A', '', '', 'full_time', $3, 'active')", [s.enrollment, row.revision, s.expert]));
      expect((await expectFailure(db, update)).hint).toBe('status');
      const draftPeriod = await savePeriod(s.admin, { title: 'Kelgusi amaliyot davri', inst: s.inst });
      const hidden = await enroll(s.admin, draftPeriod.id, s.student2, s.expert);
      expect((await expectFailure(db, () => as(s.student2, () => db.query('select public.pp_enrollment_card($1)', [hidden])))).code).toBe(NOT_FOUND);
      expect(await as(s.student2, () => db.query('select id from public.pp_enrollments')).then((r) => r.length)).toBe(0);
      // Tarix, rivojlanish va rahbar ham — qoralama davr hech qaysi yo'l bilan ko'rinmaydi.
      expect(await as(s.student2, () => db.query('select id from public.pp_events where enrollment_id = $1', [hidden])).then((r) => r.length)).toBe(0);
      expect((await expectFailure(db, () => as(s.student2, () => db.query('select public.pp_progress($1)', [hidden])))).code).toBe(NOT_FOUND);
      expect((await expectFailure(db, () => as(s.expert, () => db.query('select public.pp_enrollment_card($1)', [hidden])))).code).toBe(NOT_FOUND);
      expect(await as(s.admin, () => db.query('select public.pp_enrollment_card($1)', [hidden])).then((r) => r.length)).toBe(1);
      // Shaxsiy eksport ham (veb qatlam ko'rigi): qoralama davr nomi, joyi, murabbiyi chiqmaydi.
      const exported = await as(s.student2, () => one<{ d: { practice: unknown[] } }>('select public.pp_my_export() as d').then((r) => r.d));
      expect(exported.practice).toEqual([]);
      expect(JSON.stringify(exported)).not.toContain('Kelgusi amaliyot davri');
    });

    it('AI fikri faqat shu amaliyotdagi ishga yoziladi; mezonlar qoralamasini faqat amaliyot Expert‘i va Admin ko‘radi', async () => {
      const s = await setup();
      const other = await enroll(s.admin, s.period, s.student2, null);
      const foreign = await saveEntry(s.student2, other);
      const record = (target: string) =>
        service(() =>
          db.query("select public.pp_record_ai_feedback($1, $2, 'entry', $3, 'test-provider', 'test-model', 'diary_advice', '1', '{}'::jsonb)", [s.student, s.enrollment, target]),
        );
      expect((await expectFailure(db, () => record(foreign.id))).hint).toBe('target');
      const rubrics = (userId: string) => as(userId, () => db.query("select id from public.pp_rubrics where status = 'draft'")).then((r) => r.length);
      expect([await rubrics(s.expert), await rubrics(s.expert2), await rubrics(s.admin)]).toEqual([1, 0, 1]);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('orqaga qaytarish (supabase/rollback)', () => {
    /** SQL faylni alohida buyruqlarga ajratadi ($$ ... $$ ichidagi nuqta-vergul hisobga olinmaydi). */
    const statements = (file: string) => {
      const sql = readFileSync(new URL(file, import.meta.url), 'utf8');
      const out: string[] = [];
      let current: string[] = [];
      let quoted = false;
      for (const line of sql.split('\n')) {
        if (!quoted && (line.trim() === '' || line.trim().startsWith('--'))) continue;
        current.push(line);
        if ((line.match(/\$\$/g) ?? []).length % 2 === 1) quoted = !quoted;
        if (!quoted && line.trimEnd().endsWith(';')) {
          out.push(current.join('\n'));
          current = [];
        }
      }
      expect(current.join('').trim()).toBe('');
      return out;
    };
    const leftovers = () =>
      db.query<{ name: string }>(
        `select p.proname::text as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname like 'pp\\_%'
         union all select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('public', 'private') and c.relname like 'pp\\_%'
         union all select policyname::text from pg_policies where schemaname = 'storage' and policyname like 'practice\\_files%'
         union all select id from storage.buckets where id = 'practice-files'
         order by 1`,
      );

    it('rollback A ning barcha obyektlarini olib tashlaydi, boshqa modullarga tegmaydi; migratsiya qayta qo‘llanadi', async () => {
      expect((await leftovers()).length).toBeGreaterThan(80);
      const others = () => db.query<{ n: number }>("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname ~ '^(po|il|lg|pj)_'");
      const schoolEvaluations = () => db.query<{ n: number }>("select count(*)::int as n from pg_class where relname = 'school_evaluations'");
      const before = [await others(), await schoolEvaluations()];
      for (const statement of statements('../rollback/20261206100000_practice_portfolio.down.sql')) await db.query(statement);
      expect(await leftovers()).toEqual([]);
      expect([await others(), await schoolEvaluations()]).toEqual(before);
      for (const statement of statements('../migrations/20261206100000_practice_portfolio.sql')) await db.query(statement);
      expect((await leftovers()).length).toBeGreaterThan(80);
    });

    it('bucket’da fayl bo‘lsa rollback to‘xtaydi (Storage’dagi fayllar yetim qolmaydi)', async () => {
      await db.query("insert into storage.objects (bucket_id, name) values ('practice-files', $1)", [`${randomUUID()}/${randomUUID()}.pdf`]);
      const failure = await expectFailure(db, async () => {
        for (const statement of statements('../rollback/20261206100000_practice_portfolio.down.sql')) await db.query(statement);
      });
      expect(failure.message).toMatch(/not empty/);
    });
  });
});
