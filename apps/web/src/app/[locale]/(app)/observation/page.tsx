import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { type LibraryLesson, LessonLibrary } from "@/components/observation/lesson-library";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { Badge, OBSERVATION_TONE, ObservationNav, pageClass, titleClass } from "@/components/observation/ui";
import { Link } from "@/i18n/navigation";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadLessons, loadMyObservations, unavailableReason } from "@/lib/observation/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.home.title")} — ${t("Common.brand")}` };
}

/** P moduli bosh sahifasi: holat, davom ettiriladigan ishlar, so'nggi natijalar va darslar kutubxonasi. */
export default async function ObservationHomePage({ params }: PageProps<"/[locale]/observation">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("loading")} />}>
        <Home params={params} />
      </Suspense>
    </div>
  );
}

async function Home({ params }: { params: PageProps<"/[locale]/observation">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireObservationUser(requested);
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const format = await getFormatter();
  const [lessons, observations] = await Promise.all([loadLessons(access.session, { status: "published" }), loadMyObservations(access.session, access.caps.userId)]);
  if (!lessons.ok || !observations.ok) return <ObservationUnavailable reason={unavailableReason(lessons, observations)} />;

  const byLesson = new Map(observations.value.map((observation) => [observation.lessonId, observation]));
  const titleOf = new Map(lessons.value.map((lesson) => [lesson.id, lesson.title]));
  const library: LibraryLesson[] = lessons.value.map((lesson) => ({
    id: lesson.id,
    title: lesson.title,
    subject: lesson.subject,
    grade: lesson.grade,
    topic: lesson.topic,
    lessonType: lesson.lessonType,
    objective: lesson.objective,
    description: lesson.description,
    durationSeconds: lesson.durationSeconds,
    hasPoster: lesson.hasPoster,
    version: lesson.updatedAt,
    myStatus: byLesson.get(lesson.id)?.status ?? null,
  }));
  const count = (status: string) => observations.value.filter((observation) => observation.status === status).length;
  const active = observations.value.filter((observation) => (observation.status === "in_progress" || observation.status === "returned") && titleOf.has(observation.lessonId));
  const recent = observations.value.filter((observation) => observation.status === "submitted" || observation.status === "graded" || observation.status === "returned").slice(0, 5);

  const stats = [
    { key: "available", value: lessons.value.length },
    { key: "inProgress", value: count("in_progress") + count("returned") },
    { key: "awaiting", value: count("submitted") },
    { key: "graded", value: count("graded") },
  ] as const;

  return (
    <>
      <ObservationNav current="home" canReview={access.caps.canReview} canEdit={access.caps.canEdit} />
      <section aria-labelledby="po-home-title">
        <h1 id="po-home-title" className={titleClass}>
          {t("home.title")}
        </h1>
        <p className="mt-3 max-w-[68ch] text-[1.05rem] leading-relaxed text-muted">{t("home.intro")}</p>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(["watch", "note", "map", "feedback"] as const).map((step, index) => (
            <li key={step} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
              <span aria-hidden="true" className="font-serif text-2xl leading-none text-thread">
                {index + 1}
              </span>
              <div>
                <p className="font-medium">{t(`home.steps.${step}.title`)}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{t(`home.steps.${step}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="po-stats-title" className="mt-10">
        <h2 id="po-stats-title" className="sr-only">
          {t("home.statsTitle")}
        </h2>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.key} className="bg-surface px-4 py-4 sm:px-5">
              <dt className="text-sm text-muted">{t(`home.stats.${stat.key}`)}</dt>
              <dd className="mt-1 font-serif text-3xl font-medium tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="po-active-title">
          <h2 id="po-active-title" className="font-serif text-xl font-medium">
            {t("home.activeTitle")}
          </h2>
          {active.length === 0 ? (
            <p className="mt-3 text-muted">{t("home.activeEmpty")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
              {active.map((observation) => (
                <li key={observation.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <Link href={`/observation/lessons/${observation.lessonId}`} className="font-medium underline-offset-4 hover:underline">
                      {titleOf.get(observation.lessonId)}
                    </Link>
                    <p className="text-sm text-muted">{t("home.updated", { date: format.dateTime(new Date(observation.updatedAt), { dateStyle: "medium", timeStyle: "short" }) })}</p>
                  </div>
                  <Badge tone={OBSERVATION_TONE[observation.status]}>{t(`observationStatus.${observation.status}`)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="po-recent-title">
          <h2 id="po-recent-title" className="font-serif text-xl font-medium">
            {t("home.recentTitle")}
          </h2>
          {recent.length === 0 ? (
            <p className="mt-3 text-muted">{t("home.recentEmpty")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
              {recent.map((observation) => (
                <li key={observation.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <Link href={`/observation/results/${observation.id}`} className="font-medium underline-offset-4 hover:underline">
                      {titleOf.get(observation.lessonId) ?? t("home.archivedLesson")}
                    </Link>
                    {observation.submittedAt && (
                      <p className="text-sm text-muted">{t("home.submitted", { date: format.dateTime(new Date(observation.submittedAt), { dateStyle: "medium" }) })}</p>
                    )}
                  </div>
                  <Badge tone={OBSERVATION_TONE[observation.status]}>{t(`observationStatus.${observation.status}`)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-12">
        <LessonLibrary lessons={library} />
      </div>
    </>
  );
}
