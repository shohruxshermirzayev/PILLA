import "server-only";
import { serverEnv } from "@/lib/env";

/**
 * To'lov provayderlari (docs/PAYMENT_ARCHITECTURE.md). Har bir provayder bir xil shartnomani bajaradi: hisob-faktura
 * ochish, provayder javobini (webhook) tekshirish, holatni so'rash, pulni qaytarish. Natija bazaga faqat server orqali
 * yoziladi: `pj_payment_confirm` / `pj_test_payment_complete` / `pj_payment_refund` (service_role).
 *
 * Holat (2026-12-05): Click va Payme kalitlari yo'q (B-09) — ular `configured: false`, hech qanday amal bajarilmaydi
 * va baza ham ular uchun buyurtma ochmaydi (BR-26: soxta muvaffaqiyatli to'lov yo'q). Sinov provayderi pul yechmaydi
 * va faqat lokal muhitda ishlaydi.
 */
export type ProviderId = "test" | "click" | "payme";

export interface PaymentProvider {
  id: ProviderId;
  /** Provayder sozlanganmi (kalitlar bor va tekshirilgan). */
  configured: boolean;
  /** Pul yechmaydigan sinov provayderimi. */
  test: boolean;
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/**
 * Sinov to'lovi ruxsat etilganmi (server tomonidagi qulf): muhitda `PAYMENTS_TEST_MODE=on` va Supabase lokal manzilda.
 * Bazadagi `payments_test_mode` alohida qulf — u ham yoqilmagan bo'lsa baza buyurtma ochmaydi.
 */
export function testPaymentsAllowed(): boolean {
  const env = serverEnv();
  if (env.PAYMENTS_TEST_MODE !== "on") return false;
  try {
    return LOOPBACK.has(new URL(env.SUPABASE_URL).hostname);
  } catch {
    return false;
  }
}

export function paymentProviders(): PaymentProvider[] {
  return [
    { id: "test", configured: testPaymentsAllowed(), test: true },
    // Kalitlar va shartnoma yo'q: ulanmagan. Ulanganda bu yerda adapter (hisob-faktura, imzo tekshiruvi) qo'shiladi.
    { id: "click", configured: false, test: false },
    { id: "payme", configured: false, test: false },
  ];
}

/** Hozir buyurtma ochish mumkin bo'lgan provayder (yo'q bo'lsa — null: yuklab olish to'lovi hali ishlamaydi). */
export function activeProvider(): PaymentProvider | null {
  return paymentProviders().find((provider) => provider.configured) ?? null;
}
