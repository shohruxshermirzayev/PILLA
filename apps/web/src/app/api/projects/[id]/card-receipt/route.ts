import { createHash, randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { prepareUpload, readExactly } from "@/lib/files/image-metadata";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { cardPaymentConfig } from "@/lib/payments/card";
import { type CardPaymentState, RECEIPT_EXTENSION, RECEIPT_MAX_BYTES, RECEIPT_MIMES, type ReceiptError, type ReceiptMime } from "@/lib/payments/card-shared";
import { RECEIPT_BUCKET } from "@/lib/payments/card-server";
import { checkReceipt } from "@/lib/payments/receipt-ai";
import { allowProjectsRequest, PROJECT_LIMITS } from "@/lib/projects/rate-limit";
import { isUuid } from "@/lib/projects/shared";
import { removeUnattached, signatureMatches, uploadObject } from "@/lib/projects/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

const fail = (error: ReceiptError, status: number) => json({ error }, status);

/** Baza xatosi → foydalanuvchiga xabar kodi (`Payments.errors.<kod>`). */
function mapError(code: string | undefined, hint: string | null | undefined): { error: ReceiptError; status: number } {
  if (code === "PL001" || code === "42501") return { error: "notFound", status: 404 };
  if (code === "PL002") {
    if (hint === "provider") return { error: "provider", status: 409 };
    if (hint === "duplicate" || hint === "active" || hint === "attempts" || hint === "owned" || hint === "free" || hint === "pending") return { error: hint, status: 409 };
    if (hint === "status") return { error: "owned", status: 409 };
  }
  if (code === "22023") return { error: "type", status: 415 };
  return { error: "failed", status: 422 };
}

/**
 * POST /api/projects/{id}/card-receipt — karta orqali to'lov cheki (JPG, PNG yoki PDF, 5 MB gacha). Tana — faylning o'zi,
 * `x-idempotency-key` — to'lov oynasi ochilganda yaratilgan kalit (takroriy bosishda bitta buyurtma).
 *
 * Ishonch chegarasi server: (1) buyurtma foydalanuvchi nomidan ochiladi (`pj_card_order_open`: loyiha katalogda, to'lov
 * kerak, karta yoqilgan); (2) fayl o'qiladi, rasm metama'lumoti (GPS va h.k.) olib tashlanadi, imzo baytlari va SHA-256
 * serverda tekshiriladi; (3) fayl yopiq bucket'ga SERVER nomidan, xavfsiz nom bilan yoziladi (asl nom saqlanmaydi);
 * (4) `pj_card_receipt_register` (service_role) — takroriy fayl, faol chek, urinishlar; (5) AI Mentor dastlabki
 * tekshiruvi (lokal OCR) → `pj_card_receipt_ai_result` — chek Administrator navbatiga tushadi. To'lovni AI emas,
 * Administrator tasdiqlaydi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  if (!isUuid(id)) return fail("notFound", 404);

  const mime = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase() as ReceiptMime;
  if (!(RECEIPT_MIMES as readonly string[]).includes(mime)) return fail("type", 415);
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0) return fail("type", 411);
  if (length > RECEIPT_MAX_BYTES) return fail("tooLarge", 413);
  const idempotencyKey = request.headers.get("x-idempotency-key") ?? "";
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(idempotencyKey)) return fail("failed", 400);
  if (!request.body) return fail("type", 400);

  try {
    const config = cardPaymentConfig();
    if (!config) return fail("provider", 409);
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub ? String(data.claims.sub) : null;
    if (!userId) return fail("signedOut", 401);
    const allowed = await allowProjectsRequest(PROJECT_LIMITS.receipt, userId);
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    // Buyurtma (idempotent) — fayl qabul qilinishidan OLDIN: to'lov kerak emas bo'lsa tana o'qilmaydi.
    const opened = await session.rpc("pj_card_order_open", { p_project: id, p_idempotency_key: idempotencyKey });
    if (opened.error) {
      await request.body.cancel().catch(() => undefined);
      const mapped = mapError(opened.error.code, opened.error.hint);
      if (mapped.error === "failed") console.error(`[pilla-web] payments.card_order: ${opened.error.code}`);
      return fail(mapped.error, mapped.status);
    }
    const order = (opened.data as { id: string; status: string; amount_uzs: number }[] | null)?.[0];
    if (!order || order.status !== "pending") {
      await request.body.cancel().catch(() => undefined);
      return fail("owned", 409);
    }
    const state = (await session.rpc("pj_card_payment_state", { p_project: id })).data as CardPaymentState | null;

    const ext = RECEIPT_EXTENSION[mime];
    // Rasm: metama'lumot (GPS joylashuv, qurilma) olib tashlanadi; antivirus yoqilgan bo'lsa — tekshiriladi.
    const prepared = await prepareUpload(ext, request.body, length);
    if (prepared === "tooLarge") return fail("tooLarge", 413);
    if (prepared === "blocked") return fail("type", 415);
    if (prepared === "scanUnavailable") return fail("failed", 503);
    if (!prepared) return fail("type", 415);
    const bytes = await readExactly(prepared.body, prepared.size);
    if (!bytes || bytes.byteLength > RECEIPT_MAX_BYTES || !signatureMatches(ext, bytes.subarray(0, 8))) return fail("type", 415);
    const sha256 = createHash("sha256").update(bytes).digest("hex");

    const path = `${userId}/${order.id}/${randomUUID()}.${ext}`;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
    const uploaded = await uploadObject(path, body, mime, bytes.byteLength, request.signal, RECEIPT_BUCKET);
    if (uploaded === "aborted" || request.signal.aborted) {
      await removeUnattached([path], RECEIPT_BUCKET);
      return json({ error: "cancelled" }, 499);
    }
    if (uploaded === "tooLarge") return fail("tooLarge", 413);
    if (uploaded !== "ok") return fail("failed", 422);

    const admin = createSupabaseAdminClient();
    const registered = await admin.rpc("pj_card_receipt_register", {
      p_user: userId,
      p_order: order.id,
      p_path: path,
      p_sha256: sha256,
      p_mime: mime,
      p_size: bytes.byteLength,
    });
    if (registered.error || typeof registered.data !== "string") {
      await removeUnattached([path], RECEIPT_BUCKET);
      const mapped = mapError(registered.error?.code, registered.error?.hint);
      if (mapped.error === "failed") console.error(`[pilla-web] payments.receipt_register: ${registered.error?.code ?? "empty"}`);
      return fail(mapped.error, mapped.status);
    }
    const receiptId = registered.data;

    // AI Mentor dastlabki tekshiruvi. Xizmat ishlamasa ham chek Administrator navbatiga tushadi.
    const result = await checkReceipt({
      userId,
      bytes,
      mime,
      expectedAmount: order.amount_uzs,
      cardLast4: config.last4,
      orderCreatedAt: state?.created_at ?? new Date().toISOString(),
    });
    const recorded = await admin.rpc("pj_card_receipt_ai_result", { p_receipt: receiptId, p_result: result });
    if (recorded.error) console.error(`[pilla-web] payments.receipt_ai_result: ${recorded.error.code}`);
    return json({ ok: true, status: recorded.error ? "ai_review" : "admin_review" });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return fail("failed", 503);
  }
}
