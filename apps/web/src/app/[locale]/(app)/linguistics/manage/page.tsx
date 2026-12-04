import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LinguisticsNav, Notice, pageClass, primaryButton, quietButton, sectionTitleClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadManageList, requireLinguisticsUser } from "@/lib/linguistics/server";
import { SECTIONS } from "@/lib/linguistics/shared";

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
  const loaded = await loadManageList(access.session);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const search = await searchParams;
  const { lectures, exercises, tests } = loaded.value;

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className={titleClass}>{t("manage.title")}</h1>
          <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("manage.intro")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/linguistics/manage/lectures/new" className={primaryButton}>
            {t("manage.newLecture")}
          </Link>
          <Link href="/linguistics/manage/exercises/new" className={quietButton}>
            {t("manage.newExercise")}
          </Link>
          <Link href="/linguistics/manage/tests/new" className={quietButton}>
            {t("manage.newTest")}
          </Link>
        </div>
      </header>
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
                <Link href={`/linguistics/manage/tests/${item.id}`} className="min-w-0 font-medium break-words underline-offset-4 hover:underline">
                  {item.title}
                </Link>
                <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  {t(`tests.purposes.${item.purpose}`)}
                  <StatusBadge status={item.status} />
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
          return (
            <section key={section} aria-labelledby={`lg-manage-${section}`} className="mt-10">
              <h2 id={`lg-manage-${section}`} className={sectionTitleClass}>
                {t(`sections.${section}`)}
              </h2>
              <ul className="mt-4 grid gap-2">
                {sectionLectures.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                    <Link href={`/linguistics/manage/lectures/${item.id}`} className="font-medium underline-offset-4 hover:underline">
                      {t("manage.lectures")}: {item.title}
                    </Link>
                    <StatusBadge status={item.status} />
                  </li>
                ))}
                {sectionExercises.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                    <Link href={`/linguistics/manage/exercises/${item.id}`} className="min-w-0 font-medium break-words underline-offset-4 hover:underline">
                      {t("manage.exercises")}: {item.prompt.length > 90 ? `${item.prompt.slice(0, 90)}…` : item.prompt}
                      {item.audience === "test" && <span className="font-normal text-muted"> ({t("form.audiences.test")})</span>}
                    </Link>
                    <StatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
