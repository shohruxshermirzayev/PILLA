import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/**
 * Bildirishnomalar markazi (supabase/migrations/20261207130000_notifications.sql): audit jurnalidagi aniq amallar
 * trigger orqali amal taalluqli bo'lgan foydalanuvchiga bildirishnoma bo'ladi. Bajaruvchi o'ziga olmaydi; foydalanuvchi
 * faqat o'zinikini ko'radi; o'qildi belgisi va ro'yxat — funksiyalar orqali.
 */
const NOT_FOUND = 'PL001';
const DENIED = SQLSTATE.insufficientPrivilege;

// `type` (interface emas): so'rov natijasi turi `Row` (Record<string, unknown>) cheklovini qondirishi kerak.
type Note = {
  id: string;
  kind: string;
  entity_type: string | null;
  entity_id: string | null;
  link: string | null;
  metadata: Record<string, unknown>;
  read_at: string | null;
};

describe('bildirishnomalar', () => {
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
  const one = <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => db.query<T>(sql, params).then((r) => r[0]!);
  const fails = async (action: () => Promise<unknown>, code: string) => {
    const failure = await expectFailure(db, action);
    expect(failure.code).toBe(code);
  };
  const list = (userId: string, limit = 30, before: string | null = null) =>
    as(userId, () => db.query<Note>('select * from public.notifications_list($1, $2)', [limit, before]));
  const unread = (userId: string) => as(userId, () => one<{ n: number }>('select public.notifications_unread_count() as n').then((r) => r.n));
  const markRead = (userId: string, id: string | null = null) =>
    as(userId, () => one<{ n: number }>('select public.notifications_mark_read($1) as n', [id]).then((r) => r.n));
  const all = () => db.query<Note & { recipient_id: string; actor_id: string | null }>('select * from public.notifications order by created_at, id');
  /** Audit yozuvi (modul funksiyasi yozadigan ko'rinishda) — trigger xaritasini to'g'ridan-to'g'ri sinash uchun. */
  const auditRow = (actor: string | null, action: string, entityType: string | null, entityId: string | null, metadata: Record<string, unknown> = {}) =>
    db.query('insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata) values ($1, $2, $3, $4, $5)', [
      actor,
      action,
      entityType,
      entityId,
      JSON.stringify(metadata),
    ]);
  const institution = () => one<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"Bildirishnoma universiteti\"}') returning id").then((r) => r.id);

  it("ariza tasdiqlansa egasi bildirishnoma oladi, Admin (bajaruvchi) olmaydi", async () => {
    const admin = await member('admin');
    const applicant = await createProfile(db, { status: 'pending' });
    await as(admin, () => db.query("select public.review_registration($1, 'approved', null)", [applicant]));

    const mine = await list(applicant);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: 'registration.approved', entity_type: 'profile', entity_id: applicant, link: '/app', read_at: null });
    expect(await list(admin)).toEqual([]);
    expect(await unread(applicant)).toBe(1);
  });

  it("I moduli: Expert biriktirilsa va reja qaytarilsa — tegishli odamga; begona foydalanuvchi ko'rmaydi", async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const author = await member('student');
    const peer = await member('student');
    const inst = await institution();
    await db.query('update public.profiles set institution_id = $2 where id = any($1::uuid[])', [[author, peer], inst]);
    await as(admin, () => db.query("select public.assign_expert($1, $2, 'innovative_lessons')", [expert, inst]));

    const assigned = await list(expert);
    expect(assigned).toHaveLength(1);
    expect(assigned[0]).toMatchObject({ kind: 'experts.assigned', link: '/integration/review', metadata: { module: 'innovative_lessons' } });

    const lesson = await as(author, () =>
      one<{ id: string }>('select * from public.il_save_lesson($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [
        null,
        null,
        'Tabiat va matematika',
        3,
        ['mathematics', 'natural_science'],
        'Fasllar',
        "O'quvchilar fasllarni sanash va solishtirish orqali kuzatish ko'nikmasini rivojlantiradi.",
        ['Kuzatish'],
        JSON.stringify([{ title: 'Kirish', minutes: 5, activities: 'Savol-javob', methods: ['brainstorming'] }]),
        JSON.stringify([]),
      ]),
    );
    await as(author, () => db.query('select public.il_submit_lesson($1, 0)', [lesson.id]));
    await as(expert, () => db.query("select public.il_review_lesson($1, 'returned', 'Bosqichlar vaqtini aniqroq yozing.')", [lesson.id]));

    const authorNotes = await list(author);
    expect(authorNotes).toHaveLength(1);
    expect(authorNotes[0]).toMatchObject({ kind: 'integration.returned', entity_type: 'il_lesson', entity_id: lesson.id, link: `/integration/${lesson.id}` });
    // Bajaruvchi (Expert) qarori uchun o'ziga bildirishnoma yo'q: unda faqat biriktirish haqidagisi.
    expect((await list(expert)).map((n) => n.kind)).toEqual(['experts.assigned']);

    // Begona foydalanuvchi: na ro'yxatda, na jadvalda (RLS), na o'qildi belgisi bilan.
    expect(await list(peer)).toEqual([]);
    expect(await as(peer, () => db.query('select id from public.notifications'))).toEqual([]);
    await fails(() => markRead(peer, authorNotes[0]!.id), NOT_FOUND);
    expect(await as(author, () => db.query('select id from public.notifications'))).toHaveLength(1);
  });

  it("P moduli: baholangan topshirish kuzatuv talabasiga, natijalar sahifasi havolasi bilan", async () => {
    const admin = await member('admin');
    const student = await member('student');
    const lessonId = await one<{ id: string }>(
      "insert into public.po_lessons (title, grade, topic, lesson_type, objective, created_by) values ('Dars', 2, 'Mavzu', 'combined', 'Darsning maqsadi va natijasi', $1) returning id",
      [admin],
    ).then((r) => r.id);
    const observation = await one<{ id: string }>('insert into public.po_observations (lesson_id, student_id) values ($1, $2) returning id', [lessonId, student]).then((r) => r.id);
    const submission = await one<{ id: string }>(
      `insert into public.po_submissions (observation_id, attempt, map_id, rubric_id, answers, notes)
       values ($1, 1, (select id from public.po_maps limit 1), (select id from public.po_rubrics limit 1), '{}', '[]') returning id`,
      [observation],
    ).then((r) => r.id);

    await auditRow(admin, 'po.submission_reviewed', 'po_submission', submission, { decision: 'graded', percent: 80 });
    const notes = await list(student);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ kind: 'observation.graded', link: `/observation/results/${observation}` });
  });

  it("L-2: loyiha qarori faol mualliflarga; taklif qilingan (hali qo'shilmagan) va bajaruvchi olmaydi", async () => {
    const admin = await member('admin');
    const owner = await member('student');
    const coauthor = await member('student');
    const invited = await member('student');
    const project = await one<{ id: string }>("insert into public.pj_projects (owner_id, kind, title) values ($1, 'e_module', 'Elektron modul') returning id", [owner]).then(
      (r) => r.id,
    );
    await db.query(
      `insert into public.pj_members (project_id, user_id, role, status) values ($1, $2, 'owner', 'active'), ($1, $3, 'coauthor', 'active'), ($1, $4, 'coauthor', 'invited')`,
      [project, owner, coauthor, invited],
    );

    await auditRow(admin, 'projects.decided', 'project', project, { version: 1, decision: 'changes_requested' });
    for (const user of [owner, coauthor]) {
      expect(await list(user)).toEqual([expect.objectContaining({ kind: 'projects.changes_requested', link: `/projects/${project}` })]);
    }
    expect(await list(invited)).toEqual([]);

    // Bajaruvchi loyiha a'zosi bo'lsa ham o'ziga olmaydi.
    await auditRow(owner, 'projects.evaluated', 'project', project, { version: 1, outcome: 'passed' });
    expect((await list(coauthor)).map((n) => n.kind)).toEqual(['projects.evaluation_passed', 'projects.changes_requested']);
    expect((await list(owner)).map((n) => n.kind)).toEqual(['projects.changes_requested']);

    // Taklif — taklif qilingan foydalanuvchiga (metadata.user_id).
    await auditRow(owner, 'projects.member_invited', 'project', project, { user_id: invited });
    expect(await list(invited)).toEqual([expect.objectContaining({ kind: 'projects.invited', link: '/projects' })]);
  });

  it("A moduli: qaytarilgan ish talabaga, ish turi bo'limiga havola bilan", async () => {
    const admin = await member('admin');
    const student = await member('student');
    const period = await one<{ id: string }>(
      "insert into public.pp_periods (title, academic_year, starts_on, ends_on, created_by) values ('Amaliyot', '2026-2027', '2027-01-10', '2027-02-10', $1) returning id",
      [admin],
    ).then((r) => r.id);
    const enrollment = await one<{ id: string }>('insert into public.pp_enrollments (period_id, student_id, created_by) values ($1, $2, $3) returning id', [
      period,
      student,
      admin,
    ]).then((r) => r.id);

    await auditRow(admin, 'practice.enrolled', 'practice_enrollment', enrollment, { period_id: period });
    await auditRow(admin, 'practice.reviewed', 'practice_lesson', '0190f2a0-1234-7abc-8def-0123456789ab', { decision: 'returned', enrollment_id: enrollment });
    const notes = await list(student);
    expect(notes.map((n) => [n.kind, n.link])).toEqual([
      ['practice.returned', `/practice/${enrollment}?tab=lessons`],
      ['practice.enrolled', `/practice/${enrollment}`],
    ]);
    expect(notes[0]!.metadata).toEqual({ item: 'lesson' });
  });

  it("xaritada yo'q amal, noto'g'ri identifikator va topilmagan yozuv hech narsa yaratmaydi va xato bermaydi", async () => {
    const admin = await member('admin');
    const student = await member('student');
    await auditRow(admin, 'chat.thread_started', 'chat_thread', '0190f2a0-1234-7abc-8def-0123456789ab');
    await auditRow(admin, 'users.blocked', 'profile', student);
    await auditRow(admin, 'registrations.approved', 'profile', 'not-a-uuid');
    await auditRow(admin, 'registrations.approved', 'profile', null);
    await auditRow(admin, 'po.submission_reviewed', 'po_submission', '0190f2a0-1234-7abc-8def-0123456789ab', { decision: 'graded' });
    await auditRow(admin, 'practice.reviewed', 'practice_entry', '0190f2a0-1234-7abc-8def-0123456789ab', { decision: 'accepted', enrollment_id: 'x' });
    await auditRow(admin, 'integration.lesson_reviewed', 'il_lesson', '0190f2a0-1234-7abc-8def-0123456789ab', { decision: 'approved' });
    // O'ziga o'zi: bajaruvchi = qabul qiluvchi.
    await auditRow(student, 'registrations.approved', 'profile', student);
    expect(await all()).toEqual([]);
    expect(await one<{ n: number }>("select count(*)::int as n from public.audit_logs where actor_id = $1 or entity_id = 'not-a-uuid'", [admin]).then((r) => r.n)).toBe(7);
  });

  it("o'qildi belgisi: bittasi, hammasi; o'qilmaganlar soni; takroriy belgi — 0", async () => {
    const admin = await member('admin');
    const student = await member('student');
    for (let i = 0; i < 3; i += 1) await auditRow(admin, 'registrations.approved', 'profile', student);
    const notes = await list(student);
    expect(notes).toHaveLength(3);
    expect(await unread(student)).toBe(3);

    expect(await markRead(student, notes[1]!.id)).toBe(1);
    expect(await markRead(student, notes[1]!.id)).toBe(0);
    expect(await unread(student)).toBe(2);
    expect((await list(student)).filter((n) => n.read_at !== null).map((n) => n.id)).toEqual([notes[1]!.id]);

    expect(await markRead(student)).toBe(2);
    expect(await unread(student)).toBe(0);
    expect(await markRead(student)).toBe(0);
    await fails(() => markRead(student, '0190f2a0-1234-7abc-8def-0123456789ab'), NOT_FOUND);
  });

  it("TOTP yoqilgan hisob kod kiritilmagan (aal1) seansda o'z bildirishnomalarini ko'rmaydi va belgilay olmaydi", async () => {
    const admin = await member('admin');
    const student = await member('student');
    await auditRow(admin, 'registrations.approved', 'profile', student);
    await db.query(
      "insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), $1, 'totp', 'verified', now(), now())",
      [student],
    );
    expect(await as(student, () => db.query('select id from public.notifications'), 'aal1')).toEqual([]);
    expect(await as(student, () => one<{ n: number }>('select public.notifications_unread_count() as n').then((r) => r.n), 'aal1')).toBe(0);
    await fails(() => as(student, () => db.query('select * from public.notifications_list(30, null)'), 'aal1'), NOT_FOUND);
    await fails(() => as(student, () => db.query('select public.notifications_mark_read(null)'), 'aal1'), NOT_FOUND);
    expect(await unread(student)).toBe(1);
  });

  it("ro'yxat kursor bilan sahifalanadi (eng yangisi birinchi); begona kursor rad etiladi", async () => {
    const admin = await member('admin');
    const student = await member('student');
    const other = await member('student');
    for (let i = 0; i < 5; i += 1) await auditRow(admin, 'registrations.approved', 'profile', student);
    await auditRow(admin, 'registrations.approved', 'profile', other);
    const everything = await list(student, 100);
    expect(everything).toHaveLength(5);
    const first = await list(student, 2);
    const second = await list(student, 2, first.at(-1)!.id);
    const third = await list(student, 2, second.at(-1)!.id);
    expect([...first, ...second, ...third].map((n) => n.id)).toEqual(everything.map((n) => n.id));
    expect(third).toHaveLength(1);
    const foreign = (await list(other))[0]!.id;
    await fails(() => list(student, 2, foreign), NOT_FOUND);
  });

  it("jadvalga to'g'ridan-to'g'ri yozib, o'zgartirib bo'lmaydi; anon va faol bo'lmagan hisob uchun yopiq", async () => {
    const admin = await member('admin');
    const student = await member('student');
    await auditRow(admin, 'registrations.approved', 'profile', student);
    const id = (await list(student))[0]!.id;
    await fails(() => as(student, () => db.query("insert into public.notifications (recipient_id, kind) values ($1, 'x.y')", [student])), DENIED);
    await fails(() => as(student, () => db.query('update public.notifications set read_at = now() where id = $1', [id])), DENIED);
    await fails(() => as(student, () => db.query('delete from public.notifications where id = $1', [id])), DENIED);
    await fails(() => asRole(db, { role: 'anon' }, () => db.query('select public.notifications_unread_count()')), DENIED);
    await fails(() => asRole(db, { role: 'anon' }, () => db.query('select * from public.notifications_list(10, null)')), DENIED);

    // Havola faqat ilova ichidagi nisbiy manzil.
    for (const link of ['//evil.example', 'https://evil.example', '/a//b', 'javascript:alert(1)', '/a b']) {
      const failure = await expectFailure(db, () => db.query("insert into public.notifications (recipient_id, kind, link) values ($1, 'x.y', $2)", [student, link]));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
    }

    await db.query("update public.profiles set status = 'blocked' where id = $1", [student]);
    expect(await unread(student)).toBe(0);
    expect(await as(student, () => db.query('select id from public.notifications'))).toEqual([]);
    await fails(() => list(student), NOT_FOUND);
    await fails(() => markRead(student), NOT_FOUND);
  });

  it("hisob anonimlashtirilsa uning bildirishnomalari o'chadi", async () => {
    const admin = await member('admin');
    const student = await member('student');
    const other = await member('student');
    await auditRow(admin, 'registrations.approved', 'profile', student);
    await auditRow(admin, 'registrations.approved', 'profile', other);
    await as(admin, () => db.query('select public.anonymize_profile($1)', [student]));
    expect((await all()).map((n) => n.recipient_id)).toEqual([other]);
  });

  describe('orqaga qaytarish (rollback)', () => {
    /** SQL faylni alohida buyruqlarga bo'ladi (`$$ ... $$` ichidagi `;` hisobga olinmaydi). */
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
    const objects = () =>
      db.query<{ name: string }>(
        `select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where p.proname like 'notif%'
         union all select 'table:' || c.relname from pg_class c where c.relname = 'notifications' and c.relkind = 'r'
         union all select 'trigger:' || t.tgname from pg_trigger t where t.tgname = 'audit_logs_notify'
         order by 1`,
      );

    it("rollback jadval, funksiya va triggerni olib tashlaydi, audit yozuvi ishlashda davom etadi; migratsiya qayta qo'llanadi", async () => {
      const after = await objects();
      expect(after.map((row) => row.name)).toEqual([
        'private.notify_from_audit',
        'public.notifications_list',
        'public.notifications_mark_read',
        'public.notifications_unread_count',
        'table:notifications',
        'trigger:audit_logs_notify',
      ]);

      for (const statement of statements('../rollback/20261207130000_notifications.down.sql')) await db.query(statement);
      expect(await objects()).toEqual([]);
      const admin = await member('admin');
      const applicant = await createProfile(db, { status: 'pending' });
      await as(admin, () => db.query("select public.review_registration($1, 'approved', null)", [applicant]));
      expect(await one<{ n: number }>("select count(*)::int as n from public.audit_logs where action = 'registrations.approved'").then((r) => r.n)).toBe(1);

      for (const statement of statements('../migrations/20261207130000_notifications.sql')) await db.query(statement);
      expect(await objects()).toEqual(after);
      await auditRow(admin, 'registrations.approved', 'profile', applicant);
      expect(await list(applicant)).toHaveLength(1);
    });
  });
});
