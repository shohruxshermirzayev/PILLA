"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import {
  type LinguisticsActionState,
  saveTestAction,
  saveTestAnswerAction,
  type StartTestState,
  startTestAction,
  submitTestAction,
  type TestAnswerInput,
} from "@/app/[locale]/(app)/linguistics/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { Link, useRouter } from "@/i18n/navigation";
import type { AttemptItem, LectureOption } from "@/lib/linguistics/server";
import {
  type Audience,
  displayPrompt,
  type ExerciseKind,
  LIMITS,
  type LinguisticsError,
  normalizeAnswer,
  optionCount,
  SECTIONS,
  type Section,
  TEST_PURPOSES,
  type TestPurpose,
} from "@/lib/linguistics/shared";
import { AnswerInputs, type RawAnswer } from "./answer-inputs";
import { LectureSelect } from "./editors";
import { Notice, primaryButton, quietButton, SourceNote } from "./ui";
import { Textarea } from "@/components/forms/textarea";
import type { Script } from "@/lib/linguistics/scripts";

const textareaClass =
  "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink transition-colors duration-150 placeholder:text-muted/70 hover:border-muted/60 aria-[invalid=true]:border-danger";

export interface TestEditorValues {
  /** O\'quv yozuvi (yangi qatorda tanlanadi, keyin o\'zgarmaydi). */
  script: Script;
  id?: string;
  revision?: number;
  title: string;
  description: string;
  purpose: TestPurpose;
  timeLimit: number | null;
  items: string[];
  section: Section | null;
  lectureId: string | null;
  code: string | null;
}

export interface PickerExercise {
  id: string;
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  difficulty: 1 | 2 | 3;
  audience: Audience;
}

