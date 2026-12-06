import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExpertReviewPanel } from "@/components/linguistics/expert-review";
import { RevisionHistory } from "@/components/linguistics/revision-history";
import { ContentActions, ExerciseEditor, ReviewStatusNote } from "@/components/linguistics/editors";
import { BackLink, LinguisticsNav, Notice, pageClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { loadExercise, loadExerciseKey, loadLectureOptions, loadSectionCatalog, requireLinguisticsUser, sectionOptions } from "@/lib/linguistics/server";
import { isUuid, PLACEHOLDER_ID } from "@/lib/linguistics/shared";
import { EditorScriptInfo } from "@/components/linguistics/script";
import { isScript } from "@/lib/linguistics/scripts";

export function generateStaticParams() {
  return [{ id: "new" }, { id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.manage.title")} — ${t("Common.brand")}` };
}

/** Mashq muharriri: variantlar, to'g'ri javob (faqat tahrirlovchiga ko'rinadi), izoh, qiyinlik va manba belgisi. */
export default async function LinguisticsExerciseEditorPage({ params, searchParams }: PageProps<"/[locale]/linguistics/manage/exercises/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({ params, searchParams }: { params: PageProps<"/[locale]/linguistics/manage/exercises/[id]">["params"]; searchParams: PageProps<"/[locale]/linguistics/manage/exercises/[id]">["searchParams"] }) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const search = await searchParams;
  const isNew = id === "new";
  if (!isNew && !isUuid(id)) notFound();
  const [loaded, key, catalog] = await Promise.all([
    isNew ? null : loadExercise(access.session, id),
    isNew ? null : loadExerciseKey(access.session, id),
    loadSectionCatalog(access.session, access.locale),
  ]);
  // Mavzu tanlash — faqat mashq yozuvidagi mavzular (yangi mashq — `?script=` yoki amaldagi lotin).
  const script = (loaded && loaded.ok ? loaded.value?.script : null) ?? (isScript(search.script) ? search.script : "latn");
  const lectures = await loadLectureOptions(access.session, script);
  if ((loaded && !loaded.ok) || (key && !key.ok) || !lectures.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const sections = sectionOptions(catalog.value);
  const active = sections.filter((section) => section.status === "active");
  // Yangi mashq mavzu sahifasidan ochilsa — bo'lim va mavzu oldindan tanlanadi.
  const presetLecture = isNew && isUuid(search.lecture) ? (lectures.value.find((lecture) => lecture.id === search.lecture) ?? null) : null;
  const presetSection = presetLecture?.section ?? active.find((section) => section.code === search.section)?.code ?? active[0]?.code ?? "";
  const exercise = loaded && loaded.ok ? loaded.value : null;
  if (!isNew && !exercise) notFound();
  const readOnly = exercise !== null && exercise.status !== "draft";

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <BackLink href="/linguistics/manage">
        {t("form.back")}
      </BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{isNew ? t("form.newExercise") : t("form.editExercise")}</h1>
        {exercise && <StatusBadge status={exercise.status} />}
      </div>
      <div className="mt-6 grid gap-4">
        {search.created === "1" && <Notice>{t("form.created")}</Notice>}
        <EditorScriptInfo script={script} origin={exercise?.origin ?? "original"} variantOf={exercise?.variantOf ?? null} kind="exercise" id={exercise?.id ?? null} />
        {search.restored && <Notice>{t("history.restored")}</Notice>}
        {exercise?.status === "review" ? <ReviewStatusNote /> : readOnly && <p className="text-muted">{t("form.readonly")}</p>}
      </div>
      <div className="mt-6">
        <ExerciseEditor
          key={exercise ? `${exercise.id}-${exercise.status}-${String(search.restored ?? "")}` : "new"}
          locale={access.locale}
          readOnly={readOnly}
          lectures={lectures.value}
          sections={sections}
          values={
            exercise
              ? {
                  id: exercise.id,
                  revision: exercise.revision,
                  section: exercise.section,
                  kind: exercise.kind,
                  prompt: exercise.prompt,
                  options: exercise.match ?? exercise.options,
                  answer: key && key.ok ? key.value : null,
                  explanation: exercise.explanation,
                  difficulty: exercise.difficulty,
                  sourceType: exercise.sourceType,
                  sourceRef: exercise.sourceRef,
                  audience: exercise.audience,
                  lectureId: exercise.lectureId,
                  code: exercise.code,
                  script,
                }
              : {
                  script,
                  section: presetSection,
                  kind: "single",
                  prompt: "",
                  options: [],
                  answer: null,
                  explanation: "",
                  difficulty: 1,
                  sourceType: "expert",
                  sourceRef: "",
                  audience: "practice",
                  lectureId: presetLecture?.id ?? null,
                  code: null,
                }
          }
        />
      </div>
      {exercise && (
        <div className="mt-10 grid gap-6 border-t border-line pt-6">
          <ExpertReviewPanel kind="exercise" id={exercise.id} status={exercise.status} review={exercise.expertReview} userId={access.userId} isExpert={access.isExpert} />
          <RevisionHistory session={access.session} locale={access.locale} kind="exercise" id={exercise.id} restoreFrom={exercise.status === "draft" ? exercise.revision : null} />
          <ContentActions locale={access.locale} kind="exercise" id={exercise.id} status={exercise.status} canManage={access.canManage} canDelete={exercise.status === "draft" && exercise.firstPublishedAt === null} />
        </div>
      )}
    </>
  );
}
