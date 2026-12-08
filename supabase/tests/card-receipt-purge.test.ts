import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { main, purgeReceipts } from '../../apps/web/scripts/purge-receipts.mjs';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase, viaStorageApi } from './support/database.js';

/**
 * Chek fayllarini 180 kundan keyin avtomatik o'chirish (20261214100000_card_receipt_purge.sql va
 * apps/web/scripts/purge-receipts.mts). Ishga tushiruvchi shu yerda HAQIQIY SQL funksiyalari bilan sinaladi: REST
 * chaqiruvlari service_role nomidan bazaga, Storage API esa `storage.objects` dan o'chirishga (Storage xizmati kabi)
 * yo'naltiriladi. Haqiqiy Storage bilan — apps/web/tests/integration/receipts-purge.integration.test.ts.
 */
const RECEIPTS = 'payment-receipts';
const DENIED = '42501';
const KEY = 'sinov-xizmat-kaliti-faqat-test-0123456789';
const URL_ = 'http://supabase.test';

type StorageMode = { fail?: number; keep?: Set<string> };

describe('chek fayllarini muddati o‘tgach o‘chirish', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const service = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);

  // --- Ma'lumot: loyiha, xaridor, Admin va to'g'ridan-to'g'ri yozilgan cheklar (qarorlar SQL bilan). -----------------
  const world = async () => {
    const admin = await createProfile(db, { status: 'active' });
    const buyer = await createProfile(db, { status: 'active' });
    const author = await createProfile(db, { status: 'active' });
    const project = await db
      .query<{ id: string }>("insert into public.pj_projects (owner_id, kind, title) values ($1, 'methodical_guide', 'Qo‘llanma') returning id", [author])
      .then((r) => r[0]!.id);
    const order = await db
      .query<{ id: string }>(
        "insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'card', false, $3) returning id",
        [buyer, project, randomUUID().replaceAll('-', '')],
      )
      .then((r) => r[0]!.id);
    let n = 0;
    /** Chek: holat, qarordan beri o'tgan vaqt (SQL interval), fayl Storage'da bormi. */
    const receipt = async (status: 'approved' | 'rejected' | 'admin_review', age: string | null, file = true) => {
      n += 1;
      const path = `${buyer}/${order}/${randomUUID()}.png`;
      const decided = status !== 'admin_review';
      const [row] = await db.query<{ id: string }>(
        `insert into public.pj_card_receipts (order_id, user_id, project_id, object_path, sha256, mime_type, size_bytes, status,
           reject_reason, admin_txn_id, reviewed_by, reviewed_at)
         values ($1, $2, $3, $4, $5, 'image/png', 1000, $6, $7, $8, $9, case when $10::text is null then null else now() - $10::interval end)
         returning id`,
        [
          order,
          buyer,
          project,
          path,
          randomUUID().replaceAll('-', '').repeat(2),
          status,
          status === 'rejected' ? 'Summa mos emas.' : null,
          status === 'approved' ? `TXN-${n}` : null,
          decided ? admin : null,
          decided ? age : null,
        ],
      );
      if (file) {
        await db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', 1000::bigint, 'mimetype', 'image/png'))", [
          RECEIPTS,
          path,
        ]);
      }
      return { id: row!.id, path };
    };
    return { admin, buyer, receipt };
  };

  const due = (after: string | null = null, limit = 100) =>
    service(() => db.query<{ id: string; object_path: string }>('select * from public.pj_card_receipts_purge_due($1, $2)', [after, limit]));
  const mark = (ids: string[]) => service(() => db.query<{ id: string }>('select * from public.pj_card_receipts_purge_mark($1::uuid[])', [ids]));
  const failed = (ids: string[], code: string) =>
    service(() => db.query<{ n: number }>('select public.pj_card_receipts_purge_failed($1::uuid[], $2) as n', [ids, code]).then((r) => r[0]!.n));
  const purgedAt = (id: string) => db.query<{ purged_at: string | null }>('select purged_at from public.pj_card_receipts where id = $1', [id]).then((r) => r[0]!.purged_at);
  const failure = (id: string) =>
    db.query<{ attempts: number; last_error: string }>('select attempts, last_error from private.pj_card_receipt_purge_failures where receipt_id = $1', [id]).then((r) => r[0]);
  const stored = (path: string) => db.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [RECEIPTS, path]).then((r) => r.length === 1);
  const removeFile = (path: string) => viaStorageApi(db, () => db.query('delete from storage.objects where bucket_id = $1 and name = $2', [RECEIPTS, path]));

  /** Ishga tushiruvchi uchun soxta REST va Storage: haqiqiy SQL funksiyalari, service_role nomidan. */
  const fakeSupabase = (mode: StorageMode = {}) => {
    const calls: { method: string; path: string; body: unknown }[] = [];
    let storageFailures = mode.fail ?? 0;
    const fetcher: typeof fetch = async (input, init) => {
      const path = String(input).replace(URL_, '');
      const body = JSON.parse(String(init?.body ?? 'null')) as Record<string, unknown>;
      calls.push({ method: init?.method ?? 'GET', path, body });
      const headers = new Headers(init?.headers);
      if (headers.get('apikey') !== KEY || headers.get('authorization') !== `Bearer ${KEY}`) return new Response('{}', { status: 401 });
      if (path === '/rest/v1/rpc/pj_card_receipts_purge_due') return Response.json(await due(body.p_after as string | null, body.p_limit as number));
      if (path === '/rest/v1/rpc/pj_card_receipts_purge_mark') return Response.json(await mark(body.p_ids as string[]));
      if (path === '/rest/v1/rpc/pj_card_receipts_purge_failed') return Response.json(await failed(body.p_ids as string[], body.p_error as string));
      if (path === `/storage/v1/object/${RECEIPTS}` && init?.method === 'DELETE') {
        if (storageFailures > 0) {
          storageFailures -= 1;
          return new Response('{"error":"internal"}', { status: 503 });
        }
        const prefixes = (body.prefixes as string[]).filter((name) => !mode.keep?.has(name));
        const removed = await viaStorageApi(db, () =>
          db.query<{ name: string }>('delete from storage.objects where bucket_id = $1 and name = any($2::text[]) returning name', [RECEIPTS, prefixes]),
        );
        return Response.json(removed);
      }
      return new Response('{}', { status: 404 });
    };
    return { fetcher, calls };
  };

  // ---------------------------------------------------------------------------------------------------------------
  describe('navbat (180 kun)', () => {
    it('faqat qarordan 180 kun o‘tgan tasdiqlangan yoki rad etilgan cheklar navbatda', async () => {
      const w = await world();
      const exactly = await w.receipt('rejected', '180 days');
      const older = await w.receipt('approved', '400 days');
      const almost = await w.receipt('rejected', '179 days 23 hours 59 minutes');
      const fresh = await w.receipt('approved', '1 day');
      const active = await w.receipt('admin_review', null);
      // Faol chekning yaratilganiga ancha bo'lsa ham (qaror yo'q) — navbatda emas.
      await db.query("update public.pj_card_receipts set created_at = now() - interval '2 years' where id = $1", [active.id]);
      const ids = (await due()).map((r) => r.id);
      expect(ids.sort()).toEqual([exactly.id, older.id].sort());
      expect(ids).not.toContain(almost.id);
      expect(ids).not.toContain(fresh.id);
      expect(ids).not.toContain(active.id);
    });

    it('o‘chirilgan (purged_at) chek navbatga qaytmaydi; navbat id bo‘yicha va kursor bilan', async () => {
      const w = await world();
      const all = [];
      for (let i = 0; i < 5; i += 1) all.push(await w.receipt('rejected', '200 days'));
      const sorted = all.map((r) => r.id).sort();
      const first = await due(null, 2);
      expect(first.map((r) => r.id)).toEqual(sorted.slice(0, 2));
      expect((await due(first[1]!.id, 2)).map((r) => r.id)).toEqual(sorted.slice(2, 4));
      await removeFile(all[0]!.path);
      expect(await mark([all[0]!.id])).toHaveLength(1);
      expect((await due()).map((r) => r.id)).not.toContain(all[0]!.id);
    });

    it('limit 1–100 dan tashqarida — 22023', async () => {
      for (const limit of [0, 101, -1]) expect((await expectFailure(db, () => due(null, limit))).code).toBe('22023');
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('belgilash va xato', () => {
    it('fayl Storage’da bor ekan purged_at qo‘yilmaydi; fayl o‘chgach qo‘yiladi; takror belgilash hech narsa qilmaydi', async () => {
      const w = await world();
      const r = await w.receipt('approved', '181 days');
      expect(await mark([r.id])).toEqual([]);
      expect(await purgedAt(r.id)).toBeNull();
      await removeFile(r.path);
      expect(await mark([r.id])).toEqual([{ id: r.id }]);
      expect(await purgedAt(r.id)).not.toBeNull();
      expect(await mark([r.id])).toEqual([]);
      // Faqat shu test tranzaksiyasidagi yozuvlar (haqiqiy stekda oldingi ishga tushirishlardan audit qolgan bo'lishi mumkin).
      const audit = await db.query<{ metadata: { count: number } }>(
        "select metadata from public.audit_logs where action = 'payments.receipts_purged' and xmin = pg_current_xact_id()::xid",
      );
      expect(audit.map((a) => a.metadata)).toEqual([{ count: 1 }]);
    });

    it('muddati yetmagan yoki faol chek fayli yo‘q bo‘lsa ham belgilanmaydi', async () => {
      const w = await world();
      const fresh = await w.receipt('rejected', '10 days', false);
      const active = await w.receipt('admin_review', null, false);
      expect(await mark([fresh.id, active.id])).toEqual([]);
      expect(await purgedAt(fresh.id)).toBeNull();
      expect(await purgedAt(active.id)).toBeNull();
    });

    it('xato qayd etiladi (urinishlar soni oshadi), fayl o‘chgach qayd olib tashlanadi; xato kodi faqat qisqa kod', async () => {
      const w = await world();
      const r = await w.receipt('rejected', '190 days');
      expect(await failed([r.id], 'storage_http_503')).toBe(1);
      expect(await failed([r.id], 'still_present')).toBe(1);
      expect(await failure(r.id)).toEqual({ attempts: 2, last_error: 'still_present' });
      await removeFile(r.path);
      await mark([r.id]);
      expect(await failure(r.id)).toBeUndefined();
      // O'chirilgan yoki navbatda bo'lmagan chek uchun xato qayd etilmaydi.
      expect(await failed([r.id], 'still_present')).toBe(0);
      for (const code of ['', 'ab', 'Storage xato', `${w.buyer}/x.png`, 'x'.repeat(41), 'ism:Elyor']) {
        expect((await expectFailure(db, () => failed([r.id], code))).code).toBe('22023');
      }
    });

    it('bir chaqiruvda 100 dan ortiq id — 22023', async () => {
      const ids = Array.from({ length: 101 }, () => randomUUID());
      expect((await expectFailure(db, () => mark(ids))).code).toBe('22023');
      expect((await expectFailure(db, () => failed(ids, 'still_present'))).code).toBe('22023');
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('ruxsatlar', () => {
    it('anon va authenticated (Admin ham) funksiyalarni chaqira olmaydi va xatolar jadvalini ko‘ra olmaydi; eski funksiya yo‘q', async () => {
      const w = await world();
      const r = await w.receipt('rejected', '200 days');
      await db.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [w.admin]);
      const calls = [
        'select * from public.pj_card_receipts_purge_due()',
        `select * from public.pj_card_receipts_purge_mark(array['${r.id}']::uuid[])`,
        `select public.pj_card_receipts_purge_failed(array['${r.id}']::uuid[], 'still_present')`,
        'select * from private.pj_card_receipt_purge_failures',
        'select private.pj_card_receipt_retention()',
      ];
      for (const identity of [{ role: 'anon' as const }, { role: 'authenticated' as const, userId: w.admin, claims: { aal: 'aal2' } }, { role: 'authenticated' as const, userId: w.buyer }]) {
        for (const sql of calls) {
          expect((await expectFailure(db, () => asRole(db, identity, () => db.query(sql)))).code).toBe(DENIED);
        }
      }
      expect(await db.query("select 1 from pg_proc where proname = 'pj_card_receipts_purge'")).toEqual([]);
      expect(await purgedAt(r.id)).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('ishga tushiruvchi (purge-receipts.mts) haqiqiy SQL bilan', () => {
    it('Storage xatosida purged_at qo‘yilmaydi va xato qayd etiladi; keyingi ishga tushishda o‘chadi; uchinchisi hech narsa qilmaydi', async () => {
      const w = await world();
      const a = await w.receipt('approved', '181 days');
      const b = await w.receipt('rejected', '365 days');
      const keep = await w.receipt('rejected', '30 days');

      const broken = fakeSupabase({ fail: 1 });
      expect(await purgeReceipts({ url: URL_, key: KEY, fetch: broken.fetcher })).toEqual({ due: 2, deleted: 0, marked: 0, failed: 2, batches: 1 });
      for (const r of [a, b]) {
        expect(await purgedAt(r.id)).toBeNull();
        expect(await stored(r.path)).toBe(true);
        expect(await failure(r.id)).toEqual({ attempts: 1, last_error: 'storage_http_503' });
      }

      const ok = fakeSupabase();
      expect(await purgeReceipts({ url: URL_, key: KEY, fetch: ok.fetcher })).toEqual({ due: 2, deleted: 2, marked: 2, failed: 0, batches: 1 });
      for (const r of [a, b]) {
        expect(await purgedAt(r.id)).not.toBeNull();
        expect(await stored(r.path)).toBe(false);
        expect(await failure(r.id)).toBeUndefined();
      }
      expect(await stored(keep.path)).toBe(true);
      expect(await purgedAt(keep.id)).toBeNull();

      const again = fakeSupabase();
      expect(await purgeReceipts({ url: URL_, key: KEY, fetch: again.fetcher })).toEqual({ due: 0, deleted: 0, marked: 0, failed: 0, batches: 0 });
      expect(again.calls.filter((c) => c.method === 'DELETE')).toEqual([]);
    });

    it('katta navbat 100 tadan: 205 chek — 3 bosqich, har Storage so‘rovida ko‘pi bilan 100 fayl', async () => {
      const w = await world();
      for (let i = 0; i < 205; i += 1) await w.receipt('rejected', '200 days');
      const supa = fakeSupabase();
      expect(await purgeReceipts({ url: URL_, key: KEY, fetch: supa.fetcher })).toEqual({ due: 205, deleted: 205, marked: 205, failed: 0, batches: 3 });
      const deletes = supa.calls.filter((c) => c.method === 'DELETE').map((c) => (c.body as { prefixes: string[] }).prefixes.length);
      expect(deletes).toEqual([100, 100, 5]);
      expect(await db.query("select 1 from public.pj_card_receipts where purged_at is null and status = 'rejected'")).toEqual([]);
      expect(await db.query('select 1 from storage.objects where bucket_id = $1', [RECEIPTS])).toEqual([]);
    });

    it('o‘chmay qolgan fayl navbatni to‘smaydi: qolganlari o‘chadi, u «still_present» bilan qayd etiladi', async () => {
      const w = await world();
      const all = [];
      for (let i = 0; i < 150; i += 1) all.push(await w.receipt('approved', '181 days'));
      const stuck = [...all].sort((x, y) => x.id.localeCompare(y.id))[0]!;
      const supa = fakeSupabase({ keep: new Set([stuck.path]) });
      expect(await purgeReceipts({ url: URL_, key: KEY, fetch: supa.fetcher })).toEqual({ due: 150, deleted: 149, marked: 149, failed: 1, batches: 2 });
      expect(await failure(stuck.id)).toEqual({ attempts: 1, last_error: 'still_present' });
      expect(await purgedAt(stuck.id)).toBeNull();
      expect(await stored(stuck.path)).toBe(true);
    });

    it('noto‘g‘ri kalit (service_role emas) — ishlamaydi, hech narsa o‘zgarmaydi', async () => {
      const w = await world();
      const r = await w.receipt('rejected', '200 days');
      const supa = fakeSupabase();
      await expect(purgeReceipts({ url: URL_, key: 'sb_publishable_boshqa_kalit_0123456789', fetch: supa.fetcher })).rejects.toMatchObject({ code: 'rpc_http_401' });
      expect(await purgedAt(r.id)).toBeNull();
      expect(await stored(r.path)).toBe(true);
    });

    it('jurnal: bitta JSON qator, faqat sonlar — yo‘l, foydalanuvchi id va kalit yo‘q; chiqish kodi', async () => {
      const w = await world();
      const r = await w.receipt('rejected', '200 days');
      const lines: string[] = [];
      const env = { SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: KEY };
      expect(await main(env, { fetch: fakeSupabase({ fail: 1 }).fetcher, log: (l) => lines.push(l) })).toBe(1);
      expect(await main(env, { fetch: fakeSupabase().fetcher, log: (l) => lines.push(l) })).toBe(0);
      expect(await main({ SUPABASE_URL: URL_ }, { log: (l) => lines.push(l) })).toBe(2);
      const parsed = lines.map((l) => JSON.parse(l) as Record<string, unknown>);
      expect(parsed.map(({ ts: _ts, ...rest }) => rest)).toEqual([
        { level: 'error', event: 'receipts.purge', due: 1, deleted: 0, marked: 0, failed: 1, batches: 1 },
        { level: 'info', event: 'receipts.purge', due: 1, deleted: 1, marked: 1, failed: 0, batches: 1 },
        { level: 'error', event: 'receipts.purge', error: 'config_missing' },
      ]);
      const text = lines.join('\n');
      for (const secret of [KEY, r.path, w.buyer, r.id]) expect(text).not.toContain(secret);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('migratsiyani qaytarish', () => {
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
    const objects = () =>
      db.query<{ name: string }>(
        `select p.proname::text as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and (p.proname like 'pj\\_card\\_receipts\\_purge%' or p.proname = 'pj_card_receipt_retention')
         union all select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'private' and c.relname = 'pj_card_receipt_purge_failures'
         order by 1`,
      );

    it('rollback yangi obyektlarni olib tashlaydi va eski funksiyani qaytaradi; migratsiya qayta qo‘llanadi', async () => {
      const before = await objects();
      expect(before.map((o) => o.name)).toEqual([
        'pj_card_receipt_purge_failures',
        'pj_card_receipt_retention',
        'pj_card_receipts_purge_due',
        'pj_card_receipts_purge_failed',
        'pj_card_receipts_purge_mark',
      ]);
      for (const statement of statements('../rollback/20261215100000_card_receipt_privacy.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261214100000_card_receipt_purge.down.sql')) await db.query(statement);
      expect((await objects()).map((o) => o.name)).toEqual(['pj_card_receipts_purge']);
      for (const statement of statements('../migrations/20261214100000_card_receipt_purge.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261215100000_card_receipt_privacy.sql')) await db.query(statement);
      expect(await objects()).toEqual(before);
    });
  });
});
