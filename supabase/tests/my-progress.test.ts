import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/**
 * Bosh sahifa progressi (supabase/migrations/20261207150000_my_progress.sql): chaqiruvchining o'z sonlari, beshala
 * modul; boshqa foydalanuvchining yozuvi hisobga kirmaydi; faol + MFA bo'lmasa null; anon — ruxsat yo'q.
 */
type Progress = Record<string, Record<string, number | boolean>>;

describe('my_progress', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const student = async (extra: Record<string, unknown> = {}) => {
    const id = await createProfile(db, { status: 'active', ...extra });
    await db.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [id]);
    return id;
  };
  const progress = (userId: string, aal = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, () =>
      db.query<{ p: Progress | null }>('select public.my_progress() as p').then((rows) => rows[0]!.p),
    );
  const lesson = (author: string, status: 'draft' | 'submitted' | 'approved', reviewer: string) =>
    db.query(
      "insert into public.il_lessons (author_id, title, grade, subjects, status, submitted_at, reviewed_by, reviewed_at) values ($1, 'Ot so‘z turkumi', 4, array['mathematics','natural_science'], $2, case when $2 = 'draft' then null else now() end, case when $2 = 'approved' then $3::uuid end, case when $2 = 'approved' then now() end)",
      [author, status, reviewer],
    );

  it("yangi talaba — hamma son nol, amaliyotga yozilmagan", async () => {
    const me = await student();
    const p = (await progress(me))!;
    expect(p.integration).toEqual({ lessons: 0, submitted: 0, approved: 0 });
    expect(p.projects).toEqual({ projects: 0, approved: 0 });
    expect(p.observation).toMatchObject({ started: 0, submitted: 0, graded: 0 });
    expect(p.linguistics).toMatchObject({ mastered: 0, lectures_done: 0 });
    expect(p.practice).toEqual({ enrolled: false, completed: false, entries: 0, entries_accepted: 0, tasks_accepted: 0 });
  });

  it("faqat o'z darslari va loyihalari (a'zolik — faqat faol) hisoblanadi", async () => {
    const me = await student();
    const other = await student();
    const reviewer = await createProfile(db, { status: 'active' });
    await lesson(me, 'draft', reviewer);
    await lesson(me, 'submitted', reviewer);
    await lesson(me, 'approved', reviewer);
    await lesson(other, 'approved', reviewer);
    const mine = await db.query<{ id: string }>("insert into public.pj_projects (owner_id, kind, title, status) values ($1, 'e_module', 'Elektron modul', 'approved') returning id", [me]);
    const theirs = await db.query<{ id: string }>("insert into public.pj_projects (owner_id, kind, title) values ($1, 'e_module', 'Boshqa loyiha') returning id", [other]);
    await db.query("insert into public.pj_projects (owner_id, kind, title, deleted_at) values ($1, 'e_module', 'O‘chirilgan', now())", [me]);
    await db.query("insert into public.pj_members (project_id, user_id, role, status) values ($1, $2, 'coauthor', 'invited')", [theirs[0]!.id, me]);

    let p = (await progress(me))!;
    expect(p.integration).toEqual({ lessons: 3, submitted: 2, approved: 1 });
    expect(p.projects).toEqual({ projects: 1, approved: 1 });

    await db.query("update public.pj_members set status = 'active' where project_id = $1 and user_id = $2", [theirs[0]!.id, me]);
    p = (await progress(me))!;
    expect(p.projects).toEqual({ projects: 2, approved: 1 });
    expect(mine).toHaveLength(1);
    expect((await progress(other))!.integration).toEqual({ lessons: 1, submitted: 1, approved: 1 });
  });

  it("TOTP yoqilgan hisob aal1 seansda, faol bo'lmagan hisob — null; anon — ruxsat yo'q", async () => {
    const me = await student();
    await db.query(
      "insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), $1, 'totp', 'verified', now(), now())",
      [me],
    );
    expect(await progress(me, 'aal1')).toBeNull();
    expect(await progress(me, 'aal2')).not.toBeNull();
    const blocked = await student({ status: 'blocked' });
    expect(await progress(blocked)).toBeNull();
    const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select public.my_progress()')));
    expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
  });

  it("rollback funksiyani olib tashlaydi, migratsiya qayta qo'llanadi", async () => {
    const exists = () =>
      db.query<{ n: number }>("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'my_progress'").then((r) => r[0]!.n);
    // Fayl bayonotlarga bo'linadi ($$ ichidagi nuqta-vergul hisobga olinmaydi): so'rov bittadan bayonot oladi.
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
    expect(await exists()).toBe(1);
    await run('../rollback/20261207150000_my_progress.down.sql');
    expect(await exists()).toBe(0);
    await run('../migrations/20261207150000_my_progress.sql');
    expect(await exists()).toBe(1);
  });
});
