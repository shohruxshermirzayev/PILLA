import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ExerciseCard } from "@/components/linguistics/practice";
import { LinguisticsNav, linkClass, pageClass, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadSection, requireLinguisticsUser } from "@/lib/linguistics/server";
import { isSection, SECTIONS } from "@/lib/linguistics/shared";

export function generateStaticParams() {
  return SECTIONS.map((section) => ({ section }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.meta.title")} — ${t("Common.brand")}` };
}

/** Bo'lim: nashr qilingan ma'ruzalar va mashqlar (javobdan keyin izoh). */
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
  const loaded = await loadSection(access.session, section);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const { lectures, exercises } = loaded.value;

  return (
    <>
      <LinguisticsNav current={null} canEdit={access.canEdit} />
      <Link href="/linguistics" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("section.back")}
      </Link>
      <h1 className={`mt-3 ${titleClass}`}>{t(`sections.${section}`)}</h1>

      <section aria-labelledby="lg-lectures" className="mt-10">
        <h2 id="lg-lectures" className={sectionTitleClass}>
          {t("section.lecturesTitle")}
        </h2>
        {lectures.length === 0 ? (
          <p className="mt-4 text-muted">{t("section.lecturesEmpty")}</p>
        ) : (
          <ul className="mt-4 grid gap-2">
            {lectures.map((lecture) => (
              <li key={lecture.id}>
                <Link href={`/linguistics/lectures/${lecture.id}`} className={`inline-flex min-h-11 items-center ${linkClass}`}>
                  {lecture.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="lg-exercises" className="mt-12">
        <h2 id="lg-exercises" className={sectionTitleClass}>
          {t("section.exercisesTitle")}
        </h2>
        {exercises.length === 0 ? (
          <p className="mt-4 text-muted">{t("section.exercisesEmpty")}</p>
        ) : (
          <div className="mt-4 grid gap-5">
            {exercises.map((exercise, index) => (
              <ExerciseCard
                key={exercise.id}
                number={index + 1}
                exercise={{ id: exercise.id, kind: exercise.kind, prompt: exercise.prompt, options: exercise.options, match: exercise.match, difficulty: exercise.difficulty, sourceType: exercise.sourceType, sourceRef: exercise.sourceRef }}
              />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
