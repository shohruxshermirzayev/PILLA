import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ReorderButtons } from "@/components/linguistics/editors";
import { ExpertReviewedMark } from "@/components/linguistics/expert-review";
import { LinguisticsNav, Notice, OpenLink, pageClass, primaryButton, quietButton, sectionTitleClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadEssayManageList } from "@/lib/linguistics/essays";
import { type Exercise, type Lecture, loadManageList, loadSectionCatalog, requireLinguisticsUser, sectionOptions } from "@/lib/linguistics/server";
import { groupBySection, sectionTitle } from "@/lib/linguistics/sections";
import { CONTENT_STATUSES, type ContentStatus, nestTopics } from "@/lib/linguistics/shared";
import { ManageScriptTabs, ScriptStatus } from "@/components/linguistics/script";
import { isScript } from "@/lib/linguistics/scripts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.manage.title")} — ${t("Common.brand")}` };
}

/** Kontent boshqaruvi: Admin va L moduliga biriktirilgan Expert (qoralama); nashr — Admin (D-62). */
export default async function LinguisticsManagePage({ params, searchParams }: PageProps<"/[locale]/linguistics/manage">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <Manage params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Manage({ params, searchParams }: { params: PageProps<"/[locale]/linguistics/manage">["params"]; searchParams: PageProps<"/[locale]/linguistics/manage">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const search = await searchParams;
  // Ro'yxat bitta yozuv bo'yicha (yozuvlar aralashmaydi); standart — tanlangan o'quv yozuvi.
  const script = isScript(search.script) ? search.script : access.script;
  const [loaded, essays, catalog] = await Promise.all([
    loadManageList(access.session, script),
    loadEssayManageList(access.session, script),
    loadSectionCatalog(access.session, access.locale),
  ]);
  if (!loaded.ok || !essays.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const sections = sectionOptions(catalog.value);
  // Holat filtri (masalan, «Ekspert ko'rigida» — ko'rib chiqilishi kerak bo'lganlar). Filtr bo'lsa tartib tugmalari yo'q:
  // qisman ro'yxatda tartib noto'g'ri hisoblanardi.
  const filter = CONTENT_STATUSES.includes(search.status as ContentStatus) ? (search.status as ContentStatus) : null;
  const pick = <T extends { status: ContentStatus }>(items: T[]) => (filter ? items.filter((item) => item.status === filter) : items);
  const lectures = pick(loaded.value.lectures);
  const exercises = pick(loaded.value.exercises);
  const tests = pick(loaded.value.tests);
  const essayTasks = pick(essays.value);
  const all = loaded.value;
  // Ekspert ko'rmagan qoralamalar (nashrdan oldin ko'rib chiqilishi kerak) — Admin va Expert uchun yo'l-yo'riq.
  const unreviewed = [...all.lectures, ...all.exercises, ...all.tests, ...essays.value].filter((item) => (item.status === "draft" || item.status === "review") && !item.expertReview).length;
  const canReorder = access.canManage && filter === null;

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className={titleClass}>{t("manage.title")}</h1>
          <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("manage.intro")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={{ pathname: "/linguistics/manage/lectures/new", query: { script } }} className={primaryButton}>
            {t("manage.newLecture")}
          </Link>
          <Link href={{ pathname: "/linguistics/manage/exercises/new", query: { script } }} className={quietButton}>
            {t("manage.newExercise")}
          </Link>
          <Link href={{ pathname: "/linguistics/manage/tests/new", query: { script } }} className={quietButton}>
            {t("manage.newTest")}
          </Link>
          <Link href={{ pathname: "/linguistics/manage/essays/new", query: { script } }} className={quietButton}>
            {t("essays.manage.new")}
          </Link>
          <Link href="/linguistics/manage/scripts" className={quietButton}>
            {t("script.coverage.link")}
          </Link>
          {access.canManage && (
            <>
              <Link href="/linguistics/manage/sections" className={quietButton}>
                {t("sectionsAdmin.link")}
              </Link>
              <Link href="/linguistics/manage/progress" className={quietButton}>
                {t("monitor.link")}
              </Link>
            </>
          )}
        </div>
      </header>
      <ManageScriptTabs current={script} href="/linguistics/manage" />
      <ScriptStatus script={script} />
      {unreviewed > 0 && <p className="mt-4 text-sm text-muted">{t("expertReview.summary", { count: unreviewed })}</p>}
      {search.deleted === "1" && (
        <div className="mt-6">
          <Notice>{t("manage.deleted")}</Notice>
        </div>
      )}
      <nav aria-label={t("manage.filterLabel")} className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {[null, ...CONTENT_STATUSES].map((item) => (
            <li key={item ?? "all"}>
              <Link
                href={{ pathname: "/linguistics/manage", query: item ? { status: item, script } : { script } }}
                aria-current={item === filter ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-[0.95rem] ${item === filter ? "border-primary font-medium text-ink" : "border-line text-muted hover:text-ink"}`}
              >
                {item ? t(`manage.status.${item}`) : t("manage.filterAll")}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section aria-labelledby="lg-manage-tests" className="mt-10">
        <h2 id="lg-manage-tests" className={sectionTitleClass}>
          {t("manage.tests")}
        </h2>
        {tests.length === 0 ? (
          <p className="mt-4 text-muted">{t("manage.testsEmpty")}</p>
        ) : (
          <ul className="mt-4 grid gap-2">
            {tests.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                <span className="min-w-0 flex-1 font-medium break-words">
                  <Code value={item.code} />
                  {item.title}
                </span>
                <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  {item.lectureId ? t("tests.scopes.topic") : item.section ? sectionTitle(sections, item.section) : t("tests.scopes.general")}
                  {" · "}
                  {t(`tests.purposes.${item.purpose}`)}
                  <StatusBadge status={item.status} />
                  {item.expertReview && <ExpertReviewedMark />}
                  <OpenLink href={`/linguistics/manage/tests/${item.id}`} label={t("open.edit")} name={t("open.editNamed", { title: item.title })} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="lg-manage-essays" className="mt-10">
        <h2 id="lg-manage-essays" className={sectionTitleClass}>
          {t("essays.manage.title")}
        </h2>
        {essayTasks.length === 0 ? (
          <p className="mt-4 text-muted">{t("essays.manage.empty")}</p>
        ) : (
          <ul className="mt-4 grid gap-2">
            {essayTasks.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                <span className="min-w-0 flex-1 font-medium break-words">{item.title}</span>
                <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  {sectionTitle(sections, item.section)}
                  <StatusBadge status={item.status} />
                  {item.expertReview && <ExpertReviewedMark />}
                  <OpenLink href={`/linguistics/manage/essays/${item.id}`} label={t("open.edit")} name={t("open.editNamed", { title: item.title })} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {lectures.length === 0 && exercises.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{filter ? t("manage.filterEmpty") : t("manage.empty")}</p>
      ) : (
        groupBySection(sections, [...lectures.map((item) => item.section), ...exercises.map((item) => item.section)], (code) => code).map(({ section }) => {
          const sectionLectures = lectures.filter((item) => item.section === section.code);
          const sectionExercises = exercises.filter((item) => item.section === section.code);
          const tree = nestTopics(sectionLectures);
          const lectureIds = new Set(sectionLectures.map((item) => item.id));
          const unlinked = sectionExercises.filter((item) => !item.lectureId || !lectureIds.has(item.lectureId));
          const topIds = tree.map(({ item }) => item.id);
          return (
            <section key={section.code} aria-labelledby={`lg-manage-${section.code}`} className="mt-10">
              <h2 id={`lg-manage-${section.code}`} className={`flex flex-wrap items-center gap-3 ${sectionTitleClass}`}>
                {section.title}
                {section.status === "archived" && <span className="text-sm font-normal text-muted">({t("sectionsAdmin.status.archived")})</span>}
              </h2>
              <ul className="mt-4 grid gap-3">
                {tree.map(({ item, children }, index) => (
                  <li key={item.id} className="rounded-xl border border-line bg-surface">
                    <LectureRow item={item} exercises={sectionExercises} reorder={canReorder ? { ids: topIds, index } : null} />
                    {children.length > 0 && (
                      <ul aria-label={t("topic.subtopics", { title: item.title })} className="grid gap-2 border-t border-line py-2 pr-2 pl-4 sm:pl-8">
                        {children.map((child, childIndex) => (
                          <li key={child.id} className="rounded-lg border border-line">
                            <LectureRow item={child} exercises={sectionExercises} reorder={canReorder ? { ids: children.map((entry) => entry.id), index: childIndex } : null} child />
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
                {unlinked.length > 0 && (
                  <li className="rounded-xl border border-dashed border-line px-4 py-3">
                    <p className="text-sm font-medium text-muted">{t("manage.unlinked")}</p>
                    <ExerciseList items={unlinked} reorder={canReorder && unlinked.every((item) => item.lectureId === null)} />
                  </li>
                )}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}

function Code({ value }: { value: string | null }) {
  return value ? <span className="mr-2 font-mono text-sm font-normal text-muted">{value}</span> : null;
}

/** Mavzu qatori: nomi, mashqlar soni, holat, (Admin) tartib tugmalari va mavzu mashqlari. */
async function LectureRow({ item, exercises, reorder, child }: { item: Lecture; exercises: Exercise[]; reorder: { ids: string[]; index: number } | null; child?: boolean }) {
  const t = await getTranslations("Linguistics");
  const linked = exercises.filter((exercise) => exercise.lectureId === item.id);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="min-w-0 flex-1 font-medium break-words">
          <Code value={item.code} />
          {child ? t("manage.subtopic") : t("manage.lectures")}: {item.title}
        </span>
        <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
          {t("manage.exerciseCount", { count: linked.length })}
          <StatusBadge status={item.status} />
          {item.expertReview && <ExpertReviewedMark />}
          {reorder && <ReorderButtons kind="lecture" ids={reorder.ids} index={reorder.index} label={item.title} />}
          <OpenLink href={`/linguistics/manage/lectures/${item.id}`} label={t("open.edit")} name={t("open.editNamed", { title: item.title })} />
        </span>
      </div>
      {linked.length > 0 && (
        <div className="border-t border-line px-4 py-2">
          <ExerciseList items={linked} reorder={reorder !== null} />
        </div>
      )}
    </>
  );
}

/** Mashqlar ro'yxati (tartib bilan); Admin uchun bir guruh ichida yuqoriga / pastga surish. */
async function ExerciseList({ items, reorder }: { items: Exercise[]; reorder: boolean }) {
  const t = await getTranslations("Linguistics");
  const ids = items.map((item) => item.id);
  return (
    <ul className="mt-1 grid gap-1">
      {items.map((item, index) => {
        const prompt = item.prompt.length > 90 ? `${item.prompt.slice(0, 90)}…` : item.prompt;
        return (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span className="min-w-0 flex-1 break-words">
              <Code value={item.code} />
              {prompt}
              <span className="text-sm text-muted">
                {" "}
                ({t(`form.kinds.${item.kind}`)}
                {item.audience === "test" && `, ${t("form.audiences.test")}`})
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-3">
              <StatusBadge status={item.status} />
              {item.expertReview && <ExpertReviewedMark />}
              {reorder && <ReorderButtons kind="exercise" ids={ids} index={index} label={prompt} />}
              <OpenLink href={`/linguistics/manage/exercises/${item.id}`} label={t("open.edit")} name={t("open.editNamed", { title: prompt })} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
