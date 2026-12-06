import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { TestRunner } from "@/components/linguistics/tests";
import { LinguisticsNav, linkClass, pageClass, quietButton, sectionTitleClass, SourceNote, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { type AttemptView, loadAttempt, loadSectionCatalog, requireLinguisticsUser } from "@/lib/linguistics/server";
import { groupBySection, type SectionOption, sectionTitle } from "@/lib/linguistics/sections";
import { answerText, displayPrompt, isUuid, PLACEHOLDER_ID } from "@/lib/linguistics/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.tests.title")} — ${t("Common.brand")}` };
}

/** Sinov urinishi: tugallanmagan bo'lsa — savollar (avtomatik saqlash, taymer); yakunlangan bo'lsa — natija va izohlar. */
export default async function LinguisticsAttemptPage({ params }: PageProps<"/[locale]/linguistics/tests/attempts/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("tests.title")} />}>
        <AttemptPage params={params} />
      </Suspense>
    </div>
  );
}

async function AttemptPage({ params }: { params: PageProps<"/[locale]/linguistics/tests/attempts/[id]">["params"] }) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  if (!isUuid(id)) notFound();
  const [loaded, catalog] = await Promise.all([loadAttempt(access.session, id), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const attempt = loaded.value;
  const sections = catalog.value;
  if (!attempt) notFound();
  const t = await getTranslations("Linguistics");

  return (
    <>
      <LinguisticsNav current="tests" canEdit={access.canEdit} />
      <Link href="/linguistics/tests" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("tests.title")}
      </Link>
      <h1 className={`mt-3 ${titleClass}`}>{attempt.title}</h1>
      <p className="mt-2 text-sm text-muted">
        {t(`tests.purposes.${attempt.purpose}`)} · {t("tests.items", { count: attempt.items.length })} ·{" "}
        {attempt.timeLimit ? t("tests.limit", { minutes: attempt.timeLimit }) : t("tests.noLimit")}
      </p>
      {attempt.status === "in_progress" ? (
        <>
          {attempt.description && <p className="mt-4 max-w-[70ch] leading-relaxed whitespace-pre-line">{attempt.description}</p>}
          <div className="mt-6">
            <TestRunner attemptId={attempt.id} deadline={attempt.deadline} serverNow={attempt.now} items={attempt.items} sections={sections} />
          </div>
        </>
      ) : (
        <Result attempt={attempt} catalog={sections} />
      )}
    </>
  );
}

async function Result({ attempt, catalog }: { attempt: AttemptView; catalog: SectionOption[] }) {
  const t = await getTranslations("Linguistics");
  if (attempt.resultHidden) return <HiddenResult attempt={attempt} catalog={catalog} />;
  const score = attempt.score ?? 0;
  const total = attempt.total ?? attempt.items.length;
  const percent = total > 0 ? Math.round((score / total) * 100) : 0;
  // Bo'limlar katalog tartibida; katalogda yo'q (talabaga ko'rinmaydigan) bo'limga mashq havolasi berilmaydi.
  const known = new Set(catalog.map((section) => section.code));
  const sections = groupBySection(catalog, attempt.items, (item) => item.section).map(({ section, items }) => ({
    section: section.code,
    title: section.title,
    open: known.has(section.code),
    total: items.length,
    correct: items.filter((item) => item.correct).length,
  }));
  // Diagnostika: xato bo'lgan bo'limlar — eng zaifidan boshlab.
  const weak = sections.filter((row) => row.correct < row.total).sort((a, b) => a.correct / a.total - b.correct / b.total);

  return (
    <>
      <section aria-labelledby="lg-score" className="mt-8 card p-5 sm:p-6">
        <h2 id="lg-score" className="text-sm font-semibold text-muted">
          {t("tests.resultTitle")}
        </h2>
        <p className="mt-2 font-serif text-[clamp(1.8rem,4vw,2.4rem)] leading-tight font-medium">{t("tests.score", { score, total })}</p>
        <p className="mt-1 text-ink">{t("tests.percent", { percent })}</p>
        <p className="mt-4 max-w-[70ch] text-sm leading-relaxed text-muted">{t("tests.notOfficial")}</p>
      </section>

      <section aria-labelledby="lg-sections" className="mt-10">
        <h2 id="lg-sections" className={sectionTitleClass}>
          {t("tests.bySection")}
        </h2>
        <div className="mt-4 max-w-full overflow-x-auto rounded-xl border border-line">
          <table className="w-full border-collapse text-left text-[0.98rem]">
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {t("tests.section")}
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  {t("tests.correctColumn")}
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  <span className="sr-only">{t("tests.practiceColumn")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sections.map((row) => (
                <tr key={row.section} className="border-t border-line">
                  <th scope="row" className="px-4 py-2.5 font-medium">
                    {row.title}
                  </th>
                  <td className="px-4 py-2.5 tabular-nums">{t("tests.score", { score: row.correct, total: row.total })}</td>
                  <td className="px-4 py-2.5">
                    {row.open && (
                      <Link href={`/linguistics/${row.section}`} aria-label={t("tests.practiceSection", { section: row.title })} className={linkClass}>
                        {t("tests.practiceColumn")}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {weak.length > 0 ? (
          <p className="mt-4 max-w-[70ch] leading-relaxed">{t("tests.recommend", { sections: weak.map((row) => row.title).join(", ") })}</p>
        ) : (
          <p className="mt-4 text-ink">{t("tests.allCorrect")}</p>
        )}
      </section>

      <section aria-labelledby="lg-review" className="mt-12">
        <h2 id="lg-review" className={sectionTitleClass}>
          {t("tests.review")}
        </h2>
        <ol className="mt-4 grid gap-4">
          {attempt.items.map((item, index) => {
            const given = item.answer === null ? "" : answerText(item, item.answer);
            return (
              <li key={item.exerciseId}>
                <article
                  aria-labelledby={`lg-review-${index}`}
                  className={`rounded-2xl border bg-surface p-5 sm:p-6 ${item.correct ? "border-[color-mix(in_srgb,var(--success)_55%,transparent)]" : "border-[color-mix(in_srgb,var(--danger)_45%,transparent)]"}`}
                >
                  <p className="text-sm text-muted">
                    {t("tests.question", { number: index + 1, total: attempt.items.length })} · {sectionTitle(catalog, item.section)}
                  </p>
                  <h3 id={`lg-review-${index}`} className="mt-2 text-[1.05rem] leading-relaxed font-medium whitespace-pre-line">
                    {displayPrompt(item.kind, item.prompt)}
                  </h3>
                  <p className="mt-3 font-medium text-ink">{item.correct ? t("exercise.correct") : given ? t("exercise.wrong") : t("tests.unanswered")}</p>
                  {given && <p className="mt-1 text-ink">{t("tests.yourAnswer", { answer: given })}</p>}
                  {item.hidden ? (
                    <p className="mt-1 text-sm text-muted">{t("tests.keyHidden")}</p>
                  ) : (
                    !item.correct && <p className="mt-1 text-ink">{t("exercise.correctAnswer", { answer: answerText(item, item.correctAnswer) })}</p>
                  )}
                  {item.explanation && (
                    <div className="mt-3">
                      <p className="text-sm font-medium text-muted">{t("exercise.explanation")}</p>
                      <p className="mt-1 leading-relaxed whitespace-pre-line text-ink">{item.explanation}</p>
                    </div>
                  )}
                  <div className="mt-3">
                    <SourceNote type={item.sourceType} reference={item.sourceRef} />
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      </section>
      <div className="mt-10">
        <Link href="/linguistics/tests" className={quietButton}>
          {t("tests.backToTests")}
        </Link>
      </div>
    </>
  );
}

/**
 * Natija yashirin: sinov savollari talaba hali topshirmagan kirish/chiqish sinovida ham bor. Ball, to'g'ri/noto'g'ri
 * belgisi, to'g'ri javob va izoh ko'rsatilmaydi (aks holda keyingi sinov javoblari oldindan ma'lum bo'ladi) — faqat
 * talabaning o'z javoblari.
 */
async function HiddenResult({ attempt, catalog }: { attempt: AttemptView; catalog: SectionOption[] }) {
  const t = await getTranslations("Linguistics");
  return (
    <>
      <section aria-labelledby="lg-score" className="mt-8 card p-5 sm:p-6">
        <h2 id="lg-score" className="text-sm font-semibold text-muted">
          {t("tests.resultTitle")}
        </h2>
        <p className="mt-2 text-lg font-medium text-ink">{t("tests.resultPending")}</p>
        <p className="mt-2 max-w-[70ch] leading-relaxed text-ink">{t("tests.resultHidden")}</p>
        <p className="mt-4 max-w-[70ch] text-sm leading-relaxed text-muted">{t("tests.notOfficial")}</p>
      </section>

      <section aria-labelledby="lg-review" className="mt-12">
        <h2 id="lg-review" className={sectionTitleClass}>
          {t("tests.yourAnswers")}
        </h2>
        <ol className="mt-4 grid gap-4">
          {attempt.items.map((item, index) => {
            const given = item.answer === null ? "" : answerText(item, item.answer);
            return (
              <li key={item.exerciseId}>
                <article aria-labelledby={`lg-review-${index}`} className="card p-5 sm:p-6">
                  <p className="text-sm text-muted">
                    {t("tests.question", { number: index + 1, total: attempt.items.length })} · {sectionTitle(catalog, item.section)}
                  </p>
                  <h3 id={`lg-review-${index}`} className="mt-2 text-[1.05rem] leading-relaxed font-medium whitespace-pre-line">
                    {displayPrompt(item.kind, item.prompt)}
                  </h3>
                  <p className="mt-3 text-ink">{given ? t("tests.yourAnswer", { answer: given }) : t("tests.unanswered")}</p>
                  <div className="mt-3">
                    <SourceNote type={item.sourceType} reference={item.sourceRef} />
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
