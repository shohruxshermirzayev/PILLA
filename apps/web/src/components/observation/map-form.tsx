"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Note } from "@/lib/observation/server";
import { type Answers, formatTimestamp, type MapStructure, pickText, type Rating, RATINGS, type SectionAnswer, type SectionGap, ANALYSIS_MAX, SKIP_REASON_MIN } from "@/lib/observation/shared";
import { Chevron, textareaClass } from "./ui";
import { Textarea } from "@/components/forms/textarea";

/**
 * Diagnostik kuzatuv xaritasi: har bir bo'limda ko'rsatkichlar (4 baho), tahlil matni va dalil — shu bo'limga
 * bog'langan vaqt belgili qaydlar. Bo'lim holati jonli hisoblanadi (bazadagi qoida bilan bir xil).
 */
export function MapForm({
  map,
  answers,
  onChange,
  notes,
  gaps,
  editable,
  onAddEvidence,
  onJump,
}: {
  map: MapStructure;
  answers: Answers;
  onChange: (code: string, answer: SectionAnswer) => void;
  notes: Note[];
  gaps: SectionGap[];
  editable: boolean;
  onAddEvidence: (code: string) => void;
  onJump: (seconds: number) => void;
}) {
  const t = useTranslations("Observation.map");
  const tr = useTranslations("Observation.ratings");
  const locale = useLocale();

  return (
    <div className="grid gap-4">
      {map.sections.map((section, index) => {
        const answer = answers[section.code] ?? {};
        const gap = gaps.find((item) => item.code === section.code);
        const evidence = notes.filter((note) => note.sectionCode === section.code);
        const skipped = section.group === "observation" && answer.skipped === true;
        const minChars = skipped ? SKIP_REASON_MIN : section.analysis.required ? Math.max(section.analysis.minChars, 1) : 0;
        const length = answer.analysis?.trim().length ?? 0;
        const headingId = `po-section-${section.code}`;
        return (
          <details
            key={section.code}
            id={`section-${section.code}`}
            open={index === 0 || undefined}
            className="group scroll-mt-24 rounded-2xl border border-line bg-surface open:shadow-[0_1px_0_rgb(var(--shadow)/0.04)]"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                  gap ? "border border-line text-muted" : "bg-success text-bg"
                }`}
              >
                {gap ? index + 1 : "✓"}
              </span>
              {/* Bo'lim sarlavhasi — ekran o'quvchisida sarlavhalar bo'yicha o'tish uchun (summary ichida ruxsat etilgan). */}
              <h3 id={headingId} className="min-w-0 flex-1 text-base font-medium">
                {pickText(section.title, locale)}
                {section.group === "synthesis" && <span className="ml-2 text-sm font-normal text-muted">{t("synthesis")}</span>}
              </h3>
              <span className="sr-only">{gap ? t("incomplete") : t("complete")}</span>
              <Chevron />
            </summary>

            <div className="grid gap-5 border-t border-line px-4 py-4 sm:px-5">
              {section.guidance && pickText(section.guidance, locale) && <p className="text-[0.95rem] leading-relaxed text-muted">{pickText(section.guidance, locale)}</p>}

              {section.group === "observation" && (
                <label className={`flex min-h-11 items-start gap-3 rounded-xl border border-dashed border-line px-3 py-2.5 text-[0.95rem] ${editable ? "cursor-pointer" : "opacity-80"}`}>
                  <input
                    type="checkbox"
                    checked={skipped}
                    disabled={!editable}
                    onChange={(event) => onChange(section.code, { ...answer, skipped: event.target.checked || undefined })}
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="font-medium">{t("skip")}</span>
                    <span className="block text-sm text-muted">{t("skipHint", { min: SKIP_REASON_MIN })}</span>
                  </span>
                </label>
              )}

              {!skipped && section.indicators.length > 0 && (
                <fieldset className="grid gap-3">
                  <legend className="text-[0.95rem] font-medium">{t("indicators")}</legend>
                  {section.indicators.map((indicator) => {
                    const value = answer.indicators?.[indicator.code];
                    const name = `${section.code}.${indicator.code}`;
                    return (
                      <div key={indicator.code} role="radiogroup" aria-labelledby={`${name}-label`} className="rounded-xl bg-surface-2/60 p-3">
                        <p id={`${name}-label`} className="text-[0.95rem] leading-relaxed">
                          {pickText(indicator.text, locale)}
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {RATINGS.map((rating) => (
                            <label
                              key={rating}
                              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 text-center text-sm transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                                value === rating ? ratingClass(rating) : "border-line bg-surface hover:border-muted/60"
                              } ${editable ? "" : "cursor-default opacity-80"}`}
                            >
                              <input
                                type="radio"
                                name={name}
                                value={rating}
                                checked={value === rating}
                                disabled={!editable}
                                onChange={() => onChange(section.code, { ...answer, indicators: { ...answer.indicators, [indicator.code]: rating } })}
                                className="sr-only"
                              />
                              {tr(rating)}
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </fieldset>
              )}

              <div>
                <label htmlFor={`${section.code}-analysis`} className="flex flex-wrap items-baseline justify-between gap-2 text-[0.95rem] font-medium">
                  <span>{skipped ? t("skipPrompt") : pickText(section.analysis.prompt, locale)}</span>
                  {!skipped && !section.analysis.required && <span className="text-sm font-normal text-muted">{t("optional")}</span>}
                </label>
                <Textarea
                  id={`${section.code}-analysis`}
                  rows={5}
                  maxLength={ANALYSIS_MAX}
                  value={answer.analysis ?? ""}
                  disabled={!editable}
                  onChange={(event) => onChange(section.code, { ...answer, analysis: event.target.value })}
                  aria-describedby={`${section.code}-analysis-hint`}
                  aria-invalid={gap && gap.analysisShortBy > 0 && length > 0 ? true : undefined}
                  className={`mt-2 ${textareaClass}`}
                />
                <p id={`${section.code}-analysis-hint`} className={`mt-1.5 text-sm ${gap && gap.analysisShortBy > 0 ? "text-muted" : "text-success"}`}>
                  {minChars > 0
                    ? gap && gap.analysisShortBy > 0
                      ? t("analysisShort", { count: gap.analysisShortBy, min: minChars })
                      : t("analysisOk", { count: length })
                    : t("analysisCount", { count: length })}
                </p>
              </div>

              {!skipped && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[0.95rem] font-medium">
                    {t("evidence")}{" "}
                    {section.evidence.required && (
                      <span className={`font-normal ${gap && gap.evidenceMissing > 0 ? "text-muted" : "text-success"}`}>
                        {t("evidenceCount", { count: evidence.length, min: Math.max(section.evidence.min, 1) })}
                      </span>
                    )}
                  </p>
                  {editable && (
                    <button type="button" onClick={() => onAddEvidence(section.code)} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-primary hover:underline">
                      {t("addEvidence")}
                    </button>
                  )}
                </div>
                {evidence.length === 0 ? (
                  <p className="mt-1 text-sm text-muted">{t("noEvidence")}</p>
                ) : (
                  <ul className="mt-2 grid gap-1.5">
                    {evidence.map((note) => (
                      <li key={note.id} className="flex gap-2 text-sm">
                        <button type="button" onClick={() => onJump(note.atSeconds)} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 px-2.5 font-medium tabular-nums hover:underline" aria-label={t("jump", { time: formatTimestamp(note.atSeconds) })}>
                          {formatTimestamp(note.atSeconds)}
                        </button>
                        <span className="line-clamp-2 self-center leading-snug">{note.body}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function ratingClass(rating: Rating): string {
  switch (rating) {
    case "observed":
      return "border-success bg-[color-mix(in_srgb,var(--success)_14%,transparent)] font-medium text-ink";
    case "partial":
      return "border-warning bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] font-medium text-ink";
    case "not_observed":
      return "border-danger bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] font-medium text-ink";
    default:
      return "border-muted bg-surface-2 font-medium text-ink";
  }
}
