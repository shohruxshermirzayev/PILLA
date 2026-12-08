/**
 * Karta orqali to'lov (L-2, docs/payments/CARD-RECEIPT-PAYMENTS.md): mijoz va server uchun umumiy qiymatlar.
 * Bazadagi cheklovlar bilan bir xil (supabase/migrations/20261213100000_card_payments.sql).
 * Bu faylda karta raqami YO'Q — u faqat server muhitida (`lib/payments/card.ts`).
 */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_MIMES = ["image/jpeg", "image/png", "application/pdf"] as const;
export type ReceiptMime = (typeof RECEIPT_MIMES)[number];
export const RECEIPT_EXTENSION: Record<ReceiptMime, "jpg" | "png" | "pdf"> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
export const RECEIPT_ACCEPT = ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf";

/** `cancelled` — hisob anonimlashtirilganda tekshiruvdagi chek bekor qilinadi (20261215100000_card_receipt_privacy.sql). */
export const RECEIPT_STATUSES = ["ai_review", "admin_review", "approved", "rejected", "cancelled"] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];
/** Foydalanuvchiga ko'rinadigan bosqich: `pending` — buyurtma ochiq, chek hali yuborilmagan («Kutilmoqda»). */
export type CardStage = "none" | "pending" | ReceiptStatus;

/**
 * Rad etish sababida shaxsiy ma'lumot: karta (13–19 raqam), telefon (+998/998 yoki «90 123 45 67»), email, @foydalanuvchi.
 * Tranzaksiya raqami (9–12 raqam) va summa ruxsat. Bazadagi `private.pj_text_has_personal_data` bilan bir xil.
 */
const PERSONAL_DATA = [
  /[0-9](?:[ -]?[0-9]){12,18}/,
  /\+?998[ -]?\(?[0-9]{2}\)?[ -]?[0-9]{3}[ -]?[0-9]{2}[ -]?[0-9]{2}/,
  /\(?[0-9]{2}\)?[ -][0-9]{3}[ -][0-9]{2}[ -][0-9]{2}/,
  /[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z]{2,}/i,
  /(?:^|[^A-Za-z0-9_])@[A-Za-z0-9_]{4,}/,
];
export const hasPersonalData = (text: string) => PERSONAL_DATA.some((pattern) => pattern.test(text));

/** Shubhali belgilar (AI va baza). Matn: `Payments.flags.<belgi>`. */
export const RECEIPT_FLAGS = [
  "amount_mismatch",
  "amount_missing",
  "unreadable",
  "no_success_status",
  "txn_missing",
  "date_before_order",
  "date_missing",
  "date_in_future",
  "recipient_mismatch",
  "recipient_unverified",
  "ai_unavailable",
  "duplicate_txn",
] as const;
export type ReceiptFlag = (typeof RECEIPT_FLAGS)[number];
export const isReceiptFlag = (value: unknown): value is ReceiptFlag => typeof value === "string" && (RECEIPT_FLAGS as readonly string[]).includes(value);

export const AI_VERDICTS = ["ok", "suspicious", "unreadable", "unavailable"] as const;
export type AiVerdict = (typeof AI_VERDICTS)[number];
const isVerdict = (value: unknown): value is AiVerdict => typeof value === "string" && (AI_VERDICTS as readonly string[]).includes(value);

/** Chekni yuborishdagi xatolar (`Payments.errors.<kod>`). */
export const RECEIPT_ERRORS = [
  "type",
  "tooLarge",
  "duplicate",
  "active",
  "attempts",
  "provider",
  "owned",
  "free",
  "pending",
  "rateLimited",
  "signedOut",
  "notFound",
  "failed",
] as const;
export type ReceiptError = (typeof RECEIPT_ERRORS)[number];
export const isReceiptError = (value: unknown): value is ReceiptError => typeof value === "string" && (RECEIPT_ERRORS as readonly string[]).includes(value);

