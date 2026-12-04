import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ConsentButton, LessonForm, LessonStatusButton, MediaUpload, MinorsButton } from "@/components/observation/manage-forms";
import { BackLink, Badge, DraftNotice, LESSON_TONE, pageClass, SuccessNotice, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { VideoPlayer } from "@/components/observation/video-player";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadLesson, loadMaps, loadRubrics, unavailableReason } from "@/lib/observation/server";
import { durationMismatch, formatTimestamp, isUuid, posterUrl, videoUrl, PLACEHOLDER_ID } from "@/lib/observation/shared";
import { versionOptions } from "../../version-options";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.manage.editTitle")} — ${t("Common.brand")}` };
}

/**
 * Darsni tahrirlash: maydonlar, video va muqova, rozilik, e'lon qilish yoki arxivlash. E'lon uchun tayyorlik
 * ro'yxati ko'rsatiladi (bazada ham tekshiriladi): tasdiqlangan xarita va rubrika, video, rozilik.
 */
export default async function EditLessonPage({ params, searchParams }: PageProps<"/[locale]/observation/manage/lessons/[id]">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("loading")} />}>
        <EditLesson params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EditLesson({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/observation/manage/lessons/[id]">["params"];
  searchParams: PageProps<"/[locale]/observation/manage/lessons/[id]">["searchParams"];
}) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requireObservationUser(requested, "editor");
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const format = await getFormatter();
  const search = await searchParams;
  const [lesson, maps, rubrics] = await Promise.all([loadLesson(access.session, id), loadMaps(access.session), loadRubrics(access.session)]);
  if (!lesson.ok || !maps.ok || !rubrics.ok) return <ObservationUnavailable reason={unavailableReason(lesson, maps, rubrics)} />;
  if (!lesson.value) notFound();
  const current = lesson.value;
  const map = maps.value.find((item) => item.id === current.mapId);
  const rubric = rubrics.value.find((item) => item.id === current.rubricId);
  const canEditFields = current.status === "draft" || access.caps.canManage;
  const locked = current.status !== "draft" || current.firstPublishedAt !== null;
  const { count: observationCount } = await access.session.from("po_observations").select("id", { count: "exact", head: true }).eq("lesson_id", current.id);
  const fixed = locked || (observationCount ?? 0) > 0;

  const mismatch = current.hasVideo ? durationMismatch(current.durationSeconds, current.expectedMinutes) : null;

  const checklist = [
    { key: "map", ok: map?.status === "approved" },
    { key: "rubric", ok: rubric?.status === "approved" },
    { key: "video", ok: current.hasVideo },
    { key: "consent", ok: current.consentConfirmedAt !== null },
    { key: "minors", ok: current.minorsVisible === false },
  ] as const;
  const ready = checklist.every((item) => item.ok);

  return (
    <>
      <BackLink href="/observation/manage">{t("manage.title")}</BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{t("manage.editTitle")}</p>
          <h1 className={`mt-1 ${titleClass}`}>{current.title}</h1>
        </div>
        <Badge tone={LESSON_TONE[current.status]}>{t(`lessonStatus.${current.status}`)}</Badge>
      </div>
      {search.created === "1" && (
        <div className="mt-4">
          <SuccessNotice>{t("manage.created")}</SuccessNotice>
        </div>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="po-lesson-fields">
          <h2 id="po-lesson-fields" className="font-serif text-xl font-medium">
            {t("manage.fieldsTitle")}
          </h2>
          <div className="mt-4">
            {canEditFields ? (
              <LessonForm
                values={{
                  id: current.id,
                  title: current.title,
                  subject: current.subject,
                  grade: current.grade,
                  topic: current.topic,
                  lessonType: current.lessonType,
                  objective: current.objective,
                  description: current.description ?? "",
                  instructions: current.instructions ?? "",
                  mapId: current.mapId ?? "",
                  rubricId: current.rubricId ?? "",
                  expectedMinutes: current.expectedMinutes === null ? "" : String(current.expectedMinutes),
                }}
                maps={await versionOptions(maps.value, access.locale)}
                rubrics={await versionOptions(rubrics.value, access.locale)}
                locked={fixed}
              />
            ) : (
              <p className="text-muted">{t("manage.onlyAdmin")}</p>
            )}
          </div>
        </section>

        <div className="grid gap-8">
          <section aria-labelledby="po-lesson-media" className="grid gap-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <h2 id="po-lesson-media" className="font-serif text-xl font-medium">
              {t("manage.mediaTitle")}
            </h2>
            {current.hasVideo ? (
              <div className="grid gap-2">
                <VideoPlayer src={videoUrl(current.id, current.updatedAt)} poster={current.hasPoster ? posterUrl(current.id, current.updatedAt) : undefined} title={current.title} />
                <p className="text-sm text-muted">
                  {current.durationSeconds !== null && formatTimestamp(current.durationSeconds)}
                  {current.videoSizeBytes !== null && ` · ${format.number(current.videoSizeBytes / 1024 / 1024, { maximumFractionDigits: 1 })} MB`}
                </p>
                {mismatch && (
                  // TD-5: faqat ogohlantirish — e'lonni to'xtatmaydi (Admin tekshiradi).
                  <DraftNotice>
                    {t(mismatch.kind === "short" ? "manage.durationShort" : "manage.durationLong", {
                      video: formatTimestamp(mismatch.videoSeconds),
                      expected: mismatch.expectedMinutes,
                    })}
                  </DraftNotice>
                )}
              </div>
            ) : (
              <p className="text-[0.95rem] text-muted">{t("manage.noVideoYet")}</p>
            )}
            {current.status === "draft" ? (
              <>
                <MediaUpload lessonId={current.id} kind="video" hasFile={current.hasVideo} />
                {current.hasPoster && (
                  <div className="relative aspect-video w-48 overflow-hidden rounded-lg bg-surface-2">
                    <Image src={posterUrl(current.id, current.updatedAt)} alt={t("manage.posterAlt")} fill sizes="12rem" unoptimized className="object-cover" />
                  </div>
                )}
                <MediaUpload lessonId={current.id} kind="poster" hasFile={current.hasPoster} />
              </>
            ) : (
              <p className="text-sm text-muted">{t("manage.mediaLocked")}</p>
            )}
          </section>

          <section aria-labelledby="po-lesson-publish" className="grid gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <h2 id="po-lesson-publish" className="font-serif text-xl font-medium">
              {t("manage.publishTitle")}
            </h2>
            <ul className="grid gap-2">
              {checklist.map((item) => (
                <li key={item.key} className="flex items-start gap-2 text-[0.95rem]">
                  <span aria-hidden="true" className={item.ok ? "text-success" : "text-muted"}>
                    {item.ok ? "✓" : "○"}
                  </span>
                  <span>
                    {t(`manage.checklist.${item.key}`)}
                    <span className="sr-only">: {item.ok ? t("manage.checklist.done") : t("manage.checklist.missing")}</span>
                  </span>
                </li>
              ))}
            </ul>
            {(map?.status === "draft" || rubric?.status === "draft") && <DraftNotice>{t("manage.contentDraft")}</DraftNotice>}

            {access.caps.canManage ? (
              <div className="grid gap-4">
                {current.hasVideo && (
                  <div className="grid gap-2">
                    {!current.consentConfirmedAt && <DraftNotice>{t("manage.minorsNotice")}</DraftNotice>}
                    <p className="text-[0.95rem]">
                      {current.consentConfirmedAt
                        ? t("manage.consentGiven", { date: format.dateTime(new Date(current.consentConfirmedAt), { dateStyle: "medium" }) })
                        : t("manage.consentMissing")}
                    </p>
                    {current.consentConfirmedAt ? (
                      <ConsentButton id={current.id} confirmed={false} label={t("manage.revokeConsent")} pendingLabel={t("manage.saving")} confirmText={t("manage.revokeConfirm")} />
                    ) : (
                      <ConsentButton id={current.id} confirmed label={t("manage.confirmConsent")} pendingLabel={t("manage.saving")} confirmText={t("manage.consentConfirm")} />
                    )}
                  </div>
                )}
                {current.hasVideo && (
                  <div className="grid gap-2">
                    <p className="text-[0.95rem]">
                      {current.minorsVisible === null ? t("manage.minorsUnset") : current.minorsVisible ? t("manage.minorsYes") : t("manage.minorsNo")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {current.minorsVisible !== false && (
                        <MinorsButton id={current.id} visible={false} label={t("manage.markNoMinors")} pendingLabel={t("manage.saving")} confirmText={t("manage.markNoMinorsConfirm")} />
                      )}
                      {current.minorsVisible !== true && (
                        <MinorsButton id={current.id} visible label={t("manage.markMinors")} pendingLabel={t("manage.saving")} confirmText={t("manage.markMinorsConfirm")} />
                      )}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {current.status !== "published" && (
                    <LessonStatusButton id={current.id} status="published" label={t("manage.publish")} pendingLabel={t("manage.saving")} tone="primary" confirmText={t("manage.publishConfirm")} disabled={!ready} />
                  )}
                  {current.status === "published" && (
                    <LessonStatusButton id={current.id} status="archived" label={t("manage.archive")} pendingLabel={t("manage.saving")} tone="danger" confirmText={t("manage.archiveConfirm")} />
                  )}
                  {current.status === "archived" && current.firstPublishedAt === null && (observationCount ?? 0) === 0 && (
                    <LessonStatusButton id={current.id} status="draft" label={t("manage.toDraft")} pendingLabel={t("manage.saving")} />
                  )}
                </div>
                {!ready && current.status !== "published" && <p className="text-sm text-muted">{t("manage.notReady")}</p>}
              </div>
            ) : (
              <p className="text-sm text-muted">{t("manage.expertPublish")}</p>
            )}
            {observationCount !== null && observationCount > 0 && <p className="text-sm text-muted">{t("manage.observations", { count: observationCount })}</p>}
          </section>
        </div>
      </div>
    </>
  );
}
