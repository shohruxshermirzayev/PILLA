import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { AnswersView, ReviewView } from "@/components/observation/submission-view";
import { BackLink, Badge, OBSERVATION_TONE, pageClass, primaryButton, SuccessNotice, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { Link } from "@/i18n/navigation";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadLesson, loadMap, loadObservation, loadRubric, loadSubmissions, unavailableReason } from "@/lib/observation/server";
import { isUuid, type MapStructure, type RubricStructure, PLACEHOLDER_ID } from "@/lib/observation/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.results.title")} — ${t("Common.brand")}` };
}

/** Natijalar: oxirgi baho (mezonlar, foiz, kuchli tomonlar, tavsiyalar), topshirilgan ish va urinishlar tarixi. */
export default async function ResultsPage({ params, searchParams }: PageProps<"/[locale]/observation/results/[id]">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={5} label={t("loading")} />}>
        <Results params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Results({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/observation/results/[id]">["params"];
  searchParams: PageProps<"/[locale]/observation/results/[id]">["searchParams"];
}) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requireObservationUser(requested);
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const format = await getFormatter();
  const search = await searchParams;
  const observation = await loadObservation(access.session, id);
  if (!observation.ok) return <ObservationUnavailable reason={unavailableReason(observation)} />;
  // Bu sahifa — talabaning o'zi uchun; baholovchi ishni baholash sahifasida ko'radi.
  if (!observation.value || observation.value.studentId !== access.caps.userId) notFound();
  const mine = observation.value;
  const [lesson, submissions] = await Promise.all([loadLesson(access.session, mine.lessonId), loadSubmissions(access.session, mine.id)]);
  if (!lesson.ok || !submissions.ok) return <ObservationUnavailable reason={unavailableReason(lesson, submissions)} />;

  const maps = new Map<string, MapStructure | null>();
  const rubrics = new Map<string, RubricStructure | null>();
  await Promise.all(
    [...new Set(submissions.value.map((item) => item.mapId))].map(async (mapId) => {
      const loaded = await loadMap(access.session, mapId);
      maps.set(mapId, loaded.ok && loaded.value ? loaded.value.structure : null);
    }),
  );
  await Promise.all(
    [...new Set(submissions.value.map((item) => item.rubricId))].map(async (rubricId) => {
      const loaded = await loadRubric(access.session, rubricId);
      rubrics.set(rubricId, loaded.ok && loaded.value ? loaded.value.structure : null);
    }),
  );

  const latest = submissions.value[0];
  const latestReview = latest?.reviews[0];
  const editable = mine.status === "in_progress" || mine.status === "returned";

  return (
    <>
      <BackLink href="/observation">{t("nav.home")}</BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{t("results.title")}</p>
          <h1 className={`mt-1 ${titleClass}`}>{lesson.value?.title ?? t("home.archivedLesson")}</h1>
        </div>
        <Badge tone={OBSERVATION_TONE[mine.status]}>{t(`observationStatus.${mine.status}`)}</Badge>
      </div>

      {search.submitted === "1" && (
        <div className="mt-5">
          <SuccessNotice>{t("results.submittedMessage")}</SuccessNotice>
        </div>
      )}

      {!latest ? (
        <p className="mt-6 text-muted">{t("results.none")}</p>
      ) : (
        <div className="mt-6 grid gap-8">
          {latestReview ? (
            <ReviewView review={latestReview} rubric={rubrics.get(latest.rubricId) ?? null} />
          ) : (
            <div role="status" className="rounded-2xl border border-line bg-surface-2 p-5 text-[0.95rem] leading-relaxed">
              {t("results.awaiting", { attempt: latest.attempt })}
            </div>
          )}
          {editable && lesson.value?.status === "published" && (
            <div>
              <Link href={`/observation/lessons/${mine.lessonId}`} className={primaryButton}>
                {t("results.revise")}
              </Link>
            </div>
          )}
          <p className="text-sm text-muted">{t("results.aiNotice")}</p>

          <section aria-labelledby="po-work">
            <h2 id="po-work" className="font-serif text-xl font-medium">
              {t("results.workTitle", { attempt: latest.attempt })}
            </h2>
            <div className="mt-3">
              <AnswersView map={maps.get(latest.mapId) ?? null} answers={latest.answers} notes={latest.notes} />
            </div>
          </section>

          {submissions.value.length > 1 || (latest.reviews.length > 1) ? (
            <section aria-labelledby="po-history">
              <h2 id="po-history" className="font-serif text-xl font-medium">
                {t("results.historyTitle")}
              </h2>
              <ol className="mt-3 grid gap-4">
                {submissions.value.map((submission) => (
                  <li key={submission.id} className="rounded-2xl border border-line p-4 sm:p-5">
                    <p className="font-medium">
                      {t("results.attempt", { attempt: submission.attempt })}{" "}
                      <span className="font-normal text-muted">{format.dateTime(new Date(submission.submittedAt), { dateStyle: "medium", timeStyle: "short" })}</span>
                    </p>
                    {submission.reviews.length === 0 ? (
                      <p className="mt-1 text-sm text-muted">{t("results.noReview")}</p>
                    ) : (
                      <ul className="mt-2 grid gap-1 text-[0.95rem]">
                        {submission.reviews.map((review) => (
                          <li key={review.id}>
                            {t(`results.decision.${review.decision}`)}: <span className="font-medium tabular-nums">{format.number(review.percent, { maximumFractionDigits: 1 })}%</span>
                            {review.improvements && <span className="mt-0.5 block text-sm leading-relaxed whitespace-pre-line text-muted">{review.improvements}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
