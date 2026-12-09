import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { VerdictBadge } from "@/components/payments/receipt-badges";
import { ReceiptDecision } from "@/components/payments/receipt-decision";
import { pageClass, Panel, titleClass, Warning } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { loadReceipt } from "@/lib/payments/card-server";
import { requireProjectsUser } from "@/lib/projects/server";
import { formatBytes, formatUzs, isUuid, PLACEHOLDER_ID } from "@/lib/projects/shared";

export function generateStaticParams() {
  return [{ receiptId: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Payments.admin.detailTitle")} — ${t("Common.brand")}` };
}

/**
 * Bitta chek: fayl, AI dastlabki xulosasi (faqat yordam — xato bo'lishi mumkin) va Administrator qarori.
 * Tasdiqlash yuklab olish huquqini ochadi; rad etish sababini foydalanuvchi ko'radi va qayta yuboradi.
 */
export default async function ReceiptPage({ params }: PageProps<"/[locale]/projects/payments/receipts/[receiptId]">) {
  const t = await getTranslations("Payments.admin");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("detailTitle")} />}>
        <Receipt params={params} />
      </Suspense>
    </div>
  );
}

async function Receipt({ params }: { params: PageProps<"/[locale]/projects/payments/receipts/[receiptId]">["params"] }) {
  const { locale: requested, receiptId } = await params;
  if (!isUuid(receiptId)) notFound();
  const access = await requireProjectsUser(requested, "moderator");
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const loaded = await loadReceipt(access.session, receiptId);
  if (!loaded.ok) return <ProjectsUnavailable />;
  const row = loaded.value;
  if (!row) notFound();
  const t = await getTranslations("Payments");
  const format = await getFormatter();
  const locale = access.locale;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const amount = (value: number) => t("admin.amount", { amount: formatUzs(value, locale) });
  const open = row.status === "ai_review" || row.status === "admin_review";
  const fileUrl = `/api/projects/receipts/${row.id}`;

  return (
    <>
      <AdminNav current="payments" />
      <Link href="/projects/payments/receipts" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {t("admin.back")}
      </Link>
      <header className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className={titleClass}>{t("admin.detailTitle")}</h1>
        <span className="rounded-full border border-line px-3 py-1 text-sm">{t(`stages.${row.status}`)}</span>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <Panel id="pay-receipt-file" title={t("admin.receiptFile")}>
          {row.purged ? (
            <p className="text-muted">{t("admin.purged")}</p>
          ) : row.mimeType === "application/pdf" ? (
            <div className="grid gap-3">
              <p>{t("admin.pdfNote", { size: formatBytes(row.sizeBytes, locale) })}</p>
              <p>
                <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
                  {t("admin.openFile")}
                </a>
              </p>
            </div>
          ) : (
            <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element -- yopiq fayl, server orqali */}
              <img src={fileUrl} alt={t("admin.receiptAlt", { name: row.userName })} className="mx-auto max-h-[70vh] w-auto rounded-xl border border-line bg-white object-contain" />
            </a>
          )}
        </Panel>

        <div className="grid content-start gap-6">
          <Panel id="pay-receipt-order" title={t("admin.orderTitle")}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[0.95rem]">
              <dt className="text-muted">{t("admin.user")}</dt>
              <dd className="break-words">
                {row.userName}
                {row.username && <span className="text-muted"> · @{row.username}</span>}
              </dd>
              <dt className="text-muted">{t("admin.project")}</dt>
              <dd className="break-words">
                <Link href={`/projects/catalog/${row.projectId}`} className="underline-offset-4 hover:underline">
                  {row.projectTitle}
                </Link>
              </dd>
              <dt className="text-muted">{t("admin.expected")}</dt>
              <dd className="font-semibold">{amount(row.expectedAmountUzs)}</dd>
              <dt className="text-muted">{t("admin.submittedAt")}</dt>
              <dd>{date(row.createdAt)}</dd>
              <dt className="text-muted">{t("admin.orderStatus")}</dt>
              <dd>{t(`admin.orderStatuses.${row.orderStatus === "paid" ? "paid" : row.orderStatus === "pending" ? "pending" : "other"}`)}</dd>
            </dl>
          </Panel>

          <Panel id="pay-receipt-ai" title={t("admin.aiTitle")} tone={row.aiVerdict === "ok" ? undefined : "warning"}>
            <div className="grid gap-3">
              <Warning>{t("admin.aiWarning")}</Warning>
              <VerdictBadge verdict={row.aiVerdict} flags={row.flags.length} />
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[0.95rem]">
                <dt className="text-muted">{t("admin.aiAmount")}</dt>
                <dd className={row.aiAmountUzs !== null && row.aiAmountUzs !== row.expectedAmountUzs ? "font-semibold text-danger" : ""}>
                  {row.aiAmountUzs === null ? t("admin.notFound") : amount(row.aiAmountUzs)}
                </dd>
                <dt className="text-muted">{t("admin.txn")}</dt>
                <dd className="break-all">{row.aiTxnId ?? t("admin.notFound")}</dd>
                <dt className="text-muted">{t("admin.paidAt")}</dt>
                <dd>{row.aiPaidAt ? date(row.aiPaidAt) : t("admin.notFound")}</dd>
                <dt className="text-muted">{t("admin.recipient")}</dt>
                <dd>{row.aiRecipientLast4 ? `•••• ${row.aiRecipientLast4}` : t("admin.notFound")}</dd>
                <dt className="text-muted">{t("admin.success")}</dt>
                <dd>{row.aiSuccess === null ? t("admin.notFound") : row.aiSuccess ? t("admin.yes") : t("admin.no")}</dd>
              </dl>
              {row.flags.length > 0 && (
                <div>
                  <p className="font-medium">{t("admin.flagsTitle")}</p>
                  <ul className="mt-1 grid list-disc gap-1 pl-5 text-[0.95rem]">
                    {row.flags.map((flag) => (
                      <li key={flag}>{t(`flags.${flag}`)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {row.aiSummary && <p className="text-sm break-words text-muted">{row.aiSummary}</p>}
            </div>
          </Panel>
        </div>
      </div>

      <div className="mt-8">
        {open ? (
          <Panel id="pay-receipt-decision" title={t("admin.decisionTitle")}>
            <div className="grid gap-4">
              <p className="text-[0.95rem]">{t("admin.decisionHint")}</p>
              <ReceiptDecision receiptId={row.id} locale={locale} suggestedTxn={row.aiTxnId} amountText={amount(row.expectedAmountUzs)} />
            </div>
          </Panel>
        ) : (
          <Panel id="pay-receipt-decided" title={t("admin.decidedTitle")}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-[0.95rem]">
              <dt className="text-muted">{t("admin.decision")}</dt>
              <dd>{t(`stages.${row.status}`)}</dd>
              {row.reviewerName && (
                <>
                  <dt className="text-muted">{t("admin.reviewer")}</dt>
                  <dd>{row.reviewerName}</dd>
                </>
              )}
              {row.reviewedAt && (
                <>
                  <dt className="text-muted">{t("admin.reviewedAt")}</dt>
                  <dd>{date(row.reviewedAt)}</dd>
                </>
              )}
              {row.adminTxnId && (
                <>
                  <dt className="text-muted">{t("admin.txn")}</dt>
                  <dd className="break-all">{row.adminTxnId}</dd>
                </>
              )}
              {row.rejectReason && (
                <>
                  <dt className="text-muted">{t("admin.reasonLabel")}</dt>
                  <dd className="break-words">{row.rejectReason}</dd>
                </>
              )}
            </dl>
          </Panel>
        )}
      </div>
    </>
  );
}
