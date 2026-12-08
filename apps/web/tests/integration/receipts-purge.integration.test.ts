import { apiConfig, type ApiConfig, createAuthAccount, removeTestAccounts } from "@pilla/supabase/test-support/api";
import { authIdentifier } from "@pilla/shared";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { purgeReceipts, RECEIPT_BUCKET } from "../../scripts/purge-receipts.mjs";

/**
 * Chek fayllarini 180 kundan keyin o'chirish — HAQIQIY Supabase Storage bilan (faqat lokal sinov steki yoki CI;
 * `apiConfig()` asosiy va tashqi bazada testni boshlamaydi). Ishga tushiruvchi (scripts/purge-receipts.mts) REST va
 * Storage API'ga service_role kaliti bilan murojaat qiladi — ishchi serverdagi yo'lning aynan o'zi.
 *
 * Xavfsizlik: test boshida bazada boshqa muddati o'tgan chek yo'qligi tekshiriladi — aks holda test to'xtaydi (ishga
 * tushiruvchi bazadagi BARCHA muddati o'tgan cheklarni o'chiradi; begona fayl o'chmasin).
 */
const config = apiConfig();
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4b30000000049454e44ae426082", "hex");

describe.skipIf(!config)("cheklarni o'chirish: haqiqiy Supabase Storage bilan", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(4).toString("hex");
  const password = `Kitob-${randomBytes(9).toString("base64url")}`;
  const ids: string[] = [];
  let database: pg.Client;
  const receipts: { id: string; path: string; old: boolean }[] = [];
  const key = api.secretKey;
  const storageUrl = (path: string) => `${api.url}/storage/v1/object/${RECEIPT_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const exists = async (path: string) => {
    const response = await fetch(`${api.url}/storage/v1/object/authenticated/${RECEIPT_BUCKET}/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    await response.body?.cancel();
    return response.status === 200;
  };
  const row = (id: string) =>
    database
      .query<{ purged_at: Date | null; attempts: number | null; last_error: string | null }>(
        "select r.purged_at, f.attempts, f.last_error from public.pj_card_receipts r left join private.pj_card_receipt_purge_failures f on f.receipt_id = r.id where r.id = $1",
        [id],
      )
      .then((result) => result.rows[0]!);
  const othersDue = () =>
    database
      .query<{ n: number }>(
        "select count(*)::int as n from public.pj_card_receipts r where private.pj_card_receipt_purgeable(r) and not (r.id = any($1::uuid[]))",
        [receipts.map((r) => r.id)],
      )
      .then((result) => result.rows[0]!.n);

  async function account(label: string, first: string): Promise<string> {
    const id = await createAuthAccount(api, authIdentifier(`rp_${label}_${suffix}`), password);
    ids.push(id);
    const phone = `+99898${String(Number.parseInt(suffix.slice(0, 5), 16) % 100_000).padStart(5, "0")}${ids.length.toString().padStart(2, "0")}`;
    await database.query("insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', $4, 'Sinov')", [
      id,
      `rp_${label}_${suffix}`,
      phone,
      first,
    ]);
    return id;
  }

  const upload = async (path: string) => {
    const response = await fetch(storageUrl(path), {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "image/png", "x-upsert": "false" },
      body: PNG,
    });
    expect(response.status).toBe(200);
  };
  let context: { admin: string; project: string };

  beforeAll(async () => {
    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();
    const admin = await account("admin", "Admin");
    const buyer = await account("buyer", "Xaridor");
    const author = await account("author", "Muallif");
    const project = (await database.query<{ id: string }>("insert into public.pj_projects (owner_id, kind, title) values ($1, 'methodical_guide', 'Sinov qo‘llanma') returning id", [author])).rows[0]!.id;
    const order = (
      await database.query<{ id: string }>(
        "insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'card', false, $3) returning id",
        [buyer, project, randomUUID().replaceAll("-", "")],
      )
    ).rows[0]!.id;
    // Uchta chek: ikkitasi qarordan 181 va 400 kun o'tgan, bittasi 10 kunlik (o'chmasligi kerak).
    for (const age of ["181 days", "400 days", "10 days"]) {
      const path = `${buyer}/${order}/${randomUUID()}.png`;
      await upload(path);
      const inserted = await database.query<{ id: string }>(
        `insert into public.pj_card_receipts (order_id, user_id, project_id, object_path, sha256, mime_type, size_bytes, status, reject_reason,
           reviewed_by, reviewed_at)
         values ($1, $2, $3, $4, $5, 'image/png', $6, 'rejected', 'Summa mos emas.', $7, now() - $8::interval) returning id`,
        [order, buyer, project, path, randomBytes(32).toString("hex"), PNG.length, admin, age],
      );
      receipts.push({ id: inserted.rows[0]!.id, path, old: age !== "10 days" });
    }
    context = { admin, project };
    if ((await othersDue()) > 0) throw new Error("Bazada boshqa muddati o'tgan chek bor: bu test faqat toza sinov bazasida ishlaydi");
  });

  afterAll(async () => {
    if (!database) return;
    try {
      await removeTestAccounts(database, api, ids);
    } finally {
      await database.end();
    }
  });

  it("Storage xatosida purged_at qo'yilmaydi, fayl qoladi, xato qayd etiladi", async () => {
    const failing: typeof fetch = async (input, init) =>
      init?.method === "DELETE" && String(input).includes("/storage/v1/") ? new Response('{"error":"sinov"}', { status: 503 }) : fetch(input, init);
    expect(await purgeReceipts({ url: api.url, key, fetch: failing })).toEqual({ due: 2, deleted: 0, marked: 0, failed: 2, batches: 1 });
    for (const receipt of receipts) {
      expect(await exists(receipt.path)).toBe(true);
      const state = await row(receipt.id);
      expect(state.purged_at).toBeNull();
      expect(state.last_error).toBe(receipt.old ? "storage_http_503" : null);
    }
  });

  it("keyingi ishga tushishda fayllar Storage'dan haqiqatan o'chadi va belgilanadi (1 tadan, kursor bilan); yangi chek qoladi", async () => {
    expect(await purgeReceipts({ url: api.url, key, batchSize: 1 })).toEqual({ due: 2, deleted: 2, marked: 2, failed: 0, batches: 2 });
    for (const receipt of receipts) {
      expect(await exists(receipt.path)).toBe(!receipt.old);
      const state = await row(receipt.id);
      expect(state.purged_at === null).toBe(!receipt.old);
      expect(state.attempts).toBeNull();
    }
    const stored = await database.query("select 1 from storage.objects where bucket_id = $1 and name = any($2::text[])", [RECEIPT_BUCKET, receipts.filter((r) => r.old).map((r) => r.path)]);
    expect(stored.rows).toEqual([]);
  });

  it("qayta ishga tushirish hech narsa o'zgartirmaydi; maxfiy bo'lmagan kalit bilan ishlamaydi", async () => {
    expect(await purgeReceipts({ url: api.url, key })).toEqual({ due: 0, deleted: 0, marked: 0, failed: 0, batches: 0 });
    await expect(purgeReceipts({ url: api.url, key: api.publicKey })).rejects.toMatchObject({ code: expect.stringMatching(/^rpc_http_4\d\d$/) });
    expect(await exists(receipts.find((r) => !r.old)!.path)).toBe(true);
  });

  it("hisob anonimlashtirilsa: tekshiruvdagi chek bekor qilinadi va yangi cheklar fayllari ham darhol o'chadi", async () => {
    const buyer = await account("anon", "Anonim");
    const order = (
      await database.query<{ id: string }>(
        "insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'card', false, $3) returning id",
        [buyer, context.project, randomUUID().replaceAll("-", "")],
      )
    ).rows[0]!.id;
    const own: { id: string; path: string }[] = [];
    for (const status of ["rejected", "admin_review"] as const) {
      const path = `${buyer}/${order}/${randomUUID()}.png`;
      await upload(path);
      const decided = status === "rejected";
      const inserted = await database.query<{ id: string }>(
        `insert into public.pj_card_receipts (order_id, user_id, project_id, object_path, sha256, mime_type, size_bytes, status, reject_reason,
           reviewed_by, reviewed_at)
         values ($1, $2, $3, $4, $5, 'image/png', $6, $7, $8, $9, case when $10 then now() - interval '5 days' end) returning id`,
        [order, buyer, context.project, path, randomBytes(32).toString("hex"), PNG.length, status, decided ? "Summa mos emas." : null, decided ? context.admin : null, decided],
      );
      own.push({ id: inserted.rows[0]!.id, path });
    }
    expect(await purgeReceipts({ url: api.url, key })).toEqual({ due: 0, deleted: 0, marked: 0, failed: 0, batches: 0 });

    // Anonimlashtirish — ishchi serverdagi yo'l: service_role bilan REST orqali.
    const anonymized = await fetch(`${api.url}/rest/v1/rpc/anonymize_profile`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_user_id: buyer }),
    });
    expect(anonymized.status).toBeLessThan(300);
    await anonymized.body?.cancel();
    const states = await database.query<{ id: string; status: string }>("select id, status from public.pj_card_receipts where id = any($1::uuid[])", [own.map((r) => r.id)]);
    expect(Object.fromEntries(states.rows.map((r) => [r.id, r.status]))).toEqual({ [own[0]!.id]: "rejected", [own[1]!.id]: "cancelled" });

    expect(await purgeReceipts({ url: api.url, key })).toEqual({ due: 2, deleted: 2, marked: 2, failed: 0, batches: 1 });
    for (const receipt of own) {
      expect(await exists(receipt.path)).toBe(false);
      expect((await row(receipt.id)).purged_at).not.toBeNull();
    }
    // Boshqa foydalanuvchining 10 kunlik cheki tegilmagan.
    expect(await exists(receipts.find((r) => !r.old)!.path)).toBe(true);
  });
});
