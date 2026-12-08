"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { FormMessage } from "@/components/forms/fields";
import { useRouter } from "@/i18n/navigation";
import {
  type CardPaymentState,
  cardStage,
  isReceiptError,
  RECEIPT_ACCEPT,
  RECEIPT_MAX_BYTES,
  type ReceiptError,
  receiptMimeFor,
} from "@/lib/payments/card-shared";

const primary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75";
const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";

export interface CardDetails {
  display: string;
  digits: string;
  holder: string | null;
  phone: string | null;
  telegram: string | null;
  telegramUrl: string | null;
}

const STAGES = ["pending", "ai_review", "admin_review", "approved"] as const;

/**
 * Karta orqali to'lov oynasi (L-2 katalog sahifasi): summa, Administrator kartasi (nusxa olish), qisqa yo'riqnoma, chek
 * yuklash va to'lov holati. Karta raqami faqat shu oynada (server sahifasi uni faqat to'lov kerak bo'lganda beradi).
 * Chek yuborilgach AI Mentor dastlabki tekshiradi, yakuniy qarorni Administrator chiqaradi.
 */
export function CardPayment({
  projectId,
  amountText,
  card,
  state,
  idempotencyKey,
}: {
  projectId: string;
  amountText: string;
  card: CardDetails;
  state: CardPaymentState | null;
  idempotencyKey: string;
}) {
  const t = useTranslations("Payments");
  const router = useRouter();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const [error, setError] = useState<ReceiptError | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const stage = cardStage(state);
  const attemptsLeft = state ? Math.max(state.max_attempts - state.attempts, 0) : 5;
  const canSubmit = (stage === "none" || stage === "pending" || stage === "rejected") && attemptsLeft > 0;
  const inProgress = stage === "ai_review" || stage === "admin_review";

  useEffect(() => {
    if (error) message.current?.focus();
  }, [error]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(card.digits);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSent(false);
    const file = fileInput.current?.files?.[0];
    if (!file) return setError("type");
    const mime = receiptMimeFor(file.name, file.type);
    if (!mime || file.size <= 0) return setError("type");
    if (file.size > RECEIPT_MAX_BYTES) return setError("tooLarge");
    setBusy(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/card-receipt`, {
        method: "POST",
        headers: { "Content-Type": mime, "x-idempotency-key": idempotencyKey },
        body: file,
      });
      if (response.ok) {
        setSent(true);
        if (fileInput.current) fileInput.current.value = "";
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as { error?: unknown };
      setError(isReceiptError(body.error) ? body.error : "failed");
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  const statusLine = stage === "none" ? null : t(`stages.${stage}`);

  return (
    <div className="grid gap-3">
      {statusLine && (
        <p className="text-[0.95rem]">
          {t("card.statusTitle")}: <span className="font-medium">{statusLine}</span>
        </p>
      )}
      <div>
        <button
          ref={opener}
          type="button"
          className={primary}
          aria-haspopup="dialog"
          onClick={() => {
            setCopied(null);
            dialog.current?.showModal();
          }}
        >
          {inProgress || stage === "rejected" ? t("card.openStatus") : t("card.open", { amount: amountText })}
        </button>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto max-h-[92dvh] w-[min(36rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-bg p-0 text-ink backdrop:bg-black/60"
        onClose={() => opener.current?.focus()}
      >
        <div className="grid gap-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={`${id}-title`} className="font-serif text-xl font-medium sm:text-2xl">
              {t("card.title")}
            </h2>
            <button type="button" className={quiet} onClick={() => dialog.current?.close()}>
              {t("card.close")}
            </button>
          </div>

          <dl className="grid gap-4">
            <div>
              <dt className="text-sm text-muted">{t("card.amountLabel")}</dt>
              <dd className="font-serif text-3xl font-medium">{amountText}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">{t("card.cardLabel")}</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-3">
                <span className="font-mono text-xl tracking-wider" translate="no">
                  {card.display}
                </span>
                <button type="button" className={quiet} onClick={copy}>
                  {t("card.copy")}
                </button>
              </dd>
              {card.holder && <dd className="mt-1 text-sm">{t("card.holder", { name: card.holder })}</dd>}
              <dd aria-live="polite" className="mt-1 text-sm">
                {copied === "done" ? t("card.copied") : copied === "failed" ? t("card.copyFailed") : ""}
              </dd>
            </div>
          </dl>

          <section aria-labelledby={`${id}-steps`} className="grid gap-2">
            <h3 id={`${id}-steps`} className="font-medium">
              {t("card.stepsTitle")}
            </h3>
            <ol className="grid list-decimal gap-1 pl-5 text-[0.95rem] leading-snug">
              <li>{t("card.step1", { amount: amountText })}</li>
              <li>{t("card.step2")}</li>
              <li>{t("card.step3")}</li>
            </ol>
          </section>

          {state && stage !== "none" && (
            <section aria-labelledby={`${id}-status`} className="grid gap-3 rounded-xl border border-line p-4">
              <h3 id={`${id}-status`} className="font-medium">
                {t("card.statusTitle")}
              </h3>
              <ol className="grid gap-1 text-[0.95rem]">
                {(stage === "rejected" ? (["pending", "ai_review", "admin_review", "rejected"] as const) : STAGES).map((item) => {
                  const current = item === stage;
                  return (
                    <li key={item} aria-current={current ? "step" : undefined} className={`flex items-center gap-2 ${current ? "font-semibold" : "text-muted"}`}>
                      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${current ? (item === "rejected" ? "bg-danger" : item === "approved" ? "bg-success" : "bg-thread") : "bg-line"}`} />
                      {t(`stages.${item}`)}
                    </li>
                  );
                })}
              </ol>
              <p className="text-sm">{t(`stageHints.${stage}`)}</p>
              {stage === "rejected" && state.receipt?.reject_reason && (
                <div role="note" className="rounded-xl border-2 border-[color-mix(in_srgb,var(--danger)_55%,transparent)] px-4 py-3">
                  <p className="font-medium">{t("card.rejectedTitle")}</p>
                  <p className="mt-1 break-words">{t("card.rejectedReason", { reason: state.receipt.reject_reason })}</p>
                </div>
              )}
            </section>
          )}

          {sent && <FormMessage tone="success">{t("card.submitted")}</FormMessage>}
          {error && (
            <FormMessage tone="error" focusRef={message}>
              {t(`errors.${error}`)}
            </FormMessage>
          )}

          {canSubmit ? (
            <form noValidate onSubmit={submit} className="grid gap-3">
              <label htmlFor={`${id}-file`} className="font-medium">
                {t("card.fileLabel")}
              </label>
              <p id={`${id}-hint`} className="text-sm text-muted">
                {t("card.fileHint")}
              </p>
              <input
                ref={fileInput}
                id={`${id}-file`}
                name="receipt"
                type="file"
                accept={RECEIPT_ACCEPT}
                required
                aria-describedby={`${id}-hint`}
                className="block w-full rounded-[10px] border border-line bg-surface px-3 py-2 text-base file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-4 file:py-2 file:text-ink"
              />
              {state && state.attempts > 0 && <p className="text-sm">{t("card.attemptsLeft", { count: attemptsLeft })}</p>}
              <p className="text-sm text-muted">{t("card.aiNote")}</p>
              <div>
                <button type="submit" className={primary} disabled={busy}>
                  {busy ? t("card.submitting") : stage === "rejected" ? t("card.resubmit") : t("card.submit")}
                </button>
              </div>
            </form>
          ) : (
            !inProgress && stage !== "approved" && <p className="text-[0.95rem]">{t("card.noAttempts")}</p>
          )}

          {(card.phone || card.telegram) && (
            <section aria-labelledby={`${id}-contact`} className="grid gap-1 text-[0.95rem]">
              <h3 id={`${id}-contact`} className="font-medium">
                {t("card.contactTitle")}
              </h3>
              {card.phone && (
                <p>
                  {t("card.phoneLabel")}:{" "}
                  <a href={`tel:${card.phone}`} className="text-primary underline-offset-4 hover:underline">
                    {card.phone}
                  </a>
                </p>
              )}
              {card.telegram && card.telegramUrl && (
                <p>
                  {t("card.telegramLabel")}:{" "}
                  <a href={card.telegramUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-4 hover:underline">
                    {card.telegram}
                  </a>
                </p>
              )}
            </section>
          )}
        </div>
      </dialog>
    </div>
  );
}
