import { PGlite } from '@electric-sql/pglite';
import type { SQL } from 'drizzle-orm';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { Database } from '../../src/database/database.types.js';
import * as schema from '../../src/database/schema/index.js';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

export interface TestDatabaseHandle {
  db: Database;
  /** Ulanishni yopadi va (haqiqiy PostgreSQL da) test bazasini o'chiradi. Ikki marta chaqirsa ham bo'ladi. */
  close: () => Promise<void>;
}

/**
 * Test uchun toza baza, unga `drizzle/` papkasidagi migratsiyalar qo'llangan.
 * Har bir test fayli o'z bazasiga ega, shuning uchun testlar bir-biriga ta'sir qilmaydi.
 *
 * - Standart holatda: jarayon ichidagi haqiqiy PostgreSQL (PGlite). Docker kerak emas.
 * - `TEST_DATABASE_URL` berilgan bo'lsa: shu PostgreSQL serverida vaqtinchalik baza
 *   yaratiladi va test oxirida o'chiriladi. Serverdagi tekshiruv (CI) shu yo'l bilan
 *   testlarni ishchi muhitdagidek PostgreSQL ustida ham yuritadi (D-25).
 */
export async function createTestDatabase(): Promise<TestDatabaseHandle> {
  const serverUrl = process.env.TEST_DATABASE_URL;
  return serverUrl ? createServerDatabase(serverUrl) : createInProcessDatabase();
}

async function createInProcessDatabase(): Promise<TestDatabaseHandle> {
  const client = new PGlite();
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return {
    db,
    close: async () => {
      if (!client.closed) await client.close();
    },
  };
}

async function withClient(url: string, action: (client: pg.Client) => Promise<unknown>) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await action(client);
  } finally {
    await client.end();
  }
}

async function createServerDatabase(serverUrl: string): Promise<TestDatabaseHandle> {
  // Nom faqat kichik harf va raqamdan iborat: SQL ga xavfsiz qo'yiladi.
  const name = `pilla_test_${randomUUID().replaceAll('-', '')}`;
  await withClient(serverUrl, (client) => client.query(`create database "${name}"`));

  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 4 });
  const db = drizzlePg(pool, { schema });
  await migratePg(db, { migrationsFolder });

  let closed = false;
  return {
    db,
    close: async () => {
      if (closed) return;
      closed = true;
      // Ilova to'xtaganda havzani o'zi yopgan bo'lishi mumkin.
      await pool.end().catch(() => undefined);
      await withClient(serverUrl, (client) => client.query(`drop database if exists "${name}" with (force)`));
    },
  };
}

/** Xom SQL natijasining qatorlari. Ikkala drayver ham natijani `rows` ichida qaytaradi. */
export async function executeRows<T>(db: Database, query: SQL): Promise<T[]> {
  const result = (await db.execute(query)) as unknown as { rows: T[] };
  return result.rows;
}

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
