"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import {
  deleteEssayTaskAction,
  type EssayActionState,
  reviewEssayAction,
  saveEssayTaskAction,
  setEssayTaskStatusAction,
  submitEssayAction,
} from "@/app/[locale]/(app)/linguistics/essays/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { Textarea } from "@/components/forms/textarea";
import { countWords, ESSAY_DECISIONS, ESSAY_LIMITS, type EssayStatus } from "@/lib/linguistics/essays-shared";
import type { LectureOption } from "@/lib/linguistics/server";
import type { SectionOption } from "@/lib/linguistics/sections";
import { type ContentStatus, type Section, statusTransitions } from "@/lib/linguistics/shared";
import { LectureSelect, SectionSelect } from "./editors";
import { Notice, primaryButton, quietButton } from "./ui";
import type { Script } from "@/lib/linguistics/scripts";

const textareaClass =
  "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base leading-relaxed text-ink transition-colors duration-150 placeholder:text-muted/70 hover:border-muted/60 aria-[invalid=true]:border-danger";
const labelClass = "text-[0.95rem] font-medium";

/** Forma `onSubmit` orqali yuboriladi: React 19 `action` formani tozalaydi, xato bo'lsa yozilgan matn yo'qolardi. */
function submitWith(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}

/** Xato xabari: fokus xabarga o'tadi (ekran o'quvchisi o'qiydi), maydon `aria-invalid` bilan belgilanadi. */
function useEssayError(state: EssayActionState) {
  const t = useTranslations("Linguistics.essays.errors");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) ref.current?.focus();
  }, [state]);
  return { ref, message: state.error ? t(state.error) : null, invalid: (field: string) => (state.error === field ? true : undefined) };
}

const STATUS_DOT: Record<EssayStatus, string> = { submitted: "bg-warning", accepted: "bg-success", returned: "bg-danger" };

/** Javob holati: matn asosiy rangda (kontrast), holat rangi faqat nuqtada. */
export function EssayStatusBadge({ status }: { status: EssayStatus }) {
  const t = useTranslations("Linguistics.essays.status");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm whitespace-nowrap text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {t(status)}
    </span>
  );
}

export interface EssayTaskValues {
  /** O\'quv yozuvi (yangi qatorda tanlanadi, keyin o\'zgarmaydi). */
  script: Script;
  id?: string;
  revision?: number;
  section: Section;
  lectureId: string | null;
  title: string;
  prompt: string;
  criteria: string;
  minWords: number;
  maxWords: number;
}

