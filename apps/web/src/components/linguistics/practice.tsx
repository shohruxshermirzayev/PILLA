"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { type AnswerState, answerAction } from "@/app/[locale]/(app)/linguistics/actions";
import type { ExerciseKind, SourceType } from "@/lib/linguistics/shared";
import { primaryButton, quietButton, SourceNote } from "./ui";

export interface PracticeExercise {
  id: string;
  kind: ExerciseKind;
  prompt: string;
  options: string[];
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
}

/** To'g'ri javobni matnga aylantiradi (variant matni yoki qabul qilinadigan javoblar). */
function answerText(exercise: PracticeExercise, value: unknown): string {
  if (exercise.kind === "single" && typeof value === "number") return exercise.options[value] ?? "";
  if (exercise.kind === "multiple" && Array.isArray(value)) return value.map((index) => exercise.options[Number(index)] ?? "").join("; ");
  if (Array.isArray(value)) return value.map(String).join(" / ");
  return typeof value === "string" ? value : "";
}

/**
 * Bitta mashq: javob — tekshirish — natija (to'g'rimi, to'g'ri javob, izoh). Forma `action` emas, `onSubmit`
 * orqali yuboriladi: React 19 `action` tugagach formani tozalaydi, xato bo'lsa tanlov yo'qolardi.
 */
export function ExerciseCard({ exercise, number }: { exercise: PracticeExercise; number: number }) {
  const t = useTranslations("Linguistics");
  const id = useId();
  const [state, action, pending] = useActionState<AnswerState, FormData>(answerAction, { attempt: 0 });
  // «Qayta urinish» natijani yashiradi va forma maydonlarini yangidan chizadi (kalit orqali).
  const [round, setRound] = useState(0);
  const [hiddenAttempt, setHiddenAttempt] = useState(-1);
  const resultRef = useRef<HTMLDivElement>(null);
  const result = state.result && state.attempt !== hiddenAttempt ? state.result : null;
  const error = state.error && state.attempt !== hiddenAttempt ? state.error : null;

  useEffect(() => {
    if (state.attempt > 0 && state.attempt !== hiddenAttempt) resultRef.current?.focus();
  }, [state.attempt, hiddenAttempt]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
  const retry = () => {
    setHiddenAttempt(state.attempt);
    setRound((value) => value + 1);
  };

  return (
    <article id={`exercise-${exercise.id}`} aria-labelledby={`${id}-prompt`} className="scroll-mt-20 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span>
          {number}. {t(`exercise.difficulty.${exercise.difficulty}`)}
        </span>
      </div>
      <h3 id={`${id}-prompt`} className="mt-2 text-[1.05rem] leading-relaxed font-medium whitespace-pre-line">
        {exercise.prompt}
      </h3>
      <form key={round} onSubmit={submit} className="mt-4 grid gap-4">
        <input type="hidden" name="exercise" value={exercise.id} />
        <input type="hidden" name="kind" value={exercise.kind} />
        <input type="hidden" name="optionCount" value={exercise.options.length} />
        {exercise.kind === "text" ? (
          <div>
            <label htmlFor={`${id}-answer`} className="text-[0.95rem] font-medium">
              {t("exercise.textAnswer")}
            </label>
            <input id={`${id}-answer`} name="answer" maxLength={200} disabled={result !== null} autoComplete="off" className="mt-2 block h-12 w-full rounded-[10px] border border-line bg-surface px-4 text-base text-ink" />
          </div>
        ) : (
          <fieldset disabled={result !== null}>
            <legend className="text-sm text-muted">{exercise.kind === "single" ? t("exercise.chooseOne") : t("exercise.chooseMany")}</legend>
            <ul className="mt-2 grid gap-2">
              {exercise.options.map((option, index) => (
                <li key={index}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line px-4 py-2.5 has-[:checked]:border-primary">
                    <input type={exercise.kind === "single" ? "radio" : "checkbox"} name="answer" value={index} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
                    <span className="leading-relaxed">{option}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        {result === null && (
          <div>
            <button type="submit" disabled={pending} className={primaryButton}>
              {pending ? t("exercise.checking") : t("exercise.check")}
            </button>
          </div>
        )}
      </form>
      <div ref={resultRef} tabIndex={-1} className="mt-4 outline-none" aria-live="polite">
        {error && (
          <p role="alert" className="text-[0.95rem] text-danger">
            {t(`errors.${error}`)}
          </p>
        )}
        {result && (
          <div className={`grid gap-3 rounded-xl border px-4 py-3 ${result.correct ? "border-[color-mix(in_srgb,var(--success)_55%,transparent)]" : "border-[color-mix(in_srgb,var(--danger)_45%,transparent)]"}`}>
            <p className="font-medium text-ink">{result.correct ? t("exercise.correct") : t("exercise.wrong")}</p>
            {!result.correct && <p className="text-ink">{t("exercise.correctAnswer", { answer: answerText(exercise, result.correctAnswer) })}</p>}
            {result.explanation && (
              <div>
                <p className="text-sm font-medium text-muted">{t("exercise.explanation")}</p>
                <p className="mt-1 leading-relaxed whitespace-pre-line text-ink">{result.explanation}</p>
              </div>
            )}
            <div>
              <button type="button" onClick={retry} className={quietButton}>
                {t("exercise.again")}
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="mt-4">
        <SourceNote type={exercise.sourceType} reference={exercise.sourceRef} />
      </div>
    </article>
  );
}
