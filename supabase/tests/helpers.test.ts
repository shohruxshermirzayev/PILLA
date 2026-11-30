import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from './support/database.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('Yordamchi funksiyalar (private sxemasi)', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  describe('private.uuidv7() (D-38)', () => {
    it('7-versiya UUID qaytaradi: versiya va variant bitlari to\'g\'ri', async () => {
      const rows = await db.query<{ id: string }>('select private.uuidv7()::text as id from generate_series(1, 200)');
      expect(rows).toHaveLength(200);
      for (const row of rows) expect(row.id).toMatch(UUID_V7);
    });

    it('qiymatlar takrorlanmaydi', async () => {
      const [row] = await db.query<{ total: number; distinct_total: number }>(
        `select count(*)::int as total, count(distinct id)::int as distinct_total
         from (select private.uuidv7() as id from generate_series(1, 2000)) s`,
      );
      expect(row).toEqual({ total: 2000, distinct_total: 2000 });
    });

    it("ichidagi vaqt baza soatiga mos (farq 1 soniyadan kam)", async () => {
      const [row] = await db.query<{ diff_ms: number }>(
        `select abs(
           ('x' || substring(replace(private.uuidv7()::text, '-', '') from 1 for 12))::bit(48)::bigint
           - (extract(epoch from clock_timestamp()) * 1000)::bigint
         )::int as diff_ms`,
      );
      expect(row!.diff_ms).toBeLessThan(1000);
    });

    it("vaqt bo'yicha tartiblangan: keyinroq yaratilgan qiymat kattaroq", async () => {
      // Kutish ham bazada bajariladi: ilova va baza soatlari farqi natijaga ta'sir qilmaydi (K-07).
      const [first] = await db.query<{ id: string }>('select private.uuidv7()::text as id');
      await db.query('select pg_sleep(0.005)');
      const [second] = await db.query<{ id: string }>('select private.uuidv7()::text as id');
      expect(second!.id > first!.id).toBe(true);
    });

    it('API sxemasida emas: private sxemasi API rollariga yopiq', async () => {
      const rows = await db.query<{ role: string; usage: boolean }>(
        `select r as role, has_schema_privilege(r, 'private', 'usage') as usage
         from unnest(array['anon', 'authenticated']) as r order by r`,
      );
      expect(rows).toEqual([
        { role: 'anon', usage: false },
        { role: 'authenticated', usage: false },
      ]);
    });
  });
});
