import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import * as schema from '../../src/database/schema/index.js';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

/**
 * Test uchun toza baza: jarayon ichida ishlaydigan haqiqiy PostgreSQL (PGlite),
 * unga `drizzle/` papkasidagi migratsiyalar qo'llanadi. Docker kerak emas va
 * har bir test fayli o'z bazasiga ega, shuning uchun testlar bir-biriga ta'sir qilmaydi.
 *
 * Ishchi serverdagi PostgreSQL bilan farqi: bitta ulanish va rollar yo'q.
 * Jadval tuzilishi, cheklovlar va triggerlar bir xil ishlaydi.
 */
export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return { client, db, close: () => client.close() };
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>['db'];

/**
 * Amal baza xatosi bilan tugashini kutadi va xato matnini qaytaradi
 * (ORM o'ragan xato va uning asl sababi birga), shunda test aynan qaysi
 * cheklov ishlaganini tekshira oladi.
 */
export async function databaseError(action: () => PromiseLike<unknown>): Promise<string> {
  try {
    await action();
  } catch (error) {
    const messages: string[] = [];
    let current: unknown = error;
    while (current instanceof Error) {
      messages.push(current.message);
      current = current.cause;
    }
    return messages.join(' | ');
  }
  throw new Error('Kutilgan baza xatosi yuz bermadi: amal muvaffaqiyatli bajarildi');
}
