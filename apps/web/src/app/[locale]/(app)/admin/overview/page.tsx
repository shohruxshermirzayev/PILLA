import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { AnalyticsFilters } from "@/components/analytics/analytics-filters";
import { analyticsFormat, Distribution, GrowthCharts, KpiTiles, ModuleActivity, PortfolioBlock, TasksChart } from "@/components/analytics/analytics-view";
import { FormSkeleton } from "@/components/auth/auth-page";
import { getPathname, Link } from "@/i18n/navigation";
import { loadOverview, total } from "@/lib/admin-console";
import { aiHealth } from "@/lib/ai/mentor";
import { describeFilters, loadAnalytics } from "@/lib/analytics/server";
import { hasFilters, parseQuery, querySearch } from "@/lib/analytics/shared";
import { AdminUnavailable, requireAdmin } from "../guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.overview.title")} — ${t("Common.brand")}` };
}

/**
 * Admin statistika va analitika markazi (yagona bo'lim): davr, bo'lak va filtrlar bo'yicha foydalanuvchilar o'sishi,
 * faollik, modullar, topshiriq/testlar, taqsimot, portfolio va loyihalar; modullarning hozirgi holati va AI xizmati.
 * Taqdimot rejimi, chop etish hisoboti, CSV va Excel — xuddi shu tanlov bilan. Raqamlar faqat bazadan (`admin_analytics`).
 */
export default async function OverviewPage({ params, searchParams }: PageProps<"/[locale]/admin/overview">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="overview" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("overview.title")} /></div>}>
        <Center params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Center({ params, searchParams }: { params: PageProps<"/[locale]/admin/overview">["params"]; searchParams: PageProps<"/[locale]/admin/overview">["searchParams"] }) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const locale = guard.locale;
  const query = parseQuery(await searchParams);
  const [result, overview, ai] = await Promise.all([loadAnalytics(guard.access.session, query), loadOverview(guard.access.session, locale), aiHealth()]);
  const t = await getTranslations("Admin.analytics");
  const to = await getTranslations("Admin.overview");
  const action = getPathname({ href: "/admin/overview", locale });
  const search = querySearch(query);
  const outline = "inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[0.95rem] font-medium hover:border-muted/60";

  if (!result.ok) {
    return (
      <section aria-labelledby="overview-title" className="mt-8">
        <h1 id="overview-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
          {to("title")}
        </h1>
        <AnalyticsFilters a={null} query={query} locale={locale} action={action} resetHref="/admin/overview" />
        <p role="alert" className="mt-6 rounded-2xl border border-danger/40 px-5 py-4 text-danger">
          {result.reason === "invalid" ? t("errors.invalid") : t("errors.failed")}
        </p>
      </section>
    );
  }

  const a = result.value;
  const { period, generated } = await analyticsFormat(a);
  const filters = await describeFilters(a, query, locale);

  return (
    <section aria-labelledby="overview-title" className="mt-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="overview-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
            {to("title")}
          </h1>
          <p className="mt-2 text-[0.95rem]" data-testid="analytics-period">
            {t("periodLine", { period, bucket: t(`buckets.${a.period.bucket}`) })}
          </p>
          {hasFilters(query.filters) && <p className="mt-1 text-sm text-muted">{filters.join(" · ")}</p>}
        </div>
        <nav aria-label={t("actions.label")} className="flex flex-wrap gap-2">
          <Link href={`/admin/overview/present?${search}`} className="btn btn-primary text-[0.95rem]">
            {t("actions.present")}
          </Link>
          <Link href={`/admin/overview/report?${search}`} className={outline}>
            {t("actions.report")}
          </Link>
          <a href={`/api/admin/analytics/export?format=csv&locale=${locale}&${search}`} className={outline} download>
            {t("actions.csv")}
          </a>
          <a href={`/api/admin/analytics/export?format=xlsx&locale=${locale}&${search}`} className={outline} download>
            {t("actions.xlsx")}
          </a>
        </nav>
      </div>

      <AnalyticsFilters a={a} query={query} locale={locale} action={action} resetHref="/admin/overview" />

      {/* Manba va sinov ma'lumotlari: himoyada ko'rsatiladigan raqam qayerdan kelgani ochiq yoziladi. */}
      <p className="mt-4 text-sm text-muted" data-testid="analytics-source">
        {t("sourceLine", { generated, excluded: a.excludedTestAccounts })}
      </p>

      <div className="mt-6">
        <KpiTiles a={a} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <GrowthCharts a={a} />
        <TasksChart a={a} />
        <ModuleActivity a={a} />
        <Distribution a={a} locale={locale} />
        <PortfolioBlock a={a} />
        <section aria-labelledby="ai-title" className="card px-5 py-5">
          <h2 id="ai-title" className="text-lg font-semibold">
            {to("ai.title")}
          </h2>
          <p className="mt-3 font-medium">{to(`ai.states.${ai.state}`)}</p>
          {(ai.state === "ready" || ai.state === "not_ready") && (
            <ul className="mt-2 grid gap-1 text-[0.95rem] text-muted">
              <li>{to("ai.provider", { primary: ai.primary ?? "—", fallback: ai.fallback ?? "—" })}</li>
              <li>{ai.draftPrompts ? to("ai.draftOn") : to("ai.draftOff")}</li>
              {!ai.internalAuth && <li>{to("ai.authMissing")}</li>}
            </ul>
          )}
          <p className="mt-2 text-sm text-muted">{to("ai.note")}</p>
        </section>
      </div>

      {overview.ok && <ModuleStatus o={overview.value} />}
    </section>
  );
}

type OverviewValue = Extract<Awaited<ReturnType<typeof loadOverview>>, { ok: true }>["value"];

/** Modullarning hozirgi holati (davrdan qat'i nazar, holatlar bo'yicha) — chuqurroq ko'rish uchun modul sahifalariga havola. */
async function ModuleStatus({ o }: { o: OverviewValue }) {
  const t = await getTranslations("Admin.overview");
  const format = await getFormatter();
  const n = (value: number) => format.number(value);
  const m = o.modules;
  const correctShare = m.linguistics.attempts > 0 ? Math.round((m.linguistics.correct / m.linguistics.attempts) * 100) : null;
  const modules = [
    {
      key: "observation",
      href: "/observation",
      rows: [
        [t("rows.observationsSubmitted"), n((m.observation.observations.submitted ?? 0) + (m.observation.observations.graded ?? 0))],
        [t("rows.observationsInProgress"), n((m.observation.observations.in_progress ?? 0) + (m.observation.observations.returned ?? 0))],
        [t("rows.submissions"), n(m.observation.submissions)],
      ],
    },
    {
      key: "integration",
      href: "/integration",
      rows: [
        [t("rows.lessonsTotal"), n(total(m.integration.lessons))],
        [t("rows.lessonsSubmitted"), n(m.integration.lessons.submitted ?? 0)],
        [t("rows.lessonsApproved"), n(m.integration.lessons.approved ?? 0)],
      ],
    },
    {
      key: "linguistics",
      href: "/linguistics",
      rows: [
        [t("rows.learners"), n(m.linguistics.students)],
        [t("rows.attempts"), correctShare === null ? n(m.linguistics.attempts) : t("rows.attemptsCorrect", { count: n(m.linguistics.attempts), share: correctShare })],
        [t("rows.lectures"), n(m.linguistics.lecturesCompleted)],
        [t("rows.tests"), n(m.linguistics.tests.submitted ?? 0)],
      ],
    },
    {
      key: "projects",
      href: "/projects",
      rows: [
        [t("rows.projectsPublished"), n(m.projects.projects.approved ?? 0)],
        [t("rows.projectsReview"), n(m.projects.projects.submitted ?? 0)],
        [t("rows.ordersPaid"), n(m.projects.orders.paid ?? 0)],
        [t("rows.ordersTest"), n(m.projects.testOrders)],
        [t("rows.competition"), n(m.projects.competitionEntries)],
      ],
    },
    {
      key: "practice",
      href: "/practice/stats",
      rows: [
        [t("rows.enrollmentsActive"), n(m.practice.enrollments.active ?? 0)],
        [t("rows.enrollmentsCompleted"), n(m.practice.enrollments.completed ?? 0)],
        [t("rows.submissionsWaiting"), n(m.practice.submissions.submitted ?? 0)],
        [t("rows.submissionsAccepted"), n(m.practice.submissions.accepted ?? 0)],
      ],
    },
    {
      key: "chat",
      href: "/messages",
      rows: [
        [t("rows.threadsOpen"), n(o.chat.threads.open ?? 0)],
        [t("rows.threadsClosed"), n(o.chat.threads.closed ?? 0)],
        [t("rows.messages7d"), n(o.chat.messages7d)],
      ],
    },
  ] as const;
  return (
    <section aria-labelledby="modules-title" className="mt-10">
      <h2 id="modules-title" className="font-serif text-xl font-medium sm:text-2xl">
        {t("modulesTitle")}
      </h2>
      <p className="mt-1 text-sm text-muted">{t("modulesIntro")}</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((module) => (
          <article key={module.key} aria-labelledby={`module-${module.key}`} className="card px-5 py-4">
            <h3 id={`module-${module.key}`} className="font-semibold">
              {t(`modules.${module.key}`)}
            </h3>
            <dl className="mt-3 grid gap-1.5">
              {module.rows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 text-[0.95rem]">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <Link href={module.href} className="mt-3 inline-flex min-h-11 items-center text-[0.95rem] font-medium text-primary underline-offset-4 hover:underline">
              {t("openModule")}
            </Link>
          </article>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">{t("paymentsNote")}</p>
    </section>
  );
}
