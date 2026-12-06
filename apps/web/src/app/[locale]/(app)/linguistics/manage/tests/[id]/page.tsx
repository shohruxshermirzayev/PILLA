import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExpertReviewPanel } from "@/components/linguistics/expert-review";
import { ContentActions, ReviewStatusNote } from "@/components/linguistics/editors";
import { RevisionHistory } from "@/components/linguistics/revision-history";
import { TestEditor } from "@/components/linguistics/tests";
import { BackLink, LinguisticsNav, Notice, pageClass, sectionTitleClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { loadSectionCatalog, loadTestEditor, loadTestStats, requireLinguisticsUser, sectionOptions, type TestStats } from "@/lib/linguistics/server";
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

/** Sinov muharriri: qoralama — Admin va biriktirilgan Expert; nashr va statistika — Admin. */
export default async function LinguisticsTestEditorPage({ params, searchParams }: PageProps<"/[locale]/linguistics/manage/tests/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({ params, searchParams }: { params: PageProps<"/[locale]/linguistics/manage/tests/[id]">["params"]; searchParams: PageProps<"/[locale]/linguistics/manage/tests/[id]">["searchParams"] }) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const search = await searchParams;
  const isNew = id === "new";
  if (!isNew && !isUuid(id)) notFound();
  const [loaded, catalog] = await Promise.all([
    loadTestEditor(access.session, isNew ? null : id, isScript(search.script) ? search.script : "latn"),
    loadSectionCatalog(access.session, access.locale),
  ]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const sections = sectionOptions(catalog.value);
  const { test, items, exercises, lectures } = loaded.value;
  const presetLecture = isNew && isUuid(search.lecture) ? (lectures.find((lecture) => lecture.id === search.lecture) ?? null) : null;
  const presetSection = presetLecture?.section ?? sections.find((section) => section.status === "active" && section.code === search.section)?.code ?? null;
  if (!isNew && !test) notFound();
  const readOnly = test !== null && test.status !== "draft";
  const script = test?.script ?? (isScript(search.script) ? search.script : "latn");
  // Qoralama sinovdagi, lekin endi nashr qilinmagan mashqlar ro'yxatda yo'q — saqlanganda chiqib ketadi (ogohlantirish).
  const available = new Set(exercises.map((exercise) => exercise.id));
  const missing = items.filter((item) => !available.has(item)).length;
  const stats = test && access.canManage && test.status !== "draft" ? await loadTestStats(access.session, test.id) : null;
  if (stats && !stats.ok) return <LinguisticsUnavailable />;

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <BackLink href="/linguistics/manage">
        {t("form.back")}
      </BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{isNew ? t("testForm.newTest") : t("testForm.editTest")}</h1>
        {test && <StatusBadge status={test.status} />}
      </div>
      <div className="mt-6 grid gap-4">
        {search.created === "1" && <Notice>{t("form.created")}</Notice>}
        <EditorScriptInfo script={script} origin={test?.origin ?? "original"} variantOf={test?.variantOf ?? null} kind="test" id={test?.id ?? null} />
        {search.restored && <Notice>{t("history.restored")}</Notice>}
        {test?.status === "review" ? <ReviewStatusNote /> : readOnly && <p className="text-muted">{t("testForm.readonly")}</p>}
        {!readOnly && missing > 0 && <Notice tone="info">{t("testForm.missing", { count: missing })}</Notice>}
      </div>
      <div className="mt-6">
        <TestEditor
          key={test ? `${test.id}-${test.status}-${String(search.restored ?? "")}` : "new"}
          locale={access.locale}
          readOnly={readOnly}
          sections={sections}
          exercises={readOnly ? exercises.filter((exercise) => items.includes(exercise.id)) : exercises}
          lectures={lectures}
          values={
            test
              ? {
                  id: test.id,
                  revision: test.revision,
                  title: test.title,
                  description: test.description,
                  purpose: test.purpose,
                  timeLimit: test.timeLimit,
                  items,
                  section: test.section,
                  lectureId: test.lectureId,
                  code: test.code,
                  script,
                }
              : { script, title: "", description: "", purpose: "practice", timeLimit: null, items: [], section: presetSection, lectureId: presetLecture?.id ?? null, code: null }
          }
        />
      </div>
      {test && (
        <div className="mt-10 grid gap-6 border-t border-line pt-6">
          <ExpertReviewPanel kind="test" id={test.id} status={test.status} review={test.expertReview} userId={access.userId} isExpert={access.isExpert} />
          <RevisionHistory session={access.session} locale={access.locale} kind="test" id={test.id} restoreFrom={test.status === "draft" ? test.revision : null} />
          <ContentActions locale={access.locale} kind="test" id={test.id} status={test.status} canManage={access.canManage} canDelete={test.status === "draft" && test.firstPublishedAt === null} />
        </div>
      )}
      {stats && stats.ok && <Stats stats={stats.value} />}
    </>
  );
}

async function Stats({ stats }: { stats: TestStats }) {
  const t = await getTranslations("Linguistics");
  return (
    <section aria-labelledby="lg-stats" className="mt-12">
      <h2 id="lg-stats" className={sectionTitleClass}>
        {t("testStats.title")}
      </h2>
      <dl className="mt-4 grid gap-3 sm:grid-cols-3">
        {[
          [t("testStats.submitted"), String(stats.submitted)],
          [t("testStats.students"), String(stats.students)],
          [t("testStats.average"), stats.averagePercent === null ? "—" : `${stats.averagePercent}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-surface px-4 py-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {stats.inProgress > 0 && <p className="mt-3 text-sm text-muted">{t("testStats.inProgress", { count: stats.inProgress })}</p>}
      {stats.items.length > 0 && (
        <div className="mt-6 max-w-full overflow-x-auto rounded-xl border border-line">
          <table className="w-full border-collapse text-left text-[0.95rem]">
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {t("testStats.question")}
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {t("testStats.correct")}
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.items.map((item) => (
                <tr key={item.exerciseId} className="border-t border-line">
                  <td className="px-4 py-2.5">
                    <span className="text-muted">{item.position}. </span>
                    <span className="break-words">{item.prompt.length > 120 ? `${item.prompt.slice(0, 120)}…` : item.prompt}</span>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums whitespace-nowrap">{t("testStats.correctOf", { correct: item.correct, total: stats.submitted })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
