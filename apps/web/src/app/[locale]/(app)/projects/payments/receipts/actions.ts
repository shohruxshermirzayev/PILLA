"use server";

import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { EnvironmentError } from "@/lib/env";
import { allowProjectsRequest, PROJECT_LIMITS, sessionSubject } from "@/lib/projects/rate-limit";
import { hasPersonalData } from "@/lib/payments/card-shared";
import { isUuid } from "@/lib/projects/shared";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Administrator qarori (karta to'lovi cheki). Ruxsat (`payments.manage`), holat, o'z to'lovi, tranzaksiya qayta
 * ishlatilmagani va summa — bazada tekshiriladi (`pj_card_receipt_approve` / `pj_card_receipt_reject`); ikkalasi audit
 * jurnaliga yoziladi va foydalanuvchiga bildirishnoma boradi. Tasdiqlash faqat «bankda mustaqil tekshirdim» belgisi bilan.
 */
export type DecisionError = "txn" | "bankVerified" | "reason" | "reasonPersonal" | "status" | "reused" | "own" | "notFound" | "rateLimited" | "signedOut" | "failed";
export interface DecisionState {
  attempt: number;
  error?: DecisionError;
}

const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};
const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.normalize("NFC").trim() : "";
};
const next = (previous: DecisionState, error?: DecisionError): DecisionState => ({ attempt: previous.attempt + 1, ...(error ? { error } : {}) });

function mapError(code: string | undefined, hint: string | null | undefined): DecisionError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL003") return "own";
  if (code === "PL002") return hint === "reused" ? "reused" : "status";
  if (code === "22023") return hint === "txn" || hint === "bankVerified" || hint === "reason" || hint === "reasonPersonal" ? hint : "failed";
  return "failed";
}

async function decide(name: "pj_card_receipt_approve" | "pj_card_receipt_reject", args: Record<string, unknown>): Promise<DecisionError | null> {
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    if (!claims?.claims?.sub) return "signedOut";
    if (!(await allowProjectsRequest(PROJECT_LIMITS.receiptReview, await sessionSubject(session))).ok) return "rateLimited";
    const { error } = await session.rpc(name, args);
    if (!error) return null;
    const mapped = mapError(error.code, error.hint);
    if (mapped === "failed") console.error(`[pilla-web] payments.${name}: ${error.code}`);
    return mapped;
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return "failed";
  }
}

export async function approveReceiptAction(previous: DecisionState, formData: FormData): Promise<DecisionState> {
  const receiptId = formData.get("receiptId");
  if (!isUuid(receiptId)) return next(previous, "notFound");
  const txn = text(formData, "txn");
  if (!/^[A-Za-z0-9_.:-]{3,100}$/.test(txn)) return next(previous, "txn");
  if (formData.get("bankVerified") !== "on") return next(previous, "bankVerified");
  const error = await decide("pj_card_receipt_approve", { p_receipt: receiptId, p_txn_id: txn, p_bank_verified: true });
  if (error) return next(previous, error);
  redirect(getPathname({ href: `/projects/payments/receipts?decided=approved`, locale: localeOf(formData) }));
}

export async function rejectReceiptAction(previous: DecisionState, formData: FormData): Promise<DecisionState> {
  const receiptId = formData.get("receiptId");
  if (!isUuid(receiptId)) return next(previous, "notFound");
  const reason = text(formData, "reason");
  if (reason.length < 3 || reason.length > 500) return next(previous, "reason");
  if (hasPersonalData(reason)) return next(previous, "reasonPersonal");
  const error = await decide("pj_card_receipt_reject", { p_receipt: receiptId, p_reason: reason });
  if (error) return next(previous, error);
  redirect(getPathname({ href: `/projects/payments/receipts?decided=rejected`, locale: localeOf(formData) }));
}
