import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExpertReviewPanel } from "@/components/linguistics/expert-review";
import { RevisionHistory } from "@/components/linguistics/revision-history";
import { ContentActions, LectureEditor, ReviewStatusNote } from "@/components/linguistics/editors";
import { MediaManager } from "@/components/linguistics/media-manager";
import { BackLink, LinguisticsNav, linkClass, Notice, openButtonClass, pageClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadLecture, loadLectureOptions, loadSectionCatalog, requireLinguisticsUser, sectionOptions } from "@/lib/linguistics/server";
import { loadLectureMedia } from "@/lib/linguistics/media";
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
  // Ota mavzu tanlash — faqat shu yozuvdagi mavzular: avval mavzu (yozuvi), keyin ro'yxat.
  const requestedScript = isScript(search.script) ? search.script : "latn";
  const loaded = isNew ? null : await loadLecture(access.session, id);
  const lectureScript = loaded && loaded.ok && loaded.value ? loaded.value.script : requestedScript;
  const [options, catalog, media] = await Promise.all([
    loadLectureOptions(access.session, lectureScript),
    loadSectionCatalog(access.session, access.locale),
    isNew ? [] : loadLectureMedia(access.session, id),
  ]);
  if ((loaded && !loaded.ok) || !options.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const lecture = loaded && loaded.ok ? loaded.value : null;
  if (!isNew && !lecture) notFound();
  const readOnly = lecture !== null && lecture.status !== "draft";
  const script = lectureScript;
  const sections = sectionOptions(catalog.value);
  // Yangi mavzu: bo'lim sahifadan berilgan bo'lsa (faol bo'lsa) — o'sha, aks holda birinchi faol bo'lim.
  const active = sections.filter((section) => section.status === "active");
  const presetSection = active.find((section) => section.code === search.section)?.code ?? active[0]?.code ?? "";
  const hasChildren = lecture !== null && options.value.some((option) => option.parentId === lecture.id);
  // «Kichik mavzu qo'shish» havolasidan: ota mavzu — shu bo'limdagi yuqori darajali mavzu bo'lsa.
  const presetParent = isNew ? (options.value.find((option) => option.id === search.parent && option.parentId === null && option.section === presetSection)?.id ?? null) : null;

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
        {search.restored && <Notice>{t("history.restored")}</Notice>}
        {lecture?.status === "review" ? <ReviewStatusNote /> : readOnly && <p className="text-muted">{t("form.readonly")}</p>}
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
            {lecture.parentId === null && (
              <Link href={{ pathname: "/linguistics/manage/lectures/new", query: { section: lecture.section, parent: lecture.id } }} className={linkClass}>
                {t("form.addSubtopic")}
              </Link>
            )}
          </p>
        )}
      </div>
      <div className="mt-6">
        <LectureEditor
          key={lecture ? `${lecture.id}-${lecture.status}-${String(search.restored ?? "")}` : "new"}
          locale={access.locale}
          readOnly={readOnly}
          sections={sections}
          lectures={options.value}
          hasChildren={hasChildren}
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
                  parentId: lecture.parentId,
                  script,
                }
              : { script, section: presetSection, title: "", body: "", position: 0, objective: "", sourceType: "expert", sourceRef: "", code: null, parentId: presetParent }
          }
        />
      </div>
      {lecture && (
        <div className="mt-10 border-t border-line pt-6">
          <MediaManager lectureId={lecture.id} items={media} editable={lecture.status === "draft"} locale={access.locale} />
        </div>
      )}
      {lecture && (
        <div className="mt-10 grid gap-6 border-t border-line pt-6">
          <ExpertReviewPanel kind="lecture" id={lecture.id} status={lecture.status} review={lecture.expertReview} userId={access.userId} isExpert={access.isExpert} />
          <RevisionHistory session={access.session} locale={access.locale} kind="lecture" id={lecture.id} restoreFrom={lecture.status === "draft" ? lecture.revision : null} />
          <ContentActions locale={access.locale} kind="lecture" id={lecture.id} status={lecture.status} canManage={access.canManage} canDelete={lecture.status === "draft" && lecture.firstPublishedAt === null} />
        </div>
      )}
    </>
  );
}
