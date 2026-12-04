import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { StartTestButton } from "@/components/linguistics/tests";
import { LinguisticsNav, linkClass, pageClass, primaryButton, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadTestsHome, requireLinguisticsUser } from "@/lib/linguistics/server";
import { ONCE_PURPOSES } from "@/lib/linguistics/shared";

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
  const loaded = await loadTestsHome(access.session);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const format = await getFormatter();
  const { tests, attempts } = loaded.value;

  return (
    <>
      <LinguisticsNav current="tests" canEdit={access.canEdit} />
      <h1 className={titleClass}>{t("tests.title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("tests.intro")}</p>

      {tests.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{t("tests.empty")}</p>
      ) : (
        <ul className="mt-10 grid gap-4">
          {tests.map((test) => {
            const once = ONCE_PURPOSES.includes(test.purpose);
            return (
              <li key={test.id} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
                <h2 className="text-lg font-semibold">{test.title}</h2>
                <p className="mt-1 text-sm text-muted">
                  {t(`tests.purposes.${test.purpose}`)} · {t("tests.items", { count: test.items })} ·{" "}
                  {test.timeLimit ? t("tests.limit", { minutes: test.timeLimit }) : t("tests.noLimit")}
                </p>
                {test.description && <p className="mt-3 max-w-[70ch] leading-relaxed whitespace-pre-line">{test.description}</p>}
                {test.lastScore !== null && test.lastTotal !== null && (
                  <p className="mt-3 text-ink">{t("tests.lastResult", { score: test.lastScore, total: test.lastTotal })}</p>
                )}
                <div className="mt-4">
                  {test.activeAttempt ? (
                    <Link href={`/linguistics/tests/attempts/${test.activeAttempt}`} className={primaryButton}>
                      {t("tests.continue")}
                    </Link>
                  ) : test.canStart ? (
                    <StartTestButton
                      locale={access.locale}
                      testId={test.id}
                      label={test.submitted > 0 ? t("tests.retake") : t("tests.start")}
                      confirmText={
                        once
                          ? test.timeLimit
                            ? t("tests.startConfirmOnceTimed", { minutes: test.timeLimit })
                            : t("tests.startConfirmOnce")
                          : test.timeLimit
                            ? t("tests.startConfirm", { minutes: test.timeLimit })
                            : undefined
                      }
                    />
                  ) : (
                    <p className="text-muted">{t("tests.onceDone")}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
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
                <Link href={`/linguistics/tests/attempts/${attempt.id}`} className={`min-w-0 break-words ${linkClass}`}>
                  {attempt.testTitle}
                </Link>
                <span className="text-sm text-muted">
                  {format.dateTime(new Date(attempt.submittedAt), { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                  <span className="text-ink">{t("tests.score", { score: attempt.score, total: attempt.total })}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
