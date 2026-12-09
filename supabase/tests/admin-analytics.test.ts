import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type ProfileInput, type TestDatabase } from './support/database.js';

/**
 * Admin analitika markazi (supabase/migrations/20261209100000_admin_analytics.sql): faqat Admin; sinov hisoblari va
 * ularning ishlari raqamlarga kirmaydi; ro'yxatdan o'tish va o'sish bo'laklar bo'yicha; faollik Auth jurnali, audit
 * va modul ishlaridan; o'tgan kunlar bir marta yig'iladi; filtrlar (katta-kichik harf farqsiz) va modul filtri;
 * shaxsiy ma'lumot qaytmaydi; noto'g'ri davr/bo'lak/filtr — xato.
 */
const NOT_FOUND = 'PL001';
const INVALID = '22023';

type Analytics = {
  period: { from: string; to: string; bucket: string };
  excluded: { test_accounts: number };
  kpis: { total: number; new_today: number; new_7d: number; new_30d: number; new_in_period: number; active_in_period: number; active_accounts: number; by_status: Record<string, number> };
  series: { start: string; end: string; new: number; total: number; active: number; modules: Record<string, number>; tasks: Record<string, number> }[];
  modules: Record<string, { events: number; students: number }>;
  tasks: Record<string, number>;
  distribution: { faculty: { label: string; n: number }[]; course: { label: string; n: number }[]; study_form: { label: string; n: number }[]; institution: { id: string; n: number }[] };
  portfolio: Record<string, unknown>;
  options: { faculties: string[]; groups: string[]; study_forms: string[]; institutions: { id: string }[] };
};

