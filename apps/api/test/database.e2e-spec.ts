import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type PermissionScope } from '@pilla/shared';
import { eq, sql } from 'drizzle-orm';
import { auditLogs, permissions, rolePermissions, roles, userRoles, users } from '../src/database/schema/index.js';
import type { Database } from '../src/database/database.types.js';
import { createTestDatabase, databaseError, executeRows } from './support/test-database.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('Baza: hisob, ruxsatlar va audit (migratsiyalar)', () => {
  let db: Database;
  let close: () => Promise<void>;
  let counter = 0;

  /** Har chaqiruvda yangi, qoidalarga mos foydalanuvchi qiymatlari. */
  const validUser = (overrides: Partial<typeof users.$inferInsert> = {}) => {
    counter += 1;
    return {
      username: `talaba${counter}`,
      phone: `+99890${String(1000000 + counter)}`,
      passwordHash: '$argon2id$test',
      ...overrides,
    };
  };

  const createUser = async (overrides: Partial<typeof users.$inferInsert> = {}) => {
    const [user] = await db.insert(users).values(validUser(overrides)).returning();
    return user!;
  };

  beforeAll(async () => {
    ({ db, close } = await createTestDatabase());
  });

  afterAll(async () => {
    await close();
  });

  describe('users', () => {
    it("standart qiymatlar: tasdiqlanmagan, 1-bosqich, o'zbek tili, tizim mavzusi", async () => {
      const user = await createUser();
      expect(user).toMatchObject({
        status: 'pending',
        stageNumber: 1,
        locale: 'uz',
        theme: 'system',
        isTestAccount: false,
        verifiedAt: null,
        deletedAt: null,
      });
      expect(user.createdAt).toBeInstanceOf(Date);
    });

    it("identifikator vaqt bo'yicha tartiblangan UUID (v7)", async () => {
      const first = await createUser();
      const second = await createUser();
      expect(first.id).toMatch(UUID_V7);
      expect(second.id > first.id).toBe(true);
    });

    it('bir xil username ikkinchi marta qabul qilinmaydi', async () => {
      const user = await createUser();
      const error = await databaseError(() => db.insert(users).values(validUser({ username: user.username })));
      expect(error).toContain('users_username_key');
    });

    it('bir xil telefon ikkinchi marta qabul qilinmaydi', async () => {
      const user = await createUser();
      const error = await databaseError(() => db.insert(users).values(validUser({ phone: user.phone })));
      expect(error).toContain('users_phone_key');
    });

    it.each(['Aziza', 'ab', '9aziza', 'aziza karimova', "o'tkir", 'a'.repeat(31)])(
      'qoidaga mos kelmaydigan username rad etiladi: %s',
      async (username) => {
        const error = await databaseError(() => db.insert(users).values(validUser({ username })));
        expect(error).toContain('users_username_format');
      },
    );

    it.each(['901234567', '998901234567', '+998012345678', '+79012345678', '+99890123456'])(
      "me'yoriy bo'lmagan telefon rad etiladi: %s",
      async (phone) => {
        const error = await databaseError(() => db.insert(users).values(validUser({ phone })));
        expect(error).toContain('users_phone_format');
      },
    );

    it.each([0, 6])('bosqich 1 dan 5 gacha bo\'lishi shart: %i rad etiladi', async (stageNumber) => {
      const error = await databaseError(() => db.insert(users).values(validUser({ stageNumber })));
      expect(error).toContain('users_stage_number_range');
    });

    it("noma'lum til va mavzu rad etiladi", async () => {
      expect(await databaseError(() => db.insert(users).values(validUser({ locale: 'de' })))).toContain(
        'users_locale_known',
      );
      expect(await databaseError(() => db.insert(users).values(validUser({ theme: 'sepia' })))).toContain(
        'users_theme_known',
      );
    });

    it("faol hisobda telefon va parol bo'sh bo'lishi mumkin emas", async () => {
      expect(await databaseError(() => db.insert(users).values(validUser({ phone: null })))).toContain(
        'users_phone_required',
      );
      expect(await databaseError(() => db.insert(users).values(validUser({ passwordHash: null })))).toContain(
        'users_password_required',
      );
    });

    it("o'chirilgan hisobda telefon bo'shaydi va shu raqam bilan qayta ro'yxatdan o'tish mumkin", async () => {
      const user = await createUser();
      const phone = user.phone!;

      await db
        .update(users)
        .set({ status: 'deleted', phone: null, passwordHash: null, deletedAt: new Date() })
        .where(eq(users.id, user.id));

      const again = await createUser({ phone });
      expect(again.phone).toBe(phone);
    });

    it("yozuv o'zgarganda updated_at yangilanadi", async () => {
      const user = await createUser();
      await new Promise((resolve) => setTimeout(resolve, 5));
      const [updated] = await db.update(users).set({ locale: 'ru' }).where(eq(users.id, user.id)).returning();
      expect(updated!.updatedAt.getTime()).toBeGreaterThan(user.updatedAt.getTime());
      expect(updated!.createdAt.getTime()).toBe(user.createdAt.getTime());
    });
  });

  describe('rollar va ruxsatlar', () => {
    it("bazadagi rollar umumiy paketdagi ro'yxat bilan bir xil", async () => {
      const rows = await db.select({ code: roles.code }).from(roles);
      expect(rows.map((row) => row.code).sort()).toEqual([...ROLES].sort());
    });

    it("bazadagi ruxsatlar umumiy paketdagi ro'yxat bilan bir xil", async () => {
      const rows = await db.select({ code: permissions.code }).from(permissions);
      expect(rows.map((row) => row.code).sort()).toEqual([...PERMISSIONS].sort());
    });

    it('har bir rolning ruxsatlari va qamrovi umumiy paketdagi bilan bir xil', async () => {
      const rows = await db.select().from(rolePermissions);
      const actual: Record<string, Record<string, PermissionScope>> = Object.fromEntries(
        ROLES.map((role) => [role, {}]),
      );
      for (const row of rows) {
        actual[row.roleCode]![row.permissionCode] = row.scope;
      }
      expect(actual).toEqual(ROLE_PERMISSIONS);
    });

    it("ro'yxatda yo'q rolni foydalanuvchiga berib bo'lmaydi", async () => {
      const user = await createUser();
      const error = await databaseError(() => db.insert(userRoles).values({ userId: user.id, roleCode: 'superadmin' }));
      expect(error).toContain('user_roles_role_code_roles_code_fk');
    });

    it('bir rol bir foydalanuvchida bir vaqtda faqat bir marta faol', async () => {
      const user = await createUser();
      await db.insert(userRoles).values({ userId: user.id, roleCode: 'mentor' });
      const error = await databaseError(() => db.insert(userRoles).values({ userId: user.id, roleCode: 'mentor' }));
      expect(error).toContain('user_roles_active_key');
    });

    it('olib tashlangan rolni qayta berish mumkin va tarix saqlanadi', async () => {
      const user = await createUser();
      const admin = await createUser();
      const [first] = await db.insert(userRoles).values({ userId: user.id, roleCode: 'mentor' }).returning();

      await db
        .update(userRoles)
        .set({ revokedAt: new Date(), revokedBy: admin.id })
        .where(eq(userRoles.id, first!.id));
      await db.insert(userRoles).values({ userId: user.id, roleCode: 'mentor', grantedBy: admin.id });

      const history = await db.select().from(userRoles).where(eq(userRoles.userId, user.id));
      expect(history).toHaveLength(2);
      expect(history.filter((row) => row.revokedAt === null)).toHaveLength(1);
    });

    it('bir foydalanuvchida bir nechta turli rol bo\'lishi mumkin', async () => {
      const user = await createUser();
      await db.insert(userRoles).values([
        { userId: user.id, roleCode: 'user' },
        { userId: user.id, roleCode: 'mentor' },
      ]);
      const rows = await db.select().from(userRoles).where(eq(userRoles.userId, user.id));
      expect(rows.map((row) => row.roleCode).sort()).toEqual(['mentor', 'user']);
    });

    it("qamrov turi va identifikatori faqat birga beriladi", async () => {
      const user = await createUser();
      const error = await databaseError(() =>
        db.insert(userRoles).values({ userId: user.id, roleCode: 'mentor', scopeType: 'institution' }),
      );
      expect(error).toContain('user_roles_scope_pair');
    });
  });

  describe('audit_logs', () => {
    const logEntry = async (overrides: Partial<typeof auditLogs.$inferInsert> = {}) => {
      const [entry] = await db
        .insert(auditLogs)
        .values({ action: 'auth.login_failed', ...overrides })
        .returning();
      return entry!;
    };

    it('yozuv qo\'shiladi; tizim amalida bajaruvchi bo\'sh bo\'lishi mumkin', async () => {
      const actor = await createUser();
      const entry = await logEntry({
        actorId: actor.id,
        action: 'users.blocked',
        entityType: 'user',
        entityId: actor.id,
        metadata: { reason: 'test' },
        ip: '203.0.113.7',
      });
      expect(entry.id).toMatch(UUID_V7);
      expect(entry.metadata).toEqual({ reason: 'test' });

      const system = await logEntry();
      expect(system.actorId).toBeNull();
      expect(system.metadata).toEqual({});
    });

    it("yozuvni o'zgartirib bo'lmaydi", async () => {
      const entry = await logEntry();
      const error = await databaseError(() =>
        db.update(auditLogs).set({ action: 'auth.login' }).where(eq(auditLogs.id, entry.id)),
      );
      expect(error).toContain('append-only table "audit_logs": UPDATE is not allowed');

      const [unchanged] = await db.select().from(auditLogs).where(eq(auditLogs.id, entry.id));
      expect(unchanged!.action).toBe('auth.login_failed');
    });

    it("yozuvni o'chirib bo'lmaydi", async () => {
      const entry = await logEntry();
      const error = await databaseError(() => db.delete(auditLogs).where(eq(auditLogs.id, entry.id)));
      expect(error).toContain('append-only table "audit_logs": DELETE is not allowed');
    });

    it("jadvalni tozalab bo'lmaydi", async () => {
      await logEntry();
      const error = await databaseError(() => db.execute(sql`truncate table audit_logs`));
      expect(error).toContain('append-only table "audit_logs": TRUNCATE is not allowed');

      const [row] = await executeRows<{ total: number }>(db, sql`select count(*)::int as total from audit_logs`);
      expect(row!.total).toBeGreaterThan(0);
    });

    it.each(['login', 'Auth.Login', 'auth.', 'auth login'])('amal nomi "soha.amal" ko\'rinishida bo\'lishi shart: %s', async (action) => {
      const error = await databaseError(() => db.insert(auditLogs).values({ action }));
      expect(error).toContain('audit_logs_action_format');
    });

    it("auditda izi bor foydalanuvchi yozuvini bazadan o'chirib bo'lmaydi", async () => {
      const actor = await createUser();
      await logEntry({ actorId: actor.id });
      const error = await databaseError(() => db.delete(users).where(eq(users.id, actor.id)));
      expect(error).toContain('audit_logs_actor_id_users_id_fk');
    });
  });
});
