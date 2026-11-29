import { sql } from 'drizzle-orm';
import { check, index, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.js';

/** Ruxsat qamrovi: o'ziniki, biriktirilganlar, hammasi (docs/04-rollar-va-ruxsatlar.md §1). */
export const permissionScope = pgEnum('permission_scope', ['own', 'assigned', 'all']);

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

// Rol va ruxsatlarda kalit sifatida kodning o'zi ishlatiladi: ro'yxat kichik,
// kodlar barqaror va so'rovlarda o'qilishi oson. Ro'yxat manbai: `@pilla/shared`.

export const roles = pgTable('roles', {
  code: text().primaryKey(),
  description: text().notNull(),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
});

export const permissions = pgTable('permissions', {
  code: text().primaryKey(),
  description: text().notNull(),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
});

export const rolePermissions = pgTable(
  'role_permissions',
  {
    roleCode: text('role_code')
      .notNull()
      .references(() => roles.code, { onDelete: 'cascade', onUpdate: 'cascade' }),
    permissionCode: text('permission_code')
      .notNull()
      .references(() => permissions.code, { onDelete: 'cascade', onUpdate: 'cascade' }),
    scope: permissionScope().notNull(),
  },
  (table) => [primaryKey({ columns: [table.roleCode, table.permissionCode] })],
);

/**
 * Foydalanuvchiga berilgan rollar. Yozuv o'chirilmaydi: rol olib tashlanganda
 * `revoked_at` to'ldiriladi, shunda kim qachon qaysi rolga ega bo'lgani tarixda qoladi.
 *
 * `scope_type` va `scope_id` kelajakdagi rollar uchun (masalan, bitta universitet
 * bilan cheklangan koordinator); hozirgi rollarda ikkalasi ham bo'sh.
 */
export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    roleCode: text('role_code')
      .notNull()
      .references(() => roles.code, { onUpdate: 'cascade' }),
    scopeType: text('scope_type'),
    scopeId: uuid('scope_id'),
    grantedBy: uuid('granted_by').references(() => users.id),
    grantedAt: timestamptz('granted_at').notNull().defaultNow(),
    revokedBy: uuid('revoked_by').references(() => users.id),
    revokedAt: timestamptz('revoked_at'),
  },
  (table) => [
    // Bir foydalanuvchida bir rol (bir qamrovda) bir vaqtda faqat bir marta faol bo'ladi.
    // Bo'sh qamrov ham bir xil deb hisoblanishi uchun `coalesce` ishlatilgan.
    uniqueIndex('user_roles_active_key')
      .on(
        table.userId,
        table.roleCode,
        sql`coalesce(${table.scopeType}, '')`,
        sql`coalesce(${table.scopeId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      )
      .where(sql`${table.revokedAt} is null`),
    index('user_roles_user_idx').on(table.userId),
    check('user_roles_scope_pair', sql`(${table.scopeType} is null) = (${table.scopeId} is null)`),
    check('user_roles_revoke_pair', sql`${table.revokedBy} is null or ${table.revokedAt} is not null`),
  ],
);

export type UserRole = typeof userRoles.$inferSelect;