/** Luhn nazorat raqami (karta raqami xato yozilmaganini tekshirish). */
export function luhnValid(digits: string): boolean {
  if (!/^\d{16}$/.test(digits)) return false;
  let sum = 0;
  for (let index = 0; index < digits.length; index++) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

export const formatCardNumber = (digits: string) => digits.replace(/(\d{4})(?=\d)/g, "$1 ");

const EXTENSION_MIME: Record<string, ReceiptMime> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", pdf: "application/pdf" };

/** Fayl turi kengaytmadan; brauzer bergan tur ham bo'lsa, ikkalasi mos bo'lishi shart. Ruxsat etilmagan — null. */
export function receiptMimeFor(name: string, browserType: string): ReceiptMime | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const mime = EXTENSION_MIME[ext];
  if (!mime) return null;
  if (browserType && browserType !== mime) return null;
  return mime;
}

export interface CardReceiptState {
  id: string;
  status: ReceiptStatus;
  submitted_at: string;
  reviewed_at: string | null;
  reject_reason: string | null;
}
/** `pj_card_payment_state` javobi (fayl yo'li va AI xulosasi foydalanuvchiga qaytarilmaydi). */
export interface CardPaymentState {
  order_id: string;
  order_status: string;
  amount_uzs: number;
  created_at: string;
  attempts: number;
  max_attempts: number;
  receipt: CardReceiptState | null;
}

export function cardStage(state: CardPaymentState | null): CardStage {
  if (!state) return "none";
  if (state.order_status === "paid") return "approved";
  return state.receipt?.status ?? "pending";
}

/** AI xizmati javobi (faqat shu maydonlar bazaga yoziladi). */
export interface AiReceiptResult {
  verdict: AiVerdict;
  amount_uzs: number | null;
  paid_at: string | null;
  txn_id: string | null;
  recipient_last4: string | null;
  success: boolean | null;
  flags: ReceiptFlag[];
  summary: string;
  engine: string;
}

const TXN = /^[A-Za-z0-9_.:-]{3,100}$/;

/** AI javobini qat'iy tozalash: noma'lum maydon, belgi va xavfli qiymat tashlab yuboriladi. Xulosa noto'g'ri — null. */
export function sanitizeAiResult(value: unknown): AiReceiptResult | null {
  if (value === null || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (!isVerdict(raw.verdict)) return null;
  const amount = typeof raw.amount_uzs === "number" && Number.isInteger(raw.amount_uzs) && raw.amount_uzs >= 0 && raw.amount_uzs <= 1_000_000_000 ? raw.amount_uzs : null;
  const paidAt = typeof raw.paid_at === "string" && !Number.isNaN(Date.parse(raw.paid_at)) ? raw.paid_at : null;
  return {
    verdict: raw.verdict,
    amount_uzs: amount,
    paid_at: paidAt,
    txn_id: typeof raw.txn_id === "string" && TXN.test(raw.txn_id) ? raw.txn_id : null,
    recipient_last4: typeof raw.recipient_last4 === "string" && /^\d{4}$/.test(raw.recipient_last4) ? raw.recipient_last4 : null,
    success: typeof raw.success === "boolean" ? raw.success : null,
    flags: Array.isArray(raw.flags) ? [...new Set(raw.flags.filter(isReceiptFlag))].filter((flag) => flag !== "duplicate_txn") : [],
    summary: typeof raw.summary === "string" ? raw.summary.trim().slice(0, 500) : "",
    engine: typeof raw.engine === "string" ? raw.engine.slice(0, 40) : "",
  };
}

/** AI ishlamadi: chek baribir Administrator navbatiga tushadi. */
export const AI_UNAVAILABLE: AiReceiptResult = {
  verdict: "unavailable",
  amount_uzs: null,
  paid_at: null,
  txn_id: null,
  recipient_last4: null,
  success: null,
  flags: ["ai_unavailable"],
  summary: "",
  engine: "none",
};
