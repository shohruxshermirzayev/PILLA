import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  createProfile,
  enrollTotp,
  createTestDatabase,
  expectFailure,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

/**
 * Rol testlari (docs/ROLE_PERMISSION_MATRIX.md): kim nimani ko'radi va o'zgartira oladi.
 *
 * Har bir so'rov REST API bajaradigan holatda yuboriladi: `authenticated` roli va so'rov egasi
 * (`asRole`). Jadval egasi nomidan bajarilgan so'rovlar faqat sinov ma'lumotini tayyorlash uchun.
 */
describe('RLS: rollar bo\'yicha kirish', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  interface World {
    pending: string;
    student: string;
    otherStudent: string;
    blocked: string;
    expert: string;
    techAdmin: string;
    admin: string;
    auditId: string;
  }

  const grantRole = (userId: string, roleCode: string, extra: Record<string, unknown> = {}) => {
    const values: Record<string, unknown> = { user_id: userId, role_code: roleCode, ...extra };
    const columns = Object.keys(values);
    return db.query(
      `insert into public.user_roles (${columns.join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
      Object.values(values),
    );
  };

  /** Har bir roldan bittadan foydalanuvchi va bitta audit yozuvi. */
  const createWorld = async (): Promise<World> => {
    const pending = await createProfile(db, { status: 'pending' });
    const student = await createProfile(db, { status: 'active' });
    const otherStudent = await createProfile(db, { status: 'active' });
    const blocked = await createProfile(db, { status: 'blocked' });
    const expert = await createProfile(db, { status: 'active' });
    const techAdmin = await createProfile(db, { status: 'active' });
    const admin = await createProfile(db, { status: 'active' });
    await grantRole(student, 'student');
    await grantRole(otherStudent, 'student');
    await grantRole(blocked, 'student');
    await grantRole(expert, 'expert');
    await grantRole(techAdmin, 'tech_admin');
    await grantRole(admin, 'admin');
    const [audit] = await db.query<{ id: string }>(
      `insert into public.audit_logs (actor_id, action, metadata, ip, user_agent)
       values ($1, 'auth.login', '{"device": "phone"}', '10.0.0.7', 'Mozilla/5.0') returning id::text`,
      [student],
    );
    return { pending, student, otherStudent, blocked, expert, techAdmin, admin, auditId: audit!.id };
  };

  /** So'rovni foydalanuvchi nomidan bajaradi. `aal2` — ikki bosqichli kirishdan o'tgan seans. */
  const as = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal1') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);

  const visibleProfiles = async () =>
    (await db.query<{ id: string }>('select id::text from public.profiles order by id')).map((row) => row.id);
  const count = async (relation: string) =>
    (await db.query<{ total: number }>(`select count(*)::int as total from public.${relation}`))[0]!.total;

  const ALL_PROFILES = 7;

  describe('tasdiqlanmagan hisob (pending)', () => {
    it("faqat o'z profilini ko'radi: ariza holati", async () => {
      const world = await createWorld();
      const rows = await as(world.pending, () =>
        db.query<{ id: string; status: string }>('select id::text, status::text from public.profiles'),
      );
      expect(rows).toEqual([{ id: world.pending, status: 'pending' }]);
    });

    it("boshqa hech narsa ko'rmaydi: rollar, ruxsatlar, rol biriktirishlar, audit, niqoblangan ko'rinishlar", async () => {
      const world = await createWorld();
      await grantRole(world.pending, 'student');
      await as(world.pending, async () => {
        for (const relation of [
          'roles',
          'permissions',
          'role_permissions',
          'user_roles',
          'audit_logs',
          'profiles_masked',
          'audit_logs_masked',
        ]) {
          expect(await count(relation), relation).toBe(0);
        }
      });
    });

    it("o'z profilini o'zgartira olmaydi", async () => {
      const world = await createWorld();
      await as(world.pending, () => db.query("update public.profiles set locale = 'ru' where id = $1", [world.pending]));
      const [row] = await db.query<{ locale: string }>('select locale from public.profiles where id = $1', [world.pending]);
      expect(row?.locale).toBe('uz');
    });

    it("Admin roli berilgan bo'lsa ham, hisob tasdiqlanmaguncha Admin huquqlari yo'q", async () => {
      const world = await createWorld();
      await grantRole(world.pending, 'admin');
      const visible = await as(world.pending, visibleProfiles, 'aal2');
      expect(visible).toEqual([world.pending]);
    });
  });

  describe('bloklangan hisob', () => {
    it("o'z profilidan boshqa hech narsa ko'rmaydi", async () => {
      const world = await createWorld();
      await as(world.blocked, async () => {
        expect(await visibleProfiles()).toEqual([world.blocked]);
        expect(await count('user_roles')).toBe(0);
        expect(await count('roles')).toBe(0);
      });
    });
  });

  describe('Student', () => {
    it("faqat o'z profilini ko'radi; boshqa talabani ko'rmaydi", async () => {
      const world = await createWorld();
      const visible = await as(world.student, visibleProfiles);
      expect(visible).toEqual([world.student]);
    });

    it("boshqa talabaning profilini kalit bo'yicha so'rasa ham bo'sh natija oladi", async () => {
      const world = await createWorld();
      const rows = await as(world.student, () =>
        db.query('select id from public.profiles where id = $1', [world.otherStudent]),
      );
      expect(rows).toEqual([]);
    });

    it("o'z tili va mavzusini o'zgartira oladi", async () => {
      const world = await createWorld();
      await as(world.student, () =>
        db.query("update public.profiles set locale = 'uz-Cyrl', theme = 'dark' where id = $1", [world.student]),
      );
      const [row] = await db.query<{ locale: string; theme: string }>(
        'select locale, theme from public.profiles where id = $1',
        [world.student],
      );
      expect(row).toEqual({ locale: 'uz-Cyrl', theme: 'dark' });
    });

    it("boshqa foydalanuvchining tilini o'zgartira olmaydi", async () => {
      const world = await createWorld();
      await as(world.student, () => db.query("update public.profiles set locale = 'ru' where id = $1", [world.otherStudent]));
      const [row] = await db.query<{ locale: string }>('select locale from public.profiles where id = $1', [world.otherStudent]);
      expect(row?.locale).toBe('uz');
    });

    it.each([
      ["holatini", "status = 'blocked'"],
      ['username', "username = 'boshqa_nom'"],
      ['telefonini', "phone = '+998901112233'"],
      ['sinov belgisini', 'is_test_account = true'],
      ["o'chirilgan vaqtini", 'deleted_at = now()'],
    ])("o'z %s o'zgartira olmaydi", async (_label, assignment) => {
      const world = await createWorld();
      const failure = await expectFailure(db, () =>
        as(world.student, () => db.query(`update public.profiles set ${assignment} where id = $1`, [world.student])),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("profil yarata olmaydi va o'chira olmaydi", async () => {
      const world = await createWorld();
      const insert = await expectFailure(db, () =>
        as(world.student, () =>
          db.query("insert into public.profiles (id, username, phone) values ($1, 'yangi_hisob', '+998907770011')", [
            randomUUID(),
          ]),
        ),
      );
      expect(insert.code).toBe(SQLSTATE.insufficientPrivilege);
      const remove = await expectFailure(db, () =>
        as(world.student, () => db.query('delete from public.profiles where id = $1', [world.student])),
      );
      expect(remove.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("o'z rollarini ko'radi, boshqalarnikini ko'rmaydi", async () => {
      const world = await createWorld();
      const rows = await as(world.student, () =>
        db.query<{ user_id: string; role_code: string }>('select user_id::text, role_code from public.user_roles'),
      );
      expect(rows).toEqual([{ user_id: world.student, role_code: 'student' }]);
    });

    it("o'ziga rol bera olmaydi va rolni o'zgartira olmaydi", async () => {
      const world = await createWorld();
      const grant = await expectFailure(db, () =>
        as(world.student, () =>
          db.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [world.student]),
        ),
      );
      expect(grant.code).toBe(SQLSTATE.insufficientPrivilege);
      const change = await expectFailure(db, () =>
        as(world.student, () =>
          db.query("update public.user_roles set role_code = 'admin' where user_id = $1", [world.student]),
        ),
      );
      expect(change.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("audit jurnalini va niqoblangan ko'rinishlarni ko'rmaydi", async () => {
      const world = await createWorld();
      await as(world.student, async () => {
        expect(await count('audit_logs')).toBe(0);
        expect(await count('audit_logs_masked')).toBe(0);
        expect(await count('profiles_masked')).toBe(0);
      });
    });

    it("audit jurnaliga yoza olmaydi", async () => {
      const world = await createWorld();
      const failure = await expectFailure(db, () =>
        as(world.student, () => db.query("insert into public.audit_logs (action) values ('auth.login')")),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("rollar va ruxsatlar ma'lumotnomasini o'qiy oladi, lekin o'zgartira olmaydi", async () => {
      const world = await createWorld();
      await as(world.student, async () => {
        expect(await count('roles')).toBe(4);
        expect(await count('permissions')).toBeGreaterThan(0);
        expect(await count('role_permissions')).toBeGreaterThan(0);
      });
      const failure = await expectFailure(db, () =>
        as(world.student, () =>
          db.query("insert into public.role_permissions (role_code, permission_code, scope) values ('student', 'users.manage', 'all')"),
        ),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("ruxsat tekshiruvchi funksiyani to'g'ridan-to'g'ri chaqira olmaydi", async () => {
      const world = await createWorld();
      const failure = await expectFailure(db, () =>
        as(world.student, () => db.query("select private.has_permission('users.read', 'all')")),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe('Expert', () => {
    it("biriktirilmagan talabani ko'rmaydi: ikki bosqichli kirishdan o'tgan bo'lsa ham faqat o'z profili", async () => {
      // Biriktirish jadvali (expert_assignments) Phase 1 da qo'shiladi; ungacha Expert hech kimga biriktirilmagan.
      const world = await createWorld();
      expect(await as(world.expert, visibleProfiles, 'aal2')).toEqual([world.expert]);
      expect(await as(world.expert, visibleProfiles, 'aal1')).toEqual([world.expert]);
    });

    it("audit jurnalini va boshqalarning rollarini ko'rmaydi", async () => {
      const world = await createWorld();
      await as(
        world.expert,
        async () => {
          expect(await count('audit_logs')).toBe(0);
          expect(await count('audit_logs_masked')).toBe(0);
          expect(await count('profiles_masked')).toBe(0);
          expect(await count('user_roles')).toBe(1);
        },
        'aal2',
      );
    });
  });

  describe('Technical Administrator', () => {
    it("profillar jadvalida faqat o'zini ko'radi: shaxsiy ma'lumotga to'g'ridan-to'g'ri kirish yo'q", async () => {
      const world = await createWorld();
      expect(await as(world.techAdmin, visibleProfiles)).toEqual([world.techAdmin]);
    });

    it("niqoblangan ko'rinishda barcha profillarni ko'radi", async () => {
      const world = await createWorld();
      const rows = await as(world.techAdmin, () =>
        db.query<{ id: string; status: string }>('select id::text, status::text from public.profiles_masked'),
      );
      expect(rows).toHaveLength(ALL_PROFILES);
      expect(rows.find((row) => row.id === world.pending)?.status).toBe('pending');
    });

    it("niqoblangan ko'rinishlarda shaxsiy maydonlar yo'q", async () => {
      const columns = async (view: string) =>
        (
          await db.query<{ column_name: string }>(
            `select column_name::text from information_schema.columns
             where table_schema = 'public' and table_name = $1 order by ordinal_position`,
            [view],
          )
        ).map((row) => row.column_name);
      expect(await columns('profiles_masked')).toEqual([
        'id',
        'status',
        'is_test_account',
        'created_at',
        'updated_at',
        'deleted_at',
      ]);
      expect(await columns('audit_logs_masked')).toEqual([
        'id',
        'actor_id',
        'action',
        'entity_type',
        'entity_id',
        'created_at',
        'seq',
      ]);
    });

    it("audit jurnalini faqat niqoblangan ko'radi: IP, brauzer va tafsilotsiz", async () => {
      const world = await createWorld();
      await as(world.techAdmin, async () => {
        expect(await count('audit_logs')).toBe(0);
        const rows = await db.query<{ id: string; action: string }>(
          'select id::text, action from public.audit_logs_masked where id = $1',
          [world.auditId],
        );
        expect(rows).toEqual([{ id: world.auditId, action: 'auth.login' }]);
      });
    });

    it("boshqalarning rollarini ko'rmaydi va hech narsani o'zgartira olmaydi", async () => {
      const world = await createWorld();
      await as(world.techAdmin, async () => {
        expect(await count('user_roles')).toBe(1);
      });
      const failure = await expectFailure(db, () =>
        as(world.techAdmin, () => db.query("update public.profiles set status = 'blocked' where id = $1", [world.student])),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe('Admin', () => {
    it("ikki bosqichli kirishdan o'tgan seansda barcha profillarni, rollarni va audit jurnalini ko'radi", async () => {
      const world = await createWorld();
      await as(
        world.admin,
        async () => {
          expect(await visibleProfiles()).toHaveLength(ALL_PROFILES);
          expect(await count('user_roles')).toBe(6);
          expect(await count('audit_logs')).toBe(1);
          expect(await count('profiles_masked')).toBe(ALL_PROFILES);
          expect(await count('audit_logs_masked')).toBe(1);
        },
        'aal2',
      );
    });

    it("audit yozuvining to'liq tafsilotini ko'radi", async () => {
      const world = await createWorld();
      const rows = await as(
        world.admin,
        () =>
          db.query<{ ip: string; user_agent: string; device: string }>(
            "select host(ip) as ip, user_agent, metadata ->> 'device' as device from public.audit_logs where id = $1",
            [world.auditId],
          ),
        'aal2',
      );
      expect(rows).toEqual([{ ip: '10.0.0.7', user_agent: 'Mozilla/5.0', device: 'phone' }]);
    });

    it("TOTP'siz seansda (aal1) Admin huquqlari yo'q: faqat o'z profili", async () => {
      const world = await createWorld();
      await as(
        world.admin,
        async () => {
          expect(await visibleProfiles()).toEqual([world.admin]);
          expect(await count('user_roles')).toBe(1);
          expect(await count('audit_logs')).toBe(0);
          expect(await count('profiles_masked')).toBe(0);
          expect(await count('audit_logs_masked')).toBe(0);
        },
        'aal1',
      );
    });

    it("TOTP yoqilgan Admin: seans darajasi ko'rsatilmagan bo'lsa huquqlari yo'q", async () => {
      const world = await createWorld();
      await enrollTotp(db, world.admin);
      const visible = await asRole(db, { role: 'authenticated', userId: world.admin }, visibleProfiles);
      expect(visible).toEqual([world.admin]);
    });

    it("TOTP ixtiyoriy (D-67): TOTP yoqmagan Admin parol bilan kirgan seansda huquqlarga ega", async () => {
      const world = await createWorld();
      const all = await as(world.admin, visibleProfiles, 'aal2');
      expect(await asRole(db, { role: 'authenticated', userId: world.admin }, visibleProfiles)).toEqual(all);
      expect(await asRole(db, { role: 'authenticated', userId: world.admin, claims: { aal: 'aal1' }, mfa: 'none' }, visibleProfiles)).toEqual(all);
      expect(all.length).toBeGreaterThan(1);
      // Tasdiqlanmagan (sozlash tugallanmagan) omil TOTP yoqilgan hisoblanmaydi.
      await db.query(
        "insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), $1, 'totp', 'unverified', now(), now())",
        [world.admin],
      );
      expect(await asRole(db, { role: 'authenticated', userId: world.admin, claims: { aal: 'aal1' }, mfa: 'none' }, visibleProfiles)).toEqual(all);
      // Omil tasdiqlangach — kod kiritilmagan seansda yana faqat o'z profili.
      await enrollTotp(db, world.admin);
      expect(await asRole(db, { role: 'authenticated', userId: world.admin, claims: { aal: 'aal1' }, mfa: 'none' }, visibleProfiles)).toEqual([world.admin]);
    });

    it("roli olib tashlangan Admin huquqlarini yo'qotadi", async () => {
      const world = await createWorld();
      // Tizimda kamida bitta faol Admin qolishi shart, shuning uchun avval ikkinchi Admin tayinlanadi.
      await grantRole(world.otherStudent, 'admin');
      await db.query("update public.user_roles set revoked_at = now() where user_id = $1 and role_code = 'admin'", [
        world.admin,
      ]);
      expect(await as(world.admin, visibleProfiles, 'aal2')).toEqual([world.admin]);
    });

    it("bloklangan Admin huquqlarini yo'qotadi", async () => {
      const world = await createWorld();
      await grantRole(world.otherStudent, 'admin');
      await db.query("update public.profiles set status = 'blocked' where id = $1", [world.admin]);
      expect(await as(world.admin, visibleProfiles, 'aal2')).toEqual([world.admin]);
    });

    it("qamrovli biriktirilgan Admin roli butun platforma bo'yicha huquq bermaydi", async () => {
      const world = await createWorld();
      await grantRole(world.student, 'admin', { scope_type: 'group', scope_id: randomUUID() });
      expect(await as(world.student, visibleProfiles, 'aal2')).toEqual([world.student]);
    });

    it("API orqali boshqa foydalanuvchi holatini o'zgartira olmaydi: bu amal hali ochilmagan", async () => {
      const world = await createWorld();
      const failure = await expectFailure(db, () =>
        as(world.admin, () => db.query("update public.profiles set status = 'blocked' where id = $1", [world.student]), 'aal2'),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe("so'rov egasini soxtalashtirish", () => {
    it("mavjud bo'lmagan foydalanuvchi nomidan so'rov hech narsa ko'rmaydi", async () => {
      await createWorld();
      const visible = await as(randomUUID(), visibleProfiles, 'aal2');
      expect(visible).toEqual([]);
    });

    it("anonim so'rov profillarni ham, niqoblangan ko'rinishlarni ham o'qiy olmaydi", async () => {
      await createWorld();
      for (const relation of ['profiles', 'profiles_masked', 'audit_logs', 'audit_logs_masked', 'user_roles', 'roles']) {
        const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => count(relation)));
        expect(failure.code, relation).toBe(SQLSTATE.insufficientPrivilege);
      }
    });

    it("service_role ga huquq berilmagan: maxfiy kalit bilan ham jadvallar yopiq", async () => {
      await createWorld();
      for (const relation of ['profiles', 'user_roles', 'audit_logs', 'profiles_masked']) {
        const failure = await expectFailure(db, () => asRole(db, { role: 'service_role' }, () => count(relation)));
        expect(failure.code, relation).toBe(SQLSTATE.insufficientPrivilege);
      }
    });
  });
});
