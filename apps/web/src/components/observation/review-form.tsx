"use client";

import { useLocale, useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { type ReviewState, reviewSubmissionAction } from "@/app/[locale]/(app)/observation/actions";
import { FormMessage } from "@/components/forms/fields";
import { bandIndex, pickText, type RubricStructure, scorePercent } from "@/lib/observation/shared";
import { primaryButton, quietButton, textareaClass } from "./ui";
import { Textarea } from "@/components/forms/textarea";

/**
 * Rubrika bo'yicha baholash: har bir mezonga 1–4 daraja (deskriptor ko'rinadi), foiz va natija darajasi jonli
 * hisoblanadi (yakuniy hisob bazada). Qaror: baholash yoki tuzatish uchun qaytarish (izoh majburiy).
 */
export function ReviewForm({ submissionId, rubric }: { submissionId: string; rubric: RubricStructure }) {
  const t = useTranslations("Observation.review");
  const te = useTranslations("Observation.errors");
  const locale = useLocale();
  // Tarmoq uzilsa amal xato bilan qaytadi (xato sahifasi emas): darajalar va izohlar formada qoladi.
  const [state, action, pending] = useActionState<ReviewState, FormData>(async (previous, formData) => {
    try {
      return await reviewSubmissionAction(previous, formData);
    } catch (caught) {
      // Muvaffaqiyatli baholashdan keyingi redirect xato emas.
      unstable_rethrow(caught);
      return { attempt: previous.attempt + 1, error: "failed" };
    }
  }, { attempt: 0 });
  const [scores, setScores] = useState<Record<string, number>>({});
  // Izohlar holatda saqlanadi: server xato qaytarsa ham (forma qayta tiklanganda) yozilgan matn yo'qolmaydi.
  const [texts, setTexts] = useState({ strengths: "", improvements: "", recommendations: "" });
  const [localError, setLocalError] = useState<"feedbackMissing" | null>(null);
  const percent = scorePercent(rubric, scores);
  const band = percent === null ? null : rubric.bands[bandIndex(rubric, percent)];
  const scored = Object.keys(scores).length;
  const error = localError ?? state.error;
  // Xato tugmalar yonida ko'rsatiladi va fokus oladi: baholovchi uzun formaning pastida tugmani bosgan.
  const errorBox = useRef<HTMLDivElement>(null);
  const [errorTick, setErrorTick] = useState(0);
  useEffect(() => {
    if (error) errorBox.current?.focus();
  }, [error, state.attempt, errorTick]);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        const decision = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value;
        const has = (value: string) => value.trim().length > 0;
        const missing = decision === "returned" ? !has(texts.improvements) : !has(texts.strengths) && !has(texts.improvements) && !has(texts.recommendations);
        if (missing) {
          event.preventDefault();
          setLocalError("feedbackMissing");
          setErrorTick((tick) => tick + 1);
          return;
        }
        setLocalError(null);
        if (decision === "graded" && !window.confirm(t("gradeConfirm"))) event.preventDefault();
      }}
      // Pastdagi qotirilgan natija paneli va yuqoridagi sarlavha fokuslangan maydonni yopmasin (WCAG 2.4.11).
      className="grid gap-6 [&_:is(button,input,textarea)]:scroll-mt-24 [&_:is(button,input,textarea)]:scroll-mb-28"
    >
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="locale" value={locale} />

      {rubric.criteria.map((criterion) => (
        <fieldset key={criterion.code} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <input type="hidden" name="criterion" value={criterion.code} />
          <legend className="sr-only">{pickText(criterion.title, locale)}</legend>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p aria-hidden="true" className="font-medium">
              {pickText(criterion.title, locale)}
            </p>
            <span className="text-sm text-muted">{t("weight", { weight: criterion.weight })}</span>
          </div>
          {criterion.focus && pickText(criterion.focus, locale) && <p className="mt-1 text-sm leading-relaxed text-muted">{pickText(criterion.focus, locale)}</p>}
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {[...rubric.levels]
              .sort((a, b) => b.value - a.value)
              .map((level) => {
                const descriptor = criterion.descriptors?.[String(level.value)];
                const checked = scores[criterion.code] === level.value;
                return (
                  <label
                    key={level.value}
                    className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                      checked ? "border-primary bg-[color-mix(in_srgb,var(--primary)_8%,transparent)]" : "border-line hover:border-muted/60"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`score.${criterion.code}`}
                        value={level.value}
                        checked={checked}
                        required
                        onChange={() => setScores((previous) => ({ ...previous, [criterion.code]: level.value }))}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      <span className="font-medium">
                        {level.value} — {pickText(level.label, locale)}
                      </span>
                    </span>
                    {descriptor && <span className="text-sm leading-relaxed text-muted">{pickText(descriptor, locale)}</span>}
                  </label>
                );
              })}
          </div>
        </fieldset>
      ))}

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border" aria-live="polite">
        {percent === null ? (
          <p className="text-[0.95rem] text-muted">{t("scoredOf", { done: scored, total: rubric.criteria.length })}</p>
        ) : (
          <p className="text-[0.95rem]">
            {t("total")} <span className="font-serif text-2xl font-medium tabular-nums">{percent}%</span>
            {band && <span className="ml-2 text-muted">{pickText(band.label, locale)}</span>}
          </p>
        )}
      </div>

      {(["strengths", "improvements", "recommendations"] as const).map((key) => (
        <div key={key}>
          <label htmlFor={`review-${key}`} className="text-[0.95rem] font-medium">
            {t(key)}
          </label>
          <p id={`review-${key}-hint`} className="mt-0.5 text-sm text-muted">
            {t(`${key}Hint`)}
          </p>
          <Textarea
            id={`review-${key}`}
            name={key}
            rows={4}
            maxLength={3000}
            value={texts[key]}
            onChange={(event) => setTexts((previous) => ({ ...previous, [key]: event.target.value }))}
            aria-describedby={`review-${key}-hint${error === "feedbackMissing" ? " review-error" : ""}`}
            aria-invalid={error === "feedbackMissing" && key === "improvements" ? true : undefined}
            className={`mt-2 ${textareaClass}`}
          />
        </div>
      ))}

      {error && (
        <FormMessage tone="error" id="review-error" focusRef={errorBox}>
          {te(error)}
        </FormMessage>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" name="decision" value="graded" className={primaryButton} disabled={pending}>
          {pending ? t("saving") : t("grade")}
        </button>
        <button type="submit" name="decision" value="returned" className={quietButton} disabled={pending}>
          {t("return")}
        </button>
      </div>
      <p className="text-sm text-muted">{t("returnHint")}</p>
    </form>
  );
}
