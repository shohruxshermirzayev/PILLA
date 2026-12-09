// To'lov cheklari fayllarini muddati o'tgach Storage'dan o'chirish (docs/payments/CARD-RECEIPT-PAYMENTS.md §6).
//
//   SUPABASE_URL=http://gateway:8000 SUPABASE_SECRET_KEY=<service_role kaliti> node scripts/purge-receipts.mts
//
// Ishchi serverda har kuni `pilla-receipts-purge.timer` (infra/production) compose'dagi `receipts-purge` xizmatini
// ishga tushiradi. Tashqi bog'liqlik yo'q (faqat Node 24 `fetch`).
//
// Tartib (har 100 ta chek uchun):
//   1. `pj_card_receipts_purge_due` — muddati yetgan (qarordan 180 kun o'tgan) tasdiqlangan yoki rad etilgan cheklar;
//   2. Storage API: `DELETE /storage/v1/object/payment-receipts` — fayllar o'chiriladi;
//   3. `pj_card_receipts_purge_mark` — `purged_at` FAQAT fayl Storage'da yo'q bo'lsa qo'yiladi;
//   4. qolganlari `pj_card_receipts_purge_failed` bilan xato kodi bilan qayd etiladi va keyingi kuni yana urinadi.
// Navbat `id` kursori bilan o'qiladi: o'chmagan cheklar katta navbatni to'sib qo'ymaydi. Bir necha marta yoki parallel
// ishga tushirish xavfsiz: o'chirilgan fayl qayta o'chirilmaydi, belgi faqat fayl yo'qligi tekshirilib qo'yiladi.
//
// Jurnal: bitta JSON qator — faqat sonlar va xato kodi. Fayl yo'li, foydalanuvchi, karta, kalit yozilmaydi.
// Chiqish kodi: 0 — hammasi o'chirildi; 1 — ayrim fayllar o'chmadi yoki xizmat ishlamadi; 2 — sozlama yo'q.

import { fileURLToPath } from "node:url";

export const RECEIPT_BUCKET = "payment-receipts";
export const PURGE_BATCH = 100;

export interface PurgeConfig {
  url: string;
  key: string;
  fetch?: typeof fetch;
  batchSize?: number;
  maxBatches?: number;
}

export interface PurgeTotals {
  due: number;
  deleted: number;
  marked: number;
  failed: number;
  batches: number;
}

/** Xizmat xatosi: faqat kod (javob matni va manzil jurnalga tushmaydi). */
export class PurgeError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

interface DueRow {
  id: string;
  object_path: string;
}

function headers(key: string): Record<string, string> {
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
}

async function rpc<T>(config: Required<Pick<PurgeConfig, "url" | "key" | "fetch">>, name: string, args: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await config.fetch(`${config.url}/rest/v1/rpc/${name}`, { method: "POST", headers: headers(config.key), body: JSON.stringify(args) });
  } catch {
    throw new PurgeError("rpc_unreachable");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new PurgeError(`rpc_http_${response.status}`);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new PurgeError("rpc_invalid_response");
  }
}

/** Storage API orqali o'chirish. Natija: o'chirilganlar soni yoki xato kodi (keyingi kuni qayta urinish uchun). */
async function removeFiles(config: Required<Pick<PurgeConfig, "url" | "key" | "fetch">>, paths: string[]): Promise<{ deleted: number } | { error: string }> {
  let response: Response;
  try {
    response = await config.fetch(`${config.url}/storage/v1/object/${RECEIPT_BUCKET}`, {
      method: "DELETE",
      headers: headers(config.key),
      body: JSON.stringify({ prefixes: paths }),
    });
  } catch {
    return { error: "storage_unreachable" };
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return { error: `storage_http_${response.status}` };
  }
  const body = (await response.json().catch(() => null)) as unknown;
  return { deleted: Array.isArray(body) ? body.length : 0 };
}

export async function purgeReceipts(input: PurgeConfig): Promise<PurgeTotals> {
  const config = { url: input.url.replace(/\/+$/, ""), key: input.key, fetch: input.fetch ?? globalThis.fetch };
  const batchSize = input.batchSize ?? PURGE_BATCH;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > PURGE_BATCH) throw new PurgeError("invalid_batch");
  const maxBatches = input.maxBatches ?? 10_000;
  const totals: PurgeTotals = { due: 0, deleted: 0, marked: 0, failed: 0, batches: 0 };
  let after: string | null = null;

  while (totals.batches < maxBatches) {
    const rows: DueRow[] = await rpc<DueRow[]>(config, "pj_card_receipts_purge_due", { p_after: after, p_limit: batchSize });
    if (!Array.isArray(rows)) throw new PurgeError("rpc_invalid_response");
    if (rows.length === 0) break;
    totals.batches += 1;
    totals.due += rows.length;
    after = rows[rows.length - 1]!.id;
    const ids = rows.map((row) => row.id);

    const removed = await removeFiles(config, rows.map((row) => row.object_path));
    if ("deleted" in removed) totals.deleted += removed.deleted;

    // Belgi har doim so'raladi: Storage xato qaytarsa ham fayllarning bir qismi o'chgan bo'lishi mumkin — baza faqat
    // fayli haqiqatan yo'q cheklarni belgilaydi.
    const marked = await rpc<{ id: string }[]>(config, "pj_card_receipts_purge_mark", { p_ids: ids });
    if (!Array.isArray(marked)) throw new PurgeError("rpc_invalid_response");
    totals.marked += marked.length;
    const done = new Set(marked.map((row) => row.id));
    const left = ids.filter((id) => !done.has(id));
    if (left.length > 0) {
      const code = "error" in removed ? removed.error : "still_present";
      totals.failed += await rpc<number>(config, "pj_card_receipts_purge_failed", { p_ids: left, p_error: code });
    }
    if (rows.length < batchSize) break;
  }
  return totals;
}

/** CLI: muhitdan sozlama, bitta JSON jurnal qatori, chiqish kodi. */
export async function main(env: Record<string, string | undefined> = process.env, deps: { fetch?: typeof fetch; log?: (line: string) => void } = {}): Promise<number> {
  const log = deps.log ?? ((line: string) => console.log(line));
  const url = env.SUPABASE_URL ?? "";
  const key = env.SUPABASE_SECRET_KEY || env.SERVICE_ROLE_KEY || "";
  const write = (level: "info" | "error", fields: Record<string, unknown>) =>
    log(JSON.stringify({ ts: new Date().toISOString(), level, event: "receipts.purge", ...fields }));
  if (!/^https?:\/\/[^\s/]+/.test(url) || key.length < 20) {
    write("error", { error: "config_missing" });
    return 2;
  }
  try {
    const totals = await purgeReceipts({ url, key, fetch: deps.fetch });
    write(totals.failed > 0 ? "error" : "info", { ...totals });
    return totals.failed > 0 ? 1 : 0;
  } catch (error) {
    write("error", { error: error instanceof PurgeError ? error.code : "unexpected" });
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await main();
}
