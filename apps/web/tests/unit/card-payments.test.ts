import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseServerEnv } from "../../src/lib/env";
import { cardPaymentConfig } from "../../src/lib/payments/card";
import {
  cardStage,
  formatCardNumber,
  hasPersonalData,
  isReceiptFlag,
  luhnValid,
  RECEIPT_MAX_BYTES,
  receiptMimeFor,
  sanitizeAiResult,
} from "../../src/lib/payments/card-shared";
import { checkReceipt } from "../../src/lib/payments/receipt-ai";

/**
 * L-2 karta orqali to'lov (docs/payments/CARD-RECEIPT-PAYMENTS.md): karta ma'lumoti faqat server muhitida, chek turi va
 * o'lchami, foydalanuvchi holati, AI dastlabki tekshiruvi (faqat tavsiya). Barcha qiymatlar — sinov uchun soxta.
 */
const BASE = { SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_xxxxxxxxxxxxxxxxxxxx" };
const TEST_CARD = "4111111111111111";

describe("karta sozlamasi (server muhiti)", () => {
  it("Luhn tekshiruvi: sinov kartasi to'g'ri, bitta raqam xato — noto'g'ri", () => {
    expect(luhnValid(TEST_CARD)).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
    expect(luhnValid("41111111")).toBe(false);
  });

  it("muhit: karta, telefon va Telegram formati tekshiriladi; noto'g'risida server ishga tushmaydi", () => {
    const env = parseServerEnv({
      ...BASE,
      PAYMENT_CARD_NUMBER: "4111 1111 1111 1111",
      PAYMENT_CARD_HOLDER: "PILLA SINOV",
      PAYMENT_ADMIN_PHONE: "+998900000000",
      PAYMENT_ADMIN_TELEGRAM: "@pilla_test_admin",
    });
    expect(env.PAYMENT_CARD_NUMBER).toBe(TEST_CARD);
    expect(() => parseServerEnv({ ...BASE, PAYMENT_CARD_NUMBER: "4111111111111112" })).toThrow(/PAYMENT_CARD_NUMBER/);
    expect(() => parseServerEnv({ ...BASE, PAYMENT_CARD_NUMBER: "abcd" })).toThrow(/PAYMENT_CARD_NUMBER/);
    expect(() => parseServerEnv({ ...BASE, PAYMENT_ADMIN_PHONE: "90 000" })).toThrow(/PAYMENT_ADMIN_PHONE/);
    expect(() => parseServerEnv({ ...BASE, PAYMENT_ADMIN_TELEGRAM: "@a b" })).toThrow(/PAYMENT_ADMIN_TELEGRAM/);
    // Xato xabarida qiymat yo'q — faqat nom.
    try {
      parseServerEnv({ ...BASE, PAYMENT_CARD_NUMBER: "4111111111111112" });
    } catch (error) {
      expect(String(error)).not.toContain("4111111111111112");
    }
  });

  it("karta berilmasa to'lov o'chiq; berilsa ko'rinish, oxirgi 4 raqam va aloqa havolalari", () => {
    expect(cardPaymentConfig(parseServerEnv(BASE))).toBeNull();
    const config = cardPaymentConfig(
      parseServerEnv({ ...BASE, PAYMENT_CARD_NUMBER: TEST_CARD, PAYMENT_ADMIN_PHONE: "+998900000000", PAYMENT_ADMIN_TELEGRAM: "pilla_test_admin" }),
    );
    expect(config).toEqual({
      cardNumber: TEST_CARD,
      cardDisplay: "4111 1111 1111 1111",
      last4: "1111",
      holder: null,
      phone: "+998900000000",
      telegram: "@pilla_test_admin",
      telegramUrl: "https://t.me/pilla_test_admin",
    });
    expect(formatCardNumber("8600123412341234")).toBe("8600 1234 1234 1234");
  });
});

describe("chek fayli", () => {
  it("faqat JPG, PNG, PDF; tur kengaytma yoki brauzer turidan, 5 MB gacha", () => {
    expect(receiptMimeFor("chek.PNG", "")).toBe("image/png");
    expect(receiptMimeFor("chek.jpeg", "image/jpeg")).toBe("image/jpeg");
    expect(receiptMimeFor("chek.pdf", "application/pdf")).toBe("application/pdf");
    expect(receiptMimeFor("chek.gif", "image/gif")).toBeNull();
    expect(receiptMimeFor("chek.heic", "image/heic")).toBeNull();
    // Kengaytma va tur bir-biriga zid — rad.
    expect(receiptMimeFor("chek.pdf", "image/png")).toBeNull();
    expect(RECEIPT_MAX_BYTES).toBe(5 * 1024 * 1024);
  });
});

describe("foydalanuvchi holati", () => {
  const order = { order_id: "o", order_status: "pending", amount_uzs: 10000, created_at: "2026-12-08T09:00:00Z", attempts: 0, max_attempts: 5 };
  it("buyurtma va chek holatidan bosqich: Kutilmoqda → AI → Administrator → Tasdiqlandi / Rad etildi", () => {
    expect(cardStage(null)).toBe("none");
    expect(cardStage({ ...order, receipt: null })).toBe("pending");
    for (const status of ["ai_review", "admin_review", "approved", "rejected"] as const) {
      expect(cardStage({ ...order, receipt: { id: "r", status, submitted_at: "", reviewed_at: null, reject_reason: null } })).toBe(status);
    }
    expect(cardStage({ ...order, order_status: "paid", receipt: null })).toBe("approved");
  });
});

describe("AI dastlabki tekshiruvi (faqat tavsiya)", () => {
  const env = parseServerEnv({ ...BASE, AI_SERVICE_URL: "http://127.0.0.1:8000", AI_INTERNAL_SECRET: "sinov-ichki-sir-faqat-test-uchun-0123456789" });
  const input = {
    userId: "6f1c2a3e-1111-4222-8333-444455556666",
    bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]),
    mime: "image/png" as const,
    expectedAmount: 10000,
    cardLast4: "1111",
    orderCreatedAt: "2026-12-08T09:00:00Z",
  };

  it("imzolangan so'rov: faqat fayl, summa, karta oxirgi 4 raqami va buyurtma vaqti; to'liq karta yuborilmaydi", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetcher = vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init! });
      return Response.json({ verdict: "ok", amount_uzs: 10000, paid_at: "2026-12-08T09:12:00Z", txn_id: "7781234567", recipient_last4: "1111", success: true, flags: [], summary: "Summa: 10 000 so'm.", engine: "ocr-rules-v1", extra: "x" });
    });
    const result = await checkReceipt(input, { env, fetch: fetcher as unknown as typeof fetch });
    expect(result).toEqual({ verdict: "ok", amount_uzs: 10000, paid_at: "2026-12-08T09:12:00Z", txn_id: "7781234567", recipient_last4: "1111", success: true, flags: [], summary: "Summa: 10 000 so'm.", engine: "ocr-rules-v1" });
    const url = new URL(calls[0]!.url);
    expect(url.pathname).toBe("/ai/payments/receipt-check");
    expect(Object.fromEntries(url.searchParams)).toEqual({ mime: "image/png", expected_amount: "10000", card_last4: "1111", order_created_at: "2026-12-08T09:00:00Z" });
    expect(calls[0]!.url).not.toContain(TEST_CARD);
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["X-Pilla-Signature"]).toMatch(/^[0-9a-f]{64}$/);
    expect(headers["X-Pilla-User"]).toBe(input.userId);
  });

  it("AI sozlanmagan, ishlamadi yoki noto'g'ri javob berdi — «AI tekshira olmadi» (Administrator qo'lda tekshiradi)", async () => {
    const unavailable = { verdict: "unavailable", flags: ["ai_unavailable"] };
    expect(await checkReceipt(input, { env: parseServerEnv(BASE), fetch: vi.fn() as unknown as typeof fetch })).toMatchObject(unavailable);
    const failing = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(await checkReceipt(input, { env, fetch: failing as unknown as typeof fetch })).toMatchObject(unavailable);
    const bad = vi.fn(async () => new Response("nope", { status: 500 }));
    expect(await checkReceipt(input, { env, fetch: bad as unknown as typeof fetch })).toMatchObject(unavailable);
  });

  it("javob tozalanadi: noma'lum belgi, «approved» xulosa va xavfli tranzaksiya qabul qilinmaydi", () => {
    expect(sanitizeAiResult({ verdict: "approved" })).toBeNull();
    expect(sanitizeAiResult({ verdict: "ok", flags: ["approve_now"] })).toMatchObject({ flags: [] });
    expect(sanitizeAiResult({ verdict: "ok", txn_id: "x' or 1=1", flags: [] })).toMatchObject({ txn_id: null });
    expect(sanitizeAiResult({ verdict: "ok", summary: "a".repeat(900), flags: [] })!.summary).toHaveLength(500);
    expect(isReceiptFlag("duplicate_txn")).toBe(true);
    expect(isReceiptFlag("approve_now")).toBe(false);
  });
});

describe("rad etish sababida shaxsiy ma'lumot (bazadagi private.pj_text_has_personal_data bilan bir xil)", () => {
  it.each([
    "Pul 4111 1111 1111 1111 kartadan kelgan",
    "Pul 4111111111111111 kartadan kelgan",
    "Qo‘ng‘iroq qiling: +998 90 000 00 00",
    "Qo‘ng‘iroq qiling: 998900000000",
    "Qo‘ng‘iroq qiling: 90 000-00-00",
    "Yozing: sinov@pilla.test",
    "Telegram: @pilla_test_user",
  ])("rad etiladi: %s", (reason) => {
    expect(hasPersonalData(reason)).toBe(true);
  });

  it.each([
    "Summa 1 000 so‘m, buyurtma 10 000 so‘m. Tranzaksiya 123456789012 boshqa to‘lovga tegishli (2026-12-08).",
    "Chek o‘qilmaydi — aniqroq skrinshot yuboring.",
    "Kartaning oxirgi 4 raqami 1234 mos emas",
  ])("ruxsat: %s", (reason) => {
    expect(hasPersonalData(reason)).toBe(false);
  });
});