/** Sinov muharriri: nom, tavsif, maqsad, vaqt chegarasi va savollar (nashr qilingan mashqlardan, bo'limlar bo'yicha). */
export function TestEditor({
  locale,
  values,
  exercises,
  lectures,
  readOnly,
}: {
  locale: string;
  values: TestEditorValues;
  exercises: PickerExercise[];
  lectures: LectureOption[];
  readOnly: boolean;
}) {
  const t = useTranslations("Linguistics");
  const id = useId();
  const [scope, setScope] = useState<Section | "">(values.section ?? "");
  const [state, action, pending] = useActionState<LinguisticsActionState, FormData>(saveTestAction, { attempt: 0 });
  const [selected, setSelected] = useState(() => new Set(values.items));
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) errorRef.current?.focus();
  }, [state]);
  const invalid = (field: string) => (state.error === field ? true : undefined);
  // Eng yangi reviziya: saqlash natijasi yoki (holat o'zgargach) serverdagi qiymat.
  const revision = Math.max(state.revision ?? 0, values.revision ?? 0);
  const bySection = SECTIONS.map((section) => ({ section, items: exercises.filter((exercise) => exercise.section === section) })).filter((group) => group.items.length > 0);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <form onSubmit={submit} className="grid gap-6">
      <input type="hidden" name="locale" value={locale} />
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="script" value={values.script} />
      <div ref={errorRef} tabIndex={-1} className="outline-none">
        {state.error && <FormMessage tone="error">{t(`errors.${state.error}`)}</FormMessage>}
        {state.saved && !state.error && <Notice>{t("form.saved")}</Notice>}
      </div>
      <fieldset disabled={readOnly} className="grid gap-6">
        <div>
          <label htmlFor={`${id}-title`} className="text-[0.95rem] font-medium">
            {t("testForm.title")}
          </label>
          <input id={`${id}-title`} name="title" maxLength={LIMITS.testTitle.max} defaultValue={values.title} aria-invalid={invalid("title")} className={`${inputClass} mt-2 h-12`} />
        </div>
        <div>
          <label htmlFor={`${id}-description`} className="text-[0.95rem] font-medium">
            {t("testForm.description")}
          </label>
          <Textarea id={`${id}-description`} name="description" rows={3} maxLength={LIMITS.testDescription} defaultValue={values.description} aria-invalid={invalid("description")} className={`mt-2 ${textareaClass}`} />
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-purpose`} className="text-[0.95rem] font-medium">
              {t("testForm.purpose")}
            </label>
            <select id={`${id}-purpose`} name="purpose" defaultValue={values.purpose} aria-describedby={`${id}-purpose-hint`} aria-invalid={invalid("purpose")} className={`${inputClass} mt-2 h-12`}>
              {TEST_PURPOSES.map((purpose) => (
                <option key={purpose} value={purpose}>
                  {t(`tests.purposes.${purpose}`)}
                </option>
              ))}
            </select>
            <p id={`${id}-purpose-hint`} className="mt-1 text-sm text-muted">
              {t("testForm.purposeHint")}
            </p>
          </div>
          <div>
            <label htmlFor={`${id}-limit`} className="text-[0.95rem] font-medium">
              {t("testForm.timeLimit")}
            </label>
            <input
              id={`${id}-limit`}
              name="time_limit"
              type="number"
              min={LIMITS.timeLimit.min}
              max={LIMITS.timeLimit.max}
              defaultValue={values.timeLimit ?? ""}
              aria-describedby={`${id}-limit-hint`}
              aria-invalid={invalid("time_limit")}
              className={`${inputClass} mt-2 h-12`}
            />
            <p id={`${id}-limit-hint`} className="mt-1 text-sm text-muted">
              {t("testForm.timeLimitHint")}
            </p>
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-scope`} className="text-[0.95rem] font-medium">
              {t("testForm.scope")}
            </label>
            <select id={`${id}-scope`} name="section" value={scope} onChange={(event) => setScope(event.target.value as Section | "")} aria-describedby={`${id}-scope-hint`} aria-invalid={invalid("section")} className={`${inputClass} mt-2 h-12`}>
              <option value="">{t("testForm.scopeGeneral")}</option>
              {SECTIONS.map((section) => (
                <option key={section} value={section}>
                  {t(`sections.${section}`)}
                </option>
              ))}
            </select>
            <p id={`${id}-scope-hint`} className="mt-1 text-sm text-muted">
              {t("testForm.scopeHint")}
            </p>
          </div>
          {scope !== "" && <LectureSelect id={id} section={scope} lectures={lectures} value={values.lectureId} invalid={invalid("lecture")} hint={t("testForm.lectureHint")} />}
        </div>
        <div>
          <label htmlFor={`${id}-code`} className="text-[0.95rem] font-medium">
            {t("form.code")}
          </label>
          <input id={`${id}-code`} name="code" maxLength={40} defaultValue={values.code ?? ""} spellCheck={false} aria-describedby={`${id}-code-hint`} aria-invalid={invalid("code")} className={`${inputClass} mt-2 h-12 font-mono sm:max-w-xs`} />
          <p id={`${id}-code-hint`} className="mt-1 text-sm text-muted">
            {t("form.codeHint")}
          </p>
        </div>

        <fieldset aria-invalid={invalid("items")} aria-describedby={`${id}-items-hint`} className="grid gap-4">
          <legend className="text-[0.95rem] font-medium">{t("testForm.items")}</legend>
          <p id={`${id}-items-hint`} className="text-sm text-muted">
            {t("testForm.itemsHint")} <span aria-live="polite">{t("testForm.selected", { count: selected.size })}</span>
          </p>
          {bySection.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-5 py-4 text-muted">{t("testForm.noExercises")}</p>
          ) : (
            bySection.map((group) => (
              <fieldset key={group.section} className="rounded-2xl border border-line p-4">
                <legend className="px-1 text-sm font-semibold">{t(`sections.${group.section}`)}</legend>
                <ul className="grid gap-1">
                  {group.items.map((exercise) => (
                    <li key={exercise.id}>
                      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                        <input
                          type="checkbox"
                          name="item"
                          value={exercise.id}
                          checked={selected.has(exercise.id)}
                          onChange={(event) =>
                            setSelected((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(exercise.id);
                              else next.delete(exercise.id);
                              return next;
                            })
                          }
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]"
                        />
                        <span className="min-w-0">
                          <span className="block break-words">{exercise.prompt.length > 140 ? `${exercise.prompt.slice(0, 140)}…` : exercise.prompt}</span>
                          <span className="mt-0.5 block text-sm text-muted">
                            {t(`form.kinds.${exercise.kind}`)} · {t(`exercise.difficulty.${exercise.difficulty}`)}
                            {exercise.audience === "test" && ` · ${t("form.audiences.test")}`}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            ))
          )}
        </fieldset>
        {!readOnly && (
          <div>
            <button type="submit" disabled={pending} className={primaryButton}>
              {pending ? t("form.saving") : t("form.save")}
            </button>
          </div>
        )}
      </fieldset>
    </form>
  );
}

