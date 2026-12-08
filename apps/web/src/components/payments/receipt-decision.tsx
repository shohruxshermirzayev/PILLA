"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef } from "react";
import { approveReceiptAction, type DecisionState, rejectReceiptAction } from "@/app/[locale]/(app)/projects/payments/receipts/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";

const initial: DecisionState = { attempt: 0 };
const primary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75";
const danger = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium text-danger transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";

/**
 * Administrator qarori: tasdiqlash (tranzaksiya raqami + «bankda mustaqil tekshirdim») yoki sabab bilan rad etish.
 * AI xulosasi faqat yordam: tasdiqlash tugmasi belgisiz ishlamaydi, baza ham `p_bank_verified` siz rad etadi.
 */
export function ReceiptDecision({ receiptId, locale, suggestedTxn, amountText }: { receiptId: string; locale: string; suggestedTxn: string | null; amountText: string }) {
  const t = useTranslations("Payments.admin");
  const id = useId();
  const [approveState, approve, approving] = useActionState(approveReceiptAction, initial);
  const [rejectState, reject, rejecting] = useActionState(rejectReceiptAction, initial);
  const approveMessage = useRef<HTMLDivElement>(null);
  const rejectMessage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (approveState.error) approveMessage.current?.focus();
  }, [approveState]);
  useEffect(() => {
    if (rejectState.error) rejectMessage.current?.focus();
  }, [rejectState]);

  const run = (action: (data: FormData) => void, confirmText?: string) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (confirmText && !window.confirm(confirmText)) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form noValidate onSubmit={run(approve, t("approveConfirm"))} className="grid content-start gap-3 rounded-2xl border border-line p-5">
        <h3 className="font-serif text-lg font-medium">{t("approveTitle")}</h3>
        <input type="hidden" name="receiptId" value={receiptId} />
        <input type="hidden" name="locale" value={locale} />
        {approveState.error && (
          <FormMessage tone="error" focusRef={approveMessage}>
            {t(`errors.${approveState.error}`)}
          </FormMessage>
        )}
        <label htmlFor={`${id}-txn`} className="font-medium">
          {t("txnLabel")}
        </label>
        <p id={`${id}-txn-hint`} className="text-sm text-muted">
          {t("txnHint")}
        </p>
        <input
          id={`${id}-txn`}
          name="txn"
          defaultValue={suggestedTxn ?? ""}
          required
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${id}-txn-hint`}
          aria-invalid={approveState.error === "txn" || approveState.error === "reused" ? true : undefined}
          className={inputClass}
        />
        <label className="flex items-start gap-3 text-[0.95rem]">
          <input type="checkbox" name="bankVerified" required className="mt-1 h-5 w-5 shrink-0" aria-invalid={approveState.error === "bankVerified" ? true : undefined} />
          <span>{t("bankVerified", { amount: amountText })}</span>
        </label>
        <div>
          <button type="submit" className={primary} disabled={approving}>
            {approving ? t("approving") : t("approve")}
          </button>
        </div>
      </form>

      <form noValidate onSubmit={run(reject)} className="grid content-start gap-3 rounded-2xl border border-line p-5">
        <h3 className="font-serif text-lg font-medium">{t("rejectTitle")}</h3>
        <input type="hidden" name="receiptId" value={receiptId} />
        <input type="hidden" name="locale" value={locale} />
        {rejectState.error && (
          <FormMessage tone="error" focusRef={rejectMessage}>
            {t(`errors.${rejectState.error}`)}
          </FormMessage>
        )}
        <label htmlFor={`${id}-reason`} className="font-medium">
          {t("reasonLabel")}
        </label>
        <p id={`${id}-reason-hint`} className="text-sm text-muted">
          {t("reasonHint")}
        </p>
        <textarea
          id={`${id}-reason`}
          name="reason"
          required
          minLength={3}
          maxLength={500}
          rows={4}
          aria-describedby={`${id}-reason-hint`}
          aria-invalid={rejectState.error === "reason" ? true : undefined}
          className="block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink hover:border-muted/60 aria-[invalid=true]:border-danger"
        />
        <div>
          <button type="submit" className={danger} disabled={rejecting}>
            {rejecting ? t("rejecting") : t("reject")}
          </button>
        </div>
      </form>
    </div>
  );
}
