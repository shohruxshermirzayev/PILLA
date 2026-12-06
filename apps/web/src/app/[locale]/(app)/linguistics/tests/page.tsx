import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { TestCardView } from "@/components/linguistics/test-card";
import { LinguisticsNav, OpenLink, pageClass, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { ScriptSwitcher } from "@/components/linguistics/script";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { loadSectionCatalog, loadTestsHome, requireLinguisticsUser, type TestCard } from "@/lib/linguistics/server";
import { compareBySection, sectionTitle } from "@/lib/linguistics/sections";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.tests.title")} — ${t("Common.brand")}` };
}

/** Sinovlar: nashr qilingan sinovlar (boshlash, davom ettirish, oxirgi natija) va talabaning yakunlangan urinishlari. */
export default async function LinguisticsTestsPage({ params }: PageProps<"/[locale]/linguistics/tests">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("tests.title")} />}>
        <Tests params={params} />
      </Suspense>
    </div>
  );
}

async function Tests({ params }: { params: PageProps<"/[locale]/linguistics/tests">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const [loaded, catalog] = await Promise.all([loadTestsHome(access.session, access.script), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const sections = catalog.value;
  const t = await getTranslations("Linguistics");
  const format = await getFormatter();
  const { tests, attempts } = loaded.value;
  const order = compareBySection(sections);
  const bySection = (a: TestCard, b: TestCard) => order(a.section, b.section);
  // Doira bo'yicha: umumiy nazorat, bo'lim yakuniy testlari, mavzu testlari (bo'limlar tartibida).
  const groups = [
    { key: "general" as const, items: tests.filter((test) => test.section === null) },
    { key: "section" as const, items: tests.filter((test) => test.section !== null && test.lectureId === null).sort(bySection) },
    { key: "topic" as const, items: tests.filter((test) => test.lectureId !== null).sort(bySection) },
  ];

  return (
    <>
      <LinguisticsNav current="tests" canEdit={access.canEdit} />
      <ScriptSwitcher current={access.script} />
      <h1 className={titleClass}>{t("tests.title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("tests.intro")}</p>

      {tests.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{t("tests.empty")}</p>
      ) : (
        groups.map((group) =>
          group.items.length === 0 ? null : (
            <section key={group.key} aria-labelledby={`lg-tests-${group.key}`} className="mt-10">
              <h2 id={`lg-tests-${group.key}`} className={sectionTitleClass}>
                {t(`tests.groups.${group.key}`)}
              </h2>
              <ul className="mt-4 grid gap-4">
                {group.items.map((test) => (
                  <TestCardView key={test.id} test={test} locale={access.locale} headingLevel={3} showScope={group.key !== "general"} sectionLabel={sectionTitle(sections, test.section)} />
                ))}
              </ul>
            </section>
          ),
        )
      )}

      <section aria-labelledby="lg-results" className="mt-14">
        <h2 id="lg-results" className={sectionTitleClass}>
          {t("tests.results")}
        </h2>
        {attempts.length === 0 ? (
          <p className="mt-4 text-muted">{t("tests.resultsEmpty")}</p>
        ) : (
          <ul className="mt-4 grid gap-2">
            {attempts.map((attempt) => (
              <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                <span className="min-w-0 flex-1 font-medium break-words">{attempt.testTitle}</span>
                <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
                  <span>
                    {format.dateTime(new Date(attempt.submittedAt), { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    <span className="text-ink">
                      {attempt.score !== null && attempt.total !== null ? t("tests.score", { score: attempt.score, total: attempt.total }) : t("tests.resultPending")}
                    </span>
                  </span>
                  <OpenLink href={`/linguistics/tests/attempts/${attempt.id}`} label={t("open.result")} name={t("open.resultNamed", { title: attempt.testTitle })} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