/** Sinovni boshlash yoki davom ettirish. Vaqtli sinovni yangidan boshlashdan oldin tasdiq so'raladi. */
export function StartTestButton({ locale, testId, label, confirmText }: { locale: string; testId: string; label: string; confirmText?: string }) {
  const t = useTranslations("Linguistics");
  const [state, action, pending] = useActionState<StartTestState, FormData>(startTestAction, { attempt: 0 });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (confirmText && !window.confirm(confirmText)) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-2"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="test" value={testId} />
      <div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {label}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-[0.95rem] text-danger">
          {t(`errors.${state.error}`)}
        </p>
      )}
    </form>
  );
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

const formatClock = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;
  const mm = String(minutes).padStart(hours > 0 ? 2 : 1, "0");
  return hours > 0 ? `${hours}:${mm}:${String(rest).padStart(2, "0")}` : `${mm}:${String(rest).padStart(2, "0")}`;
};

const inputOf = (item: AttemptItem, raw: RawAnswer): TestAnswerInput => ({
  exercise: item.exerciseId,
  kind: item.kind,
  options: optionCount(item),
  left: item.match?.left.length ?? 0,
  raw,
});

const isAnswered = (item: AttemptItem, raw: RawAnswer) => {
  const input = inputOf(item, raw);
  return normalizeAnswer(input.kind, input.raw, { options: input.options, left: input.left }) !== null;
};

/**
 * Sinov ijrochisi: barcha savollar bir sahifada, javoblar o'zgargach avtomatik saqlanadi (matn — biroz kutib).
 * Vaqtli sinovda qolgan vaqt server soatiga moslab ko'rsatiladi; vaqt tugaganda sinov o'zi yakunlanadi (server ham
 * muddatdan keyin javob qabul qilmaydi).
 */
