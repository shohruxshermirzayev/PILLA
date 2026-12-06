import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { analyticsFormat, KpiTiles, MODULE_COLORS } from "@/components/analytics/analytics-view";
import { LineChart, StackedColumns } from "@/components/analytics/charts";
import { PresentControls } from "@/components/analytics/present-controls";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LogoMark } from "@/components/logo";
import { getPathname, Link } from "@/i18n/navigation";
import { describeFilters, loadAnalytics } from "@/lib/analytics/server";
import { MODULES, parseQuery, querySearch } from "@/lib/analytics/shared";
import { AdminUnavailable, requireAdmin } from "../../guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.analytics.present.title")} — ${t("Common.brand")}` };
}

/**
 * Himoya uchun taqdimot rejimi: ekranni to'liq egallaydi (sayt sarlavhasi va menyular yopiladi), lojuvard brend yuzasi,
 * katta raqamlar va ikki asosiy grafik. Pastda — tanlangan davr, filtrlar, ma'lumot manbasi va hosil qilingan vaqt.
 * Raqamlar markaz sahifasidagi bilan bir xil manbadan (`admin_analytics`).
 */
export default async function PresentPage({ params, searchParams }: PageProps<"/[locale]/admin/overview/present">) {
  const t = await getTranslations("Admin.analytics");
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 py-10"><FormSkeleton rows={4} label={t("present.title")} /></div>}>
      <Present params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Present({ params, searchParams }: { params: PageProps<"/[locale]/admin/overview/present">["params"]; searchParams: PageProps<"/[locale]/admin/overview/present">["searchParams"] }) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const locale = guard.locale;
  const query = parseQuery(await searchParams);
  const result = await loadAnalytics(guard.access.session, query);
  const t = await getTranslations("Admin.analytics");
  const exitHref = `/admin/overview?${querySearch(query)}`;
  if (!result.ok) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-10">
        <p role="alert" className="text-danger">{result.reason === "invalid" ? t("errors.invalid") : t("errors.failed")}</p>
        <Link href={exitHref} className="mt-4 inline-flex min-h-11 items-center underline">{t("present.exit")}</Link>
      </div>
    );
  }
  const a = result.value;
  const { n, labels, tips, period, generated } = await analyticsFormat(a);
  const filters = await describeFilters(a, query, locale);
  const modules = MODULES.map((key) => ({ key, label: t(`modules.${key}`), color: MODULE_COLORS[key], values: a.series.map((p) => p.modules[key]) }));
  const panel = "rounded-[var(--radius-panel)] border border-white/12 bg-white/[0.03] px-5 py-5";

  return (
    // Tashqi qatlam — ekranni to'liq yopadi (fixed); lojuvard yuza ichkarida, chunki `.girih-surface` o'zi `position: relative` beradi.
    <div role="dialog" aria-modal="true" aria-labelledby="present-title" className="present-scope fixed inset-0 z-50 overflow-y-auto">
      <div className="girih-surface min-h-full">
        <div className="relative mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-6 py-8 sm:px-10 lg:py-10">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <LogoMark className="h-9 w-9" />
              <div>
                <p className="font-serif text-xl font-medium tracking-wide">PILLA</p>
                <p className="text-sm on-girih-muted">{t("present.tagline")}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <PresentControls exitHref={getPathname({ href: exitHref, locale })} fullscreenLabel={t("present.fullscreen")} exitFullscreenLabel={t("present.exitFullscreen")} />
              <Link href={exitHref} className="inline-flex min-h-11 items-center rounded-full border border-white/25 px-4 text-[0.95rem] font-medium hover:border-white/50">
                {t("present.exit")}
              </Link>
            </div>
          </header>

          <h1 id="present-title" className="mt-10 font-serif text-[clamp(2rem,4.5vw,3.25rem)] leading-tight font-medium">
            {t("present.heading")}
          </h1>
          <p className="mt-2 text-lg on-girih-muted" data-testid="present-period">
            {t("periodLine", { period, bucket: t(`buckets.${a.period.bucket}`) })}
          </p>

          <div className="mt-8">
            <KpiTiles a={a} tone="hero" />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <section aria-labelledby="present-growth" className={panel}>
              <h2 id="present-growth" className="text-lg font-semibold">{t("charts.growth")}</h2>
              <div className="mt-3">
                <LineChart
                  title={t("charts.growth")}
                  desc={t("charts.growthIntro")}
                  labels={labels}
                  tips={tips}
                  series={[{ key: "total", label: t("series.total"), color: "var(--chart-3)", values: a.series.map((p) => p.total) }]}
                  format={n}
                  tableCaption={t("table")}
                />
              </div>
            </section>
            <section aria-labelledby="present-modules" className={panel}>
              <h2 id="present-modules" className="text-lg font-semibold">{t("charts.modules")}</h2>
              <div className="mt-3">
                <StackedColumns title={t("charts.modules")} desc={t("charts.modulesIntro")} labels={labels} tips={tips} series={modules} format={n} tableCaption={t("table")} totalLabel={t("series.allModules")} />
              </div>
            </section>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {MODULES.map((key) => (
              <div key={key} className="rounded-2xl border border-white/12 px-4 py-3">
                <dt className="flex items-center gap-2 text-sm on-girih-muted">
                  <span aria-hidden="true" className="inline-block size-3 rounded-[3px]" style={{ background: MODULE_COLORS[key] }} />
                  {t(`modules.${key}`)}
                </dt>
                <dd className="mt-1 text-3xl font-semibold">{n(a.modules[key].events)}</dd>
                <dd className="text-xs on-girih-muted">{t("present.students", { count: n(a.modules[key].students) })}</dd>
              </div>
            ))}
          </dl>

          <footer className="mt-auto pt-10 text-sm on-girih-muted" data-testid="present-source">
            <p>{t("sourceLine", { generated, excluded: a.excludedTestAccounts })}</p>
            {filters.length > 0 && <p className="mt-1">{filters.join(" · ")}</p>}
          </footer>
        </div>
      </div>
    </div>
  );
}
