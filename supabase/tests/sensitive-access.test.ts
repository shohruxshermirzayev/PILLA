import { DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/** Technical Administrator uchun vaqtinchalik to'liq kirish (supabase/migrations/20261130200000_sensitive_access.sql, RBAC-04). */
const INVALID_PARAMETER = '22023';
const REASON = 'Foydalanuvchi shikoyatini tekshirish (tiket 42)';

describe("Technical Administrator'ning vaqtinchalik to'liq kirishi", () => {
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
  const asActor = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);

  const grant = (grantee: string, subject: string, reason = REASON, hours: number | null = 24) =>
    db
      .query<{ result: string }>('select public.grant_sensitive_access($1, $2, $3, $4) as result', [grantee, subject, reason, hours])
      .then((r) => r[0]!.result);
  const revoke = (grantId: string) => db.query('select public.revoke_sensitive_access($1)', [grantId]);
  const readProfile = (subject: string) =>
    db.query<{ id: string; username: string; phone: string; first_name: string }>('select * from public.read_sensitive_profile($1)', [subject]);
  const auditOf = (action: string) =>
    db.query<{ actor_id: string; entity_id: string; metadata: Record<string, unknown> }>(
      'select actor_id::text, entity_id, metadata from public.audit_logs where action = $1 order by seq',
      [action],
    );
  const age = (grantId: string, interval: string) =>
    db.query('update public.sensitive_access_grants set created_at = created_at - $2::interval, expires_at = expires_at - $2::interval where id = $1', [
      grantId,
      interval,
    ]);

  describe('ruxsat berish (grant_sensitive_access)', () => {
    it("Admin ruxsat beradi: muddat soatda, sabab saqlanadi, audit yoziladi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const id = await asActor(admin, () => grant(tech, subject, `  ${REASON}  `, 6));
      const [row] = await db.query<{ reason: string; granted_by: string; hours: number; revoked_at: Date | null }>(
        `select reason, granted_by::text, round(extract(epoch from expires_at - created_at) / 3600)::int as hours, revoked_at
         from public.sensitive_access_grants where id = $1`,
        [id],
      );
      expect(row).toEqual({ reason: REASON, granted_by: admin, hours: 6, revoked_at: null });
      const [entry] = await auditOf('sensitive_access.granted');
      expect(entry).toMatchObject({ actor_id: admin, entity_id: subject });
      expect(entry!.metadata).toMatchObject({ grant_id: id, grantee_id: tech, reason: REASON });
    });

    it.each([
      ['sabab juda qisqa', REASON.slice(0, 5), 24],
      ["sabab bo'sh", '   ', 24],
      ['sabab juda uzun', 'a'.repeat(501), 24],
      ['0 soat', REASON, 0],
      ['169 soat', REASON, 169],
      ['soat ko\'rsatilmagan', REASON, null],
    ])('noto\'g\'ri qiymat rad etiladi: %s', async (_label, reason, hours) => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const failure = await expectFailure(db, () => asActor(admin, () => grant(tech, subject, reason, hours)));
      expect(failure.code).toBe(INVALID_PARAMETER);
    });

    it("chegaraviy qiymatlar: 1 soat va 168 soat (7 kun) qabul qilinadi", async () => {
      const admin = await member('admin');
      const subject = await member('student');
      for (const hours of [1, 168]) {
        const tech = await member('tech_admin');
        await asActor(admin, () => grant(tech, subject, REASON, hours));
      }
    });

    it("faqat faol Technical Administrator'ga beriladi (PL002)", async () => {
      const admin = await member('admin');
      const subject = await member('student');
      const targets = [await member('student'), await member('expert'), await member('admin'), await member('tech_admin', 'blocked')];
      const revoked = await member('tech_admin');
      await db.query('update public.user_roles set revoked_at = now(), revoked_by = $1 where user_id = $2', [admin, revoked]);
      for (const target of [...targets, revoked]) {
        const failure = await expectFailure(db, () => asActor(admin, () => grant(target, subject)));
        expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
      }
    });

    it("o'ziga o'zi: PL003; mavjud bo'lmagan subject: PL001", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      expect((await expectFailure(db, () => asActor(admin, () => grant(tech, tech)))).code).toBe(DATABASE_ERRORS.ownAccount);
      expect((await expectFailure(db, () => asActor(admin, () => grant(tech, randomUUID())))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("shu juftlik uchun faol ruxsat bor bo'lsa PL002; bekor qilingan yoki muddati o'tgandan keyin yangisi beriladi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const first = await asActor(admin, () => grant(tech, subject));
      expect((await expectFailure(db, () => asActor(admin, () => grant(tech, subject)))).code).toBe(DATABASE_ERRORS.invalidState);
      await asActor(admin, () => revoke(first));
      const second = await asActor(admin, () => grant(tech, subject));
      await age(second, '2 days');
      await asActor(admin, () => grant(tech, subject));
    });

    it("Admin bo'lmagan rollar (aal1 Admin ham) ruxsat bera olmaydi", async () => {
      const tech = await member('tech_admin');
      const subject = await member('student');
      const attempts: [string, 'aal1' | 'aal2'][] = [['admin', 'aal1'], ['tech_admin', 'aal2'], ['expert', 'aal2'], ['student', 'aal2']];
      for (const [role, aal] of attempts) {
        const actor = await member(role);
        const failure = await expectFailure(db, () => asActor(actor, () => grant(tech, subject), aal));
        expect(failure.code, `${role}/${aal}`).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await db.query('select 1 from public.sensitive_access_grants')).toEqual([]);
    });
  });

  describe('ruxsatni bekor qilish (revoke_sensitive_access)', () => {
    it("ruxsat bekor bo'ladi, o'qish to'xtaydi, audit yoziladi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const id = await asActor(admin, () => grant(tech, subject));
      expect(await asActor(tech, () => readProfile(subject))).toHaveLength(1);
      await asActor(admin, () => revoke(id));
      expect((await expectFailure(db, () => asActor(tech, () => readProfile(subject)))).code).toBe(DATABASE_ERRORS.notFound);
      const [row] = await db.query<{ revoked_by: string }>('select revoked_by::text from public.sensitive_access_grants where id = $1', [id]);
      expect(row!.revoked_by).toBe(admin);
      expect(await auditOf('sensitive_access.revoked')).toEqual([
        { actor_id: admin, entity_id: subject, metadata: { grant_id: id, grantee_id: tech } },
      ]);
    });

    it("qayta bekor qilish va muddati o'tgan ruxsat: PL002; mavjud bo'lmagan: PL001", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const id = await asActor(admin, () => grant(tech, subject));
      await asActor(admin, () => revoke(id));
      expect((await expectFailure(db, () => asActor(admin, () => revoke(id)))).code).toBe(DATABASE_ERRORS.invalidState);
      const expired = await asActor(admin, () => grant(tech, subject));
      await age(expired, '2 days');
      expect((await expectFailure(db, () => asActor(admin, () => revoke(expired)))).code).toBe(DATABASE_ERRORS.invalidState);
      expect((await expectFailure(db, () => asActor(admin, () => revoke(randomUUID())))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("Admin bo'lmagan rol (Technical Administrator o'zi ham) bekor qila olmaydi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const id = await asActor(admin, () => grant(tech, subject));
      for (const actor of [tech, await member('student')]) {
        expect((await expectFailure(db, () => asActor(actor, () => revoke(id)))).code).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await asActor(tech, () => readProfile(subject))).toHaveLength(1);
    });
  });

  describe("to'liq profilni o'qish (read_sensitive_profile)", () => {
    it("ruxsati bor Technical Administrator niqobsiz profilni oladi va har o'qish auditga yoziladi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const id = await asActor(admin, () => grant(tech, subject));
      const [subjectRow] = await db.query<{ username: string; phone: string }>('select username, phone from public.profiles where id = $1', [subject]);

      const first = await asActor(tech, () => readProfile(subject));
      expect(first).toHaveLength(1);
      expect(first[0]).toMatchObject({ id: subject, username: subjectRow!.username, phone: subjectRow!.phone });
      await asActor(tech, () => readProfile(subject));
      expect(await auditOf('sensitive_access.profile_viewed')).toEqual([
        { actor_id: tech, entity_id: subject, metadata: { grant_id: id } },
        { actor_id: tech, entity_id: subject, metadata: { grant_id: id } },
      ]);
    });

    it("ruxsat faqat berilgan foydalanuvchiga va faqat berilgan Technical Administrator'ga tegishli", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const otherTech = await member('tech_admin');
      const subject = await member('student');
      const otherSubject = await member('student');
      await asActor(admin, () => grant(tech, subject));
      expect((await expectFailure(db, () => asActor(tech, () => readProfile(otherSubject)))).code).toBe(DATABASE_ERRORS.notFound);
      expect((await expectFailure(db, () => asActor(otherTech, () => readProfile(subject)))).code).toBe(DATABASE_ERRORS.notFound);
      expect(await auditOf('sensitive_access.profile_viewed')).toEqual([]);
    });

    it("muddati o'tgan ruxsat ishlamaydi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const id = await asActor(admin, () => grant(tech, subject, REASON, 1));
      expect(await asActor(tech, () => readProfile(subject))).toHaveLength(1);
      await age(id, '2 hours');
      expect((await expectFailure(db, () => asActor(tech, () => readProfile(subject)))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("rol olib tashlansa yoki hisob bloklansa ruxsat ishlamaydi", async () => {
      const admin = await member('admin');
      const subject = await member('student');
      const changes: [string, (tech: string) => Promise<unknown>][] = [
        ['rol olib tashlangan', (tech) => db.query('update public.user_roles set revoked_at = now(), revoked_by = $1 where user_id = $2', [admin, tech])],
        ['hisob bloklangan', (tech) => db.query("update public.profiles set status = 'blocked' where id = $1", [tech])],
      ];
      for (const [label, change] of changes) {
        const tech = await member('tech_admin');
        await asActor(admin, () => grant(tech, subject));
        await change(tech);
        expect((await expectFailure(db, () => asActor(tech, () => readProfile(subject)))).code, label).toBe(DATABASE_ERRORS.notFound);
      }
    });

    it("ruxsat berilgan Technical Administrator profillarni baribir to'g'ridan-to'g'ri o'qiy olmaydi (faqat funksiya orqali)", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      await asActor(admin, () => grant(tech, subject));
      const rows = await asActor(tech, () => db.query<{ id: string }>('select id from public.profiles where id = $1', [subject]));
      expect(rows).toEqual([]);
    });

    it("Admin, Expert, Talaba va anon bu funksiyadan foydalana olmaydi", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      await asActor(admin, () => grant(tech, subject));
      for (const actor of [admin, await member('expert'), await member('student')]) {
        expect((await expectFailure(db, () => asActor(actor, () => readProfile(subject)))).code).toBe(DATABASE_ERRORS.notFound);
      }
      const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => readProfile(subject)));
      expect(anon.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe("ruxsatlar ro'yxati (sensitive_access_grants)", () => {
    it("Admin hammasini, Technical Administrator faqat o'zinikini ko'radi; boshqalar hech narsani", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const otherTech = await member('tech_admin');
      const subject = await member('student');
      await asActor(admin, () => grant(tech, subject));
      await asActor(admin, () => grant(otherTech, subject));
      const count = () => db.query<{ n: number }>('select count(*)::int as n from public.sensitive_access_grants').then((r) => r[0]!.n);
      expect(await asActor(admin, count)).toBe(2);
      expect(await asActor(admin, count, 'aal1')).toBe(0);
      expect(await asActor(tech, count)).toBe(1);
      expect(await asActor(await member('student'), count)).toBe(0);
      expect(await asActor(await member('expert'), count)).toBe(0);
    });

    it("API rollari jadvalga to'g'ridan-to'g'ri yoza olmaydi (Admin ham)", async () => {
      const admin = await member('admin');
      const tech = await member('tech_admin');
      const subject = await member('student');
      const id = await asActor(admin, () => grant(tech, subject));
      const statements: [string, unknown[]][] = [
        ["insert into public.sensitive_access_grants (grantee_id, subject_id, reason, granted_by, expires_at) values ($1, $2, 'sababsiz kirish', $1, now() + interval '1 hour')", [tech, subject]],
        ['update public.sensitive_access_grants set expires_at = expires_at + interval \'1 day\' where id = $1', [id]],
        ['delete from public.sensitive_access_grants where id = $1', [id]],
      ];
      for (const actor of [admin, tech]) {
        for (const [sql, params] of statements) {
          const failure = await expectFailure(db, () => asActor(actor, () => db.query(sql, params)));
          expect(failure.code, sql).toBe(SQLSTATE.insufficientPrivilege);
        }
      }
    });

    it("jadval cheklovlari: o'ziga o'zi, 7 kundan uzun muddat va yarim bekor qilish yozuvi bo'lmaydi", async () => {
      const tech = await member('tech_admin');
      const subject = await member('student');
      const admin = await member('admin');
      const insert = (grantee: string, subjectId: string, expires: string, revoked = 'null, null') =>
        db.query(
          `insert into public.sensitive_access_grants (grantee_id, subject_id, reason, granted_by, expires_at, revoked_at, revoked_by)
           values ($1, $2, 'yetarlicha uzun sabab', $3, ${expires}, ${revoked})`,
          [grantee, subjectId, admin],
        );
      for (const run of [
        () => insert(tech, tech, "now() + interval '1 hour'"),
        () => insert(tech, subject, "now() + interval '8 days'"),
        () => insert(tech, subject, "now() - interval '1 hour'"),
        () => insert(tech, subject, "now() + interval '1 hour'", 'now(), null'),
      ]) {
        expect((await expectFailure(db, run)).code).toBe(SQLSTATE.checkViolation);
      }
    });
  });
});