export function TestRunner({ attemptId, deadline, serverNow, items }: { attemptId: string; deadline: string | null; serverNow: string; items: AttemptItem[] }) {
  const t = useTranslations("Linguistics");
  const router = useRouter();
  const id = useId();
  const [answers, setAnswers] = useState<Record<string, RawAnswer>>(() => Object.fromEntries(items.map((item) => [item.exerciseId, (item.answer ?? null) as RawAnswer])));
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState<LinguisticsError | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [submitting, startSubmit] = useTransition();
  const answersRef = useRef(answers);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const finished = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);

  const answeredCount = useMemo(() => items.filter((item) => isAnswered(item, answers[item.exerciseId] ?? null)).length, [items, answers]);

  const submit = useCallback(
    (auto: boolean) => {
      if (finished.current) return;
      if (!auto) {
        const left = items.length - items.filter((item) => isAnswered(item, answersRef.current[item.exerciseId] ?? null)).length;
        if (!window.confirm(left > 0 ? t("tests.submitConfirmUnanswered", { count: left }) : t("tests.submitConfirm"))) return;
      }
      finished.current = true;
      for (const timer of timers.current.values()) clearTimeout(timer);
      timers.current.clear();
      startSubmit(async () => {
        const result = await submitTestAction(
          attemptId,
          items.map((item) => inputOf(item, answersRef.current[item.exerciseId] ?? null)),
        );
        if (!result.ok) {
          if (result.error === "submitted" || result.error === "expired") {
            router.refresh();
            return;
          }
          finished.current = false;
          setError(result.error);
          errorRef.current?.focus();
        }
      });
    },
    [attemptId, items, router, t],
  );

  // Taymer: server va brauzer soati farqi hisobga olinadi; tugaganda avtomatik yakunlash.
  useEffect(() => {
    if (!deadline) return;
    const offset = Date.parse(serverNow) - Date.now();
    const end = Date.parse(deadline);
    const warned = new Set<number>();
    const tick = () => {
      const seconds = (end - (Date.now() + offset)) / 1000;
      setRemaining(seconds);
      for (const mark of [300, 60]) {
        if (seconds <= mark && seconds > 0 && !warned.has(mark)) {
          warned.add(mark);
          setAnnouncement(t("tests.timeWarning", { minutes: mark / 60 }));
        }
      }
      if (seconds <= 0) submit(true);
    };
    const first = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [deadline, serverNow, submit, t]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) clearTimeout(timer);
    };
  }, []);

  const change = (item: AttemptItem, raw: RawAnswer) => {
    if (finished.current) return;
    const next = { ...answersRef.current, [item.exerciseId]: raw };
    answersRef.current = next;
    setAnswers(next);
    const existing = timers.current.get(item.exerciseId);
    if (existing) clearTimeout(existing);
    timers.current.set(
      item.exerciseId,
      setTimeout(
        () => {
          timers.current.delete(item.exerciseId);
          setSaveStatus("saving");
          void saveTestAnswerAction(attemptId, inputOf(item, answersRef.current[item.exerciseId] ?? null)).then((result) => {
            if (result.ok) {
              setSaveStatus("saved");
              return;
            }
            setSaveStatus("error");
            if (result.error === "expired" || result.error === "submitted") router.refresh();
          });
        },
        item.kind === "text" || item.kind === "fill" ? 700 : 150,
      ),
    );
  };

  const low = remaining !== null && remaining <= 60;
  return (
    <div className="grid gap-6">
      <div className="sticky top-(--header-h) z-10 -mx-5 border-b border-line bg-bg/95 px-5 py-3 backdrop-blur sm:-mx-8 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="text-[0.95rem] text-ink">{t("tests.answered", { answered: answeredCount, total: items.length })}</p>
          {deadline && (
            <p className={`text-[0.95rem] ${low ? "font-semibold text-danger" : "text-ink"}`}>
              {t("tests.timeLeft")}{" "}
              <span role="timer" aria-live="off" className="tabular-nums">
                {remaining === null ? "…" : formatClock(remaining)}
              </span>
            </p>
          )}
          <p className="text-sm text-muted" aria-live="polite">
            {saveStatus === "saving" ? t("tests.saving") : saveStatus === "saved" ? t("tests.saved") : saveStatus === "error" ? t("tests.saveFailed") : t("tests.autosave")}
          </p>
        </div>
        <p className="sr-only" aria-live="assertive">
          {announcement}
        </p>
      </div>

      <ol className="grid gap-5">
        {items.map((item, index) => (
          <li key={item.exerciseId}>
            <article aria-labelledby={`${id}-q-${index}`} className="card p-5 sm:p-6">
              <p className="text-sm text-muted">
                {t("tests.question", { number: index + 1, total: items.length })} · {t(`sections.${item.section}`)} · {t(`exercise.difficulty.${item.difficulty}`)}
              </p>
              <h2 id={`${id}-q-${index}`} className="mt-2 text-[1.05rem] leading-relaxed font-medium whitespace-pre-line">
                {displayPrompt(item.kind, item.prompt)}
              </h2>
              <div className="mt-4">
                <AnswerInputs
                  idPrefix={`${id}-${index}`}
                  name={`answer-${index}`}
                  kind={item.kind}
                  options={item.options}
                  match={item.match}
                  blanks={item.blanks}
                  disabled={submitting}
                  value={answers[item.exerciseId] ?? null}
                  onChange={(raw) => change(item, raw)}
                />
              </div>
              <div className="mt-4">
                <SourceNote type={item.sourceType} reference={item.sourceRef} />
              </div>
            </article>
          </li>
        ))}
      </ol>

      <div ref={errorRef} tabIndex={-1} className="outline-none">
        {error && <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage>}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" disabled={submitting} onClick={() => submit(false)} className={primaryButton}>
          {submitting ? t("tests.submitting") : t("tests.submit")}
        </button>
        <p className="text-sm text-muted">{t("tests.submitHint")}</p>
      </div>
      <div>
        <Link href="/linguistics/tests" className={quietButton}>
          {t("tests.later")}
        </Link>
      </div>
    </div>
  );
}