/** Topshiriq muharriri (qoralama): Admin yoki biriktirilgan Expert. Nashr qilingan topshiriq faqat o'qiladi. */
export function EssayTaskEditor({
  locale,
  values,
  readOnly,
  lectures,
  sections,
}: {
  locale: string;
  values: EssayTaskValues;
  readOnly: boolean;
  lectures: LectureOption[];
  sections: readonly SectionOption[];
}) {
  const t = useTranslations("Linguistics");
  const id = useId();
  const [state, action, pending] = useActionState<EssayActionState, FormData>(saveEssayTaskAction, { attempt: 0 });
  const { ref, message, invalid } = useEssayError(state);
  const [section, setSection] = useState<Section>(values.section);
  const revision = Math.max(state.revision ?? 0, values.revision ?? 0);
  return (
    <form onSubmit={submitWith(action)} className="grid gap-6">
      <input type="hidden" name="locale" value={locale} />
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="script" value={values.script} />
      <div ref={ref} tabIndex={-1} className="outline-none">
        {message && <FormMessage tone="error">{message}</FormMessage>}
        {state.saved && !state.error && <Notice>{t("form.saved")}</Notice>}
      </div>
      <fieldset disabled={readOnly} className="grid gap-6">
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-section`} className={labelClass}>
              {t("form.section")}
            </label>
            <SectionSelect id={`${id}-section`} sections={sections} value={section} onChange={setSection} invalid={invalid("section")} />
          </div>
          <LectureSelect id={id} section={section} lectures={lectures} value={values.lectureId} invalid={invalid("lecture")} hint={t("essays.form.lectureHint")} />
        </div>
        <div>
          <label htmlFor={`${id}-title`} className={labelClass}>
            {t("form.title")}
          </label>
          <input id={`${id}-title`} name="title" maxLength={ESSAY_LIMITS.title.max} defaultValue={values.title} aria-invalid={invalid("title")} className={`${inputClass} mt-2 h-12`} />
        </div>
        <div>
          <label htmlFor={`${id}-prompt`} className={labelClass}>
            {t("essays.form.prompt")}
          </label>
          <p id={`${id}-prompt-hint`} className="mt-1 text-sm text-muted">
            {t("essays.form.promptHint")}
          </p>
          <Textarea
            id={`${id}-prompt`}
            name="prompt"
            rows={6}
            maxLength={ESSAY_LIMITS.prompt.max}
            defaultValue={values.prompt}
            aria-describedby={`${id}-prompt-hint`}
            aria-invalid={invalid("prompt")}
            className={`mt-2 ${textareaClass}`}
          />
        </div>
        <div>
          <label htmlFor={`${id}-criteria`} className={labelClass}>
            {t("essays.form.criteria")}
          </label>
          <p id={`${id}-criteria-hint`} className="mt-1 text-sm text-muted">
            {t("essays.form.criteriaHint")}
          </p>
          <Textarea
            id={`${id}-criteria`}
            name="criteria"
            rows={4}
            maxLength={ESSAY_LIMITS.criteria}
            defaultValue={values.criteria}
            aria-describedby={`${id}-criteria-hint`}
            aria-invalid={invalid("criteria")}
            className={`mt-2 ${textareaClass}`}
          />
        </div>
        <fieldset className="grid gap-2">
          <legend className={labelClass}>{t("essays.form.words")}</legend>
          <p id={`${id}-words-hint`} className="text-sm text-muted">
            {t("essays.form.wordsHint")}
          </p>
          <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
            <div>
              <label htmlFor={`${id}-min`} className="text-sm text-muted">
                {t("essays.form.minWords")}
              </label>
              <input
                id={`${id}-min`}
                name="min_words"
                type="number"
                inputMode="numeric"
                min={ESSAY_LIMITS.minWords.min}
                max={ESSAY_LIMITS.minWords.max}
                defaultValue={values.minWords}
                aria-describedby={`${id}-words-hint`}
                aria-invalid={invalid("words")}
                className={`${inputClass} mt-1 h-12`}
              />
            </div>
            <div>
              <label htmlFor={`${id}-max`} className="text-sm text-muted">
                {t("essays.form.maxWords")}
              </label>
              <input
                id={`${id}-max`}
                name="max_words"
                type="number"
                inputMode="numeric"
                min={ESSAY_LIMITS.maxWords.min}
                max={ESSAY_LIMITS.maxWords.max}
                defaultValue={values.maxWords}
                aria-describedby={`${id}-words-hint`}
                aria-invalid={invalid("words")}
                className={`${inputClass} mt-1 h-12`}
              />
            </div>
          </div>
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

/**
 * Holat tugmalari: qoralama ↔ ekspert ko'rigi — har qanday muharrir; nashr, arxiv, nashrdan olish — faqat Admin.
 * Hech qachon nashr qilinmagan, javobsiz qoralamani o'chirish (tasdiq bilan) — ma'ruza va mashqdagidek.
 */
export function EssayTaskStatusActions({ locale, id, status, canManage, canDelete }: { locale: string; id: string; status: ContentStatus; canManage: boolean; canDelete: boolean }) {
  const t = useTranslations("Linguistics");
  const [state, action, pending] = useActionState<EssayActionState, FormData>(setEssayTaskStatusAction, { attempt: 0 });
  const [deleteState, deleteAction, deletePending] = useActionState<EssayActionState, FormData>(deleteEssayTaskAction, { attempt: 0 });
  const transitions = statusTransitions(status, canManage, true).map((item) => ({ next: item.next, label: t(`form.${item.action}`) }));
  const error = state.error ?? deleteState.error;
  return (
    <div className="grid gap-3">
      {error && (
        <p role="alert" className="text-[0.95rem] text-danger">
          {t(`essays.errors.${error}`)}
        </p>
      )}
      {state.saved && !state.error && <Notice>{t("form.statusChanged")}</Notice>}
      <div className="flex flex-wrap gap-3">
        {transitions.map((item) => (
          <form key={item.next} onSubmit={submitWith(action)}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="status" value={item.next} />
            <button type="submit" disabled={pending} className={item.next === "published" ? primaryButton : quietButton}>
              {item.label}
            </button>
          </form>
        ))}
        {canDelete && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!window.confirm(t("form.deleteConfirm"))) return;
              const data = new FormData(event.currentTarget);
              startTransition(() => deleteAction(data));
            }}
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={id} />
            <button type="submit" disabled={deletePending} className={quietButton}>
              {t("form.delete")}
            </button>
          </form>
        )}
      </div>
      {!canManage && (status === "draft" || status === "review") && <p className="text-sm text-muted">{t("form.publishOnlyAdmin")}</p>}
    </div>
  );
}

/** Talaba javobi: so'z hisoblagichi (chegaradan tashqarida — ogohlantirish), yuborishda bazada yana tekshiriladi. */
export function EssayWriteForm({ taskId, minWords, maxWords, attempt }: { taskId: string; minWords: number; maxWords: number; attempt: number }) {
  const t = useTranslations("Linguistics.essays");
  const id = useId();
  const [state, action, pending] = useActionState<EssayActionState, FormData>(submitEssayAction, { attempt: 0 });
  const { ref, message, invalid } = useEssayError(state);
  const [body, setBody] = useState("");
  const words = countWords(body);
  const inRange = words >= minWords && words <= maxWords;
  return (
    <form onSubmit={submitWith(action)} className="grid gap-4">
      <input type="hidden" name="task" value={taskId} />
      <input type="hidden" name="minWords" value={minWords} />
      <input type="hidden" name="maxWords" value={maxWords} />
      <div ref={ref} tabIndex={-1} className="outline-none">
        {message && <FormMessage tone="error">{message}</FormMessage>}
      </div>
      <div>
        <label htmlFor={`${id}-body`} className={labelClass}>
          {attempt > 1 ? t("compose.labelAgain", { attempt }) : t("compose.label")}
        </label>
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {t("compose.hint", { min: minWords, max: maxWords })}
        </p>
        <Textarea
          id={`${id}-body`}
          name="body"
          rows={14}
          maxLength={ESSAY_LIMITS.body}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-describedby={`${id}-hint ${id}-count`}
          aria-invalid={invalid("words") ?? invalid("body")}
          className={`mt-2 ${textareaClass}`}
        />
        <p id={`${id}-count`} className={`mt-2 text-sm tabular-nums ${words > 0 && !inRange ? "text-danger" : "text-muted"}`}>
          {t("compose.count", { count: words, min: minWords, max: maxWords })}
        </p>
      </div>
      <p className="text-sm text-muted">{t("compose.humanOnly")}</p>
      <div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? t("compose.sending") : t("compose.submit")}
        </button>
      </div>
    </form>
  );
}

/** Ko'rib chiqish: qaror (qabul / qaytarish) va izoh — faqat inson. Ball qo'yilmaydi. */
export function EssayReviewForm({ locale, essayId }: { locale: string; essayId: string }) {
  const t = useTranslations("Linguistics.essays");
  const id = useId();
  const [state, action, pending] = useActionState<EssayActionState, FormData>(reviewEssayAction, { attempt: 0 });
  const { ref, message, invalid } = useEssayError(state);
  return (
    <form onSubmit={submitWith(action)} className="grid gap-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="essay" value={essayId} />
      <div ref={ref} tabIndex={-1} className="outline-none">
        {message && <FormMessage tone="error">{message}</FormMessage>}
      </div>
      <fieldset className="grid gap-2">
        <legend className={labelClass}>{t("review.decision")}</legend>
        {ESSAY_DECISIONS.map((decision) => (
          <label key={decision} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 has-[:checked]:border-primary">
            <input type="radio" name="decision" value={decision} required className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--primary)]" />
            <span>
              <span className="block font-medium">{t(`review.decisions.${decision}`)}</span>
              <span className="block text-sm text-muted">{t(`review.decisionHints.${decision}`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div>
        <label htmlFor={`${id}-feedback`} className={labelClass}>
          {t("review.feedback")}
        </label>
        <p id={`${id}-feedback-hint`} className="mt-1 text-sm text-muted">
          {t("review.feedbackHint")}
        </p>
        <Textarea
          id={`${id}-feedback`}
          name="feedback"
          rows={6}
          required
          minLength={ESSAY_LIMITS.feedback.min}
          maxLength={ESSAY_LIMITS.feedback.max}
          aria-describedby={`${id}-feedback-hint`}
          aria-invalid={invalid("feedback")}
          className={`mt-2 ${textareaClass}`}
        />
      </div>
      <div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? t("review.saving") : t("review.submit")}
        </button>
      </div>
    </form>
  );
}
