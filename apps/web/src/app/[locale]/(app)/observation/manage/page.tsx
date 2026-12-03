import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Badge, EmptyState, LESSON_TONE, ObservationNav, pageClass, primaryButton, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { Link } from "@/i18n/navigation";
import { requireObservationUser } from "@/lib/observation/guard";
import { OrphanCleanupPanel } from "@/components/observation/manage-forms";
import { loadLessons, loadMediaOrphans, loadStatistics, unavailableReason } from "@/lib/observation/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.manage.title")} — ${t("Common.brand")}` };
}

/** Kontent boshqaruvi: statistika va barcha darslar (qoralama, e'lon qilingan, arxiv). */
export default async function ManagePage({ params }: PageProps<"/[locale]/observation/manage">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("loading")} />}>
        <Manage params={params} />
      </Suspense>
    </div>
  );
}

async function Manage({ params }: { params: PageProps<"/[locale]/observation/manage">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireObservationUser(requested, "editor");
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const format = await getFormatter();
  const [lessons, stats, orphans] = await Promise.all([
    loadLessons(access.session),
    loadStatistics(access.session),
    access.caps.canManage ? loadMediaOrphans(access.session) : Promise.resolve({ ok: false as const }),
  ]);
  if (!lessons.ok) return <ObservationUnavailable reason={unavailableReason(lessons)} />;

  const statItems = stats.ok
    ? ([
        ["lessonsPublished", stats.value.lessonsPublished],
        ["lessonsDraft", stats.value.lessonsDraft],
        ["inProgress", stats.value.inProgress],
        ["submitted", stats.value.submitted],
        ["returned", stats.value.returned],
        ["graded", stats.value.graded],
      ] as const)
    : [];

  return (
    <>
      <ObservationNav current="manage" canReview={access.caps.canReview} canEdit={access.caps.canEdit} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={titleClass}>{t("manage.title")}</h1>
          <p className="mt-2 max-w-[68ch] text-muted">{access.caps.canManage ? t("manage.intro") : t("manage.introExpert")}</p>
        </div>
        <Link href="/observation/manage/lessons/new" className={primaryButton}>
          {t("manage.newLesson")}
        </Link>
      </div>

      {stats.ok && (
        <section aria-labelledby="po-manage-stats" className="mt-8">
          <h2 id="po-manage-stats" className="sr-only">
            {t("home.statsTitle")}
          </h2>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3 lg:grid-cols-7">
            {statItems.map(([key, value]) => (
              <div key={key} className="bg-surface px-4 py-4">
                <dt className="text-sm text-muted">{t(`manage.stats.${key}`)}</dt>
                <dd className="mt-1 font-serif text-2xl font-medium tabular-nums">{value}</dd>
              </div>
            ))}
            <div className="bg-surface px-4 py-4">
              <dt className="text-sm text-muted">{t("manage.stats.average")}</dt>
              <dd className="mt-1 font-serif text-2xl font-medium tabular-nums">{stats.value.averagePercent === null ? "—" : `${format.number(stats.value.averagePercent, { maximumFractionDigits: 1 })}%`}</dd>
            </div>
          </dl>
        </section>
      )}

      {orphans.ok && (
        // TD-7: biriktirilmay qolgan fayllar (faqat Admin). Tozalash — tugma bilan, avtomatik emas.
        <section aria-labelledby="po-manage-orphans" className="mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h2 id="po-manage-orphans" className="font-serif text-xl font-medium">
            {t("manage.orphans.title")}
          </h2>
          <p className="mt-2 max-w-[68ch] text-[0.95rem] text-muted">{t("manage.orphans.intro")}</p>
          <OrphanCleanupPanel count={orphans.value.count} sizeMb={format.number(orphans.value.bytes / 1024 / 1024, { maximumFractionDigits: 1 })} />
        </section>
      )}

      <section aria-labelledby="po-manage-lessons" className="mt-10">
        <h2 id="po-manage-lessons" className="font-serif text-xl font-medium">
          {t("manage.lessonsTitle")}
        </h2>
        {lessons.value.length === 0 ? (
          <div className="mt-3">
            <EmptyState>{t("manage.empty")}</EmptyState>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
            {lessons.value.map((lesson) => (
              <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <Link href={`/observation/manage/lessons/${lesson.id}`} className="font-medium underline-offset-4 hover:underline">
                    {lesson.title}
                  </Link>
                  <p className="text-sm text-muted">
                    {t("library.gradeValue", { grade: lesson.grade })} · {t(`lessonTypes.${lesson.lessonType}`)} · {lesson.hasVideo ? t("manage.hasVideo") : t("manage.noVideo")}
                    {lesson.hasVideo && !lesson.consentConfirmedAt && ` · ${t("manage.noConsent")}`}
                  </p>
                </div>
                <Badge tone={LESSON_TONE[lesson.status]}>{t(`lessonStatus.${lesson.status}`)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
