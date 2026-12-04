import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ContentActions, ExerciseEditor } from "@/components/linguistics/editors";
import { LinguisticsNav, Notice, pageClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadExercise, loadExerciseKey, requireLinguisticsUser } from "@/lib/linguistics/server";
import { isUuid, PLACEHOLDER_ID } from "@/lib/linguistics/shared";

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
  const [loaded, key] = isNew ? [null, null] : await Promise.all([loadExercise(access.session, id), loadExerciseKey(access.session, id)]);
  if ((loaded && !loaded.ok) || (key && !key.ok)) return <LinguisticsUnavailable />;
  const exercise = loaded && loaded.ok ? loaded.value : null;
  if (!isNew && !exercise) notFound();
  const readOnly = exercise !== null && exercise.status !== "draft";

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <Link href="/linguistics/manage" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("form.back")}
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{isNew ? t("form.newExercise") : t("form.editExercise")}</h1>
        {exercise && <StatusBadge status={exercise.status} />}
      </div>
      <div className="mt-6 grid gap-4">
        {search.created === "1" && <Notice>{t("form.created")}</Notice>}
        {readOnly && <p className="text-muted">{t("form.readonly")}</p>}
      </div>
      <div className="mt-6">
        <ExerciseEditor
          key={exercise ? `${exercise.id}-${exercise.status}` : "new"}
          locale={access.locale}
          readOnly={readOnly}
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
                }
              : { section: "phonetics", kind: "single", prompt: "", options: [], answer: null, explanation: "", difficulty: 1, sourceType: "expert", sourceRef: "", audience: "practice" }
          }
        />
      </div>
      {exercise && (
        <div className="mt-10 border-t border-line pt-6">
          <ContentActions locale={access.locale} kind="exercise" id={exercise.id} status={exercise.status} canManage={access.canManage} canDelete={exercise.status === "draft" && exercise.firstPublishedAt === null} />
        </div>
      )}
    </>
  );
}
