import { authIdentifier, DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  callFunction,
  createAuthUser,
  createProfile,
  createTestDatabase,
  expectFailure,
  insertProfile,
  nextNumber,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

/**
 * Ro'yxatdan o'tish va hisoblarni boshqarish (supabase/migrations/20261130120000_registration.sql):
 * muassasalar, profil maydonlari, ariza yaratish va ko'rib chiqish, bloklash, rol berish va olish,
 * "kamida bitta faol Admin" qoidasi.
 *
 * Funksiyalar REST API bajaradigan holatda chaqiriladi (`asRole`): rol va so'rov egasi o'rnatiladi.
 * Jadval egasi nomidan bajarilgan so'rovlar faqat sinov ma'lumotini tayyorlash va natijani tekshirish uchun.
 */

const CREATE_REGISTRATION = {
  p_user_id: 'uuid',
  p_username: 'text',
  p_phone: 'text',
  p_first_name: 'text',
  p_last_name: 'text',
  p_patronymic: 'text',
  p_institution_id: 'uuid',
  p_institution_other: 'text',
  p_faculty_name: 'text',
  p_specialization_name: 'text',
  p_course_year: 'smallint',
  p_group_name: 'text',
  p_birth_date: 'date',
  p_birth_place: 'text',
  p_email: 'text',
  p_locale: 'text',
  p_study_form: 'text',
  p_terms_version: 'text',
} as const;

const RESUBMIT_REGISTRATION = {
  p_phone: 'text',
  p_first_name: 'text',
  p_last_name: 'text',
  p_patronymic: 'text',
  p_institution_id: 'uuid',
  p_institution_other: 'text',
  p_faculty_name: 'text',
  p_specialization_name: 'text',
  p_course_year: 'smallint',
  p_group_name: 'text',
  p_birth_date: 'date',
  p_birth_place: 'text',
  p_study_form: 'text',
} as const;

const REVIEW_REGISTRATION = {
  p_profile_id: 'uuid',
  p_decision: 'public.registration_decision',
  p_reason: 'text',
} as const;

const SET_PROFILE_BLOCKED = { p_profile_id: 'uuid', p_blocked: 'boolean', p_reason: 'text' } as const;
const ROLE_CHANGE = { p_user_id: 'uuid', p_role_code: 'text' } as const;

/** `private.lock_admin_membership()` ushlaydigan qulf raqami. */
const ADMIN_MEMBERSHIP_LOCK = 7305001;

type Application = Record<string, unknown> & { p_username: string; p_phone: string };

describe("ro'yxatdan o'tish va hisoblarni boshqarish", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  /** Forma to'ldirilgandagi to'g'ri ariza (BR-01); har chaqiruvda username va telefon yangi. */
  const validApplication = (overrides: Record<string, unknown> = {}): Application => {
    const n = nextNumber();
    return {
      p_username: `ariza${n}_${randomUUID().slice(0, 8)}`,
      p_phone: `+99891${String(1_000_000 + n)}`,
      p_first_name: 'Aziza',
      p_last_name: 'Karimova',
      p_patronymic: 'Anvar qizi',
      p_institution_id: null,
      p_institution_other: "Farg'ona davlat universiteti",
      p_faculty_name: 'Pedagogika fakulteti',
      p_specialization_name: "Boshlang'ich ta'lim",
      p_course_year: 2,
      p_group_name: 'BT-21',
      p_study_form: 'full_time',
      ...overrides,
    };
  };

  /** Server bajaradigan ish: Auth hisobi (username'dan hosil qilingan manzil bilan) va ariza. */
  const submit = async (overrides: Record<string, unknown> = {}): Promise<Application & { id: string }> => {
    const application = validApplication(overrides);
    const id = await createAuthUser(db, authIdentifier(application.p_username));
    await asRole(db, { role: 'service_role' }, () =>
      callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...application }),
    );
    return { id, ...application };
  };

  const grantDirectly = (userId: string, roleCode: string, extra: Record<string, unknown> = {}) => {
    const values: Record<string, unknown> = { user_id: userId, role_code: roleCode, ...extra };
    const columns = Object.keys(values);
    return db.query(
      `insert into public.user_roles (${columns.join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
      Object.values(values),
    );
  };

  /** Faol hisob, ko'rsatilgan rol bilan. */
  const createMember = async (roleCode: string | null, status = 'active'): Promise<string> => {
    const id = await createProfile(db, { status });
    if (roleCode) await grantDirectly(id, roleCode);
    return id;
  };

  /** So'rovni foydalanuvchi nomidan bajaradi. `aal2` — ikki bosqichli kirishdan o'tgan seans. */
  const as = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal1') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  /** Admin seansi: ikki bosqichli kirishdan o'tgan. */
  const asAdmin = <T>(adminId: string, action: () => Promise<T>) => as(adminId, action, 'aal2');

  const review = (profileId: string, decision: string, reason?: string) =>
    callFunction(db, 'review_registration', REVIEW_REGISTRATION, {
      p_profile_id: profileId,
      p_decision: decision,
      ...(reason === undefined ? {} : { p_reason: reason }),
    });
  const setBlocked = (profileId: string, blocked: boolean, reason?: string) =>
    callFunction(db, 'set_profile_blocked', SET_PROFILE_BLOCKED, {
      p_profile_id: profileId,
      p_blocked: blocked,
      ...(reason === undefined ? {} : { p_reason: reason }),
    });
  const grantRole = (userId: string, roleCode: string) =>
    callFunction(db, 'grant_role', ROLE_CHANGE, { p_user_id: userId, p_role_code: roleCode });
  const revokeRole = (userId: string, roleCode: string) =>
    callFunction(db, 'revoke_role', ROLE_CHANGE, { p_user_id: userId, p_role_code: roleCode });

  const statusOf = async (profileId: string) =>
    (await db.query<{ status: string }>('select status::text from public.profiles where id = $1', [profileId]))[0]?.status;
  const activeRolesOf = async (userId: string) =>
    (
      await db.query<{ role_code: string }>(
        'select role_code from public.user_roles where user_id = $1 and revoked_at is null order by role_code',
        [userId],
      )
    ).map((row) => row.role_code);
  /** Profil bo'yicha audit yozuvlari, yozilish tartibida (bir tranzaksiyada vaqt bir xil — tartibni `seq` beradi). */
  const auditOf = (entityId: string) =>
    db.query<{ action: string; actor_id: string | null; metadata: Record<string, unknown> }>(
      `select action, actor_id::text, metadata from public.audit_logs
       where entity_type = 'profile' and entity_id = $1 order by seq`,
      [entityId],
    );

  // -------------------------------------------------------------------------------------------
  describe("muassasalar ma'lumotnomasi", () => {
    it("kirmagan foydalanuvchi faol muassasalarni ko'radi: ro'yxatdan o'tish formasi uchun", async () => {
      const rows = await asRole(db, { role: 'anon' }, () =>
        db.query<{ uz: string; cyrl: string; ru: string; en: string }>(
          `select name ->> 'uz' as uz, name ->> 'uz-Cyrl' as cyrl, name ->> 'ru' as ru, name ->> 'en' as en
           from public.institutions`,
        ),
      );
      expect(rows).toEqual([
        {
          uz: 'Namangan davlat universiteti',
          cyrl: 'Наманган давлат университети',
          ru: 'Наманганский государственный университет',
          en: 'Namangan State University',
        },
      ]);
    });

    it("arxivlangan muassasa ro'yxatda ko'rinmaydi; Admin uni ko'radi", async () => {
      await db.query(`insert into public.institutions (name, status) values ('{"uz": "Yopilgan institut"}', 'archived')`);
      const admin = await createMember('admin');
      const student = await createMember('student');
      const names = () =>
        db.query<{ uz: string }>("select name ->> 'uz' as uz from public.institutions order by 1").then((rows) =>
          rows.map((row) => row.uz),
        );
      expect(await asRole(db, { role: 'anon' }, names)).toEqual(['Namangan davlat universiteti']);
      expect(await as(student, names)).toEqual(['Namangan davlat universiteti']);
      expect(await asAdmin(admin, names)).toEqual(['Namangan davlat universiteti', 'Yopilgan institut']);
      // TOTP'siz seansda Admin ham faqat faollarini ko'radi.
      expect(await as(admin, names)).toEqual(['Namangan davlat universiteti']);
    });

    it("o'zbekcha nomsiz yoki noma'lum holatli muassasa qabul qilinmaydi", async () => {
      for (const sql of [
        `insert into public.institutions (name) values ('{"ru": "Институт"}')`,
        `insert into public.institutions (name) values ('{"uz": "   "}')`,
        `insert into public.institutions (name) values ('"Institut"')`,
        `insert into public.institutions (name, status) values ('{"uz": "Institut"}', 'hidden')`,
      ]) {
        const failure = await expectFailure(db, () => db.query(sql));
        expect(failure.code, sql).toBe(SQLSTATE.checkViolation);
      }
    });

    it("API orqali ma'lumotnomani hech kim o'zgartira olmaydi (Admin ham): yozish amali hali ochilmagan", async () => {
      const admin = await createMember('admin');
      const attempts = [
        `insert into public.institutions (name) values ('{"uz": "Soxta universitet"}')`,
        `update public.institutions set status = 'archived'`,
        'delete from public.institutions',
      ];
      for (const sql of attempts) {
        const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query(sql)));
        expect(anon.code, `anon: ${sql}`).toBe(SQLSTATE.insufficientPrivilege);
        const privileged = await expectFailure(db, () => asAdmin(admin, () => db.query(sql)));
        expect(privileged.code, `admin: ${sql}`).toBe(SQLSTATE.insufficientPrivilege);
      }
    });
  });

  // -------------------------------------------------------------------------------------------
  describe('profil maydonlari', () => {
    it('ism va familiya majburiy', async () => {
      for (const missing of [{ first_name: null }, { last_name: null }]) {
        const id = await createAuthUser(db);
        const failure = await expectFailure(db, () => insertProfile(db, id, missing));
        expect(failure.code).toBe(SQLSTATE.checkViolation);
        expect(failure.message).toContain('profiles_name_required');
      }
    });

    it("o'chirilgan hisobda shaxsiy ma'lumot bo'lmasligi mumkin", async () => {
      const id = await createProfile(db);
      await db.query(
        "update public.profiles set status = 'deleted', first_name = null, last_name = null, phone = null where id = $1",
        [id],
      );
      expect(await statusOf(id)).toBe('deleted');
    });

    it.each([
      ['first_name', '   '],
      ['last_name', ''],
      ['first_name', 'a'.repeat(81)],
      ['patronymic', ' '],
      ['institution_other', 'x'],
      ['faculty_name', 'f'],
      ['specialization_name', 'y'.repeat(201)],
      ['group_name', ''],
      ['group_name', 'g'.repeat(41)],
      ['birth_place', 'q'],
      ['course_year', 0],
      ['course_year', 7],
      ['birth_date', '1929-12-31'],
      ['email', 'manzil-emas'],
      ['email', 'ikki@belgi@example.uz'],
      ['email', "bo'sh joy@example.uz"],
      ['email', 'Katta@Example.uz'],
    ])('%s = %j qabul qilinmaydi', async (column, value) => {
      const id = await createAuthUser(db);
      const failure = await expectFailure(db, () => insertProfile(db, id, { [column]: value }));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
    });

    it("to'liq to'ldirilgan profil qabul qilinadi", async () => {
      const [institution] = await db.query<{ id: string }>('select id::text from public.institutions limit 1');
      const id = await createProfile(db, {
        patronymic: 'Anvar qizi',
        institution_id: institution!.id,
        faculty_name: 'Pedagogika fakulteti',
        specialization_name: "Boshlang'ich ta'lim",
        course_year: 6,
        group_name: 'BT-21',
        birth_date: '2004-05-17',
        birth_place: 'Namangan shahri',
        email: 'aziza@example.uz',
      });
      const [row] = await db.query<{ course_year: number; birth_date: string; verified: string | null }>(
        'select course_year::int, birth_date::text, email_verified_at::text as verified from public.profiles where id = $1',
        [id],
      );
      expect(row).toEqual({ course_year: 6, birth_date: '2004-05-17', verified: null });
    });

    it("muassasa ma'lumotnomadan tanlanadi yoki matn bilan yoziladi — ikkalasi birga emas", async () => {
      const [institution] = await db.query<{ id: string }>('select id::text from public.institutions limit 1');
      const id = await createAuthUser(db);
      const failure = await expectFailure(db, () =>
        insertProfile(db, id, { institution_id: institution!.id, institution_other: 'Boshqa universitet' }),
      );
      expect(failure.code).toBe(SQLSTATE.checkViolation);
      expect(failure.message).toContain('profiles_institution_single');
    });

    it("mavjud bo'lmagan muassasaga bog'lab bo'lmaydi", async () => {
      const id = await createAuthUser(db);
      const failure = await expectFailure(db, () => insertProfile(db, id, { institution_id: randomUUID() }));
      expect(failure.code).toBe(SQLSTATE.foreignKeyViolation);
    });

    it('bitta email faqat bitta hisobda', async () => {
      await createProfile(db, { email: 'umumiy@example.uz' });
      const second = await createAuthUser(db);
      const failure = await expectFailure(db, () => insertProfile(db, second, { email: 'umumiy@example.uz' }));
      expect(failure.code).toBe(SQLSTATE.uniqueViolation);
      expect(failure.message).toContain('profiles_email_key');
    });

    it("email ko'rsatilmagan hisoblar bir-biriga xalaqit bermaydi", async () => {
      await createProfile(db);
      await createProfile(db);
      const [row] = await db.query<{ total: number }>(
        'select count(*)::int as total from public.profiles where email is null',
      );
      expect(row!.total).toBeGreaterThanOrEqual(2);
    });

    it("email yo'q bo'lsa uni tasdiqlangan deb belgilab bo'lmaydi", async () => {
      const id = await createAuthUser(db);
      const failure = await expectFailure(db, () => insertProfile(db, id, { email_verified_at: '2026-11-30T10:00:00Z' }));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
      expect(failure.message).toContain('profiles_email_verified_needs_email');
    });

    it("foydalanuvchi API orqali o'z ismi, emaili yoki holatini o'zgartira olmaydi", async () => {
      const student = await createMember('student');
      for (const assignment of ["first_name = 'Boshqa'", "email = 'yangi@example.uz'", 'email_verified_at = now()', 'course_year = 4']) {
        const failure = await expectFailure(db, () =>
          as(student, () => db.query(`update public.profiles set ${assignment} where id = $1`, [student])),
        );
        expect(failure.code, assignment).toBe(SQLSTATE.insufficientPrivilege);
      }
    });

    it("Technical Administrator niqoblangan ko'rinishda ism, email va o'quv ma'lumotini ko'rmaydi", async () => {
      await createProfile(db, { status: 'active', email: 'maxfiy@example.uz' });
      const techAdmin = await createMember('tech_admin');
      const columns = await db.query<{ column_name: string }>(
        `select column_name::text from information_schema.columns
         where table_schema = 'public' and table_name = 'profiles_masked' order by 1`,
      );
      expect(columns.map((row) => row.column_name)).toEqual([
        'created_at',
        'deleted_at',
        'id',
        'is_test_account',
        'status',
        'updated_at',
      ]);
      // Asosiy jadvalda texnik administrator faqat o'z qatorini ko'radi.
      const visible = await as(techAdmin, () => db.query<{ id: string }>('select id::text from public.profiles'));
      expect(visible).toEqual([{ id: techAdmin }]);
    });
  });

  // -------------------------------------------------------------------------------------------
  describe('username bandligi', () => {
    const available = (username: string) =>
      callFunction<{ result: boolean }>(db, 'username_available', { p_username: 'text' }, { p_username: username }).then(
        (rows) => rows[0]!.result,
      );

    it("bo'sh username uchun rost, band username uchun yolg'on qaytaradi", async () => {
      const taken = await submit();
      const results = await asRole(db, { role: 'service_role' }, async () => [
        await available(`bosh_${randomUUID().slice(0, 8)}`),
        await available(taken.p_username),
      ]);
      expect(results).toEqual([true, false]);
    });

    it("harf registri va chetdagi bo'shliqlar natijaga ta'sir qilmaydi (AUTH-02)", async () => {
      const taken = await submit();
      const result = await asRole(db, { role: 'service_role' }, () => available(`  ${taken.p_username.toUpperCase()} `));
      expect(result).toBe(false);
    });

    it.each(['anon', 'authenticated'] as const)('%s roli bu funksiyani chaqira olmaydi: faqat server', async (role) => {
      const failure = await expectFailure(db, () => asRole(db, { role }, () => available('kimdir')));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  // -------------------------------------------------------------------------------------------
  describe('ariza yaratish (create_registration)', () => {
    it("server tasdiqlanmagan (pending) profil yaratadi; qiymatlar me'yorlashtiriladi", async () => {
      const [institution] = await db.query<{ id: string }>('select id::text from public.institutions limit 1');
      const username = `Aziza_${randomUUID().slice(0, 8)}`;
      const application = await submit({
        p_username: `  ${username} `,
        p_first_name: '  Aziza ',
        p_last_name: ' Karimova  ',
        p_patronymic: '  ',
        p_institution_id: institution!.id,
        p_institution_other: '   ',
        p_birth_date: '2004-05-17',
        p_birth_place: ' Namangan shahri ',
        p_email: '  Aziza.Karimova@Example.UZ ',
        p_locale: 'uz-Cyrl',
        p_study_form: 'part_time',
      });
      const [row] = await db.query(
        `select username, phone, status::text, locale, first_name, last_name, patronymic, institution_id::text,
                institution_other, faculty_name, specialization_name, course_year::int, group_name, study_form,
                birth_date::text, birth_place, email, email_verified_at::text, is_test_account
         from public.profiles where id = $1`,
        [application.id],
      );
      expect(row).toEqual({
        username: username.toLowerCase(),
        phone: application.p_phone,
        status: 'pending',
        locale: 'uz-Cyrl',
        first_name: 'Aziza',
        last_name: 'Karimova',
        patronymic: null,
        institution_id: institution!.id,
        institution_other: null,
        faculty_name: 'Pedagogika fakulteti',
        specialization_name: "Boshlang'ich ta'lim",
        course_year: 2,
        group_name: 'BT-21',
        study_form: 'part_time',
        birth_date: '2004-05-17',
        birth_place: 'Namangan shahri',
        email: 'aziza.karimova@example.uz',
        email_verified_at: null,
        is_test_account: false,
      });
    });

    it("ixtiyoriy maydonlarsiz ham ariza qabul qilinadi; til standart holatda o'zbekcha (BR-02)", async () => {
      const application = await submit();
      const [row] = await db.query(
        'select locale, birth_date::text, birth_place, email from public.profiles where id = $1',
        [application.id],
      );
      expect(row).toEqual({ locale: 'uz', birth_date: null, birth_place: null, email: null });
    });

    it.each(['full_time', 'part_time', 'evening'])("ta'lim shakli saqlanadi: %s", async (studyForm) => {
      const application = await submit({ p_study_form: studyForm });
      const [row] = await db.query('select study_form from public.profiles where id = $1', [application.id]);
      expect(row).toEqual({ study_form: studyForm });
    });

    it("ta'lim shaklisiz ariza qabul qilinadi (bazada ixtiyoriy): qiymat null; bo'sh satr ham null", async () => {
      const { p_study_form: _omitted, ...withoutStudyForm } = validApplication();
      const id = await createAuthUser(db, authIdentifier(withoutStudyForm.p_username));
      await asRole(db, { role: 'service_role' }, () =>
        callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...withoutStudyForm }),
      );
      const explicitNull = await submit({ p_study_form: null });
      const blank = await submit({ p_study_form: '  ' });
      const rows = await db.query<{ study_form: string | null }>(
        'select study_form from public.profiles where id = any($1::uuid[])',
        [[id, explicitNull.id, blank.id]],
      );
      expect(rows).toEqual([{ study_form: null }, { study_form: null }, { study_form: null }]);
    });

    it.each(['distance', 'Full_time', 'kunduzgi'])("noma'lum ta'lim shakli rad etiladi (22023): %s", async (studyForm) => {
      const application = validApplication({ p_study_form: studyForm });
      const id = await createAuthUser(db, authIdentifier(application.p_username));
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'service_role' }, () =>
          callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...application }),
        ),
      );
      expect(failure.code).toBe('22023');
      const [row] = await db.query<{ count: number }>('select count(*)::int as count from public.profiles where id = $1', [id]);
      expect(row).toEqual({ count: 0 });
    });

    it("jadval cheklovi ham noma'lum ta'lim shaklini qabul qilmaydi", async () => {
      const application = await submit();
      const failure = await expectFailure(db, () =>
        db.query("update public.profiles set study_form = 'distance' where id = $1", [application.id]),
      );
      expect(failure.code).toBe(SQLSTATE.checkViolation);
    });

    it('yangi hisobga hech qanday rol berilmaydi va u auditga yoziladi', async () => {
      const application = await submit();
      expect(await activeRolesOf(application.id)).toEqual([]);
      expect(await auditOf(application.id)).toEqual([
        { action: 'registrations.submitted', actor_id: application.id, metadata: {} },
      ]);
    });

    it("shartlarga rozilik versiyasi va vaqti saqlanadi; auditga versiya yoziladi", async () => {
      const application = await submit({ p_terms_version: ' 2026-12-07-draft ' });
      const [row] = await db.query<{ terms_version: string; accepted: boolean }>(
        'select terms_version, terms_accepted_at is not null and terms_accepted_at <= now() as accepted from public.profiles where id = $1',
        [application.id],
      );
      expect(row).toEqual({ terms_version: '2026-12-07-draft', accepted: true });
      expect(await auditOf(application.id)).toEqual([
        { action: 'registrations.submitted', actor_id: application.id, metadata: { terms_version: '2026-12-07-draft' } },
      ]);
    });

    it("rozilik versiyasisiz (eski chaqiruv, bo'sh satr) ikkala ustun null", async () => {
      const blank = await submit({ p_terms_version: '  ' });
      const omitted = await submit();
      const rows = await db.query<{ terms_version: string | null; terms_accepted_at: string | null }>(
        'select terms_version, terms_accepted_at::text from public.profiles where id = any($1::uuid[])',
        [[blank.id, omitted.id]],
      );
      expect(rows).toEqual([
        { terms_version: null, terms_accepted_at: null },
        { terms_version: null, terms_accepted_at: null },
      ]);
    });

    it.each(['draft', '2026-12-07-Draft', '07-12-2026', '2026-12-07-'])(
      "noto'g'ri rozilik versiyasi rad etiladi (23514): %s",
      async (version) => {
        const application = validApplication({ p_terms_version: version });
        const id = await createAuthUser(db, authIdentifier(application.p_username));
        const failure = await expectFailure(db, () =>
          asRole(db, { role: 'service_role' }, () =>
            callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...application }),
          ),
        );
        expect(failure.code).toBe(SQLSTATE.checkViolation);
      },
    );

    it("jadval cheklovi: versiya va vaqt faqat birga bo'ladi", async () => {
      const application = await submit();
      const failure = await expectFailure(db, () =>
        db.query("update public.profiles set terms_version = '2026-12-07' where id = $1", [application.id]),
      );
      expect(failure.code).toBe(SQLSTATE.checkViolation);
    });

    it("ariza egasi kirgach faqat o'z arizasini ko'radi", async () => {
      const mine = await submit();
      await submit();
      const rows = await as(mine.id, () =>
        db.query<{ id: string; status: string; first_name: string }>(
          'select id::text, status::text, first_name from public.profiles',
        ),
      );
      expect(rows).toEqual([{ id: mine.id, status: 'pending', first_name: 'Aziza' }]);
    });

    it.each(['anon', 'authenticated'] as const)('%s roli ariza yarata olmaydi: faqat server', async (role) => {
      const application = validApplication();
      const id = await createAuthUser(db, authIdentifier(application.p_username));
      const failure = await expectFailure(db, () =>
        asRole(db, { role, ...(role === 'authenticated' ? { userId: id } : {}) }, () =>
          callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...application }),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("Auth hisobining manzili username'ga mos kelmasa ariza yaratilmaydi (D-45)", async () => {
      const application = validApplication();
      const id = await createAuthUser(db, authIdentifier('boshqa_username'));
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'service_role' }, () =>
          callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...application }),
        ),
      );
      expect(failure.code).toBe(DATABASE_ERRORS.identityMismatch);
    });

    it("Auth hisobi yo'q bo'lsa ariza yaratilmaydi", async () => {
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'service_role' }, () =>
          callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: randomUUID(), ...validApplication() }),
        ),
      );
      expect(failure.code).toBe(DATABASE_ERRORS.identityMismatch);
    });

    it("bazadagi manzil qoidasi umumiy paketdagi qoida bilan bir xil", async () => {
      for (const username of ['aziza_k', '  Aziza_K ', 'SARDOR.99']) {
        const [row] = await db.query<{ identifier: string }>('select private.auth_identifier($1) as identifier', [username]);
        expect(row!.identifier, username).toBe(authIdentifier(username));
      }
    });

    it("band username bilan ikkinchi hisob yaratilmaydi: Auth'dagi manzil yagona", async () => {
      const first = await submit();
      // Har bir username bitta texnik manzilga aylanadi, Auth esa bir manzilga bitta hisob beradi.
      // Shuning uchun band username Auth hisobi yaratilayotgandayoq rad etiladi — ariza funksiyasigacha yetmaydi.
      for (const username of [first.p_username, ` ${first.p_username.toUpperCase()} `]) {
        const failure = await expectFailure(db, () => createAuthUser(db, authIdentifier(username)));
        expect(failure.code, username).toBe(SQLSTATE.uniqueViolation);
        expect(failure.message).toContain('users_email_partial_key');
      }
    });

    it('band telefon va email alohida kod bilan rad etiladi', async () => {
      const first = await submit({ p_email: 'band@example.uz' });
      const attempt = async (overrides: Record<string, unknown>) => {
        const application = validApplication(overrides);
        const id = await createAuthUser(db, authIdentifier(application.p_username));
        return expectFailure(db, () =>
          asRole(db, { role: 'service_role' }, () =>
            callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...application }),
          ),
        );
      };
      expect((await attempt({ p_phone: first.p_phone })).code).toBe(DATABASE_ERRORS.phoneTaken);
      expect((await attempt({ p_email: 'BAND@example.uz' })).code).toBe(DATABASE_ERRORS.emailTaken);
    });

    it("yagonalik buzilishi qaysi maydonga tegishli bo'lsa, shu maydonning kodi qaytadi", async () => {
      const cases: [string, string][] = [
        ['profiles_username_key', DATABASE_ERRORS.usernameTaken],
        ['profiles_phone_key', DATABASE_ERRORS.phoneTaken],
        ['profiles_email_key', DATABASE_ERRORS.emailTaken],
        ['profiles_pkey', SQLSTATE.uniqueViolation],
      ];
      for (const [constraint, code] of cases) {
        const failure = await expectFailure(db, () => db.query('select private.raise_profile_conflict($1)', [constraint]));
        expect(failure.code, constraint).toBe(code);
      }
    });

    it.each([
      ['telefon me\'yoriy ko\'rinishda emas', { p_phone: '901234567' }],
      ["username qoidaga mos emas", { p_username: '9aziza' }],
      ["ism bo'sh", { p_first_name: '   ' }],
      ['kurs 6 dan katta', { p_course_year: 9 }],
      ["noma'lum til", { p_locale: 'de' }],
      ["email noto'g'ri", { p_email: 'manzil-emas' }],
    ])('yaroqsiz ariza rad etiladi: %s', async (_label, overrides) => {
      const application = validApplication(overrides);
      const id = await createAuthUser(db, authIdentifier(application.p_username));
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'service_role' }, () =>
          callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...application }),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.checkViolation);
    });

    it('bir hisob uchun ikkinchi ariza yaratilmaydi', async () => {
      const application = await submit();
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'service_role' }, () =>
          callFunction(db, 'create_registration', CREATE_REGISTRATION, {
            ...validApplication({ p_username: application.p_username }),
            p_user_id: application.id,
          }),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.uniqueViolation);
    });
  });

  // -------------------------------------------------------------------------------------------
  describe("arizani ko'rib chiqish (review_registration)", () => {
    it('Admin tasdiqlaydi: hisob faollashadi, Student roli beriladi, qaror va audit yoziladi', async () => {
      const admin = await createMember('admin');
      const application = await submit();
      await asAdmin(admin, () => review(application.id, 'approved'));

      expect(await statusOf(application.id)).toBe('active');
      const roles = await db.query(
        'select role_code, granted_by::text, scope_type from public.user_roles where user_id = $1',
        [application.id],
      );
      expect(roles).toEqual([{ role_code: 'student', granted_by: admin, scope_type: null }]);
      const reviews = await db.query<{ id: string; decision: string; reason: string | null; decided_by: string }>(
        'select id::text, decision::text, reason, decided_by::text from public.registration_reviews where profile_id = $1',
        [application.id],
      );
      expect(reviews).toEqual([{ id: expect.any(String), decision: 'approved', reason: null, decided_by: admin }]);
      expect(await auditOf(application.id)).toEqual([
        { action: 'registrations.submitted', actor_id: application.id, metadata: {} },
        { action: 'registrations.approved', actor_id: admin, metadata: { review_id: reviews[0]!.id } },
      ]);
    });

    it("tasdiqlangan talaba faol foydalanuvchi huquqlarini oladi", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      const rolesVisible = () => db.query('select code from public.roles').then((rows) => rows.length);
      expect(await as(application.id, rolesVisible)).toBe(0);
      await asAdmin(admin, () => review(application.id, 'approved'));
      expect(await as(application.id, rolesVisible)).toBe(4);
    });

    it('Admin sabab bilan rad etadi: hisob faollashmaydi, rol berilmaydi', async () => {
      const admin = await createMember('admin');
      const application = await submit();
      await asAdmin(admin, () => review(application.id, 'rejected', "  Ma'lumotlar tasdiqlanmadi  "));
      expect(await statusOf(application.id)).toBe('rejected');
      expect(await activeRolesOf(application.id)).toEqual([]);
      const [row] = await db.query(
        'select decision::text, reason from public.registration_reviews where profile_id = $1',
        [application.id],
      );
      expect(row).toEqual({ decision: 'rejected', reason: "Ma'lumotlar tasdiqlanmadi" });
    });

    it.each(['rejected', 'info_requested'])("%s qarori sababsiz qabul qilinmaydi; ariza holati o'zgarmaydi", async (decision) => {
      const admin = await createMember('admin');
      const application = await submit();
      for (const reason of [undefined, '   ']) {
        const failure = await expectFailure(db, () => asAdmin(admin, () => review(application.id, decision, reason)));
        expect(failure.code).toBe(SQLSTATE.checkViolation);
        expect(failure.message).toContain('registration_reviews_reason_required');
      }
      expect(await statusOf(application.id)).toBe('pending');
    });

    it("1000 belgidan uzun sabab qabul qilinmaydi", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      const failure = await expectFailure(db, () => asAdmin(admin, () => review(application.id, 'rejected', 's'.repeat(1001))));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
    });

    it("noma'lum qaror qabul qilinmaydi", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      const failure = await expectFailure(db, () => asAdmin(admin, () => review(application.id, 'blocked', 'sabab')));
      expect(failure.code).toBe(SQLSTATE.invalidTextRepresentation);
    });

    it("qo'shimcha ma'lumot so'raladi → egasi to'ldirib qayta yuboradi → Admin tasdiqlaydi", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      await asAdmin(admin, () => review(application.id, 'info_requested', "Guruh nomini to'liq yozing"));
      expect(await statusOf(application.id)).toBe('info_requested');

      const newPhone = `+99893${String(1_000_000 + nextNumber())}`;
      await as(application.id, () =>
        callFunction(db, 'resubmit_registration', RESUBMIT_REGISTRATION, {
          p_phone: newPhone,
          p_first_name: ' Aziza ',
          p_last_name: 'Karimova',
          p_patronymic: 'Anvar qizi',
          p_institution_id: null,
          p_institution_other: "Farg'ona davlat universiteti",
          p_faculty_name: 'Pedagogika fakulteti',
          p_specialization_name: "Boshlang'ich ta'lim",
          p_course_year: 3,
          p_group_name: ' BT-21-uzb ',
          p_study_form: 'evening',
        }),
      );
      const [row] = await db.query(
        'select status::text, username, phone, first_name, course_year::int, group_name, study_form from public.profiles where id = $1',
        [application.id],
      );
      expect(row).toEqual({
        status: 'pending',
        username: application.p_username,
        phone: newPhone,
        first_name: 'Aziza',
        course_year: 3,
        group_name: 'BT-21-uzb',
        study_form: 'evening',
      });

      await asAdmin(admin, () => review(application.id, 'approved'));
      expect(await statusOf(application.id)).toBe('active');
      expect((await auditOf(application.id)).map((entry) => entry.action)).toEqual([
        'registrations.submitted',
        'registrations.info_requested',
        'registrations.resubmitted',
        'registrations.approved',
      ]);
    });

    it("qayta yuborish faqat qo'shimcha ma'lumot so'ralgan arizada ishlaydi", async () => {
      const admin = await createMember('admin');
      const pending = await submit();
      const rejected = await submit();
      const approved = await submit();
      await asAdmin(admin, () => review(rejected.id, 'rejected', 'sabab'));
      await asAdmin(admin, () => review(approved.id, 'approved'));
      const resubmit = () =>
        callFunction(db, 'resubmit_registration', RESUBMIT_REGISTRATION, {
          p_phone: `+99894${String(1_000_000 + nextNumber())}`,
          p_first_name: 'Boshqa',
          p_last_name: 'Ism',
          p_patronymic: null,
          p_institution_id: null,
          p_institution_other: null,
          p_faculty_name: null,
          p_specialization_name: null,
          p_course_year: null,
          p_group_name: null,
        });
      for (const applicant of [pending, rejected, approved]) {
        const failure = await expectFailure(db, () => as(applicant.id, resubmit));
        expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
      }
      const [row] = await db.query('select first_name from public.profiles where id = $1', [approved.id]);
      expect(row).toEqual({ first_name: 'Aziza' });
    });

    it("qayta yuborishda noma'lum ta'lim shakli rad etiladi (22023); ariza o'zgarmaydi", async () => {
      const admin = await createMember('admin');
      const application = await submit({ p_study_form: 'part_time' });
      await asAdmin(admin, () => review(application.id, 'info_requested', "Ta'lim shaklini tekshiring"));
      const failure = await expectFailure(db, () =>
        as(application.id, () =>
          callFunction(db, 'resubmit_registration', RESUBMIT_REGISTRATION, {
            p_phone: application.p_phone,
            p_first_name: 'Aziza',
            p_last_name: 'Karimova',
            p_patronymic: null,
            p_institution_id: null,
            p_institution_other: "Farg'ona davlat universiteti",
            p_faculty_name: 'Pedagogika fakulteti',
            p_specialization_name: "Boshlang'ich ta'lim",
            p_course_year: 2,
            p_group_name: 'BT-21',
            p_study_form: 'remote',
          }),
        ),
      );
      expect(failure.code).toBe('22023');
      const [row] = await db.query('select status::text, study_form from public.profiles where id = $1', [application.id]);
      expect(row).toEqual({ status: 'info_requested', study_form: 'part_time' });
    });

    it("qayta yuborishda boshqa hisobning telefoni band deb rad etiladi", async () => {
      const admin = await createMember('admin');
      const other = await submit();
      const application = await submit();
      await asAdmin(admin, () => review(application.id, 'info_requested', 'Telefonni tekshiring'));
      const failure = await expectFailure(db, () =>
        as(application.id, () =>
          callFunction(db, 'resubmit_registration', RESUBMIT_REGISTRATION, {
            p_phone: other.p_phone,
            p_first_name: 'Aziza',
            p_last_name: 'Karimova',
            p_patronymic: null,
            p_institution_id: null,
            p_institution_other: null,
            p_faculty_name: null,
            p_specialization_name: null,
            p_course_year: null,
            p_group_name: null,
          }),
        ),
      );
      expect(failure.code).toBe(DATABASE_ERRORS.phoneTaken);
      expect(await statusOf(application.id)).toBe('info_requested');
    });

    it("kirmagan foydalanuvchi arizani qayta yubora olmaydi", async () => {
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'anon' }, () =>
          callFunction(db, 'resubmit_registration', RESUBMIT_REGISTRATION, {
            p_phone: '+998901112233',
            p_first_name: 'A',
            p_last_name: 'B',
            p_patronymic: null,
            p_institution_id: null,
            p_institution_other: null,
            p_faculty_name: null,
            p_specialization_name: null,
            p_course_year: null,
            p_group_name: null,
          }),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it('rad etilgan ariza qayta ko\'rib chiqilishi mumkin; tarix saqlanadi', async () => {
      const admin = await createMember('admin');
      const application = await submit();
      await asAdmin(admin, () => review(application.id, 'rejected', 'Telefon javob bermadi'));
      const again = await expectFailure(db, () => asAdmin(admin, () => review(application.id, 'rejected', 'yana')));
      expect(again.code).toBe(DATABASE_ERRORS.invalidState);
      await asAdmin(admin, () => review(application.id, 'approved'));
      expect(await statusOf(application.id)).toBe('active');
      // Ikkala qaror ham tarixda; ketma-ketlikni audit jurnali ko'rsatadi (har bir yozuv o'z qaroriga bog'langan).
      const history = await db.query<{ id: string; decision: string }>(
        'select id::text, decision::text from public.registration_reviews where profile_id = $1',
        [application.id],
      );
      expect(history.map((row) => row.decision).sort()).toEqual(['approved', 'rejected']);
      const decisions = (await auditOf(application.id)).filter((entry) => entry.metadata.review_id);
      expect(decisions.map((entry) => entry.action)).toEqual(['registrations.rejected', 'registrations.approved']);
      expect(decisions.map((entry) => entry.metadata.review_id)).toEqual([
        history.find((row) => row.decision === 'rejected')!.id,
        history.find((row) => row.decision === 'approved')!.id,
      ]);
    });

    it.each(['active', 'blocked', 'deleted'])("%s holatidagi hisob bo'yicha qaror qabul qilinmaydi", async (status) => {
      const admin = await createMember('admin');
      const member = await createMember('student', status);
      const failure = await expectFailure(db, () => asAdmin(admin, () => review(member, 'approved')));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
      expect(await statusOf(member)).toBe(status);
    });

    it("mavjud bo'lmagan ariza: topilmadi", async () => {
      const admin = await createMember('admin');
      const failure = await expectFailure(db, () => asAdmin(admin, () => review(randomUUID(), 'approved')));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
    });

    it("Admin o'z arizasi bo'yicha qaror qila olmaydi", async () => {
      const admin = await createMember('admin');
      const failure = await expectFailure(db, () => asAdmin(admin, () => review(admin, 'approved')));
      expect(failure.code).toBe(DATABASE_ERRORS.ownAccount);
    });

    it("oldindan rol berilgan hisob tasdiqlanganda Student roli qo'shilmaydi", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      await grantDirectly(application.id, 'expert');
      await asAdmin(admin, () => review(application.id, 'approved'));
      expect(await activeRolesOf(application.id)).toEqual(['expert']);
    });

    it('ruxsati yo\'q foydalanuvchi qaror qila olmaydi; javob "topilmadi" — ariza mavjudligi oshkor qilinmaydi', async () => {
      const admin = await createMember('admin');
      const application = await submit();
      const outsiders: [string, string, 'aal1' | 'aal2'][] = [
        ["Admin, TOTP'siz seans", admin, 'aal1'],
        ['Student', await createMember('student'), 'aal2'],
        ['Expert', await createMember('expert'), 'aal2'],
        ['Technical Administrator', await createMember('tech_admin'), 'aal2'],
        ['rolsiz faol hisob', await createMember(null), 'aal2'],
        ['bloklangan Admin', await createMember('admin', 'blocked'), 'aal2'],
        ["ariza egasining o'zi", application.id, 'aal2'],
      ];
      for (const [label, userId, aal] of outsiders) {
        const failure = await expectFailure(db, () => as(userId, () => review(application.id, 'approved'), aal));
        expect(failure.code, label).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await statusOf(application.id)).toBe('pending');
    });

    it("kirmagan foydalanuvchi va server kaliti bu funksiyani chaqira olmaydi", async () => {
      const application = await submit();
      for (const role of ['anon', 'service_role'] as const) {
        const failure = await expectFailure(db, () => asRole(db, { role }, () => review(application.id, 'approved')));
        expect(failure.code, role).toBe(SQLSTATE.insufficientPrivilege);
      }
    });
  });

  // -------------------------------------------------------------------------------------------
  describe('qarorlar tarixi', () => {
    it("ariza egasi o'z arizasi bo'yicha qaror va sababni ko'radi; kim qaror qilgani ko'rsatilmaydi", async () => {
      const admin = await createMember('admin');
      const mine = await submit();
      const other = await submit();
      await asAdmin(admin, () => review(mine.id, 'info_requested', "Guruh nomini to'liq yozing"));
      await asAdmin(admin, () => review(other.id, 'rejected', 'Boshqa ariza'));

      const rows = await as(mine.id, () => db.query('select * from public.my_registration_reviews'));
      expect(rows).toHaveLength(1);
      expect(Object.keys(rows[0]!).sort()).toEqual(['decided_at', 'decision', 'id', 'reason']);
      expect(rows[0]).toMatchObject({ decision: 'info_requested', reason: "Guruh nomini to'liq yozing" });
    });

    it("to'liq tarixni faqat Admin ko'radi (ikki bosqichli kirishdan o'tgan seansda)", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      await asAdmin(admin, () => review(application.id, 'rejected', 'sabab'));
      const total = () =>
        db.query<{ total: number }>('select count(*)::int as total from public.registration_reviews').then((rows) => rows[0]!.total);
      expect(await asAdmin(admin, total)).toBe(1);
      expect(await as(admin, total)).toBe(0);
      expect(await as(application.id, total)).toBe(0);
      expect(await as(await createMember('student'), total)).toBe(0);
      expect(await as(await createMember('tech_admin'), total, 'aal2')).toBe(0);
      expect(await as(await createMember('expert'), total, 'aal2')).toBe(0);
    });

    it("kirmagan foydalanuvchi qarorlarni o'qiy olmaydi", async () => {
      for (const relation of ['registration_reviews', 'my_registration_reviews']) {
        const failure = await expectFailure(db, () =>
          asRole(db, { role: 'anon' }, () => db.query(`select 1 from public.${relation} limit 1`)),
        );
        expect(failure.code, relation).toBe(SQLSTATE.insufficientPrivilege);
      }
    });

    it("qaror o'zgartirilmaydi va o'chirilmaydi: tarix faqat to'ldiriladi", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      await asAdmin(admin, () => review(application.id, 'rejected', 'sabab'));
      for (const sql of [
        "update public.registration_reviews set decision = 'approved'",
        'delete from public.registration_reviews',
        'truncate public.registration_reviews',
      ]) {
        const failure = await expectFailure(db, () => db.query(sql));
        expect(failure.code, sql).toBe(SQLSTATE.restrictViolation);
      }
    });

    it("API orqali qaror yozuvini to'g'ridan-to'g'ri qo'shib bo'lmaydi: faqat funksiya orqali", async () => {
      const admin = await createMember('admin');
      const application = await submit();
      const failure = await expectFailure(db, () =>
        asAdmin(admin, () =>
          db.query("insert into public.registration_reviews (profile_id, decision, decided_by) values ($1, 'approved', $2)", [
            application.id,
            admin,
          ]),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  // -------------------------------------------------------------------------------------------
  describe('bloklash va blokdan chiqarish (set_profile_blocked)', () => {
    it("Admin faol hisobni bloklaydi: hisob huquqlarini yo'qotadi, amal auditga yoziladi", async () => {
      const admin = await createMember('admin');
      const student = await createMember('student');
      const rolesVisible = () => db.query('select code from public.roles').then((rows) => rows.length);
      expect(await as(student, rolesVisible)).toBe(4);

      await asAdmin(admin, () => setBlocked(student, true, '  Qoidabuzarlik  '));
      expect(await statusOf(student)).toBe('blocked');
      expect(await as(student, rolesVisible)).toBe(0);
      expect(await auditOf(student)).toEqual([
        { action: 'users.blocked', actor_id: admin, metadata: { reason: 'Qoidabuzarlik' } },
      ]);
    });

    it('Admin blokdan chiqaradi: hisob yana faol', async () => {
      const admin = await createMember('admin');
      const student = await createMember('student');
      await asAdmin(admin, () => setBlocked(student, true));
      await asAdmin(admin, () => setBlocked(student, false));
      expect(await statusOf(student)).toBe('active');
      expect(await auditOf(student)).toEqual([
        { action: 'users.blocked', actor_id: admin, metadata: {} },
        { action: 'users.unblocked', actor_id: admin, metadata: {} },
      ]);
    });

    it('holat mos kelmasa amal bajarilmaydi', async () => {
      const admin = await createMember('admin');
      const pending = await submit();
      const active = await createMember('student');
      const blocked = await createMember('student', 'blocked');
      const cases: [string, boolean][] = [
        [pending.id, true],
        [pending.id, false],
        [active, false],
        [blocked, true],
      ];
      for (const [profileId, value] of cases) {
        const failure = await expectFailure(db, () => asAdmin(admin, () => setBlocked(profileId, value)));
        expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
      }
      expect(await statusOf(pending.id)).toBe('pending');
    });

    it("Admin o'zini bloklay olmaydi", async () => {
      const admin = await createMember('admin');
      await createMember('admin');
      const failure = await expectFailure(db, () => asAdmin(admin, () => setBlocked(admin, true)));
      expect(failure.code).toBe(DATABASE_ERRORS.ownAccount);
      expect(await statusOf(admin)).toBe('active');
    });

    it("Admin boshqa Adminni bloklay oladi; bloklangan Admin huquqlarini yo'qotadi", async () => {
      const admin = await createMember('admin');
      const other = await createMember('admin');
      await asAdmin(admin, () => setBlocked(other, true));
      const student = await createMember('student');
      const failure = await expectFailure(db, () => asAdmin(other, () => setBlocked(student, true)));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
    });

    it("mavjud bo'lmagan hisob: topilmadi", async () => {
      const admin = await createMember('admin');
      const failure = await expectFailure(db, () => asAdmin(admin, () => setBlocked(randomUUID(), true)));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
    });

    it("ruxsati yo'q foydalanuvchi bloklay olmaydi", async () => {
      const admin = await createMember('admin');
      const target = await createMember('student');
      const outsiders: [string, string, 'aal1' | 'aal2'][] = [
        ["Admin, TOTP'siz seans", admin, 'aal1'],
        ['Student', await createMember('student'), 'aal2'],
        ['Expert', await createMember('expert'), 'aal2'],
        ['Technical Administrator', await createMember('tech_admin'), 'aal2'],
      ];
      for (const [label, userId, aal] of outsiders) {
        const failure = await expectFailure(db, () => as(userId, () => setBlocked(target, true), aal));
        expect(failure.code, label).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await statusOf(target)).toBe('active');
    });
  });

  // -------------------------------------------------------------------------------------------
  describe('rol berish va olish (grant_role, revoke_role)', () => {
    it('Admin faol hisobga rol beradi: kim bergani va audit yoziladi', async () => {
      const admin = await createMember('admin');
      const member = await createMember('student');
      await asAdmin(admin, () => grantRole(member, 'expert'));
      expect(await activeRolesOf(member)).toEqual(['expert', 'student']);
      const [row] = await db.query(
        "select granted_by::text, scope_type, revoked_at::text from public.user_roles where user_id = $1 and role_code = 'expert'",
        [member],
      );
      expect(row).toEqual({ granted_by: admin, scope_type: null, revoked_at: null });
      expect(await auditOf(member)).toEqual([
        { action: 'users.role_granted', actor_id: admin, metadata: { role: 'expert' } },
      ]);
    });

    it("rol faqat faol hisobga beriladi", async () => {
      const admin = await createMember('admin');
      const pending = await submit();
      const blocked = await createMember('student', 'blocked');
      for (const userId of [pending.id, blocked, randomUUID()]) {
        const failure = await expectFailure(db, () => asAdmin(admin, () => grantRole(userId, 'expert')));
        expect(failure.code).toBe(DATABASE_ERRORS.notFound);
      }
    });

    it("noma'lum yoki allaqachon berilgan rol qabul qilinmaydi", async () => {
      const admin = await createMember('admin');
      const member = await createMember('student');
      for (const role of ['mentor', 'student']) {
        const failure = await expectFailure(db, () => asAdmin(admin, () => grantRole(member, role)));
        expect(failure.code, role).toBe(DATABASE_ERRORS.invalidState);
      }
      expect(await activeRolesOf(member)).toEqual(['student']);
    });

    it("Admin rolni olib tashlaydi: yozuv o'chirilmaydi, kim va qachon olgani saqlanadi", async () => {
      const admin = await createMember('admin');
      const member = await createMember('student');
      await asAdmin(admin, () => grantRole(member, 'expert'));
      await asAdmin(admin, () => revokeRole(member, 'expert'));
      expect(await activeRolesOf(member)).toEqual(['student']);
      const [row] = await db.query(
        "select revoked_by::text, revoked_at is not null as revoked from public.user_roles where user_id = $1 and role_code = 'expert'",
        [member],
      );
      expect(row).toEqual({ revoked_by: admin, revoked: true });
      expect((await auditOf(member)).map((entry) => [entry.action, entry.metadata])).toEqual([
        ['users.role_granted', { role: 'expert' }],
        ['users.role_revoked', { role: 'expert' }],
      ]);
    });

    it('olib tashlangan rolni qayta berish mumkin; tarixda ikkala yozuv qoladi', async () => {
      const admin = await createMember('admin');
      const member = await createMember('student');
      await asAdmin(admin, () => grantRole(member, 'expert'));
      await asAdmin(admin, () => revokeRole(member, 'expert'));
      await asAdmin(admin, () => grantRole(member, 'expert'));
      const rows = await db.query(
        "select revoked_at is null as active from public.user_roles where user_id = $1 and role_code = 'expert' order by granted_at, id",
        [member],
      );
      expect(rows).toHaveLength(2);
      expect(rows.filter((row) => row.active)).toHaveLength(1);
    });

    it("berilmagan rolni olib bo'lmaydi", async () => {
      const admin = await createMember('admin');
      const member = await createMember('student');
      const failure = await expectFailure(db, () => asAdmin(admin, () => revokeRole(member, 'expert')));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("Admin o'z Admin rolini olib tashlay olmaydi (boshqa Admin bo'lsa ham)", async () => {
      const admin = await createMember('admin');
      await createMember('admin');
      const failure = await expectFailure(db, () => asAdmin(admin, () => revokeRole(admin, 'admin')));
      expect(failure.code).toBe(DATABASE_ERRORS.ownAccount);
      expect(await activeRolesOf(admin)).toEqual(['admin']);
    });

    it("Admin o'zining boshqa rolini olib tashlay oladi", async () => {
      const admin = await createMember('admin');
      await grantDirectly(admin, 'student');
      await asAdmin(admin, () => revokeRole(admin, 'student'));
      expect(await activeRolesOf(admin)).toEqual(['admin']);
    });

    it("roli olingan Admin shu zahoti huquqlarini yo'qotadi: javoban boshqa Adminning rolini ola olmaydi", async () => {
      const first = await createMember('admin');
      const second = await createMember('admin');
      await asAdmin(first, () => revokeRole(second, 'admin'));
      const failure = await expectFailure(db, () => asAdmin(second, () => revokeRole(first, 'admin')));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
      expect(await activeRolesOf(first)).toEqual(['admin']);
    });

    it("ruxsati yo'q foydalanuvchi rol bera olmaydi va ola olmaydi", async () => {
      const admin = await createMember('admin');
      const target = await createMember('student');
      const outsiders: [string, string, 'aal1' | 'aal2'][] = [
        ["Admin, TOTP'siz seans", admin, 'aal1'],
        ["Student (o'ziga Admin roli)", target, 'aal2'],
        ['Expert', await createMember('expert'), 'aal2'],
        ['Technical Administrator', await createMember('tech_admin'), 'aal2'],
      ];
      for (const [label, userId, aal] of outsiders) {
        const granted = await expectFailure(db, () => as(userId, () => grantRole(target, 'admin'), aal));
        expect(granted.code, `${label}: berish`).toBe(DATABASE_ERRORS.notFound);
        const revoked = await expectFailure(db, () => as(userId, () => revokeRole(target, 'student'), aal));
        expect(revoked.code, `${label}: olish`).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await activeRolesOf(target)).toEqual(['student']);
    });

    it("API orqali rol jadvaliga to'g'ridan-to'g'ri yozib bo'lmaydi: faqat funksiya orqali", async () => {
      const admin = await createMember('admin');
      const target = await createMember('student');
      for (const sql of [
        `insert into public.user_roles (user_id, role_code) values ('${target}', 'admin')`,
        `update public.user_roles set revoked_at = now() where user_id = '${target}'`,
        `delete from public.user_roles where user_id = '${target}'`,
      ]) {
        const failure = await expectFailure(db, () => asAdmin(admin, () => db.query(sql)));
        expect(failure.code, sql).toBe(SQLSTATE.insufficientPrivilege);
      }
    });

    it('Admin tarkibini o\'zgartiradigan amallar navbat qulfini oladi', async () => {
      const admin = await createMember('admin');
      const member = await createMember('student');
      const held = () =>
        db
          .query<{ total: number }>(
            `select count(*)::int as total from pg_locks
             where locktype = 'advisory' and pid = pg_backend_pid() and objid = $1 and granted`,
            [ADMIN_MEMBERSHIP_LOCK],
          )
          .then((rows) => rows[0]!.total);
      expect(await held()).toBe(0);
      await asAdmin(admin, () => grantRole(member, 'expert'));
      expect(await held()).toBe(1);
    });
  });

  // -------------------------------------------------------------------------------------------
  describe('kamida bitta faol Admin qoladi', () => {
    const revokeDirectly = (userId: string) =>
      db.query("update public.user_roles set revoked_at = now() where user_id = $1 and role_code = 'admin'", [userId]);

    it("yagona Adminning rolini hech qaysi yo'l bilan olib bo'lmaydi", async () => {
      const admin = await createMember('admin');
      for (const sql of [
        "update public.user_roles set revoked_at = now() where user_id = $1 and role_code = 'admin'",
        "delete from public.user_roles where user_id = $1 and role_code = 'admin'",
        "update public.user_roles set role_code = 'student' where user_id = $1 and role_code = 'admin'",
        "update public.user_roles set scope_type = 'group', scope_id = gen_random_uuid() where user_id = $1 and role_code = 'admin'",
      ]) {
        const failure = await expectFailure(db, () => db.query(sql, [admin]));
        expect(failure.code, sql).toBe(DATABASE_ERRORS.lastAdmin);
      }
      expect(await activeRolesOf(admin)).toEqual(['admin']);
    });

    it.each(['blocked', 'deleted', 'pending'])("yagona Adminni %s holatiga o'tkazib bo'lmaydi", async (status) => {
      const admin = await createMember('admin');
      const failure = await expectFailure(db, () =>
        db.query('update public.profiles set status = $2::public.user_status where id = $1', [admin, status]),
      );
      expect(failure.code).toBe(DATABASE_ERRORS.lastAdmin);
      expect(await statusOf(admin)).toBe('active');
    });

    it("ikki Admin bo'lsa biri olib tashlanadi, ikkinchisi qoladi", async () => {
      const first = await createMember('admin');
      const second = await createMember('admin');
      await revokeDirectly(first);
      const failure = await expectFailure(db, () => revokeDirectly(second));
      expect(failure.code).toBe(DATABASE_ERRORS.lastAdmin);
      expect(await activeRolesOf(second)).toEqual(['admin']);
    });

    it('Admin boshqa yagona Adminni funksiya orqali ham bloklay olmaydi: o\'zi qolgani uchun bu holat yuzaga kelmaydi', async () => {
      const first = await createMember('admin');
      const second = await createMember('admin');
      await asAdmin(first, () => setBlocked(second, true));
      // Endi yagona faol Admin — birinchisi. Uni to'g'ridan-to'g'ri ham olib bo'lmaydi.
      const failure = await expectFailure(db, () => revokeDirectly(first));
      expect(failure.code).toBe(DATABASE_ERRORS.lastAdmin);
    });

    it("faol bo'lmagan hisobdagi yoki qamrovli Admin roli hisobga olinmaydi", async () => {
      const admin = await createMember('admin');
      await createMember('admin', 'pending');
      await createMember('admin', 'blocked');
      const scoped = await createMember('student');
      await grantDirectly(scoped, 'admin', { scope_type: 'group', scope_id: randomUUID() });
      const failure = await expectFailure(db, () => revokeDirectly(admin));
      expect(failure.code).toBe(DATABASE_ERRORS.lastAdmin);
    });

    it('birinchi Admin paydo bo\'lgunga qadar cheklov yo\'q', async () => {
      const [before] = await db.query<{ total: number }>('select private.active_admin_count() as total');
      expect(before!.total).toBe(0);
      // Faol Admin yo'q: boshqa rollar va faol bo'lmagan hisobdagi Admin roli bemalol o'zgaradi.
      const student = await createMember('student');
      await db.query('update public.user_roles set revoked_at = now() where user_id = $1', [student]);
      const pendingAdmin = await createMember('admin', 'pending');
      await revokeDirectly(pendingAdmin);
      await db.query("update public.profiles set status = 'blocked' where id = $1", [student]);
      expect(await activeRolesOf(pendingAdmin)).toEqual([]);
    });

    it("Admin bo'lmagan hisoblarning holati va rollari erkin o'zgaradi", async () => {
      await createMember('admin');
      const expert = await createMember('expert');
      await db.query('update public.user_roles set revoked_at = now() where user_id = $1', [expert]);
      await db.query("update public.profiles set status = 'blocked' where id = $1", [expert]);
      expect(await statusOf(expert)).toBe('blocked');
    });
  });

  // -------------------------------------------------------------------------------------------
  describe("ta'lim shakli migratsiyasini orqaga qaytarish (20261207110000)", () => {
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
    const signatures = () =>
      db.query<{ signature: string }>(
        `select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as signature
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where (n.nspname = 'public' and p.proname in ('create_registration', 'resubmit_registration'))
             or (n.nspname = 'private' and p.proname = 'normalize_study_form')
          order by 1`,
      );
    const hasColumn = async () =>
      (
        await db.query<{ n: number }>(
          "select count(*)::int as n from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'study_form'",
        )
      )[0]!.n === 1;

    it("rollback ustunni va yangi imzolarni olib tashlaydi, eski funksiyalar ishlaydi; migratsiya qayta qo'llanadi", async () => {
      const after = await signatures();
      expect(after.map((row) => row.signature.split('(')[0])).toEqual(['create_registration', 'normalize_study_form', 'resubmit_registration']);
      expect(await hasColumn()).toBe(true);

      // Yangiroq migratsiyalar (shartlarga rozilik — 19 argument, email kodi — 18 argument) avval qaytariladi: tartib teskari.
      for (const statement of statements('../rollback/20261212120000_terms_consent.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261208100000_signup_email_codes.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261207110000_profile_study_form.down.sql')) await db.query(statement);
      expect(await hasColumn()).toBe(false);
      expect((await signatures()).map((row) => row.signature)).toEqual([
        'create_registration(p_user_id uuid, p_username text, p_phone text, p_first_name text, p_last_name text, p_patronymic text, p_institution_id uuid, p_institution_other text, p_faculty_name text, p_specialization_name text, p_course_year smallint, p_group_name text, p_birth_date date, p_birth_place text, p_email text, p_locale text)',
        'resubmit_registration(p_phone text, p_first_name text, p_last_name text, p_patronymic text, p_institution_id uuid, p_institution_other text, p_faculty_name text, p_specialization_name text, p_course_year smallint, p_group_name text, p_birth_date date, p_birth_place text)',
      ]);
      // Eski funksiya ta'lim shaklisiz ariza yaratadi.
      const { p_study_form: _omitted, ...legacy } = validApplication();
      const id = await createAuthUser(db, authIdentifier(legacy.p_username));
      await asRole(db, { role: 'service_role' }, () =>
        callFunction(db, 'create_registration', CREATE_REGISTRATION, { p_user_id: id, ...legacy }),
      );
      expect(await statusOf(id)).toBe('pending');

      for (const statement of statements('../migrations/20261207110000_profile_study_form.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261208100000_signup_email_codes.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261212120000_terms_consent.sql')) await db.query(statement);
      expect(await hasColumn()).toBe(true);
      expect(await signatures()).toEqual(after);
    });
  });
});
