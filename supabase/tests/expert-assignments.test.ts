import { accessV2, DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/** Expert biriktirish (supabase/migrations/20261201110000_expert_assignments.sql, D-64). */
const OBSERVATION = 'pedagogical_observation';
const PRACTICE = 'practice_portfolio';
const INVALID_PARAMETER = '22023';

describe('expert biriktirish', () => {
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
  const institution = async (uz: string) =>
    db.query<{ id: string }>('insert into public.institutions (name) values ($1) returning id', [JSON.stringify({ uz })]).then((r) => r[0]!.id);
  const student = async (institutionId: string | null, group: string | null, status = 'active') => {
    const id = await member('student', status);
    await db.query('update public.profiles set institution_id = $2, group_name = $3, course_year = 3, email = $4, birth_date = $5 where id = $1', [
      id, institutionId, group, `${id}@example.test`, '2003-01-01',
    ]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);

  const assign = (expert: string, institutionId: string, module = OBSERVATION, group: string | null = null) =>
    db
      .query<{ result: string }>('select public.assign_expert($1, $2, $3, $4) as result', [expert, institutionId, module, group])
      .then((r) => r[0]!.result);
  const revoke = (id: string) => db.query('select public.revoke_expert_assignment($1)', [id]);
  // private sxemasiga API rollari kira olmaydi: so'rov egasining token da'volari (as() ularni qo'ygan) saqlanib,
  // funksiya egasi nomidan chaqiriladi, so'ng rol qaytariladi.
  const isAssigned = async (studentId: string, module: string) => {
    await db.query('reset role');
    try {
      const [row] = await db.query<{ ok: boolean }>('select private.is_assigned_expert($1, $2) as ok', [studentId, module]);
      return row!.ok;
    } finally {
      await db.query('set local role authenticated');
    }
  };
  const auditOf = (action: string) =>
    db.query<{ actor_id: string; entity_id: string; metadata: Record<string, unknown> }>(
      'select actor_id::text, entity_id, metadata from public.audit_logs where action = $1',
      [action],
    );

  it("modul kodlari shared ro'yxati bilan bir xil", async () => {
    const [row] = await db.query<{ def: string }>(
      "select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'expert_assignments_module_known'",
    );
    for (const code of accessV2.MODULES) expect(row!.def).toContain(`'${code}'`);
    expect((row!.def.match(/'[a-z_]+'/g) ?? []).length).toBe(accessV2.MODULES.length);
  });

  describe('biriktirish (assign_expert)', () => {
    it("Admin biriktiradi: qamrov saqlanadi, guruh tozalanadi, audit yoziladi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A universiteti');
      const id = await as(admin, () => assign(expert, inst, PRACTICE, '  3-A  '));
      const [row] = await db.query<Record<string, unknown>>(
        'select expert_id::text, institution_id::text, group_name, module_code, assigned_by::text, revoked_at from public.expert_assignments where id = $1',
        [id],
      );
      expect(row).toEqual({ expert_id: expert, institution_id: inst, group_name: '3-A', module_code: PRACTICE, assigned_by: admin, revoked_at: null });
      expect(await auditOf('experts.assigned')).toEqual([
        { actor_id: admin, entity_id: expert, metadata: { assignment_id: id, institution_id: inst, group_name: '3-A', module_code: PRACTICE } },
      ]);
    });

    it("bir xil faol biriktirish takrorlanmaydi (guruh katta-kichik harfga qaramay); boshqa modul, guruh yoki muassasa mumkin; bekor qilingach qayta", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      const other = await institution('B');
      const first = await as(admin, () => assign(expert, inst, OBSERVATION, '3-A'));
      for (const duplicate of ['3-a', ' 3-A ']) {
        expect((await expectFailure(db, () => as(admin, () => assign(expert, inst, OBSERVATION, duplicate)))).code).toBe(DATABASE_ERRORS.invalidState);
      }
      await as(admin, () => assign(expert, inst, PRACTICE, '3-A'));
      await as(admin, () => assign(expert, inst, OBSERVATION, '3-B'));
      await as(admin, () => assign(expert, inst, OBSERVATION, null));
      await as(admin, () => assign(expert, other, OBSERVATION, '3-A'));
      await as(admin, () => revoke(first));
      await as(admin, () => assign(expert, inst, OBSERVATION, '3-A'));
    });

    it("muassasa bo'yicha biriktirishda (guruhsiz) ham takrorlanmaydi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      await as(admin, () => assign(expert, inst));
      expect((await expectFailure(db, () => as(admin, () => assign(expert, inst)))).code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("faqat faol Expert'ga: Talaba, Admin, bloklangan, roli olib tashlangan Expert — PL002; mavjud bo'lmagan — PL001", async () => {
      const admin = await member('admin');
      const inst = await institution('A');
      const revoked = await member('expert');
      await db.query('update public.user_roles set revoked_at = now(), revoked_by = $1 where user_id = $2', [admin, revoked]);
      for (const target of [await member('student'), await member('admin'), await member('expert', 'blocked'), revoked]) {
        expect((await expectFailure(db, () => as(admin, () => assign(target, inst)))).code).toBe(DATABASE_ERRORS.invalidState);
      }
      expect((await expectFailure(db, () => as(admin, () => assign(randomUUID(), inst)))).code).toBe(DATABASE_ERRORS.notFound);
      const fresh = await member('expert');
      expect((await expectFailure(db, () => as(admin, () => assign(fresh, randomUUID())))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("Expert o'ziga o'zi biriktira olmaydi; Admin bo'lmaganlar va aal1 Admin — PL001", async () => {
      const inst = await institution('A');
      const adminExpert = await member('admin');
      await db.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [adminExpert]);
      expect((await expectFailure(db, () => as(adminExpert, () => assign(adminExpert, inst)))).code).toBe(DATABASE_ERRORS.ownAccount);

      const expert = await member('expert');
      for (const [role, aal] of [['expert', 'aal2'], ['student', 'aal2'], ['tech_admin', 'aal2'], ['admin', 'aal1']] as const) {
        const actor = await member(role);
        expect((await expectFailure(db, () => as(actor, () => assign(expert, inst), aal))).code, role).toBe(DATABASE_ERRORS.notFound);
      }
      expect((await expectFailure(db, () => as(expert, () => assign(expert, inst)))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("noto'g'ri modul va juda uzun guruh nomi — 22023", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      for (const [module, group] of [['L', null], ['', null], [OBSERVATION, 'a'.repeat(41)]] as const) {
        expect((await expectFailure(db, () => as(admin, () => assign(expert, inst, module, group)))).code).toBe(INVALID_PARAMETER);
      }
    });

    it("anon chaqira olmaydi", async () => {
      const inst = await institution('A');
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => assign(randomUUID(), inst)));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe('bekor qilish (revoke_expert_assignment)', () => {
    it("bekor qilinadi, yozuv o'chmaydi, audit yoziladi; qayta bekor qilish PL002; yo'q — PL001; ruxsatsiz — PL001", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      const id = await as(admin, () => assign(expert, inst));
      await as(admin, () => revoke(id));
      const [row] = await db.query<{ revoked_by: string; revoked_at: Date }>('select revoked_by::text, revoked_at from public.expert_assignments where id = $1', [id]);
      expect(row!.revoked_by).toBe(admin);
      expect(row!.revoked_at).toBeInstanceOf(Date);
      expect(await auditOf('experts.assignment_revoked')).toEqual([{ actor_id: admin, entity_id: expert, metadata: { assignment_id: id } }]);
      expect((await expectFailure(db, () => as(admin, () => revoke(id)))).code).toBe(DATABASE_ERRORS.invalidState);
      expect((await expectFailure(db, () => as(admin, () => revoke(randomUUID())))).code).toBe(DATABASE_ERRORS.notFound);
      const id2 = await as(admin, () => assign(expert, inst, PRACTICE));
      for (const actor of [expert, await member('student')]) {
        expect((await expectFailure(db, () => as(actor, () => revoke(id2)))).code).toBe(DATABASE_ERRORS.notFound);
      }
    });

    it("API orqali to'g'ridan-to'g'ri yozib, o'chirib bo'lmaydi (Admin ham)", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      const id = await as(admin, () => assign(expert, inst));
      for (const [sql, params] of [
        ["update public.expert_assignments set revoked_at = now(), revoked_by = $1 where id = $2", [admin, id]],
        ['delete from public.expert_assignments where id = $1', [id]],
        ["insert into public.expert_assignments (expert_id, institution_id, module_code, assigned_by) values ($1, $2, 'practice_portfolio', $3)", [expert, inst, admin]],
      ] as [string, unknown[]][]) {
        for (const actor of [admin, expert]) {
          expect((await expectFailure(db, () => as(actor, () => db.query(sql, params)))).code, sql).toBe(SQLSTATE.insufficientPrivilege);
        }
      }
    });
  });

  describe('is_assigned_expert', () => {
    it("muassasa, guruh va modul mos bo'lsa true; birortasi mos kelmasa false", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      const other = await institution('B');
      await as(admin, () => assign(expert, inst, OBSERVATION, '3-A'));
      const inGroup = await student(inst, '3-a');
      const otherGroup = await student(inst, '3-B');
      const noGroup = await student(inst, null);
      const otherInst = await student(other, '3-A');
      const noInst = await student(null, '3-A');
      const result = await as(expert, async () => ({
        inGroup: await isAssigned(inGroup, OBSERVATION),
        otherGroup: await isAssigned(otherGroup, OBSERVATION),
        noGroup: await isAssigned(noGroup, OBSERVATION),
        otherInst: await isAssigned(otherInst, OBSERVATION),
        noInst: await isAssigned(noInst, OBSERVATION),
        otherModule: await isAssigned(inGroup, PRACTICE),
        unknownStudent: await isAssigned(randomUUID(), OBSERVATION),
        nullModule: await isAssigned(inGroup, null as unknown as string),
      }));
      expect(result).toEqual({
        inGroup: true, otherGroup: false, noGroup: false, otherInst: false, noInst: false, otherModule: false, unknownStudent: false, nullModule: false,
      });
    });

    it("guruhsiz biriktirish muassasadagi hamma guruhni qamraydi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      await as(admin, () => assign(expert, inst));
      const s1 = await student(inst, '3-A');
      const s2 = await student(inst, null);
      expect(await as(expert, async () => [await isAssigned(s1, OBSERVATION), await isAssigned(s2, OBSERVATION)])).toEqual([true, true]);
    });

    it("bekor qilingan biriktirish, tasdiqlanmagan talaba, aal1 va boshqa Expert uchun false", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const stranger = await member('expert');
      const inst = await institution('A');
      const id = await as(admin, () => assign(expert, inst));
      const active = await student(inst, '3-A');
      const pending = await student(inst, '3-A', 'pending');
      expect(await as(expert, () => isAssigned(pending, OBSERVATION))).toBe(false);
      expect(await as(expert, () => isAssigned(active, OBSERVATION), 'aal1')).toBe(false);
      expect(await as(stranger, () => isAssigned(active, OBSERVATION))).toBe(false);
      expect(await as(expert, () => isAssigned(active, OBSERVATION))).toBe(true);
      await as(admin, () => revoke(id));
      expect(await as(expert, () => isAssigned(active, OBSERVATION))).toBe(false);
    });

    it("Expert roli olib tashlansa yoki hisob bloklansa biriktirish ishlamaydi; Admin va Talaba uchun false", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      await as(admin, () => assign(expert, inst));
      const s = await student(inst, '3-A');
      expect(await as(admin, () => isAssigned(s, OBSERVATION))).toBe(false);
      expect(await as(s, () => isAssigned(s, OBSERVATION))).toBe(false);
      await db.query('update public.user_roles set revoked_at = now(), revoked_by = $1 where user_id = $2', [admin, expert]);
      expect(await as(expert, () => isAssigned(s, OBSERVATION))).toBe(false);
    });
  });

  describe("biriktirilgan talabalar ro'yxati (assigned_students)", () => {
    it("Expert faqat biriktirilgan talabalarni ko'radi; faqat ruxsat etilgan ustunlar", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A universiteti');
      const other = await institution('B');
      await as(admin, () => assign(expert, inst, OBSERVATION, '3-A'));
      const mine = await student(inst, '3-A');
      await student(inst, '3-B');
      await student(other, '3-A');
      await student(inst, '3-A', 'pending');
      const rows = await as(expert, () => db.query<Record<string, unknown>>('select * from public.assigned_students'));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toEqual({
        student_id: mine, first_name: expect.any(String), last_name: expect.any(String), institution_id: inst,
        institution_name: { uz: 'A universiteti' }, group_name: '3-A', course_year: 3, module_code: OBSERVATION,
      });
      const columns = Object.keys(rows[0]!);
      for (const forbidden of ['phone', 'email', 'birth_date', 'birth_place', 'username']) expect(columns).not.toContain(forbidden);
    });

    it("bir talaba bir nechta modul bo'yicha biriktirilsa har modul uchun qator; bekor qilingach yo'qoladi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      const a = await as(admin, () => assign(expert, inst, OBSERVATION));
      await as(admin, () => assign(expert, inst, PRACTICE));
      await student(inst, '3-A');
      const modules = () => as(expert, () => db.query<{ module_code: string }>('select module_code from public.assigned_students order by 1')).then((r) => r.map((x) => x.module_code));
      expect(await modules()).toEqual([PRACTICE, OBSERVATION].sort());
      await as(admin, () => revoke(a));
      expect(await modules()).toEqual([PRACTICE]);
    });

    it("Expert talabaning profilini to'g'ridan-to'g'ri o'qiy olmaydi; boshqa rollar ro'yxatni ko'rmaydi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution('A');
      await as(admin, () => assign(expert, inst));
      const s = await student(inst, '3-A');
      expect(await as(expert, () => db.query('select 1 from public.profiles where id = $1', [s]))).toEqual([]);
      const other = await member('expert');
      expect(await as(other, () => db.query('select 1 from public.assigned_students'))).toEqual([]);
      expect(await as(admin, () => db.query('select 1 from public.assigned_students'))).toEqual([]);
      expect(await as(await member('tech_admin'), () => db.query('select 1 from public.assigned_students'))).toEqual([]);
      expect(await as(expert, () => db.query('select 1 from public.assigned_students'), 'aal1')).toEqual([]);
      expect(await asRole(db, { role: 'anon' }, () => db.query('select 1 from public.assigned_students').catch((e: { code?: string }) => e.code))).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe("biriktirishlarni ko'rish", () => {
    it("Expert o'zinikini (bekor qilinganlar bilan), Admin (aal2) hammasini ko'radi; boshqalar hech narsa", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const other = await member('expert');
      const inst = await institution('A');
      const first = await as(admin, () => assign(expert, inst, OBSERVATION));
      await as(admin, () => assign(expert, inst, PRACTICE));
      await as(admin, () => assign(other, inst, OBSERVATION));
      await as(admin, () => revoke(first));
      const count = () => db.query<{ n: number }>('select count(*)::int as n from public.expert_assignments').then((r) => r[0]!.n);
      expect(await as(expert, count)).toBe(2);
      expect(await as(other, count)).toBe(1);
      expect(await as(admin, count)).toBe(3);
      expect(await as(admin, count, 'aal1')).toBe(0);
      expect(await as(expert, count, 'aal1')).toBe(0);
      expect(await as(await member('student'), count)).toBe(0);
      expect(await as(await member('tech_admin'), count)).toBe(0);
    });
  });
});
