import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiVerdict, CardPaymentState, ReceiptFlag, ReceiptMime, ReceiptStatus } from "./card-shared";
import { isReceiptFlag } from "./card-shared";

/** Cheklar uchun yopiq bucket (supabase/migrations/20261213100000_card_payments.sql). */
export const RECEIPT_BUCKET = "payment-receipts";

type Loaded<T> = { ok: true; value: T } | { ok: false };

/** Bazadagi qulf: karta orqali to'lov yoqilganmi (server muhitidagi karta — alohida qulf). */
export async function cardPaymentsEnabled(session: SupabaseClient): Promise<boolean> {
  const { data, error } = await session.rpc("pj_card_payments_enabled");
  return !error && data === true;
}

/** Foydalanuvchining shu loyiha bo'yicha karta to'lovi holati (o'ziniki). */
export async function loadCardState(session: SupabaseClient, projectId: string): Promise<Loaded<CardPaymentState | null>> {
  const { data, error } = await session.rpc("pj_card_payment_state", { p_project: projectId });
  if (error) {
    console.error(`[pilla-web] payments.card_state: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  return { ok: true, value: (data as CardPaymentState | null) ?? null };
}

export const QUEUE_FILTERS = ["open", "approved", "rejected", "all"] as const;
export type QueueFilter = (typeof QUEUE_FILTERS)[number];
export const isQueueFilter = (value: unknown): value is QueueFilter => typeof value === "string" && (QUEUE_FILTERS as readonly string[]).includes(value);

export interface ReceiptRow {
  id: string;
  status: ReceiptStatus;
  createdAt: string;
  aiCheckedAt: string | null;
  userId: string;
  userName: string;
  username: string | null;
  projectId: string;
  projectTitle: string;
  orderId: string;
  orderStatus: string;
  expectedAmountUzs: number;
  aiVerdict: AiVerdict | null;
  aiAmountUzs: number | null;
  aiTxnId: string | null;
  aiPaidAt: string | null;
  aiSuccess: boolean | null;
  aiRecipientLast4: string | null;
  aiSummary: string | null;
  flags: ReceiptFlag[];
  mimeType: ReceiptMime;
  sizeBytes: number;
  reviewedAt: string | null;
  reviewerName: string | null;
  rejectReason: string | null;
  adminTxnId: string | null;
  purged: boolean;
}

function toRow(raw: Record<string, unknown>): ReceiptRow {
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  return {
    id: String(raw.id),
    status: raw.status as ReceiptStatus,
    createdAt: String(raw.created_at),
    aiCheckedAt: text(raw.ai_checked_at),
    userId: String(raw.user_id),
    userName: text(raw.user_name) ?? "",
    username: text(raw.username),
    projectId: String(raw.project_id),
    projectTitle: text(raw.project_title) ?? "",
    orderId: String(raw.order_id),
    orderStatus: String(raw.order_status),
    expectedAmountUzs: Number(raw.expected_amount_uzs),
    aiVerdict: (text(raw.ai_verdict) as AiVerdict | null) ?? null,
    aiAmountUzs: typeof raw.ai_amount_uzs === "number" ? raw.ai_amount_uzs : null,
    aiTxnId: text(raw.ai_txn_id),
    aiPaidAt: text(raw.ai_paid_at),
    aiSuccess: typeof raw.ai_success === "boolean" ? raw.ai_success : null,
    aiRecipientLast4: text(raw.ai_recipient_last4),
    aiSummary: text(raw.ai_summary),
    flags: Array.isArray(raw.flags) ? raw.flags.filter(isReceiptFlag) : [],
    mimeType: raw.mime_type as ReceiptMime,
    sizeBytes: Number(raw.size_bytes),
    reviewedAt: text(raw.reviewed_at),
    reviewerName: text(raw.reviewer_name),
    rejectReason: text(raw.reject_reason),
    adminTxnId: text(raw.admin_txn_id),
    purged: raw.purged === true,
  };
}

/** Admin navbati (`payments.read`; ruxsat bo'lmasa baza bo'sh ro'yxat qaytaradi). */
export async function loadReceiptQueue(session: SupabaseClient, filter: QueueFilter): Promise<Loaded<ReceiptRow[]>> {
  const { data, error } = await session.rpc("pj_card_receipts_admin", { p_status: filter === "all" ? null : filter, p_receipt: null });
  if (error) {
    console.error(`[pilla-web] payments.receipts: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toRow) };
}

export async function loadReceipt(session: SupabaseClient, receiptId: string): Promise<Loaded<ReceiptRow | null>> {
  const { data, error } = await session.rpc("pj_card_receipts_admin", { p_status: null, p_receipt: receiptId });
  if (error) {
    console.error(`[pilla-web] payments.receipt: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return { ok: true, value: rows[0] ? toRow(rows[0]) : null };
}
