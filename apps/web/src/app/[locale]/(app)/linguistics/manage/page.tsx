import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExpertReviewedMark } from "@/components/linguistics/expert-review";
import { LinguisticsNav, Notice, OpenLink, pageClass, primaryButton, quietButton, sectionTitleClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadEssayManageList } from "@/lib/linguistics/essays";
import { type Exercise, loadManageList, requireLinguisticsUser } from "@/lib/linguistics/server";
import { SECTIONS } from "@/lib/linguistics/shared";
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
  const [loaded, essays] = await Promise.all([loadManageList(access.session, script), loadEssayManageList(access.session, script)]);
  if (!loaded.ok || !essays.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const { lectures, exercises, tests } = loaded.value;
  // Ekspert ko'rmagan qoralamalar (nashrdan oldin ko'rib chiqilishi kerak) — Admin va Expert uchun yo'l-yo'riq.
  const unreviewed = [...lectures, ...exercises, ...tests, ...essays.value].filter((item) => item.status === "draft" && !item.expertReview).length;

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
            <Link href="/linguistics/manage/progress" className={quietButton}>
              {t("monitor.link")}
            </Link>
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
                  {item.lectureId ? t("tests.scopes.topic") : item.section ? t(`sections.${item.section}`) : t("tests.scopes.general")}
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
        {essays.value.length === 0 ? (
          <p className="mt-4 text-muted">{t("essays.manage.empty")}</p>
        ) : (
          <ul className="mt-4 grid gap-2">
            {essays.value.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                <span className="min-w-0 flex-1 font-medium break-words">{item.title}</span>
                <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  {t(`sections.${item.section}`)}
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
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{t("manage.empty")}</p>
      ) : (
        SECTIONS.map((section) => {
          const sectionLectures = lectures.filter((item) => item.section === section);
          const sectionExercises = exercises.filter((item) => item.section === section);
          if (sectionLectures.length === 0 && sectionExercises.length === 0) return null;
          const lectureIds = new Set(sectionLectures.map((item) => item.id));
          const unlinked = sectionExercises.filter((item) => !item.lectureId || !lectureIds.has(item.lectureId));
          return (
            <section key={section} aria-labelledby={`lg-manage-${section}`} className="mt-10">
              <h2 id={`lg-manage-${section}`} className={sectionTitleClass}>
                {t(`sections.${section}`)}
              </h2>
              <ul className="mt-4 grid gap-3">
                {sectionLectures.map((item) => {
                  const linked = sectionExercises.filter((exercise) => exercise.lectureId === item.id);
                  return (
                    <li key={item.id} className="rounded-xl border border-line bg-surface">
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <span className="min-w-0 flex-1 font-medium break-words">
                          <Code value={item.code} />
                          {t("manage.lectures")}: {item.title}
                        </span>
                        <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
                          {t("manage.exerciseCount", { count: linked.length })}
                          <StatusBadge status={item.status} />
                          {item.expertReview && <ExpertReviewedMark />}
                          <OpenLink href={`/linguistics/manage/lectures/${item.id}`} label={t("open.edit")} name={t("open.editNamed", { title: item.title })} />
                        </span>
                      </div>
                      {linked.length > 0 && (
                        <ul className="grid gap-1 border-t border-line px-4 py-2">
                          {linked.map((exercise) => (
                            <ExerciseRow key={exercise.id} item={exercise} nested />
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
                {unlinked.length > 0 && (
                  <li className="rounded-xl border border-dashed border-line px-4 py-3">
                    <p className="text-sm font-medium text-muted">{t("manage.unlinked")}</p>
                    <ul className="mt-2 grid gap-1">
                      {unlinked.map((exercise) => (
                        <ExerciseRow key={exercise.id} item={exercise} nested />
                      ))}
                    </ul>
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

async function ExerciseRow({ item, nested }: { item: Exercise; nested?: boolean }) {
  const t = await getTranslations("Linguistics");
  const prompt = item.prompt.length > 90 ? `${item.prompt.slice(0, 90)}…` : item.prompt;
  return (
    <li className={`flex flex-wrap items-center justify-between gap-3 ${nested ? "py-2" : "rounded-xl border border-line bg-surface px-4 py-3"}`}>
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
        <OpenLink href={`/linguistics/manage/exercises/${item.id}`} label={t("open.edit")} name={t("open.editNamed", { title: prompt })} />
      </span>
    </li>
  );
}
