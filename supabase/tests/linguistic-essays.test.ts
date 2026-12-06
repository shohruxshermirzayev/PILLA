import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/**
 * L-1 yozma javob / insho (supabase/migrations/20261207160000_linguistic_essays.sql): topshiriq qoralamasi (Admin yoki
 * biriktirilgan Expert), nashr (faqat Admin), talaba javobi (so'z soni chegarasi, bitta kutilayotgan javob), qarorni
 * faqat inson qiladi (biriktirilgan Expert yoki Admin; o'z ishini emas), qaror talabaga bildirishnoma bo'ladi.
 */
const NOT_FOUND = 'PL001';
const STATE = 'PL002';
const INVALID = '22023';
const MODULE = 'linguistic_knowledge';

const words = (n: number) => Array.from({ length: n }, (_, i) => `soʻz${i}`).join(' ');

describe('L-1 yozma javoblar', () => {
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
  const as = <T>(userId: string, action: () => Promise<T>, aal = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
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
    const stranger = await member('student');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id").then((r) => r[0]!.id);
    const other = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"Boshqa universitet\"}') returning id").then((r) => r[0]!.id);
    await db.query('update public.profiles set institution_id = $2 where id = $1', [student, inst]);
    await db.query('update public.profiles set institution_id = $2 where id = $1', [stranger, other]);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, expert, outsider, student, stranger };
  };
  const saveTask = (id: string | null, revision: number | null, min = 5, max = 50) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_essay_task($1, $2, $3, $4, $5, $6, $7, $8, $9)', [
        id,
        revision,
        'lexicology',
        null,
        "Ona tilim — faxrim",
        "Ona tilining boyligi haqida 5–50 soʻzdan iborat qisqa insho yozing.",
        "Fikr izchilligi, imlo va tinish belgilari.",
        min,
        max,
      ])
      .then((r) => r[0]!);
  const publish = (admin: string, task: string) => as(admin, () => db.query("select public.lg_set_essay_task_status($1, 'published')", [task]));
  const submit = (student: string, task: string, body: string) =>
    as(student, () => db.query<{ id: string; attempt: number }>('select * from public.lg_submit_essay($1, $2)', [task, body]).then((r) => r[0]!));
  const review = (reviewer: string, essay: string, decision: string, feedback = "Yaxshi: fikr izchil, misollar oʻrinli.") =>
    as(reviewer, () => db.query('select public.lg_review_essay($1, $2, $3) as d', [essay, decision, feedback]));

  it("Expert qoralama yozadi, nashr qila olmaydi; talaba qoralamani ko'rmaydi; Admin nashr qiladi", async () => {
    const w = await world();
    const task = await as(w.expert, () => saveTask(null, null));
    expect(task.revision).toBe(0);
    await fails(() => as(w.expert, () => db.query("select public.lg_set_essay_task_status($1, 'published')", [task.id])), NOT_FOUND);
    await fails(() => as(w.student, () => saveTask(null, null)), NOT_FOUND);
    await fails(() => as(w.outsider, () => saveTask(null, null)), NOT_FOUND);
    expect(await as(w.student, () => db.query('select id from public.lg_essay_tasks'))).toEqual([]);

    const edited = await as(w.expert, () => saveTask(task.id, 0, 10, 80));
    expect(edited.revision).toBe(1);
    await fails(() => as(w.expert, () => saveTask(task.id, 0)), STATE, 'stale');
    await fails(() => as(w.admin, () => saveTask(null, null, 50, 50)), INVALID, 'words');

    await publish(w.admin, task.id);
    expect(await as(w.student, () => db.query('select id from public.lg_essay_tasks'))).toHaveLength(1);
    // Nashr qilingan topshiriq tahrirlanmaydi.
    await fails(() => as(w.admin, () => saveTask(task.id, 2)), STATE);
  });

  it("talaba javobi: so'z soni chegarasi, bitta kutilayotgan javob, qaytarilsa yangi urinish, qabul — yakuniy", async () => {
    const w = await world();
    const task = await as(w.admin, () => saveTask(null, null));
    await fails(() => submit(w.student, task.id, words(10)), NOT_FOUND); // qoralama
    await publish(w.admin, task.id);

    await fails(() => submit(w.student, task.id, words(3)), INVALID, 'words');
    await fails(() => submit(w.student, task.id, words(51)), INVALID, 'words');
    await fails(() => submit(w.student, task.id, '   '), INVALID, 'body');
    const first = await submit(w.student, task.id, `  ${words(12)}  `);
    expect(first.attempt).toBe(1);
    await fails(() => submit(w.student, task.id, words(12)), STATE, 'pending');

    await review(w.expert, first.id, 'returned', "Xulosa yetishmaydi — oxirgi gapni kengaytiring.");
    const second = await submit(w.student, task.id, words(20));
    expect(second.attempt).toBe(2);
    await review(w.expert, second.id, 'accepted');
    await fails(() => submit(w.student, task.id, words(20)), STATE, 'accepted');

    const mine = await as(w.student, () =>
      db.query<{ attempt: number; status: string; word_count: number; feedback: string }>('select attempt, status, word_count, feedback from public.lg_essays order by attempt'),
    );
    expect(mine).toEqual([
      { attempt: 1, status: 'returned', word_count: 12, feedback: "Xulosa yetishmaydi — oxirgi gapni kengaytiring." },
      { attempt: 2, status: 'accepted', word_count: 20, feedback: "Yaxshi: fikr izchil, misollar oʻrinli." },
    ]);
  });

  it("ko'rib chiqish: faqat biriktirilgan Expert yoki Admin; begona Expert, talaba va o'z ishini emas", async () => {
    const w = await world();
    const task = await as(w.admin, () => saveTask(null, null));
    await publish(w.admin, task.id);
    const essay = await submit(w.student, task.id, words(10));
    const foreign = await submit(w.stranger, task.id, words(10));

    // Navbat: Expert faqat o'z muassasasidagi talabani ko'radi; Admin — hammasini.
    const expertQueue = await as(w.expert, () => db.query<{ id: string; first_name: string }>("select id, first_name from public.lg_essay_queue('submitted', 100)"));
    expect(expertQueue.map((r) => r.id)).toEqual([essay.id]);
    // Bitta ish (ko'rib chiqish sahifasi): o'ziniki — topiladi, begona muassasaniki — yo'q.
    expect(await as(w.expert, () => db.query('select id from public.lg_essay_queue(null, 1, $1)', [essay.id]))).toEqual([{ id: essay.id }]);
    expect(await as(w.expert, () => db.query('select id from public.lg_essay_queue(null, 1, $1)', [foreign.id]))).toEqual([]);
    expect(await as(w.admin, () => db.query("select id from public.lg_essay_queue('submitted', 100)"))).toHaveLength(2);
    expect(await as(w.outsider, () => db.query("select id from public.lg_essay_queue('submitted', 100)"))).toEqual([]);
    expect(await as(w.student, () => db.query("select id from public.lg_essay_queue(null, 100)"))).toEqual([]);

    // RLS: begona talaba va begona Expert javob matnini o'qiy olmaydi.
    expect(await as(w.stranger, () => db.query('select id from public.lg_essays where id = $1', [essay.id]))).toEqual([]);
    expect(await as(w.outsider, () => db.query('select id from public.lg_essays'))).toEqual([]);
    expect(await as(w.expert, () => db.query('select id from public.lg_essays'))).toHaveLength(1);

    await fails(() => review(w.outsider, essay.id, 'accepted'), NOT_FOUND);
    await fails(() => review(w.student, essay.id, 'accepted'), NOT_FOUND);
    await fails(() => review(w.expert, foreign.id, 'accepted'), NOT_FOUND);
    await fails(() => review(w.expert, essay.id, 'graded'), INVALID, 'decision');
    await fails(() => review(w.expert, essay.id, 'accepted', ' a '), INVALID, 'feedback');

    await review(w.admin, foreign.id, 'accepted');
    await review(w.expert, essay.id, 'returned', "Misollar yetarli emas.");
    await fails(() => review(w.admin, essay.id, 'accepted'), STATE, 'reviewed');

    // Admin o'z javobini o'zi ko'rib chiqa olmaydi (talaba sifatida yozgan bo'lsa).
    const self = await submit(w.admin, task.id, words(10));
    await fails(() => review(w.admin, self.id, 'accepted'), NOT_FOUND);
  });

  it("qaror talabaga bildirishnoma bo'ladi (izoh matnisiz), audit yoziladi", async () => {
    const w = await world();
    const task = await as(w.admin, () => saveTask(null, null));
    await publish(w.admin, task.id);
    const essay = await submit(w.student, task.id, words(10));
    await review(w.expert, essay.id, 'returned', "Maxfiy izoh matni");
    const notes = await as(w.student, () => db.query<{ kind: string; link: string; metadata: Record<string, unknown> }>('select kind, link, metadata from public.notifications_list(30, null)'));
    expect(notes).toEqual([{ kind: 'linguistics.essay_returned', link: `/linguistics/essays/${task.id}`, metadata: { section: 'lexicology' } }]);
    const audit = await db.query<{ action: string }>("select action from public.audit_logs where action like 'linguistics.essay%' order by created_at, action");
    expect(audit.map((r) => r.action).sort()).toEqual([
      'linguistics.essay_reviewed',
      'linguistics.essay_submitted',
      'linguistics.essay_task_created',
      'linguistics.essay_task_status',
    ]);
  });

  it("javobi bor topshiriq qoralamaga qaytmaydi, faqat arxivga; arxivdagiga javob yuborilmaydi", async () => {
    const w = await world();
    const task = await as(w.admin, () => saveTask(null, null));
    await publish(w.admin, task.id);
    await submit(w.student, task.id, words(10));
    await fails(() => as(w.admin, () => db.query("select public.lg_set_essay_task_status($1, 'draft')", [task.id])), STATE, 'has_answers');
    await as(w.admin, () => db.query("select public.lg_set_essay_task_status($1, 'archived')", [task.id]));
    await fails(() => submit(w.stranger, task.id, words(10)), NOT_FOUND);
  });

  it("TOTP yoqilgan talaba aal1 seansda javob yubora olmaydi va ko'rmaydi; anon — ruxsat yo'q", async () => {
    const w = await world();
    const task = await as(w.admin, () => saveTask(null, null));
    await publish(w.admin, task.id);
    await db.query(
      "insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), $1, 'totp', 'verified', now(), now())",
      [w.student],
    );
    await fails(() => as(w.student, () => db.query('select * from public.lg_submit_essay($1, $2)', [task.id, words(10)]), 'aal1'), NOT_FOUND);
    expect(await as(w.student, () => db.query('select id from public.lg_essay_tasks'), 'aal1')).toEqual([]);
    const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select id from public.lg_essays')));
    expect(anon.code).toBe(SQLSTATE.insufficientPrivilege);
  });

  it("rollback hammasini olib tashlaydi, migratsiya qayta qo'llanadi", async () => {
    const objects = () =>
      db
        .query<{ name: string }>(
          `select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and (p.proname like 'lg_%essay%' or p.proname = 'lg_word_count')
              -- keyingi migratsiyaniki (20261210100000, D-76) — bu rollback doirasiga kirmaydi
              and p.proname <> 'lg_delete_essay_task'
           union all select 'table:' || c.relname from pg_class c where c.relname in ('lg_essays', 'lg_essay_tasks') and c.relkind = 'r'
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
    // Keyingi migratsiya (yozuv variantlari) saqlash funksiyasini o'raydi — avval u qaytariladi.
    await run('../rollback/20261211100000_linguistic_scripts.down.sql');
    const before = await objects();
    expect(before).toHaveLength(9);
    await run('../rollback/20261207160000_linguistic_essays.down.sql');
    expect(await objects()).toEqual([]);
    await run('../migrations/20261207160000_linguistic_essays.sql');
    expect(await objects()).toEqual(before);
  });
});
