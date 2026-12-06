import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExpertReviewPanel } from "@/components/linguistics/expert-review";
import { RevisionHistory } from "@/components/linguistics/revision-history";
import { ReviewStatusNote } from "@/components/linguistics/editors";
import { EssayTaskEditor, EssayTaskStatusActions } from "@/components/linguistics/essays";
import { BackLink, LinguisticsNav, Notice, openButtonClass, pageClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadEssayTaskForEdit } from "@/lib/linguistics/essays";
import { loadLectureOptions, loadSectionCatalog, requireLinguisticsUser, sectionOptions } from "@/lib/linguistics/server";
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

/** Yozma topshiriq muharriri: qoralama — Admin va biriktirilgan Expert; nashr — Admin. */
export default async function LinguisticsEssayTaskEditorPage({ params, searchParams }: PageProps<"/[locale]/linguistics/manage/essays/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/linguistics/manage/essays/[id]">["params"];
  searchParams: PageProps<"/[locale]/linguistics/manage/essays/[id]">["searchParams"];
}) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const isNew = id === "new";
  if (!isNew && !isUuid(id)) notFound();
  const t = await getTranslations("Linguistics");
  const search = await searchParams;
  const [loaded, catalog] = await Promise.all([
    isNew ? Promise.resolve({ ok: true as const, value: null }) : loadEssayTaskForEdit(access.session, id),
    loadSectionCatalog(access.session, access.locale),
  ]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const script = loaded.value?.task.script ?? (isScript(search.script) ? search.script : "latn");
  const lectures = await loadLectureOptions(access.session, script);
  if (!lectures.ok) return <LinguisticsUnavailable />;
  const sections = sectionOptions(catalog.value);
  const active = sections.filter((section) => section.status === "active");
  // Yangi topshiriq: berilgan faol bo'lim, aks holda «Matn va nutq madaniyati» (faol bo'lsa) yoki birinchi faol bo'lim.
  const presetSection = active.find((section) => section.code === search.section)?.code ?? active.find((section) => section.code === "text")?.code ?? active[0]?.code ?? "";
  if (!isNew && !loaded.value) notFound();
  const task = loaded.value?.task ?? null;
  const readOnly = task !== null && task.status !== "draft";

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <BackLink href="/linguistics/manage">
        {t("form.back")}
      </BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{isNew ? t("essays.form.new") : t("essays.form.edit")}</h1>
        {task && <StatusBadge status={task.status} />}
      </div>
      <div className="mt-6 grid gap-4">
        {search.created === "1" && <Notice>{t("form.created")}</Notice>}
        <EditorScriptInfo script={script} origin={task?.origin ?? "original"} variantOf={task?.variantOf ?? null} kind="essay_task" id={task?.id ?? null} />
        <p className="max-w-[64ch] text-sm text-muted">{t("essays.form.intro")}</p>
        {search.restored && <Notice>{t("history.restored")}</Notice>}
        {task?.status === "review" ? <ReviewStatusNote /> : readOnly && <p className="text-muted">{t("essays.form.readonly")}</p>}
        {task && task.status !== "draft" && (
          <p>
            <Link href={`/linguistics/essays/${task.id}`} className={openButtonClass}>
              {t("essays.form.studentView")}
            </Link>
          </p>
        )}
      </div>
      <div className="mt-6">
        <EssayTaskEditor
          key={task ? `${task.id}-${task.status}-${String(search.restored ?? "")}` : "new"}
          locale={access.locale}
          readOnly={readOnly}
          lectures={lectures.value}
          sections={sections}
          values={
            task
              ? {
                  id: task.id,
                  revision: task.revision,
                  section: task.section,
                  lectureId: task.lectureId,
                  title: task.title,
                  prompt: task.prompt,
                  criteria: task.criteria,
                  minWords: task.minWords,
                  maxWords: task.maxWords,
                  script,
                }
              : { script, section: presetSection, lectureId: null, title: "", prompt: "", criteria: "", minWords: 50, maxWords: 600 }
          }
        />
      </div>
      {task && (
        <div className="mt-10 grid gap-6 border-t border-line pt-6">
          <ExpertReviewPanel kind="essay_task" id={task.id} status={task.status} review={task.expertReview} userId={access.userId} isExpert={access.isExpert} />
          <RevisionHistory session={access.session} locale={access.locale} kind="essay_task" id={task.id} restoreFrom={task.status === "draft" ? task.revision : null} />
          <EssayTaskStatusActions
            locale={access.locale}
            id={task.id}
            status={task.status}
            canManage={access.canManage}
            canDelete={task.status === "draft" && task.publishedAt === null && (loaded.value?.answers ?? 0) === 0}
          />
        </div>
      )}
    </>
  );
}
