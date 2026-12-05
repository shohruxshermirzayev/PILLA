import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { setPeriodStatusAction } from "@/app/[locale]/(app)/practice/actions";
import { FormSkeleton } from "@/components/auth/auth-page";
import { PracticeForm } from "@/components/practice/forms";
import { EnrollGroupForm, EnrollmentEditForm, EnrollStudentForm, PeriodForm, TaskForm } from "@/components/practice/manage";
import { Disclosure, Empty, EnrollmentBadge, Notice, Panel, PeriodBadge, PracticeNav, pageClass, titleClass } from "@/components/practice/ui";
import { PracticeUnavailable } from "@/components/practice/unavailable";
import { Link } from "@/i18n/navigation";
import { loadExperts, loadInstitutions, loadPeriod, loadPeriodEnrollments, loadPeriodTasks, loadPlaces, loadStats, requirePracticeUser } from "@/lib/practice/server";
import { isUuid, PERIOD_TRANSITIONS, PLACEHOLDER_ID } from "@/lib/practice/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Practice.manage.periodDetails")} — ${t("Common.brand")}` };
}

/** Davr boshqaruvi (Admin): ma'lumotlar, holat, topshiriqlar, talabalarni biriktirish (bittalab va guruh bo'yicha). */
export default async function PracticePeriodPage({ params, searchParams }: PageProps<"/[locale]/practice/manage/periods/[id]">) {
  const t = await getTranslations("Practice");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <PeriodPage params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PeriodPage({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/practice/manage/periods/[id]">["params"];
  searchParams: PageProps<"/[locale]/practice/manage/periods/[id]">["searchParams"];
}) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requirePracticeUser(requested, "manager");
  if ("unavailable" in access) return <PracticeUnavailable />;
  const period = await loadPeriod(access.session, id);
  if (!period.ok) return <PracticeUnavailable />;
  if (!period.value) notFound();
  const [tasks, enrollments, stats, places, experts, institutions] = await Promise.all([
    loadPeriodTasks(access.session, id),
    loadPeriodEnrollments(access.session, id),
    loadStats(access.session, id),
    loadPlaces(access.session),
    loadExperts(access.session),
    loadInstitutions(access.session),
  ]);
  if (!tasks.ok || !enrollments.ok || !stats.ok || !places.ok || !experts.ok || !institutions.ok) return <PracticeUnavailable />;
  const t = await getTranslations("Practice");
  const search = await searchParams;
  const p = period.value;
  const people = new Map((stats.value ?? []).map((row) => [row.enrollmentId, row]));

  return (
    <>
      <PracticeNav current="manage" canReview={access.isSupervisor} canManage />
      <Link href="/practice/manage" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {t("manage.back")}
      </Link>
      <header className="mt-2 flex flex-col gap-3">
        <h1 className={`${titleClass} break-words`}>{p.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <PeriodBadge status={p.status} />
          {PERIOD_TRANSITIONS[p.status].map((next) => (
            <PracticeForm
              key={next}
              action={setPeriodStatusAction}
              hidden={{ id: p.id, status: next }}
              label={t(`manage.transition.${next}`)}
              tone={next === "archived" ? "danger" : "quiet"}
              confirm={t(`manage.transitionConfirm.${next}`)}
              inline
            />
          ))}
        </div>
      </header>
      {search.created === "1" && (
        <div className="mt-4">
          <Notice>{t("manage.periodCreated")}</Notice>
        </div>
      )}
      <div className="mt-8 grid gap-6">
        <Panel id="pp-period" title={t("manage.periodDetails")}>
          <PeriodForm period={p} institutions={institutions.value} locale={access.locale} />
        </Panel>

        <Panel id="pp-tasks" title={t("manage.tasks")}>
          <div className="grid gap-4">
            {tasks.value.length === 0 ? (
              <Empty>{t("manage.noTasks")}</Empty>
            ) : (
              <ul className="grid gap-2">
                {tasks.value.map((task) => (
                  <li key={task.id}>
                    <Disclosure summary={`${task.title} · ${t(`taskKinds.${task.kind}`)}${task.status === "closed" ? ` · ${t("manage.taskClosed")}` : ""}`}>
                      <TaskForm period={p.id} task={task} />
                    </Disclosure>
                  </li>
                ))}
              </ul>
            )}
            <Disclosure summary={t("manage.newTask")}>
              <TaskForm period={p.id} />
            </Disclosure>
          </div>
        </Panel>

        <Panel id="pp-enroll" title={t("manage.enrollTitle")}>
          {p.status === "archived" ? (
            <p className="text-muted">{t("manage.archived")}</p>
          ) : (
            <div className="grid gap-4">
              {experts.value.length === 0 && <Notice tone="info">{t("manage.noExperts")}</Notice>}
              <Disclosure summary={t("manage.enrollOne")}>
                <EnrollStudentForm period={p.id} places={places.value} experts={experts.value} />
              </Disclosure>
              <Disclosure summary={t("manage.enrollGroupTitle")}>
                <EnrollGroupForm period={p} places={places.value} experts={experts.value} institutions={institutions.value} locale={access.locale} />
              </Disclosure>
            </div>
          )}
        </Panel>

        <Panel id="pp-enrollments" title={t("manage.enrollments", { count: enrollments.value.length })}>
          {enrollments.value.length === 0 ? (
            <Empty>{t("manage.noEnrollments")}</Empty>
          ) : (
            <ul className="grid gap-3">
              {enrollments.value
                .map((row) => ({ row, person: people.get(row.id) }))
                .sort((a, b) => (a.person?.groupName ?? "").localeCompare(b.person?.groupName ?? "") || (a.person?.studentName ?? "").localeCompare(b.person?.studentName ?? ""))
                .map(({ row, person }) => (
                  <li key={row.id} className="grid gap-3 rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <Link href={`/practice/${row.id}`} className="min-w-0 font-semibold break-words underline-offset-4 hover:underline">
                        {person?.studentName || t("manage.unnamed")}
                      </Link>
                      <EnrollmentBadge status={row.status} />
                    </div>
                    <p className="text-sm text-muted">{[person?.username ? `@${person.username}` : null, person?.groupName, person?.supervisorName ?? t("overview.noSupervisor")].filter(Boolean).join(" · ")}</p>
                    <Disclosure summary={t("manage.editEnrollment")}>
                      <EnrollmentEditForm row={row} places={places.value} experts={experts.value} />
                    </Disclosure>
                  </li>
                ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
