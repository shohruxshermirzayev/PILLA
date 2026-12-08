import "server-only";
import { aiRequestHeaders } from "@/lib/ai/signing";
import { type ServerEnv, serverEnv } from "@/lib/env";
import { AI_UNAVAILABLE, type AiReceiptResult, type ReceiptMime, sanitizeAiResult } from "./card-shared";

/**
 * AI Mentor: chekning dastlabki tekshiruvi (`apps/ai` → `POST /ai/payments/receipt-check`, ichki HMAC imzo).
 * AI xizmati chekni LOKAL OCR bilan o'qiydi (tashqi model yo'q). Yuboriladi: fayl baytlari, kutilgan summa, karta oxirgi
 * 4 raqami, buyurtma vaqti — to'liq karta raqami, ism va boshqa shaxsiy ma'lumot yo'q.
 * Natija faqat tavsiya: to'lovni Administrator tasdiqlaydi. Xizmat ishlamasa — `unavailable` (chek baribir navbatga).
 */
const PATH = "/ai/payments/receipt-check";
const TIMEOUT_MS = 45_000;

export interface ReceiptCheckInput {
  userId: string;
  bytes: Uint8Array;
  mime: ReceiptMime;
  expectedAmount: number;
  cardLast4: string | null;
  orderCreatedAt: string;
}

export async function checkReceipt(
  input: ReceiptCheckInput,
  deps: { env?: ServerEnv; fetch?: typeof fetch } = {},
): Promise<AiReceiptResult> {
  const env = deps.env ?? serverEnv();
  const fetcher = deps.fetch ?? fetch;
  if (!env.AI_SERVICE_URL || !env.AI_INTERNAL_SECRET) return AI_UNAVAILABLE;
  const params = new URLSearchParams({ mime: input.mime, expected_amount: String(input.expectedAmount) });
  if (input.cardLast4) params.set("card_last4", input.cardLast4);
  params.set("order_created_at", new Date(input.orderCreatedAt).toISOString().replace(".000Z", "Z"));
  const query = params.toString();
  const headers = aiRequestHeaders({ secret: env.AI_INTERNAL_SECRET, method: "POST", path: PATH, query, userId: input.userId, body: input.bytes });
  try {
    const response = await fetcher(`${new URL(PATH, env.AI_SERVICE_URL).toString()}?${query}`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/octet-stream" },
      body: input.bytes as BodyInit,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      console.error(`[pilla-web] payments.receipt_ai: status=${response.status}`);
      return AI_UNAVAILABLE;
    }
    return sanitizeAiResult(await response.json()) ?? AI_UNAVAILABLE;
  } catch (error) {
    console.error(`[pilla-web] payments.receipt_ai: ${error instanceof Error ? error.name : "fetch"}`);
    return AI_UNAVAILABLE;
  }
}