describe('Admin analitika markazi', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const as = <T>(userId: string, action: () => Promise<T>) => asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2' } }, action);
  const fails = async (action: () => Promise<unknown>, code: string, hint?: string) => {
    const failure = await expectFailure(db, action);
    expect(failure.code).toBe(code);
    if (hint) expect(failure.hint).toBe(hint);
  };
  const today = async () => (await db.query<{ d: string }>("select to_char((now() at time zone 'Asia/Tashkent')::date, 'YYYY-MM-DD') as d"))[0]!.d;
  const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const member = async (role: string | null, profile: ProfileInput = {}, createdDaysAgo = 0) => {
    const id = await createProfile(db, { status: 'active', ...profile });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    // O'tgan kunlar — Toshkent kuni o'rtasi (kun chegarasidagi farqlarsiz); bugun — hozir (tushgacha 12:00 kelajak bo'ladi).
    await db.query("update public.profiles set created_at = case when $2::int = 0 then now() else ((now() at time zone 'Asia/Tashkent')::date - $2::int + time '12:00') at time zone 'Asia/Tashkent' end where id = $1", [id, createdDaysAgo]);
    return id;
  };
  const analytics = (admin: string, from: string, to: string, bucket: string | null = null, filters: Record<string, unknown> = {}) =>
    as(admin, () => db.query<{ a: Analytics }>('select public.admin_analytics($1, $2, $3, $4) as a', [from, to, bucket, JSON.stringify(filters)])).then((r) => r[0]!.a);
  // O'tgan kunlar — o'sha kuni 10:00 (Toshkent). Bugun — hozir: «bugun 10:00» ertalab soat 10 gacha kelajak bo'ladi va
  // jonli hisobga (hozirgacha bo'lgan faollik) kirmaydi — test 00:00–10:00 oralig'ida yiqilardi.
  const login = (userId: string, daysAgo: number) =>
    db.query(
      "insert into auth.audit_log_entries (id, payload, created_at) values ($1, json_build_object('action', 'login', 'actor_id', $2::text), case when $3::int = 0 then now() else ((now() at time zone 'Asia/Tashkent')::date - $3::int + time '10:00') at time zone 'Asia/Tashkent' end)",
      [randomUUID(), userId, daysAgo],
    );

  it("faqat Admin; sinov hisoblari va ularning faolligi raqamlarga kirmaydi, alohida sanaladi; belgilash audit bilan", async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const student = await member('student', {}, 3);
    const tester = await member('student', {}, 3);
    const d = await today();

    await fails(() => analytics(student, shift(d, -30), d), NOT_FOUND);
    await fails(() => analytics(expert, shift(d, -30), d), NOT_FOUND);
    await fails(() => as(student, () => db.query('select public.admin_set_test_account($1, true)', [tester])), NOT_FOUND);
    await fails(() => as(admin, () => db.query('select public.admin_set_test_account($1, true)', [randomUUID()])), NOT_FOUND);
    await fails(() => as(admin, () => db.query('select public.admin_set_test_account($1, null)', [tester])), INVALID, 'test');

    await login(student, 1);
    await login(tester, 1);
    const before = await analytics(admin, shift(d, -30), d);
    expect(before.kpis.total).toBe(4);
    expect(before.kpis.active_in_period).toBe(2);
    expect(before.excluded.test_accounts).toBe(0);

    await as(admin, () => db.query('select public.admin_set_test_account($1, true)', [tester]));
    // Takroriy belgilash — o'zgarishsiz, ikkinchi audit yozuvi yo'q.
    await as(admin, () => db.query('select public.admin_set_test_account($1, true)', [tester]));
    const audit = await db.query<{ action: string; actor_id: string }>("select action, actor_id from public.audit_logs where entity_id = $1 and action like 'users.%test'", [tester]);
    expect(audit).toEqual([{ action: 'users.marked_test', actor_id: admin }]);

    const after = await analytics(admin, shift(d, -30), d);
    expect(after.kpis.total).toBe(3);
    // Talaba (kecha) va Admin (bugun belgiladi — audit amali); sinov hisobining kechagi kirishi endi sanalmaydi.
    expect(after.kpis.active_in_period).toBe(2);
    expect(after.series.at(-2)!.active).toBe(1);
    expect(after.excluded.test_accounts).toBe(1);

    await as(admin, () => db.query('select public.admin_set_test_account($1, false)', [tester]));
    expect((await analytics(admin, shift(d, -30), d)).kpis.total).toBe(4);
  });

  it("ro'yxatdan o'tish: bugun / 7 / 30 kun, davr ichida, bo'laklar va jami o'sish; o'chirilgan va rad etilgan kirmaydi", async () => {
    const admin = await member('admin', {}, 100);
    await member('student', {}, 0);
    await member('student', {}, 2);
    await member('student', {}, 2);
    await member('student', {}, 10);
    await member('student', {}, 40);
    const rejected = await member('student', { status: 'rejected' }, 1);
    const removed = await member('student', {}, 1);
    await db.query("update public.profiles set deleted_at = now(), status = 'deleted' where id = $1", [removed]);
    expect(rejected).toBeTruthy();
    const d = await today();

    const a = await analytics(admin, shift(d, -6), d, 'day');
    expect(a.kpis).toMatchObject({ total: 6, new_today: 1, new_7d: 3, new_30d: 4, new_in_period: 3 });
    expect(a.period).toEqual({ from: shift(d, -6), to: d, requested_to: d, bucket: 'day' });
    expect(a.series).toHaveLength(7);
    expect(a.series.map((b) => b.new)).toEqual([0, 0, 0, 0, 2, 0, 1]);
    expect(a.series.map((b) => b.total)).toEqual([3, 3, 3, 3, 5, 5, 6]);
    // Davr oxiridagi jami — davr oxirigacha ro'yxatdan o'tganlar.
    expect((await analytics(admin, shift(d, -60), shift(d, -20), 'week')).kpis.total).toBe(2);

    // Avtomatik bo'lak: 31 kungacha kun, 182 gacha hafta, 3 yilgacha oy.
    expect((await analytics(admin, shift(d, -31), d)).period.bucket).toBe('day');
    expect((await analytics(admin, shift(d, -90), d)).period.bucket).toBe('week');
    expect((await analytics(admin, shift(d, -400), d)).period.bucket).toBe('month');
    const monthly = await analytics(admin, shift(d, -400), d, 'month');
    expect(monthly.series.reduce((sum, b) => sum + b.new, 0)).toBe(monthly.kpis.new_in_period);

    // «Butun davr»: boshlanish — birinchi haqiqiy hisob (admin, 100 kun oldin).
    const whole = await as(admin, () => db.query<{ a: Analytics }>("select public.admin_analytics(null, $1, 'month') as a", [d])).then((r) => r[0]!.a);
    expect(whole.period.from).toBe(shift(d, -100));
    expect(whole.kpis.new_in_period).toBe(6);

    // Kelajak sanasi bugungacha qisqartiriladi; noto'g'ri davr va bo'lak — xato.
    expect((await analytics(admin, shift(d, -3), shift(d, 5))).period.to).toBe(d);
    await fails(() => analytics(admin, d, shift(d, -1)), INVALID, 'period');
    await fails(() => analytics(admin, shift(d, 3), shift(d, 5)), INVALID, 'period');
    await fails(() => analytics(admin, shift(d, -4000), d), INVALID, 'period');
    await fails(() => analytics(admin, shift(d, -500), d, 'day'), INVALID, 'bucket');
    await fails(() => analytics(admin, shift(d, -5), d, 'hour'), INVALID, 'bucket');
  });

  it("faollik: Auth jurnali, audit va modul ishlari; o'tgan kunlar bir marta yig'iladi, bugun jonli", async () => {
    const admin = await member('admin', {}, 30);
    const a1 = await member('student', {}, 30);
    const a2 = await member('student', {}, 30);
    await member('student', {}, 30);
    const d = await today();

    await login(a1, 3);
    await login(a1, 2);
    await db.query("insert into public.audit_logs (actor_id, action, entity_type, entity_id, created_at) values ($1, 'chat.thread_created', 'thread', 'x', now() - interval '1 day')", [a2]);
    const first = await analytics(admin, shift(d, -6), d, 'day');
    expect(first.kpis.active_in_period).toBe(2);
    expect(first.kpis.active_accounts).toBe(4);
    const rolled = await db.query<{ n: number }>('select count(*)::int as n from private.analytics_activity_days');
    expect(rolled[0]!.n).toBe(3);
    const state = await db.query<{ last_day: string }>("select to_char(last_day, 'YYYY-MM-DD') as last_day from private.analytics_rollup_state");
    expect(state[0]!.last_day).toBe(shift(d, -1));

    // Yig'ilgan kunlar qayta hisoblanmaydi: manba yozuvi keyin o'chsa ham natija o'zgarmaydi.
    await db.query('delete from auth.audit_log_entries');
    const second = await analytics(admin, shift(d, -6), d, 'day');
    expect(second.kpis.active_in_period).toBe(2);
    expect(second.series.map((b) => b.active)).toEqual([0, 0, 0, 1, 1, 1, 0]);

    // Bugungi faollik jonli.
    await login(a2, 0);
    const live = await analytics(admin, shift(d, -6), d, 'day');
    expect(live.series.at(-1)!.active).toBe(1);
    expect(await db.query('select 1 from private.analytics_activity_days where day = $1', [d])).toEqual([]);
  });

  it("modul ishlari va topshiriq/test dinamikasi; modul filtri; sinov hisobi ishlari kirmaydi", async () => {
    const admin = await member('admin', {}, 10);
    const student = await member('student', {}, 10);
    const tester = await member('student', {}, 10);
    await db.query('update public.profiles set is_test_account = true where id = $1', [tester]);
    const d = await today();

    const [exercise] = await as(admin, () =>
      db.query<{ id: string }>('select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        null, null, 'alphabet', 'single', 'Qaysi harf unli?', JSON.stringify(['b', 'o']), JSON.stringify(1), 'Izoh.', 1, 'expert', '', 'practice', null, null,
      ]),
    );
    await as(admin, () => db.query("select public.lg_set_exercise_status($1, 'published')", [exercise!.id]));
    await as(student, () => db.query('select * from public.lg_answer($1, $2)', [exercise!.id, JSON.stringify(1)]));
    await as(student, () => db.query('select * from public.lg_answer($1, $2)', [exercise!.id, JSON.stringify(0)]));
    await as(tester, () => db.query('select * from public.lg_answer($1, $2)', [exercise!.id, JSON.stringify(1)]));

    const all = await analytics(admin, shift(d, -6), d, 'day');
    expect(all.modules.linguistics).toEqual({ events: 2, students: 1 });
    expect(all.modules.projects).toEqual({ events: 0, students: 0 });
    expect(all.tasks).toMatchObject({ exercises: 2, exercises_correct: 1, tests: 0, assignments: 0 });
    expect(all.series.at(-1)!.tasks).toEqual({ exercises: 2, tests: 0, assignments: 0 });
    expect(all.series.at(-1)!.modules.linguistics).toBe(2);

    // Modul filtri: faollik — shu modulda ish qilganlar; boshqa modul tanlansa ishlar yo'q.
    const lg = await analytics(admin, shift(d, -6), d, 'day', { module: 'linguistics' });
    expect(lg.kpis.active_in_period).toBe(1);
    const pj = await analytics(admin, shift(d, -6), d, 'day', { module: 'projects' });
    expect(pj.tasks.exercises).toBe(0);
    expect(pj.kpis.active_in_period).toBe(0);
    expect(pj.kpis.total).toBe(all.kpis.total);
  });

  it("filtrlar va taqsimot: fakultet katta-kichik harf va bo'shliqsiz guruhlanadi; shaxsiy ma'lumot qaytmaydi", async () => {
    const admin = await member('admin', { first_name: 'Anvar', last_name: 'Rahimov' }, 5);
    const [inst] = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"A universiteti\"}') returning id");
    const s1 = await member('student', { institution_id: inst!.id, faculty_name: 'Filologiya', specialization_name: "O'zbek tili", course_year: 1, study_form: 'full_time', group_name: '101' }, 5);
    await member('student', { institution_id: inst!.id, faculty_name: '  filologiya ', specialization_name: "o'zbek  tili", course_year: 2, study_form: 'full_time', group_name: '101' }, 5);
    await member('student', { faculty_name: 'Tarix', course_year: 2, study_form: 'part_time' }, 5);
    const hidden = await member('student', { faculty_name: 'Maxfiy fakultet' }, 5);
    await db.query('update public.profiles set is_test_account = true where id = $1', [hidden]);
    const d = await today();

    const a = await analytics(admin, shift(d, -30), d);
    expect(a.distribution.faculty).toEqual([
      { label: 'Filologiya', n: 2 },
      { label: 'Tarix', n: 1 },
    ]);
    expect(a.distribution.course).toEqual([
      { label: '1', n: 1 },
      { label: '2', n: 2 },
    ]);
    expect(a.distribution.institution).toEqual([expect.objectContaining({ id: inst!.id, n: 2 })]);
    // Sinov hisobi filtr variantlarida ham yo'q.
    expect(a.options.faculties).not.toContain('Maxfiy fakultet');
    expect(a.options.groups).toEqual(['101']);
    const text = JSON.stringify(a);
    for (const secret of ['Anvar', 'Rahimov', 'talaba', '+99890', s1]) expect(text).not.toContain(secret);

    expect((await analytics(admin, shift(d, -30), d, null, { faculty: 'FILOLOGIYA' })).kpis.total).toBe(2);
    expect((await analytics(admin, shift(d, -30), d, null, { specialization: "o'zbek tili" })).kpis.total).toBe(2);
    expect((await analytics(admin, shift(d, -30), d, null, { faculty: 'filologiya', course: 2 })).kpis.total).toBe(1);
    expect((await analytics(admin, shift(d, -30), d, null, { institution: inst!.id, group: '101' })).kpis.total).toBe(2);
    expect((await analytics(admin, shift(d, -30), d, null, { study_form: 'part_time' })).kpis.total).toBe(1);

    await fails(() => analytics(admin, shift(d, -30), d, null, { role: 'admin' }), INVALID, 'filters');
    await fails(() => analytics(admin, shift(d, -30), d, null, { course: 9 }), INVALID, 'filters');
    await fails(() => analytics(admin, shift(d, -30), d, null, { institution: 'x' }), INVALID, 'filters');
    await fails(() => analytics(admin, shift(d, -30), d, null, { module: 'chat' }), INVALID, 'filters');
  });

  it("yig'ma jadvallar API rollariga yopiq; rollback hammasini olib tashlaydi, migratsiya qayta qo'llanadi", async () => {
    const admin = await member('admin');
    await fails(() => as(admin, () => db.query('select * from private.analytics_activity_days')), '42501');
    await fails(() => as(admin, () => db.query('select private.analytics_rollup()')), '42501');

    const objects = () =>
      db
        .query<{ name: string }>(
          `select 'fn:' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and (p.proname like 'analytics_%' or p.proname in ('admin_analytics', 'admin_set_test_account'))
           union all select 'tbl:' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'private' and c.relname like 'analytics_%' and c.relkind = 'r'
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
    expect(before).toHaveLength(6 + 2);
    await run('../rollback/20261209100000_admin_analytics.down.sql');
    expect(await objects()).toEqual([]);
    await run('../migrations/20261209100000_admin_analytics.sql');
    expect(await objects()).toEqual(before);
  });
});
