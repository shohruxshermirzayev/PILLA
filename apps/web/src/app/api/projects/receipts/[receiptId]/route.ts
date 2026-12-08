import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { NO_STORE } from "@/lib/observation/http";
import { RECEIPT_EXTENSION, type ReceiptMime } from "@/lib/payments/card-shared";
import { RECEIPT_BUCKET } from "@/lib/payments/card-server";
import { allowProjectsRequest, PROJECT_LIMITS } from "@/lib/projects/rate-limit";
import { isUuid } from "@/lib/projects/shared";
import { streamObject } from "@/lib/projects/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ receiptId: string }> };

/**
 * GET /api/projects/receipts/{id} — chek fayli (faqat to'lovlarni ko'radigan Admin, `payments.read`). Fayl Admin'ning
 * O'Z tokeni bilan o'qiladi: ruxsatni baza (`pj_card_receipt_file`) va Storage RLS beradi — boshqa foydalanuvchi
 * (chek egasi bo'lmasa) ko'ra olmaydi. Brauzer keshiga yozilmaydi; fayl nomi — xavfsiz umumiy nom.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  const { receiptId } = await params;
  if (!isUuid(receiptId)) return new Response(null, { status: 404, headers: NO_STORE });
  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub ? String(data.claims.sub) : null;
    if (!userId) return new Response(null, { status: 404, headers: NO_STORE });
    const allowed = await allowProjectsRequest(PROJECT_LIMITS.receiptReview, userId);
    if (!allowed.ok) return new Response(null, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });
    const { data: rows, error } = await session.rpc("pj_card_receipt_file", { p_receipt: receiptId });
    const row = (rows as { object_path: string; mime_type: ReceiptMime }[] | null)?.[0];
    if (error || !row) return new Response(null, { status: 404, headers: NO_STORE });
    const upstream = await streamObject(session, row.object_path, request.signal, RECEIPT_BUCKET);
    if (!upstream?.body) return new Response(null, { status: 404, headers: NO_STORE });
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": row.mime_type,
        ...(upstream.headers.get("content-length") ? { "Content-Length": upstream.headers.get("content-length")! } : {}),
        "Content-Disposition": `inline; filename="chek.${RECEIPT_EXTENSION[row.mime_type] ?? "bin"}"`,
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return new Response(null, { status: 503, headers: NO_STORE });
  }
}
