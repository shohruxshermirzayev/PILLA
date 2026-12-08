import type { Locale } from "next-intl";
import type { ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { BarList, ColumnChart, LineChart, StackedColumns } from "@/components/analytics/charts";
import { type Analytics, type Bucket, MODULES, type ModuleKey, topShares } from "@/lib/analytics/shared";
import { Link } from "@/i18n/navigation";
import { localizedName } from "@/lib/institutions";

/**
 * Analitika bloklari — markaz sahifasi, taqdimot rejimi va chop etish hisoboti bir xil raqam va grafiklarni ko'rsatadi.
 * Hamma qiymat `Analytics` dan (bazadan); bu yerda faqat formatlanadi.
 */

export const MODULE_COLORS: Record<ModuleKey, string> = {
  observation: "var(--chart-1)",
  integration: "var(--chart-2)",
  linguistics: "var(--chart-3)",
  projects: "var(--chart-4)",
  practice: "var(--chart-5)",
};

type Tone = "default" | "hero";

export async function analyticsFormat(a: Analytics) {
  const format = await getFormatter();
  const n = (value: number) => format.number(value);
  const date = (day: string, style: Bucket | "full") => {
    const d = new Date(`${day}T00:00:00Z`);
    if (style === "year") return format.dateTime(d, { year: "numeric", timeZone: "UTC" });
    if (style === "month") return format.dateTime(d, { month: "short", year: "numeric", timeZone: "UTC" });
    if (style === "full") return format.dateTime(d, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    return format.dateTime(d, { day: "numeric", month: "short", timeZone: "UTC" });
  };
  const bucket = a.period.bucket;
  const labels = a.series.map((p) => date(p.start, bucket));
  const tips = a.series.map((p) => (bucket === "day" ? date(p.start, "full") : `${date(p.start < a.period.from ? a.period.from : p.start, "full")} — ${date(p.end, "full")}`));
  const period = `${date(a.period.from, "full")} — ${date(a.period.to, "full")}`;
  const generated = format.dateTime(new Date(a.generatedAt), { dateStyle: "medium", timeStyle: "short" });
  return { n, labels, tips, period, generated };
}

export async function KpiTiles({ a, tone = "default" }: { a: Analytics; tone?: Tone }) {
  const t = await getTranslations("Admin.analytics");
  const { n } = await analyticsFormat(a);
  const tiles: [string, number, string?][] = [
    [t("kpi.newInPeriod"), a.kpis.newInPeriod],
    [t("kpi.activeInPeriod"), a.kpis.activeInPeriod, t("kpi.activeHint")],
    [t("kpi.inactiveInPeriod"), a.kpis.inactiveInPeriod, t("kpi.inactiveHint")],
    [t("kpi.newToday"), a.kpis.newToday],
    [t("kpi.new7d"), a.kpis.new7d],
    [t("kpi.new30d"), a.kpis.new30d],
  ];
  const hero = tone === "hero";
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className={hero ? "rounded-[var(--radius-panel)] px-6 py-6" : "card px-6 py-5"} data-testid="kpi-total">
        <p className={hero ? "text-lg on-girih-muted" : "text-[0.95rem] text-muted"}>{t("kpi.total")}</p>
        <p className={`mt-1 font-semibold leading-none ${hero ? "text-[clamp(3.5rem,9vw,6.5rem)]" : "text-[clamp(3rem,7vw,4.5rem)]"}`}>{n(a.kpis.total)}</p>
        <p className={`mt-3 text-sm ${hero ? "on-girih-muted" : "text-muted"}`}>{t("kpi.totalHint", { active: n(a.kpis.activeAccounts) })}</p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className={hero ? "rounded-2xl border border-white/15 px-4 py-3" : "card px-4 py-3"}>
            <dt className={`text-[0.95rem] ${hero ? "on-girih-muted" : "text-muted"}`}>{label}</dt>
            <dd className={`mt-1 font-semibold leading-tight ${hero ? "text-4xl" : "text-3xl"}`}>{n(value)}</dd>
            {hint && <dd className={`mt-1 text-xs ${hero ? "on-girih-muted" : "text-muted"}`}>{hint}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

function Card({ id, title, intro, children, className = "" }: { id: string; title: string; intro?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={`card min-w-0 px-5 py-5 break-inside-avoid ${className}`}>
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {intro && <p className="mt-1 text-sm text-muted">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export async function GrowthCharts({ a }: { a: Analytics }) {
  const t = await getTranslations("Admin.analytics");
  const { n, labels, tips } = await analyticsFormat(a);
  const bucketName = t(`buckets.${a.period.bucket}`);
  return (
    <>
      <Card id="chart-registrations" title={t("charts.registrations")} intro={t("charts.registrationsIntro", { bucket: bucketName })}>
        <ColumnChart
          title={t("charts.registrations")}
          desc={t("charts.registrationsIntro", { bucket: bucketName })}
          labels={labels}
          tips={tips}
          values={a.series.map((p) => p.new)}
          color="var(--chart-1)"
          format={n}
          tableCaption={t("table")}
          valueLabel={t("series.new")}
        />
      </Card>
      <Card id="chart-growth" title={t("charts.growth")} intro={t("charts.growthIntro")}>
        <LineChart
          title={t("charts.growth")}
          desc={t("charts.growthIntro")}
          labels={labels}
          tips={tips}
          series={[{ key: "total", label: t("series.total"), color: "var(--chart-1)", values: a.series.map((p) => p.total) }]}
          format={n}
          tableCaption={t("table")}
        />
      </Card>
      <Card id="chart-active" title={t("charts.active")} intro={t("charts.activeIntro", { bucket: bucketName })}>
        <LineChart
          title={t("charts.active")}
          desc={t("charts.activeIntro", { bucket: bucketName })}
          labels={labels}
          tips={tips}
          series={[{ key: "active", label: t("series.active"), color: "var(--chart-3)", values: a.series.map((p) => p.active) }]}
          format={n}
          tableCaption={t("table")}
        />
      </Card>
    </>
  );
}

export async function ModuleActivity({ a, links = true }: { a: Analytics; links?: boolean }) {
  const t = await getTranslations("Admin.analytics");
  const { n, labels, tips } = await analyticsFormat(a);
  const series = MODULES.map((key) => ({ key, label: t(`modules.${key}`), color: MODULE_COLORS[key], values: a.series.map((p) => p.modules[key]) }));
  const hrefs: Record<ModuleKey, string> = { observation: "/observation", integration: "/integration", linguistics: "/linguistics/manage/progress", projects: "/projects", practice: "/practice/stats" };
  return (
    <Card id="chart-modules" title={t("charts.modules")} intro={t("charts.modulesIntro")} className="lg:col-span-2">
      {/* Keng kartada grafik va jadval yonma-yon: grafik boshqa kartalardagi bilan bir o'lchamda qoladi. */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start [&>*]:min-w-0">
        <StackedColumns
          title={t("charts.modules")}
          desc={t("charts.modulesIntro")}
          labels={labels}
          tips={tips}
          series={series}
          format={n}
          tableCaption={t("table")}
          totalLabel={t("series.allModules")}
        />
        {/* Tor ekranda jadval o'z maydonida gorizontal aylanadi (sahifa emas); maydon klaviatura bilan ham ochiladi. */}
        <div className="overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-primary" tabIndex={0} role="region" aria-label={`${t("charts.modules")}: ${t("export.sheets.modules")}`}>
          <table className="w-full text-left text-sm sm:text-[0.95rem]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-2 font-medium">{t("export.columns.module")}</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">{t("export.columns.events")}</th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">{t("export.columns.students")}</th>
              </tr>
            </thead>
            <tbody>
              {MODULES.map((key) => (
                <tr key={key} className="border-b border-line/60">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    <span className="flex items-start gap-2">
                      <span aria-hidden="true" className="mt-1 inline-block size-3 shrink-0 rounded-[3px]" style={{ background: MODULE_COLORS[key] }} />
                      {links ? (
                        <Link href={hrefs[key]} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                          {t(`modules.${key}`)}
                        </Link>
                      ) : (
                        t(`modules.${key}`)
                      )}
                    </span>
                  </th>
                  <td className="py-2 pl-3 text-right align-top tabular-nums">{n(a.modules[key].events)}</td>
                  <td className="py-2 pl-3 text-right align-top tabular-nums">{n(a.modules[key].students)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}

export async function TasksChart({ a }: { a: Analytics }) {
  const t = await getTranslations("Admin.analytics");
  const { n, labels, tips } = await analyticsFormat(a);
  const share = a.tasks.exercises > 0 ? Math.round((a.tasks.exercisesCorrect / a.tasks.exercises) * 100) : null;
  return (
    <Card id="chart-tasks" title={t("charts.tasks")} intro={t("charts.tasksIntro")}>
      <LineChart
        title={t("charts.tasks")}
        desc={t("charts.tasksIntro")}
        labels={labels}
        tips={tips}
        series={[
          { key: "exercises", label: t("tasks.exercises"), color: "var(--chart-3)", values: a.series.map((p) => p.tasks.exercises) },
          { key: "tests", label: t("tasks.tests"), color: "var(--chart-1)", values: a.series.map((p) => p.tasks.tests) },
          { key: "assignments", label: t("tasks.assignments"), color: "var(--chart-2)", values: a.series.map((p) => p.tasks.assignments) },
        ]}
        format={n}
        tableCaption={t("table")}
      />
      <dl className="mt-4 grid grid-cols-2 gap-3 text-[0.95rem] sm:grid-cols-4">
        {[
          [t("tasks.exercises"), n(a.tasks.exercises)],
          [t("tasks.correctShare"), share === null ? "—" : `${share}%`],
          [t("tasks.tests"), n(a.tasks.tests)],
          [t("tasks.assignments"), n(a.tasks.assignments)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="text-xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export async function Distribution({ a, locale }: { a: Analytics; locale: Locale }) {
  const t = await getTranslations("Admin.analytics");
  const tf = await getTranslations("Auth.fields");
  const { n } = await analyticsFormat(a);
  const other = t("distribution.other");
  const groups: { key: string; title: string; items: { label: string; n: number }[]; color: string }[] = [
    { key: "institution", title: t("filters.institution"), items: topShares(a.distribution.institution.map((row) => ({ label: localizedName(row.name, locale) ?? "—", n: row.n })), 8, other), color: "var(--chart-1)" },
    { key: "faculty", title: t("filters.faculty"), items: topShares(a.distribution.faculty, 8, other), color: "var(--chart-3)" },
    { key: "specialization", title: t("filters.specialization"), items: topShares(a.distribution.specialization, 8, other), color: "var(--chart-2)" },
    { key: "course", title: t("filters.course"), items: a.distribution.course.map((row) => ({ label: t("distribution.courseLabel", { course: row.label }), n: row.n })), color: "var(--chart-5)" },
    {
      key: "studyForm",
      title: t("filters.studyForm"),
      items: a.distribution.studyForm.map((row) => ({ label: tf.has(`studyForm.options.${row.label}` as Parameters<typeof tf>[0]) ? tf(`studyForm.options.${row.label}` as Parameters<typeof tf>[0]) : row.label, n: row.n })),
      color: "var(--chart-4)",
    },
  ];
  return (
    <Card id="chart-distribution" title={t("charts.distribution")} intro={t("charts.distributionIntro", { count: n(a.distribution.unspecified) })} className="lg:col-span-2">
      <div className="grid gap-6 md:grid-cols-2">
        {groups.map((group) => (
          <div key={group.key} className="min-w-0">
            <h3 className="mb-2 text-[0.95rem] font-medium">{group.title}</h3>
            <BarList items={group.items} color={group.color} format={n} empty={t("distribution.empty")} label={group.title} />
          </div>
        ))}
      </div>
    </Card>
  );
}

export async function PortfolioBlock({ a }: { a: Analytics }) {
  const t = await getTranslations("Admin.analytics");
  const { n } = await analyticsFormat(a);
  const label = (group: "projectStatuses" | "portfolioStatuses", key: string) => (t.has(`${group}.${key}` as Parameters<typeof t>[0]) ? t(`${group}.${key}` as Parameters<typeof t>[0]) : key);
  const projects = Object.entries(a.portfolio.projects).map(([key, value]) => ({ label: label("projectStatuses", key), n: value }));
  const items = Object.entries(a.portfolio.portfolioItems).map(([key, value]) => ({ label: label("portfolioStatuses", key), n: value }));
  return (
    <Card id="chart-portfolio" title={t("charts.portfolio")} intro={t("charts.portfolioIntro")}>
      <dl className="grid grid-cols-3 gap-3 text-[0.95rem]">
        {[
          [t("portfolio.projectsNew"), a.portfolio.projectsNew],
          [t("portfolio.itemsNew"), a.portfolio.portfolioNew],
          [t("portfolio.competition"), a.portfolio.competitionEntries],
        ].map(([key, value]) => (
          <div key={String(key)}>
            <dt className="text-muted">{key}</dt>
            <dd className="text-xl font-semibold">{n(Number(value))}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-5 mb-2 text-[0.95rem] font-medium">{t("portfolio.projects")}</h3>
      <BarList items={projects} color="var(--chart-4)" format={n} empty={t("distribution.empty")} label={t("portfolio.projects")} />
      <h3 className="mt-5 mb-2 text-[0.95rem] font-medium">{t("portfolio.items")}</h3>
      <BarList items={items} color="var(--chart-5)" format={n} empty={t("distribution.empty")} label={t("portfolio.items")} />
    </Card>
  );
}
