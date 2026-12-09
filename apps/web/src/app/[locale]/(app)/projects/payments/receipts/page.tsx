import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { VerdictBadge } from "@/components/payments/receipt-badges";
import { Notice, pageClass, titleClass, Warning } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { isQueueFilter, loadReceiptQueue, QUEUE_FILTERS } from "@/lib/payments/card-server";
import { requireProjectsUser } from "@/lib/projects/server";
import { formatUzs } from "@/lib/projects/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Payments.admin.title")} — ${t("Common.brand")}` };
}

/**
 * Admin «To'lovlar»: karta o'tkazmasi cheklari navbati. Har bir chekda — foydalanuvchi, loyiha, kutilgan summa, AI
 * dastlabki xulosasi va tranzaksiya. Qaror — chek sahifasida, bankda mustaqil tekshirilgandan keyin.
 */
export default async function ReceiptsPage({ params, searchParams }: PageProps<"/[locale]/projects/payments/receipts">) {
  const t = await getTranslations("Payments.admin");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("title")} />}>
        <Receipts params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Receipts({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/projects/payments/receipts">["params"];
  searchParams: PageProps<"/[locale]/projects/payments/receipts">["searchParams"];
}) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested, "moderator");
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const search = await searchParams;
  const filter = isQueueFilter(search.status) ? search.status : "open";
  const loaded = await loadReceiptQueue(access.session, filter);
  if (!loaded.ok) return <ProjectsUnavailable />;
  const t = await getTranslations("Payments");
  const format = await getFormatter();
  const locale = access.locale;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <AdminNav current="payments" />
      <h1 className={titleClass}>{t("admin.title")}</h1>
      <p className="mt-3 max-w-3xl text-[1.05rem] leading-relaxed text-muted">{t("admin.intro")}</p>
      <div className="mt-6 grid gap-3">
        {search.decided === "approved" && <Notice>{t("admin.decidedApproved")}</Notice>}
        {search.decided === "rejected" && <Notice tone="info">{t("admin.decidedRejected")}</Notice>}
        <Warning>{t("admin.aiWarning")}</Warning>
      </div>

      <nav aria-label={t("admin.filtersLabel")} className="mt-6 flex flex-wrap gap-2">
        {QUEUE_FILTERS.map((item) => (
          <Link
            key={item}
            href={`/projects/payments/receipts?status=${item}`}
            aria-current={item === filter ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 ${item === filter ? "border-primary bg-primary text-primary-fg" : "border-line hover:border-muted/60"}`}
          >
            {t(`admin.filters.${item}`)}
          </Link>
        ))}
      </nav>

      {loaded.value.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("admin.empty")}</p>
      ) : (
        <ul className="mt-6 grid gap-3">
          {loaded.value.map((row) => (
            <li key={row.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold break-words">
                    {row.userName}
                    {row.username && <span className="font-normal text-muted"> · @{row.username}</span>}
                  </p>
                  <p className="text-sm break-words text-muted">{row.projectTitle}</p>
                </div>
                <span className="rounded-full border border-line px-3 py-1 text-sm">{t(`stages.${row.status}`)}</span>
              </div>
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">{t("admin.expected")}</dt>
                <dd>{t("admin.amount", { amount: formatUzs(row.expectedAmountUzs, locale) })}</dd>
                <dt className="text-muted">{t("admin.aiAmount")}</dt>
                <dd>{row.aiAmountUzs === null ? t("admin.notFound") : t("admin.amount", { amount: formatUzs(row.aiAmountUzs, locale) })}</dd>
                <dt className="text-muted">{t("admin.txn")}</dt>
                <dd className="break-all">{row.aiTxnId ?? t("admin.notFound")}</dd>
                <dt className="text-muted">{t("admin.submittedAt")}</dt>
                <dd>{date(row.createdAt)}</dd>
                <dt className="text-muted">{t("admin.aiVerdict")}</dt>
                <dd>
                  <VerdictBadge verdict={row.aiVerdict} flags={row.flags.length} />
                </dd>
              </dl>
              <p className="mt-3">
                <Link href={`/projects/payments/receipts/${row.id}`} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
                  {t("admin.openReceipt", { name: row.userName })}
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
