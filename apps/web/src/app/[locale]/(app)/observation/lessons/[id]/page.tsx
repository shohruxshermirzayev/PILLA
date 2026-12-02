import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { StartForm } from "@/components/observation/start-form";
import { BackLink, Badge, Chevron, DraftNotice, OBSERVATION_TONE, pageClass, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { Workspace } from "@/components/observation/workspace";
import { Link } from "@/i18n/navigation";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadLesson, loadMap, loadMyObservationForLesson, loadNotes, loadSubmissions, type Lesson } from "@/lib/observation/server";
import { formatTimestamp, isUuid, pickText, posterUrl, videoUrl, PLACEHOLDER_ID } from "@/lib/observation/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.lesson.metaTitle")} — ${t("Common.brand")}` };
}

/** Dars sahifasi: topshiriq va (boshlangan bo'lsa) kuzatuv ish joyi. */
export default async function LessonPage({ params }: PageProps<"/[locale]/observation/lessons/[id]">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={5} label={t("loading")} />}>
        <LessonView params={params} />
      </Suspense>
    </div>
  );
}

async function LessonView({ params }: { params: PageProps<"/[locale]/observation/lessons/[id]">["params"] }) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requireObservationUser(requested);
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const [lesson, observation] = await Promise.all([loadLesson(access.session, id), loadMyObservationForLesson(access.session, access.caps.userId, id)]);
  if (!lesson.ok || !observation.ok) return <ObservationUnavailable />;
  // Talabaga faqat e'lon qilingan dars; arxivdagi — faqat unda ishi bo'lsa (natijalar sahifasiga).
  if (!lesson.value || (lesson.value.status !== "published" && !observation.value)) notFound();
  const current = lesson.value;
  const mine = observation.value;
  if (current.status !== "published" && mine) {
    return (
      <>
        <BackLink href="/observation">{t("nav.home")}</BackLink>
        <h1 className={`mt-4 ${titleClass}`}>{current.title}</h1>
        <p className="mt-4 max-w-[62ch] text-muted">{t("lesson.closed")}</p>
        <Link href={`/observation/results/${mine.id}`} className="mt-4 inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">
          {t("lesson.openResults")}
        </Link>
      </>
    );
  }
  if (!current.mapId) return <ObservationUnavailable />;
  const map = await loadMap(access.session, current.mapId);
  if (!map.ok || !map.value) return <ObservationUnavailable />;

  const header = (
    <>
      <BackLink href="/observation">{t("nav.home")}</BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">
            {t("library.gradeValue", { grade: current.grade })}, {current.subject} · {t(`lessonTypes.${current.lessonType}`)}
            {current.durationSeconds !== null && ` · ${formatTimestamp(current.durationSeconds)}`}
          </p>
          <h1 className={`mt-1 ${titleClass}`}>{current.title}</h1>
        </div>
        {mine && <Badge tone={OBSERVATION_TONE[mine.status]}>{t(`observationStatus.${mine.status}`)}</Badge>}
      </div>
    </>
  );

  if (!mine) {
    return (
      <>
        {header}
        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <LessonBrief lesson={current} />
          <aside className="grid content-start gap-4 rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-serif text-xl font-medium">{t("lesson.howTitle")}</h2>
            <ul className="grid gap-2 text-[0.95rem] leading-relaxed text-muted">
              <li>{t("lesson.how1")}</li>
              <li>{t("lesson.how2", { count: map.value.structure.sections.length })}</li>
              <li>{t("lesson.how3")}</li>
            </ul>
            {map.value.status !== "approved" && <DraftNotice>{t("lesson.mapDraft")}</DraftNotice>}
            <StartForm lessonId={current.id} />
          </aside>
        </div>
      </>
    );
  }

  const [notes, submissions] = await Promise.all([loadNotes(access.session, mine.id), mine.status === "returned" ? loadSubmissions(access.session, mine.id) : Promise.resolve(null)]);
  if (!notes.ok || (submissions && !submissions.ok)) return <ObservationUnavailable />;
  const feedback = submissions && submissions.ok ? submissions.value[0]?.reviews[0] : undefined;

  return (
    <>
      {header}
      <details className="group mt-4 rounded-2xl border border-line bg-surface">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium sm:px-5 [&::-webkit-details-marker]:hidden">
          {t("lesson.taskToggle")}
          <Chevron />
        </summary>
        <div className="border-t border-line px-4 py-4 sm:px-5">
          <LessonBrief lesson={current} compact />
        </div>
      </details>
      {mine.status === "returned" && feedback && (
        <section aria-labelledby="po-returned" className="mt-4 rounded-2xl border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_6%,transparent)] p-4 sm:p-5">
          <h2 id="po-returned" className="font-medium">
            {t("lesson.returnedTitle")}
          </h2>
          {feedback.improvements && <p className="mt-2 text-[0.95rem] leading-relaxed whitespace-pre-line">{feedback.improvements}</p>}
          {feedback.recommendations && <p className="mt-2 text-[0.95rem] leading-relaxed whitespace-pre-line text-muted">{feedback.recommendations}</p>}
          <Link href={`/observation/results/${mine.id}`} className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline">
            {t("lesson.openResults")}
          </Link>
        </section>
      )}
      {(mine.status === "submitted" || mine.status === "graded") && (
        <div role="status" className="mt-4 rounded-2xl border border-line bg-surface-2 p-4 text-[0.95rem] sm:p-5">
          {t(mine.status === "submitted" ? "lesson.submittedNotice" : "lesson.gradedNotice")}{" "}
          <Link href={`/observation/results/${mine.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
            {t("lesson.openResults")}
          </Link>
        </div>
      )}
      <div className="mt-6">
        <Workspace
          observationId={mine.id}
          status={mine.status}
          lessonTitle={current.title}
          videoSrc={current.hasVideo ? videoUrl(current.id, current.updatedAt) : null}
          posterSrc={current.hasPoster ? posterUrl(current.id, current.updatedAt) : undefined}
          initialPosition={mine.lastPositionSeconds}
          map={map.value.structure}
          initialAnswers={mine.answers}
          initialNotes={notes.value}
        />
      </div>
      <p className="mt-8 text-sm text-muted">{t("lesson.mapVersion", { title: pickText(map.value.title, access.locale), version: map.value.version })}</p>
    </>
  );
}

async function LessonBrief({ lesson, compact = false }: { lesson: Lesson; compact?: boolean }) {
  const t = await getTranslations("Observation.lesson");
  const rows: [string, string | null][] = [
    [t("topic"), lesson.topic],
    [t("objective"), lesson.objective],
    [t("description"), lesson.description],
    [t("instructions"), lesson.instructions],
  ];
  return (
    <dl className={`grid ${compact ? "gap-3" : "gap-5"}`}>
      {rows
        .filter((row): row is [string, string] => Boolean(row[1]))
        .map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm font-medium text-muted">{label}</dt>
            <dd className="mt-1 max-w-[70ch] text-[1.02rem] leading-relaxed whitespace-pre-line">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
