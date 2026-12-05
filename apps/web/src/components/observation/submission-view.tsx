import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import type { Review, Submission } from "@/lib/observation/server";
import { type Answers, type MapStructure, pickText, type RubricStructure } from "@/lib/observation/shared";
import { SeekTime } from "./review-player";
import { Badge, Chevron } from "./ui";

/**
 * Topshirilgan ish (o'zgarmas nusxa) va uning bahosi — talaba natijalari va baholovchi sahifasi uchun.
 * Xarita yoki rubrika o'qib bo'lmasa (masalan, iste'moldan chiqarilgan), xom kodlar ko'rsatiladi.
 */
export async function AnswersView({ map, answers, notes, expanded = false }: { map: MapStructure | null; answers: Answers; notes: Submission["notes"]; expanded?: boolean }) {
  const t = await getTranslations("Observation");
  const locale = await getLocale();
  const sections = map?.sections ?? Object.keys(answers).map((code) => ({ code, title: { uz: code }, indicators: [], analysis: { prompt: { uz: "" }, required: false, minChars: 0 } }));
  return (
    <div className="grid gap-3">
      {sections.map((section) => {
        const answer = answers[section.code] ?? {};
        const evidence = notes.filter((note) => note.section_code === section.code);
        return (
          <details key={section.code} open={expanded || undefined} className="group rounded-2xl border border-line bg-surface">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium sm:px-5 [&::-webkit-details-marker]:hidden">
              {pickText(section.title, locale)}
              <Chevron />
            </summary>
            <div className="grid gap-4 border-t border-line px-4 py-4 sm:px-5">
              {answer.skipped && <Badge tone="neutral">{t("map.skipped")}</Badge>}
              {!answer.skipped && section.indicators.length > 0 && (
                <ul className="grid gap-2">
                  {section.indicators.map((indicator) => {
                    const rating = answer.indicators?.[indicator.code];
                    return (
                      <li key={indicator.code} className="flex flex-wrap items-start justify-between gap-2 text-[0.95rem]">
                        <span className="min-w-0 flex-1 leading-relaxed">{pickText(indicator.text, locale)}</span>
                        <Badge tone={rating === "observed" ? "success" : rating === "partial" ? "warning" : rating === "not_observed" ? "danger" : "neutral"}>
                          {rating ? t(`ratings.${rating}`) : t("results.notRated")}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div>
                <p className="text-sm font-medium text-muted">{t("results.analysis")}</p>
                <p className="mt-1 text-[0.95rem] leading-relaxed whitespace-pre-line">{answer.analysis || t("results.noAnswer")}</p>
              </div>
              {evidence.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-muted">{t("map.evidence")}</p>
                  <ul className="mt-1 grid gap-1.5">
                    {evidence.map((note) => (
                      <li key={note.id} className="flex items-center gap-2 text-[0.95rem]">
                        <SeekTime at={note.at_seconds} />
                        <span className="leading-snug">{note.body}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        );
      })}
      {notes.some((note) => note.section_code === null) && (
        <details open={expanded || undefined} className="group rounded-2xl border border-line bg-surface">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium sm:px-5 [&::-webkit-details-marker]:hidden">
            {t("results.otherNotes")}
            <Chevron />
          </summary>
          <ul className="grid gap-1.5 border-t border-line px-4 py-4 sm:px-5">
            {notes
              .filter((note) => note.section_code === null)
              .map((note) => (
                <li key={note.id} className="flex items-center gap-2 text-[0.95rem]">
                  <SeekTime at={note.at_seconds} />
                  <span className="leading-snug">{note.body}</span>
                </li>
              ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export async function ReviewView({ review, rubric }: { review: Review; rubric: RubricStructure | null }) {
  const t = await getTranslations("Observation");
  const locale = await getLocale();
  const format = await getFormatter();
  const band = rubric?.bands[review.bandIndex];
  const levelLabel = (value: number) => {
    const level = rubric?.levels.find((item) => item.value === value);
    return level ? pickText(level.label, locale) : String(value);
  };
  return (
    <section aria-labelledby={`po-review-${review.id}`} className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {/* Ekran o'quvchisida sarlavhalar bo'yicha o'tish uchun: baho bloki o'z sarlavhasiga ega. */}
          <h2 id={`po-review-${review.id}`} className="text-sm font-normal text-muted">
            {t(`results.decision.${review.decision}`)}
          </h2>
          <p className="mt-1 font-serif text-[2.75rem] leading-none font-medium tabular-nums">
            {format.number(review.percent, { maximumFractionDigits: 1 })}
            <span className="text-2xl text-muted">%</span>
          </p>
        </div>
        <div className="text-right">
          {band && <p className="font-medium">{pickText(band.label, locale)}</p>}
          <p className="text-sm text-muted">{format.dateTime(new Date(review.createdAt), { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
      </div>
      {band?.summary && pickText(band.summary, locale) && <p className="mt-3 text-[0.95rem] leading-relaxed text-muted">{pickText(band.summary, locale)}</p>}

      <table className="mt-5 w-full text-left text-[0.95rem]">
        <caption className="sr-only">{t("results.criteriaCaption")}</caption>
        <thead className="text-sm text-muted">
          <tr className="border-b border-line">
            <th scope="col" className="py-2 pr-3 font-normal">
              {t("results.criterion")}
            </th>
            <th scope="col" className="py-2 pr-3 font-normal">
              {t("results.level")}
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              {t("results.points")}
            </th>
          </tr>
        </thead>
        <tbody>
          {(rubric?.criteria ?? Object.keys(review.scores).map((code) => ({ code, title: { uz: code }, weight: 0 }))).map((criterion) => {
            const level = review.scores[criterion.code] ?? 0;
            return (
              <tr key={criterion.code} className="border-b border-line last:border-0">
                <th scope="row" className="py-2.5 pr-3 font-normal [overflow-wrap:anywhere]">
                  {pickText(criterion.title, locale)}
                </th>
                <td className="py-2.5 pr-3">
                  <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                    {/* Telefonda (360 px, ru/en uzun daraja nomlari) chiziqlar yashiriladi: jadval gorizontal aylanmasin. */}
                    <span aria-hidden="true" className="hidden gap-0.5 sm:flex">
                      {[1, 2, 3, 4].map((step) => (
                        <span key={step} className={`h-2 w-4 rounded-sm ${step <= level ? "bg-thread" : "bg-surface-2"}`} />
                      ))}
                    </span>
                    {levelLabel(level)}
                  </span>
                </td>
                <td className="py-2.5 text-right tabular-nums">
                  {criterion.weight ? `${format.number((criterion.weight * level) / 4, { maximumFractionDigits: 2 })} / ${criterion.weight}` : level}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {(["strengths", "improvements", "recommendations"] as const).map((key) =>
          review[key] ? (
            <div key={key} className="rounded-xl bg-surface-2 p-4">
              <p className="text-sm font-medium">{t(`results.${key}`)}</p>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed whitespace-pre-line">{review[key]}</p>
            </div>
          ) : null,
        )}
      </div>
    </section>
  );
}
