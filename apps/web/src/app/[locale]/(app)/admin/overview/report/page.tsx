import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { analyticsFormat, Distribution, GrowthCharts, ModuleActivity, PortfolioBlock, TasksChart } from "@/components/analytics/analytics-view";
import { PrintButton } from "@/components/analytics/present-controls";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LogoMark } from "@/components/logo";
import { Link } from "@/i18n/navigation";
import { describeFilters, loadAnalytics } from "@/lib/analytics/server";
import { parseQuery, querySearch } from "@/lib/analytics/shared";
import { AdminUnavailable, requireAdmin } from "../../guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.analytics.report.title")} — ${t("Common.brand")}` };
}

/**
 * Chop etishga tayyor hisobot (brauzerning «Chop etish → PDF sifatida saqlash» orqali PDF): hosil qilingan sana, tanlangan
 * davr va filtrlar, ma'lumot manbasi, asosiy ko'rsatkichlar jadvali va grafiklar. Har doim yorug' (hujjat), A4.
 */
export default async function ReportPage({ params, searchParams }: PageProps<"/[locale]/admin/overview/report">) {
  const t = await getTranslations("Admin.analytics");
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8 print:max-w-none print:p-0">
      <Suspense fallback={<FormSkeleton rows={4} label={t("report.title")} />}>
        <Report params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Report({ params, searchParams }: { params: PageProps<"/[locale]/admin/overview/report">["params"]; searchParams: PageProps<"/[locale]/admin/overview/report">["searchParams"] }) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const locale = guard.locale;
  const query = parseQuery(await searchParams);
  const result = await loadAnalytics(guard.access.session, query);
  const t = await getTranslations("Admin.analytics");
  const back = `/admin/overview?${querySearch(query)}`;
  if (!result.ok) {
    return <p role="alert" className="text-danger">{result.reason === "invalid" ? t("errors.invalid") : t("errors.failed")}</p>;
  }
  const a = result.value;
  const { n, period, generated } = await analyticsFormat(a);
  const filters = await describeFilters(a, query, locale);
  const rows: [string, string][] = [
    [t("kpi.total"), n(a.kpis.total)],
    [t("kpi.newInPeriod"), n(a.kpis.newInPeriod)],
    [t("kpi.activeInPeriod"), n(a.kpis.activeInPeriod)],
    [t("kpi.inactiveInPeriod"), n(a.kpis.inactiveInPeriod)],
    [t("kpi.newToday"), n(a.kpis.newToday)],
    [t("kpi.new7d"), n(a.kpis.new7d)],
    [t("kpi.new30d"), n(a.kpis.new30d)],
    [t("tasks.exercises"), n(a.tasks.exercises)],
    [t("tasks.tests"), n(a.tasks.tests)],
    [t("tasks.assignments"), n(a.tasks.assignments)],
    [t("portfolio.projectsNew"), n(a.portfolio.projectsNew)],
    [t("portfolio.itemsNew"), n(a.portfolio.portfolioNew)],
  ];

  return (
    <article data-print-root className="light-scope rounded-[var(--radius-card)] border border-line px-6 py-8 sm:px-10 print:rounded-none print:border-0 print:px-0 print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={back} className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
          {t("report.back")}
        </Link>
        <PrintButton label={t("report.print")} />
      </div>

      <header className="mt-6 flex items-start justify-between gap-6 border-b border-line pb-5 print:mt-0">
        <div>
          <h1 className="font-serif text-[clamp(1.6rem,3.5vw,2.1rem)] leading-tight font-medium">{t("report.heading")}</h1>
          <dl className="mt-3 grid gap-1 text-[0.95rem]">
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">{t("export.meta.generated")}:</dt>
              <dd data-testid="report-generated">{generated}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">{t("export.meta.period")}:</dt>
              <dd data-testid="report-period">{period}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">{t("export.meta.bucket")}:</dt>
              <dd>{t(`buckets.${a.period.bucket}`)}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">{t("export.meta.filters")}:</dt>
              <dd>{filters.length ? filters.join("; ") : t("export.meta.noFilters")}</dd>
            </div>
          </dl>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <LogoMark className="h-8 w-8" />
          <span className="font-serif text-lg font-medium">PILLA</span>
        </div>
      </header>

      <p className="mt-4 text-sm text-muted" data-testid="report-source">
        {t("sourceLine", { generated, excluded: a.excludedTestAccounts })}
      </p>

      <section aria-labelledby="report-kpis" className="mt-6 break-inside-avoid">
        <h2 id="report-kpis" className="text-lg font-semibold">{t("report.kpis")}</h2>
        <table className="mt-3 w-full max-w-xl text-left text-[0.95rem]">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-b border-line/70">
                <th scope="row" className="py-1.5 pr-4 font-normal">{label}</th>
                <td className="py-1.5 text-right font-semibold tabular-nums">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-2 print:block print:[&>*]:mb-4">
        <GrowthCharts a={a} />
        <TasksChart a={a} />
        <ModuleActivity a={a} links={false} />
        <Distribution a={a} locale={locale} />
        <PortfolioBlock a={a} />
      </div>

      <p className="mt-8 border-t border-line pt-3 text-xs text-muted">{t("report.footer")}</p>
    </article>
  );
}
