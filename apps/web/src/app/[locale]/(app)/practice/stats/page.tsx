import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Empty, Meter, PracticeNav, pageClass, smallButton, titleClass } from "@/components/practice/ui";
import { PracticeUnavailable } from "@/components/practice/unavailable";
import { Link } from "@/i18n/navigation";
import { loadPeriods, loadStats, requirePracticeUser, type StatsRow } from "@/lib/practice/server";
import { isUuid } from "@/lib/practice/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Practice.stats.title")} — ${t("Common.brand")}` };
}

/** Statistika: davr bo'yicha guruh va talaba kesimida; CSV eksport (audit qilinadi). Rahbar — faqat o'z talabalari. */
export default async function PracticeStatsPage({ params, searchParams }: PageProps<"/[locale]/practice/stats">) {
  const t = await getTranslations("Practice");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={5} label={t("stats.title")} />}>
        <Stats params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Stats({ params, searchParams }: { params: PageProps<"/[locale]/practice/stats">["params"]; searchParams: PageProps<"/[locale]/practice/stats">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requirePracticeUser(requested, "reviewer");
  if ("unavailable" in access) return <PracticeUnavailable />;
  const periods = await loadPeriods(access.session);
  if (!periods.ok) return <PracticeUnavailable />;
  const t = await getTranslations("Practice");
  const search = await searchParams;
  const visible = periods.value.filter((period) => period.status !== "draft" || access.canManage);
  const selected = isUuid(search.period) ? visible.find((period) => period.id === search.period) : visible[0];
  const stats = selected ? await loadStats(access.session, selected.id) : { ok: true as const, value: [] as StatsRow[] };
  if (!stats.ok) return <PracticeUnavailable />;
  const rows = stats.value ?? [];
  const groups = new Map<string, StatsRow[]>();
  for (const row of rows) groups.set(row.groupName ?? "—", [...(groups.get(row.groupName ?? "—") ?? []), row]);
  const completed = rows.filter((row) => row.assessmentStatus === "confirmed");
  const average = completed.length ? Math.round((completed.reduce((sum, row) => sum + (row.assessmentPercent ?? 0), 0) / completed.length) * 10) / 10 : null;

  return (
    <>
      <PracticeNav current="stats" canReview={access.isSupervisor} canManage={access.canManage} />
      <h1 className={titleClass}>{t("stats.title")}</h1>
      <p className="mt-3 max-w-[64ch] text-muted">{access.canManage ? t("stats.introAdmin") : t("stats.intro")}</p>
      {visible.length === 0 ? (
        <div className="mt-8">
          <Empty>{t("stats.noPeriods")}</Empty>
        </div>
      ) : (
        <>
          <nav aria-label={t("stats.periods")} className="mt-6">
            <ul className="flex flex-wrap gap-2">
              {visible.map((period) => (
                <li key={period.id}>
                  <Link
                    href={`/practice/stats?period=${period.id}`}
                    aria-current={selected?.id === period.id ? "page" : undefined}
                    className={`${smallButton} ${selected?.id === period.id ? "border-thread font-medium" : ""}`}
                  >
                    {period.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {selected && (
            <>
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Meter label={t("stats.students")} value={rows.length} />
                <Meter label={t("stats.completed")} value={completed.length} target={rows.length} />
                <Meter label={t("stats.overdue")} value={rows.filter((row) => row.tasksOverdue > 0).length} />
                <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
                  <p className="text-sm text-muted">{t("stats.average")}</p>
                  <p className="mt-1 text-2xl font-medium tabular-nums">{average !== null ? t("assessment.percent", { value: average }) : "—"}</p>
                </div>
              </div>
              <p className="mt-4">
                <a href={`/api/practice/stats/${selected.id}`} className={smallButton}>
                  {t("stats.csv")}
                </a>
              </p>
              {rows.length === 0 ? (
                <div className="mt-6">
                  <Empty>{t("stats.empty")}</Empty>
                </div>
              ) : (
                [...groups].map(([group, members], index) => (
                  <section key={group} aria-labelledby={`pp-group-${index}`} className="mt-8">
                    <h2 id={`pp-group-${index}`} className="font-serif text-xl font-medium">
                      {t("stats.group", { group, count: members.length })}
                    </h2>
                    <ul className="mt-3 grid gap-3">
                      {members.map((row) => (
                        <li key={row.enrollmentId} className="rounded-2xl border border-line bg-surface p-4">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <Link href={`/practice/${row.enrollmentId}`} className="min-w-0 font-semibold break-words underline-offset-4 hover:underline">
                              {row.studentName}
                            </Link>
                            <span className="text-sm text-muted">
                              {row.assessmentStatus ? t(`assessmentStatus.${row.assessmentStatus}`) : t("stats.notAssessed")}
                              {row.assessmentStatus === "confirmed" && row.assessmentPercent !== null ? ` · ${t("assessment.percent", { value: row.assessmentPercent })}` : ""}
                            </span>
                          </div>
                          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[0.95rem] sm:grid-cols-4">
                            <div>
                              <dt className="text-sm text-muted">{t("stats.diary")}</dt>
                              <dd className="tabular-nums">{row.entriesAccepted} / {row.entriesSubmitted}</dd>
                            </div>
                            <div>
                              <dt className="text-sm text-muted">{t("stats.lessons")}</dt>
                              <dd className="tabular-nums">{row.observedAccepted} + {row.taughtAccepted}</dd>
                            </div>
                            <div>
                              <dt className="text-sm text-muted">{t("stats.tasks")}</dt>
                              <dd className="tabular-nums">
                                {row.tasksAccepted} / {row.tasksRequired}
                                {row.tasksOverdue > 0 ? ` · ${t("stats.overdueShort", { count: row.tasksOverdue })}` : ""}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-sm text-muted">{t("stats.report")}</dt>
                              <dd>{row.reportStatus ? t(`status.${row.reportStatus}`) : "—"}</dd>
                            </div>
                          </dl>
                          {(row.place || row.supervisorName) && <p className="mt-2 text-sm text-muted">{[row.place, row.supervisorName].filter(Boolean).join(" · ")}</p>}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
