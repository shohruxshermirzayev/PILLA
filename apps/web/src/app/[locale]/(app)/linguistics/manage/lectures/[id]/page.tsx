import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExpertReviewPanel } from "@/components/linguistics/expert-review";
import { RevisionHistory } from "@/components/linguistics/revision-history";
import { ContentActions, LectureEditor } from "@/components/linguistics/editors";
import { BackLink, LinguisticsNav, Notice, openButtonClass, pageClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadLecture, requireLinguisticsUser } from "@/lib/linguistics/server";
import { isSection, isUuid, PLACEHOLDER_ID } from "@/lib/linguistics/shared";
import { EditorScriptInfo } from "@/components/linguistics/script";
import { isScript } from "@/lib/linguistics/scripts";

export function generateStaticParams() {
  return [{ id: "new" }, { id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.manage.title")} — ${t("Common.brand")}` };
}

/** Ma'ruza muharriri: `new` — yangi qoralama, aks holda mavjud ma'ruza (tahrirlash faqat qoralamada). */
export default async function LinguisticsLectureEditorPage({ params, searchParams }: PageProps<"/[locale]/linguistics/manage/lectures/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({ params, searchParams }: { params: PageProps<"/[locale]/linguistics/manage/lectures/[id]">["params"]; searchParams: PageProps<"/[locale]/linguistics/manage/lectures/[id]">["searchParams"] }) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const search = await searchParams;
  const isNew = id === "new";
  if (!isNew && !isUuid(id)) notFound();
  const loaded = isNew ? null : await loadLecture(access.session, id);
  if (loaded && !loaded.ok) return <LinguisticsUnavailable />;
  const lecture = loaded && loaded.ok ? loaded.value : null;
  if (!isNew && !lecture) notFound();
  const readOnly = lecture !== null && lecture.status !== "draft";
  const script = lecture?.script ?? (isScript(search.script) ? search.script : "latn");

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <BackLink href="/linguistics/manage">
        {t("form.back")}
      </BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{isNew ? t("form.newLecture") : t("form.editLecture")}</h1>
        {lecture && <StatusBadge status={lecture.status} />}
      </div>
      <div className="mt-6 grid gap-4">
        {search.created === "1" && <Notice>{t("form.created")}</Notice>}
        {search.variant === "1" && <Notice>{t("script.coverage.created")}</Notice>}
        <EditorScriptInfo script={script} origin={lecture?.origin ?? "original"} variantOf={lecture?.variantOf ?? null} kind="lecture" id={lecture?.id ?? null} />
        {readOnly && <p className="text-muted">{t("form.readonly")}</p>}
        {lecture && (
          <p className="flex flex-wrap gap-3">
            <Link href={`/linguistics/lectures/${lecture.id}`} className={openButtonClass}>
              {t("form.preview")}
            </Link>
            <Link href={{ pathname: "/linguistics/manage/exercises/new", query: { lecture: lecture.id, section: lecture.section, script: lecture.script } }} className={openButtonClass}>
              {t("form.addTopicExercise")}
            </Link>
            <Link href={{ pathname: "/linguistics/manage/tests/new", query: { lecture: lecture.id, section: lecture.section, script: lecture.script } }} className={openButtonClass}>
              {t("form.addTopicTest")}
            </Link>
          </p>
        )}
      </div>
      <div className="mt-6">
        <LectureEditor
          key={lecture ? `${lecture.id}-${lecture.status}` : "new"}
          locale={access.locale}
          readOnly={readOnly}
          values={
            lecture
              ? {
                  id: lecture.id,
                  revision: lecture.revision,
                  section: lecture.section,
                  title: lecture.title,
                  body: lecture.body,
                  position: lecture.position,
                  objective: lecture.objective,
                  sourceType: lecture.sourceType,
                  sourceRef: lecture.sourceRef,
                  code: lecture.code,
                  script,
                }
              : { script, section: isSection(search.section) ? search.section : "alphabet", title: "", body: "", position: 0, objective: "", sourceType: "expert", sourceRef: "", code: null }
          }
        />
      </div>
      {lecture && (
        <div className="mt-10 grid gap-6 border-t border-line pt-6">
          <ExpertReviewPanel kind="lecture" id={lecture.id} status={lecture.status} review={lecture.expertReview} userId={access.userId} isExpert={access.isExpert} />
          <RevisionHistory session={access.session} kind="lecture" id={lecture.id} />
          <ContentActions locale={access.locale} kind="lecture" id={lecture.id} status={lecture.status} canManage={access.canManage} canDelete={lecture.status === "draft" && lecture.firstPublishedAt === null} />
        </div>
      )}
    </>
  );
}
