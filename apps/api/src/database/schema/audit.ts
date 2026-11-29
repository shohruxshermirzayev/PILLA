import { sql } from 'drizzle-orm';
import { check, index, inet, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './identity.js';

/**
 * Audit jurnali (docs/13-autentifikatsiya-va-xavfsizlik.md §12).
 *
 * Faqat qo'shiladi: yangilash, o'chirish va tozalash bazadagi trigger bilan
 * taqiqlangan (migratsiya 0001). Shu sababli bu jadval uchun yangilash yoki
 * o'chirish kodi yozilmaydi.
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    // Amalni kim bajargan. Tizim amallari va kirmagan tashrif buyuruvchi uchun bo'sh.
    actorId: uuid('actor_id').references(() => users.id),
    // "soha.amal" ko'rinishida: auth.login_failed, users.blocked, research.export_created.
    action: text().notNull(),
    entityType: text('entity_type'),
    entityId: text('entity_id'),
    // Qo'shimcha tafsilot. Parol, kod, token va to'liq telefon raqami bu yerga yozilmaydi.
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    ip: inet(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorId, table.createdAt),
    index('audit_logs_entity_idx').on(table.entityType, table.entityId),
    index('audit_logs_action_idx').on(table.action, table.createdAt),
    check('audit_logs_action_format', sql`${table.action} ~ '^[a-z_]+(\\.[a-z_]+)+$'`),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
