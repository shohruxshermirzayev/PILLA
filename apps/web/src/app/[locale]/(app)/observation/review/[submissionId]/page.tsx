import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ReviewForm } from "@/components/observation/review-form";
import { AnswersView, ReviewView } from "@/components/observation/submission-view";
import { BackLink, Badge, Chevron, DraftNotice, OBSERVATION_TONE, pageClass, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { LessonBrief } from "@/components/observation/lesson-brief";
import { ReviewPlayer } from "@/components/observation/review-player";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadLesson, loadMap, loadObservation, loadRubric, loadSubmissions, unavailableReason } from "@/lib/observation/server";
import { formatTimestamp, isUuid, pickText, videoUrl, PLACEHOLDER_ID } from "@/lib/observation/shared";

export function generateStaticParams() {
  return [{ submissionId: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.review.detailTitle")} — ${t("Common.brand")}` };
}

/** Topshirilgan ishni ko'rish va baholash (Admin yoki shu talabaga biriktirilgan Expert; bazada tekshiriladi). */
export default async function ReviewPage({ params }: PageProps<"/[locale]/observation/review/[submissionId]">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("loading")} />}>
        <ReviewDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ReviewDetail({ params }: { params: PageProps<"/[locale]/observation/review/[submissionId]">["params"] }) {
  const { locale: requested, submissionId } = await params;
  if (!isUuid(submissionId)) notFound();
  const access = await requireObservationUser(requested, "reviewer");
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const format = await getFormatter();

  const { data: row, error } = await access.session.from("po_submissions").select("observation_id").eq("id", submissionId).maybeSingle();
  if (error) return <ObservationUnavailable />;
  if (!row) notFound();
  const observationId = String(row.observation_id);
  const [observation, submissions, student] = await Promise.all([
    loadObservation(access.session, observationId),
    loadSubmissions(access.session, observationId),
    access.session.rpc("po_submission_student", { p_submission: submissionId }),
  ]);
  if (!observation.ok || !submissions.ok || student.error) return <ObservationUnavailable reason={unavailableReason(observation, submissions)} />;
  const submission = submissions.value.find((item) => item.id === submissionId);
  // O'z ishini baholab bo'lmaydi va faqat biriktirilgan talaba (bazada tekshiriladi): ma'lumot yo'q bo'lsa — topilmadi.
  const owner = ((student.data ?? []) as { first_name: string | null; last_name: string | null; group_name: string | null }[])[0];
  if (!observation.value || !submission || !owner) notFound();
  const person = { studentName: `${owner.last_name ?? ""} ${owner.first_name ?? ""}`.trim() || t("review.unnamed"), studentGroup: owner.group_name };
  const [lesson, map, rubric] = await Promise.all([loadLesson(access.session, observation.value.lessonId), loadMap(access.session, submission.mapId), loadRubric(access.session, submission.rubricId)]);
  if (!lesson.ok || !map.ok || !rubric.ok) return <ObservationUnavailable reason={unavailableReason(lesson, map, rubric)} />;
  const latestAttempt = submissions.value[0]?.attempt;
  const previousImprovements = submissions.value.find((item) => item.attempt < submission.attempt && item.reviews[0]?.improvements)?.reviews[0]?.improvements;
  const awaiting = observation.value.status === "submitted" && submission.attempt === latestAttempt && submission.reviews.length === 0;

  return (
    <>
      <BackLink href="/observation/review">{t("review.title")}</BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">
            {person.studentName}
            {person.studentGroup ? `, ${person.studentGroup}` : ""}
          </p>
          <h1 className={`mt-1 ${titleClass}`}>{lesson.value?.title ?? t("home.archivedLesson")}</h1>
          <p className="mt-1 text-sm text-muted">
            {t("results.attempt", { attempt: submission.attempt })} · {format.dateTime(new Date(submission.submittedAt), { dateStyle: "medium", timeStyle: "short" })} · {t("review.notesCount", { count: submission.notes.length })}
          </p>
        </div>
        <Badge tone={OBSERVATION_TONE[observation.value.status]}>{t(`observationStatus.${observation.value.status}`)}</Badge>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid gap-6">
          <ReviewPlayer
            src={lesson.value?.hasVideo ? videoUrl(lesson.value.id, lesson.value.updatedAt) : null}
            title={lesson.value?.title ?? ""}
            markers={submission.notes.map((note) => ({ id: note.id, at: note.at_seconds, label: `${formatTimestamp(note.at_seconds)} ${note.body.slice(0, 60)}` }))}
          >
            {lesson.value && (
              <details className="group rounded-2xl border border-line bg-surface">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium sm:px-5 [&::-webkit-details-marker]:hidden">
                  {t("lesson.taskToggle")}
                  <Chevron />
                </summary>
                <div className="border-t border-line px-4 py-4 sm:px-5">
                  <LessonBrief lesson={lesson.value} compact />
                </div>
              </details>
            )}
            {previousImprovements && (
              <section aria-labelledby="po-previous" className="rounded-2xl border border-line bg-surface-2 p-4 sm:p-5">
                <h2 id="po-previous" className="text-[0.95rem] font-medium">
                  {t("review.previousImprovements")}
                </h2>
                <p className="mt-1.5 text-[0.95rem] leading-relaxed whitespace-pre-line">{previousImprovements}</p>
              </section>
            )}
            <section aria-labelledby="po-answers">
              <h2 id="po-answers" className="font-serif text-xl font-medium">
                {t("review.workTitle")}
              </h2>
              <div className="mt-3">
                <AnswersView map={map.value?.structure ?? null} answers={submission.answers} notes={submission.notes} expanded />
              </div>
            </section>
          </ReviewPlayer>
        </div>

        <div className="grid gap-6">
          {rubric.value ? (
            <>
              {rubric.value.status !== "approved" && <DraftNotice>{t("review.rubricDraft")}</DraftNotice>}
              {awaiting ? (
                <section aria-labelledby="po-score">
                  <h2 id="po-score" className="font-serif text-xl font-medium">
                    {t("review.scoreTitle", { title: pickText(rubric.value.title, access.locale) })}
                  </h2>
                  <div className="mt-3">
                    <ReviewForm submissionId={submission.id} rubric={rubric.value.structure} />
                  </div>
                </section>
              ) : (
                <>
                  {submission.reviews.length === 0 && <p className="text-muted">{t("review.notAwaiting")}</p>}
                  {submission.reviews.map((review) => (
                    <ReviewView key={review.id} review={review} rubric={rubric.value?.structure ?? null} />
                  ))}
                </>
              )}
            </>
          ) : (
            <p className="text-muted">{t("errors.unavailable")}</p>
          )}
          {submissions.value.length > 1 && (
            <section aria-labelledby="po-attempts">
              <h2 id="po-attempts" className="font-serif text-lg font-medium">
                {t("results.historyTitle")}
              </h2>
              <ul className="mt-2 grid gap-1 text-[0.95rem]">
                {submissions.value.map((item) => (
                  <li key={item.id}>
                    {t("results.attempt", { attempt: item.attempt })}:{" "}
                    {item.reviews[0] ? `${t(`results.decision.${item.reviews[0].decision}`)}, ${format.number(item.reviews[0].percent, { maximumFractionDigits: 1 })}%` : t("results.noReview")}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
