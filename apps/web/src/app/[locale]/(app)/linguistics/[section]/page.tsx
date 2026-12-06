import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExerciseCard } from "@/components/linguistics/practice";
import { TestCardView } from "@/components/linguistics/test-card";
import { TopicList } from "@/components/linguistics/topic-list";
import { BackLink, LinguisticsNav, pageClass, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { ScriptSwitcher } from "@/components/linguistics/script";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { loadSection, requireLinguisticsUser } from "@/lib/linguistics/server";
import { isSection, SECTIONS } from "@/lib/linguistics/shared";

export function generateStaticParams() {
  return SECTIONS.map((section) => ({ section }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.meta.title")} — ${t("Common.brand")}` };
}

/** Bo'lim: mavzular (holati bilan), bo'lim yakuniy testlari va mavzuga bog'lanmagan mashqlar. */
export default async function LinguisticsSectionPage({ params }: PageProps<"/[locale]/linguistics/[section]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("title")} />}>
        <SectionView params={params} />
      </Suspense>
    </div>
  );
}

async function SectionView({ params }: { params: PageProps<"/[locale]/linguistics/[section]">["params"] }) {
  const { locale: requested, section } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  if (!isSection(section)) notFound();
  const loaded = await loadSection(access.session, section, access.script);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const { topics, exercises, tests } = loaded.value;
  const done = topics.filter((topic) => topic.done).length;

  return (
    <>
      <LinguisticsNav current={null} canEdit={access.canEdit} />
      <ScriptSwitcher current={access.script} />
      <BackLink href="/linguistics">
        {t("section.back")}
      </BackLink>
      <h1 className={`mt-3 ${titleClass}`}>{t(`sections.${section}`)}</h1>
      {topics.length > 0 && <p className="mt-3 text-muted">{t("home.topics", { done, total: topics.length })}</p>}

      <section aria-labelledby="lg-lectures" className="mt-10">
        <h2 id="lg-lectures" className={sectionTitleClass}>
          {t("section.topicsTitle")}
        </h2>
        {topics.length === 0 ? <p className="mt-4 text-muted">{access.script === "latn" ? t("section.lecturesEmpty") : t("script.notReady")}</p> : <TopicList topics={topics} />}
      </section>

      {tests.length > 0 && (
        <section aria-labelledby="lg-section-tests" className="mt-12">
          <h2 id="lg-section-tests" className={sectionTitleClass}>
            {t("section.testsTitle")}
          </h2>
          <ul className="mt-4 grid gap-4">
            {tests.map((test) => (
              <TestCardView key={test.id} test={test} locale={access.locale} headingLevel={3} />
            ))}
          </ul>
        </section>
      )}

      {exercises.length > 0 && (
        <section aria-labelledby="lg-exercises" className="mt-12">
          <h2 id="lg-exercises" className={sectionTitleClass}>
            {t("section.exercisesTitle")}
          </h2>
          <div className="mt-4 grid gap-5">
            {exercises.map((exercise, index) => (
              <ExerciseCard key={exercise.id} number={index + 1} exercise={exercise} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
