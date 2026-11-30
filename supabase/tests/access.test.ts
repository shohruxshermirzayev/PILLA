import { accessV2 } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * Rollar, ruxsatlar va rol biriktirish (apps/api/test/database.e2e-spec.ts, "roles" va "user_roles").
 * Har bir eski testning yangi tizimdagi o'rni: docs/M2_REPORT.md §3.
 */
describe('rollar va ruxsatlar', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  describe("ro'yxat (manba: packages/shared, 2-versiya)", () => {
    it("bazadagi rollar umumiy paketdagi ro'yxat bilan bir xil", async () => {
      const rows = await db.query<{ code: string }>('select code from public.roles order by code');
      expect(rows.map((row) => row.code)).toEqual([...accessV2.ROLES].sort());
    });

    it("bazadagi ruxsatlar umumiy paketdagi ro'yxat bilan bir xil", async () => {
      const rows = await db.query<{ code: string }>('select code from public.permissions order by code');
      expect(rows.map((row) => row.code)).toEqual([...accessV2.PERMISSIONS].sort());
    });

    it('har bir rolning ruxsatlari va qamrovi umumiy paketdagi bilan bir xil', async () => {
      const rows = await db.query<{ role_code: string; permission_code: string; scope: string }>(
        'select role_code, permission_code, scope::text from public.role_permissions',
      );
      const actual: Record<string, Record<string, string>> = Object.fromEntries(
        accessV2.ROLES.map((role) => [role, {}]),
      );
      for (const row of rows) actual[row.role_code]![row.permission_code] = row.scope;
      expect(actual).toEqual(accessV2.ROLE_PERMISSIONS);
    });

    it('qamrov turlari umumiy paketdagi bilan bir xil', async () => {
      const rows = await db.query<{ scope: string }>(
        "select unnest(enum_range(null::public.permission_scope))::text as scope",
      );
      expect(rows.map((row) => row.scope).sort()).toEqual([...accessV2.PERMISSION_SCOPES].sort());
    });

    it("ikki bosqichli kirish talab qilinadigan rollar umumiy paketdagi bilan bir xil", async () => {
      const rows = await db.query<{ code: string }>('select code from public.roles where requires_mfa order by code');
      expect(rows.map((row) => row.code)).toEqual([...accessV2.ROLES_REQUIRING_MFA].sort());
    });

    it("har bir rol va ruxsatning tavsifi bor", async () => {
      const [row] = await db.query<{ empty: number }>(
        `select (select count(*) from public.roles where btrim(description) = '')::int
              + (select count(*) from public.permissions where btrim(description) = '')::int as empty`,
      );
      expect(row?.empty).toBe(0);
    });
  });

  describe('user_roles', () => {
    const grant = (userId: string, roleCode: string, extra: Record<string, unknown> = {}) => {
      const values: Record<string, unknown> = { user_id: userId, role_code: roleCode, ...extra };
      const columns = Object.keys(values);
      return db.query<{ id: string }>(
        `insert into public.user_roles (${columns.join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')}) returning id::text`,
        Object.values(values),
      );
    };

    it("ro'yxatda yo'q rolni foydalanuvchiga berib bo'lmaydi", async () => {
      const user = await createProfile(db);
      const failure = await expectFailure(db, () => grant(user, 'superuser'));
      expect(failure.code).toBe(SQLSTATE.foreignKeyViolation);
    });

    it("1-versiya rol kodlari endi yo'q: user va mentor berilmaydi", async () => {
      const user = await createProfile(db);
      for (const legacyRole of ['user', 'mentor']) {
        const failure = await expectFailure(db, () => grant(user, legacyRole));
        expect(failure.code).toBe(SQLSTATE.foreignKeyViolation);
      }
    });

    it("profili yo'q foydalanuvchiga rol berib bo'lmaydi", async () => {
      const failure = await expectFailure(db, () => grant(randomUUID(), 'student'));
      expect(failure.code).toBe(SQLSTATE.foreignKeyViolation);
    });

    it('rol biriktirish yozuvining identifikatori vaqt bo\'yicha tartiblangan UUID (v7)', async () => {
      const user = await createProfile(db);
      const [row] = await grant(user, 'student');
      expect(row?.id).toMatch(UUID_V7);
    });

    it('bir rol bir foydalanuvchida bir vaqtda faqat bir marta faol', async () => {
      const user = await createProfile(db);
      await grant(user, 'expert');
      const failure = await expectFailure(db, () => grant(user, 'expert'));
      expect(failure.code).toBe(SQLSTATE.uniqueViolation);
      expect(failure.message).toContain('user_roles_active_key');
    });

    it('olib tashlangan rolni qayta berish mumkin va tarix saqlanadi', async () => {
      const admin = await createProfile(db);
      const user = await createProfile(db);
      const [first] = await grant(user, 'expert', { granted_by: admin });
      await db.query('update public.user_roles set revoked_at = now(), revoked_by = $2 where id = $1', [first!.id, admin]);
      await grant(user, 'expert', { granted_by: admin });

      const rows = await db.query<{ active: boolean }>(
        'select revoked_at is null as active from public.user_roles where user_id = $1 order by active',
        [user],
      );
      expect(rows).toEqual([{ active: false }, { active: true }]);
    });

    it("bir foydalanuvchida bir nechta turli rol bo'lishi mumkin", async () => {
      const user = await createProfile(db);
      await grant(user, 'expert');
      await grant(user, 'admin');
      const [row] = await db.query<{ total: number }>(
        'select count(*)::int as total from public.user_roles where user_id = $1 and revoked_at is null',
        [user],
      );
      expect(row?.total).toBe(2);
    });

    it('qamrov turi va identifikatori faqat birga beriladi', async () => {
      const user = await createProfile(db);
      const onlyType = await expectFailure(db, () => grant(user, 'expert', { scope_type: 'group' }));
      expect(onlyType.code).toBe(SQLSTATE.checkViolation);
      expect(onlyType.message).toContain('user_roles_scope_pair');

      const onlyId = await expectFailure(db, () => grant(user, 'expert', { scope_id: randomUUID() }));
      expect(onlyId.code).toBe(SQLSTATE.checkViolation);

      await expect(grant(user, 'expert', { scope_type: 'group', scope_id: randomUUID() })).resolves.toHaveLength(1);
    });

    it('kim olib tashlagani faqat olib tashlangan vaqt bilan birga yoziladi', async () => {
      const admin = await createProfile(db);
      const user = await createProfile(db);
      const failure = await expectFailure(db, () => grant(user, 'expert', { revoked_by: admin }));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
      expect(failure.message).toContain('user_roles_revoke_pair');
    });

    it("rol kodi o'zgarsa biriktirilgan yozuvlar ham o'zgaradi (migratsiya shunga tayanadi)", async () => {
      const user = await createProfile(db);
      await grant(user, 'tech_admin');
      await db.query("update public.roles set code = 'tech_administrator' where code = 'tech_admin'");
      const [row] = await db.query<{ role_code: string }>('select role_code from public.user_roles where user_id = $1', [user]);
      expect(row?.role_code).toBe('tech_administrator');
    });
  });
});
