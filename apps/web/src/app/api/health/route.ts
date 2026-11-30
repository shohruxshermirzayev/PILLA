import { connection } from "next/server";
import { buildHealthReport, checkDatabase, type CheckState } from "@/lib/health";
import { createSupabaseAnonClient } from "@/lib/supabase/server";

/**
 * Salomatlik tekshiruvi (eski `GET /api/v1/health` ning o'rni; docs/M5_REPORT.md).
 *
 * Hammasi joyida bo'lsa 200, baza javob bermasa 503 qaytaradi; kuzatuv tizimi va konteyner shu kodga
 * qaraydi. Javobda xato sababi bo'lmaydi.
 */
export async function GET(): Promise<Response> {
  // Har bir so'rovda qaytadan tekshiriladi: javob yig'ish paytida tayyorlab qo'yilmaydi.
  await connection();

  let database: CheckState = "down";
  try {
    database = await checkDatabase(createSupabaseAnonClient());
  } catch {
    // Muhit noto'g'ri sozlangan bo'lsa ham javob shakli o'zgarmaydi; sabab tashqariga chiqmaydi.
  }

  const report = buildHealthReport(database);
  return Response.json(report, {
    status: report.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
