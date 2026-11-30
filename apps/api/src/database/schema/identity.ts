import { sql } from 'drizzle-orm';
import { boolean, check, index, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** Hisob holatlari (docs/02: AUTH-16). */
export const userStatus = pgEnum('user_status', ['pending', 'active', 'blocked', 'deleted']);

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/**
 * Hisob (docs/08-malumotlar-bazasi.md §3). Shaxsiy ma'lumot (`user_profiles`) alohida jadvalda.
 *
 * Tekshiruvlar ilovadagi qoidalarni (`@pilla/shared`) bazada takrorlaydi: noto'g'ri
 * qiymat ilovani chetlab o'tib yozilsa ham baza uni qabul qilmaydi.
 */
export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey().default(sql`uuidv7()`),
    // Kichik harfda saqlanadi; tekshiruv faqat kichik harfga ruxsat bergani uchun
    // oddiy yagona indeks harf registriga bog'liq bo'lmagan yagonalikni ta'minlaydi (AUTH-02).
    username: text().notNull(),
    // E.164 ko'rinishida (AUTH-03). Faqat o'chirilgan hisobda bo'sh bo'ladi:
    // raqam bo'shaydi va egasi qayta ro'yxatdan o'ta oladi.
    phone: text(),
    // argon2id hashi. Ochiq parol hech qayerda saqlanmaydi (AUTH-05).
    passwordHash: text('password_hash'),
    status: userStatus().notNull().default('pending'),
    stageNumber: smallint('stage_number').notNull().default(1),
    locale: text().notNull().default('uz'),
    theme: text().notNull().default('system'),
    // Sinov hisoblari tadqiqot eksportiga standart holatda kirmaydi (docs/15 §7).
    isTestAccount: boolean('is_test_account').notNull().default(false),
    verifiedAt: timestamptz('verified_at'),
    lastLoginAt: timestamptz('last_login_at'),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at')
      .notNull()
      .defaultNow()
      // Yangilanishda ham baza soati: qo'shishdagi `DEFAULT now()` bilan bir xil manba.
      // Ilova soati ishlatilsa, ilova va baza alohida serverda bo'lganda vaqt orqaga ketishi mumkin (K-07).
      .$onUpdate(() => sql`now()`),
    deletedAt: timestamptz('deleted_at'),
  },
  (table) => [
    uniqueIndex('users_username_key').on(table.username),
    uniqueIndex('users_phone_key').on(table.phone),
    index('users_status_idx').on(table.status),
    check('users_username_format', sql`${table.username} ~ '^[a-z][a-z0-9_.]{2,29}$'`),
    check('users_phone_format', sql`${table.phone} ~ '^\\+998[1-9][0-9]{8}$'`),
    check('users_phone_required', sql`${table.phone} is not null or ${table.status} = 'deleted'`),
    check('users_password_required', sql`${table.passwordHash} is not null or ${table.status} = 'deleted'`),
    check('users_stage_number_range', sql`${table.stageNumber} between 1 and 5`),
    check('users_locale_known', sql`${table.locale} in ('uz', 'ru', 'en')`),
    check('users_theme_known', sql`${table.theme} in ('system', 'light', 'dark')`),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
