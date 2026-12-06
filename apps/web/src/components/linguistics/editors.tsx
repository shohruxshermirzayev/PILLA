"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import {
  deleteContentAction,
  type LinguisticsActionState,
  reorderAction,
  saveExerciseAction,
  saveLectureAction,
  setStatusAction,
} from "@/app/[locale]/(app)/linguistics/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import {
  type Audience,
  AUDIENCES,
  type ContentStatus,
  type ExerciseKind,
  fillKeyText,
  isMatchOptions,
  KINDS,
  LIMITS,
  moveItem,
  nestTopics,
  type Section,
  SOURCE_TYPES,
  type SourceType,
  splitMatching,
  splitOrdering,
  statusTransitions,
  wordsMarkup,
} from "@/lib/linguistics/shared";
import { type SectionOption, selectableSections } from "@/lib/linguistics/sections";
import type { LectureOption } from "@/lib/linguistics/server";
import { Notice, primaryButton, quietButton, smallButton } from "./ui";
import { Textarea } from "@/components/forms/textarea";
import type { Script } from "@/lib/linguistics/scripts";

const textareaClass =
  "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink transition-colors duration-150 placeholder:text-muted/70 hover:border-muted/60 aria-[invalid=true]:border-danger";

/** Xato xabari: fokus xabarga o'tadi (ekran o'quvchisi o'qiydi), maydon `aria-invalid` bilan belgilanadi. */
function useFormError(state: LinguisticsActionState) {
  const t = useTranslations("Linguistics.errors");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) ref.current?.focus();
  }, [state]);
  const message = state.error ? t(state.error) : null;
  const invalid = (field: string) => (state.error === field ? true : undefined);
  return { ref, message, invalid };
}

/** Forma `onSubmit` orqali yuboriladi: React 19 `action` formani tozalaydi, xato bo'lsa kiritilganlar yo'qolardi. */
function submitWith(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}

/** Manba turi va havolasi: rasmiy/litsenziyalangan manbada havola majburiy (bazada ham tekshiriladi). */
function SourceFields({ id, sourceType, sourceRef, invalid }: { id: string; sourceType: SourceType; sourceRef: string; invalid: (field: string) => true | undefined }) {
  const t = useTranslations("Linguistics");
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-source-type`} className="text-[0.95rem] font-medium">
          {t("form.sourceType")}
        </label>
        <select id={`${id}-source-type`} name="source_type" defaultValue={sourceType} aria-invalid={invalid("source_type")} className={`${inputClass} mt-2 h-12`}>
          {SOURCE_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`exercise.sources.${type}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-source-ref`} className="text-[0.95rem] font-medium">
          {t("form.sourceRef")}
        </label>
        <input id={`${id}-source-ref`} name="source_ref" maxLength={LIMITS.sourceRef} defaultValue={sourceRef} aria-describedby={`${id}-source-ref-hint`} aria-invalid={invalid("source_ref")} className={`${inputClass} mt-2 h-12`} />
        <p id={`${id}-source-ref-hint`} className="mt-1 text-sm text-muted">
          {t("form.sourceRefHint")}
        </p>
      </div>
    </div>
  );
}

/** Kontent kodi (ixtiyoriy, takrorlanmas): `L-01-03`, `L-01-03-Q05`. */
function CodeField({ id, code, invalid }: { id: string; code: string | null; invalid: (field: string) => true | undefined }) {
  const t = useTranslations("Linguistics");
  return (
    <div>
      <label htmlFor={`${id}-code`} className="text-[0.95rem] font-medium">
        {t("form.code")}
      </label>
      <input
        id={`${id}-code`}
        name="code"
        maxLength={40}
        defaultValue={code ?? ""}
        autoCapitalize="characters"
        spellCheck={false}
        aria-describedby={`${id}-code-hint`}
        aria-invalid={invalid("code")}
        className={`${inputClass} mt-2 h-12 font-mono sm:max-w-xs`}
      />
      <p id={`${id}-code-hint`} className="mt-1 text-sm text-muted">
        {t("form.codeHint")}
      </p>
    </div>
  );
}

/**
 * Bo'lim tanlash: katalog tartibida, faqat faol bo'limlar (arxivdagi bo'limga yozib bo'lmaydi); mavjud kontent arxivdagi
 * bo'limda bo'lsa — u ham «arxivda» belgisi bilan qoladi.
 */
export function SectionSelect({
  id,
  sections,
  value,
  onChange,
  invalid,
  empty,
  describedBy,
}: {
  id: string;
  sections: readonly SectionOption[];
  value: string;
  onChange: (value: string) => void;
  invalid: true | undefined;
  /** Bo'sh tanlov yorlig'i (masalan, «umumiy nazorat»); berilmasa — bo'sh tanlov yo'q. */
  empty?: string;
  describedBy?: string;
}) {
  const t = useTranslations("Linguistics");
  return (
    <select id={id} name="section" value={value} onChange={(event) => onChange(event.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`${inputClass} mt-2 h-12`}>
      {empty !== undefined && <option value="">{empty}</option>}
      {selectableSections(sections, value || null).map((section) => (
        <option key={section.code} value={section.code}>
          {section.status === "archived" ? t("sectionsAdmin.archivedOption", { title: section.title }) : section.title}
        </option>
      ))}
    </select>
  );
}

/** Mavzu tanlash: faqat tanlangan bo'lim mavzulari (bazada ham bo'lim mosligi tekshiriladi). */
export function LectureSelect({
  id,
  section,
  lectures,
  value,
  invalid,
  hint,
}: {
  id: string;
  section: Section | null;
  lectures: LectureOption[];
  value: string | null;
  invalid: true | undefined;
  hint: string;
}) {
  const t = useTranslations("Linguistics");
  // Kichik mavzular otasidan keyin, «—» belgisi bilan.
  const visible = nestTopics(lectures.filter((lecture) => section === null || lecture.section === section)).flatMap(({ item, children }) => [item, ...children]);
  return (
    <div>
      <label htmlFor={`${id}-lecture`} className="text-[0.95rem] font-medium">
        {t("form.lecture")}
      </label>
      <select key={section ?? "all"} id={`${id}-lecture`} name="lecture" defaultValue={visible.some((lecture) => lecture.id === value) ? (value ?? "") : ""} aria-describedby={`${id}-lecture-hint`} aria-invalid={invalid} className={`${inputClass} mt-2 h-12`}>
        <option value="">{t("form.noLecture")}</option>
        {visible.map((lecture) => (
          <option key={lecture.id} value={lecture.id}>
            {`${lecture.parentId ? "— " : ""}${lecture.status === "published" ? lecture.title : t("form.lectureDraft", { title: lecture.title })}`}
          </option>
        ))}
      </select>
      <p id={`${id}-lecture-hint`} className="mt-1 text-sm text-muted">
        {hint}
      </p>
    </div>
  );
}

export interface LectureValues {
  /** O\'quv yozuvi (yangi qatorda tanlanadi, keyin o\'zgarmaydi). */
  script: Script;
  id?: string;
  revision?: number;
  section: Section;
  title: string;
  body: string;
  position: number;
  objective: string;
  sourceType: SourceType;
  sourceRef: string;
  code: string | null;
  parentId: string | null;
}

export function LectureEditor({
  locale,
  values,
  readOnly,
  sections,
  lectures,
  hasChildren,
}: {
  locale: string;
  values: LectureValues;
  readOnly: boolean;
  sections: readonly SectionOption[];
  /** Ota mavzu tanlash uchun mavzular (shu bo'limning yuqori darajalilari ko'rsatiladi). */
  lectures: LectureOption[];
  /** Kichik mavzulari bor mavzu o'zi kichik mavzu bo'la olmaydi. */
  hasChildren: boolean;
}) {
  const t = useTranslations("Linguistics");
  const id = useId();
  const [state, action, pending] = useActionState<LinguisticsActionState, FormData>(saveLectureAction, { attempt: 0 });
  const { ref, message, invalid } = useFormError(state);
  const [section, setSection] = useState<Section>(values.section);
  const parents = lectures.filter((lecture) => lecture.section === section && lecture.parentId === null && lecture.id !== values.id);
  // Eng yangi reviziya: saqlash natijasi yoki (holat o'zgargach) serverdagi qiymat.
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
        <div className="grid gap-6 sm:grid-cols-[1fr_10rem]">
          <div>
            <label htmlFor={`${id}-section`} className="text-[0.95rem] font-medium">
              {t("form.section")}
            </label>
            <SectionSelect id={`${id}-section`} sections={sections} value={section} onChange={setSection} invalid={invalid("section")} />
          </div>
          <div>
            <label htmlFor={`${id}-position`} className="text-[0.95rem] font-medium">
              {t("form.position")}
            </label>
            <input id={`${id}-position`} name="position" type="number" min={0} max={LIMITS.position} defaultValue={values.position} aria-invalid={invalid("position")} className={`${inputClass} mt-2 h-12`} />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-title`} className="text-[0.95rem] font-medium">
            {t("form.title")}
          </label>
          <input id={`${id}-title`} name="title" maxLength={LIMITS.title.max} defaultValue={values.title} aria-invalid={invalid("title")} className={`${inputClass} mt-2 h-12`} />
        </div>
        <div>
          <label htmlFor={`${id}-parent`} className="text-[0.95rem] font-medium">
            {t("form.parent")}
          </label>
          <select
            key={section}
            id={`${id}-parent`}
            name="parent"
            defaultValue={parents.some((lecture) => lecture.id === values.parentId) ? (values.parentId ?? "") : ""}
            disabled={hasChildren}
            aria-describedby={`${id}-parent-hint`}
            aria-invalid={invalid("parent")}
            className={`${inputClass} mt-2 h-12`}
          >
            <option value="">{t("form.noParent")}</option>
            {parents.map((lecture) => (
              <option key={lecture.id} value={lecture.id}>
                {lecture.status === "published" ? lecture.title : t("form.lectureDraft", { title: lecture.title })}
              </option>
            ))}
          </select>
          <p id={`${id}-parent-hint`} className="mt-1 text-sm text-muted">
            {hasChildren ? t("form.parentHasChildren") : t("form.parentHint")}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-objective`} className="text-[0.95rem] font-medium">
            {t("form.objective")}
          </label>
          <p id={`${id}-objective-hint`} className="mt-1 text-sm text-muted">
            {t("form.objectiveHint")}
          </p>
          <Textarea id={`${id}-objective`} name="objective" rows={3} maxLength={LIMITS.objective} defaultValue={values.objective} aria-describedby={`${id}-objective-hint`} aria-invalid={invalid("objective")} className={`mt-2 ${textareaClass}`} />
        </div>
        <div>
          <label htmlFor={`${id}-body`} className="text-[0.95rem] font-medium">
            {t("form.body")}
          </label>
          <p id={`${id}-body-hint`} className="mt-1 text-sm text-muted">
            {t("form.bodyHint")}
          </p>
          <Textarea id={`${id}-body`} name="body" rows={16} maxLength={LIMITS.body} defaultValue={values.body} aria-describedby={`${id}-body-hint`} aria-invalid={invalid("body")} className={`mt-2 ${textareaClass}`} />
        </div>
        <SourceFields id={id} sourceType={values.sourceType} sourceRef={values.sourceRef} invalid={invalid} />
        <CodeField id={id} code={values.code} invalid={invalid} />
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

export interface ExerciseValues {
  /** O\'quv yozuvi (yangi qatorda tanlanadi, keyin o\'zgarmaydi). */
  script: Script;
  id?: string;
  revision?: number;
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  /** Bazadagi variantlar: massiv yoki moslashtirishda {left, right}. */
  options: unknown;
  answer: unknown;
  audience: Audience;
  explanation: string;
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
  lectureId: string | null;
  code: string | null;
}

export function ExerciseEditor({
  locale,
  values,
  readOnly,
  lectures,
  sections,
}: {
  locale: string;
  values: ExerciseValues;
  readOnly: boolean;
  lectures: LectureOption[];
  sections: readonly SectionOption[];
}) {
  const t = useTranslations("Linguistics");
  const id = useId();
  const [state, action, pending] = useActionState<LinguisticsActionState, FormData>(saveExerciseAction, { attempt: 0 });
  const { ref, message, invalid } = useFormError(state);
  const [kind, setKind] = useState<ExerciseKind>(values.kind);
  const [section, setSection] = useState<Section>(values.section);
  const listOptions = Array.isArray(values.options) ? values.options.map(String) : [];
  const initialCorrect = new Set<number>(
    typeof values.answer === "number" ? [values.answer] : Array.isArray(values.answer) && (values.kind === "single" || values.kind === "multiple") ? values.answer.map(Number) : [],
  );
  // Qator kalitlari: boshlang'ichlari — tartib raqami (server va brauzerda bir xil, aks holda `id`/`htmlFor` gidratatsiyada
  // mos kelmasdi), yangi qo'shilganlari — shu komponent hisoblagichidan (faqat bosilganda, boshlang'ichlardan katta).
  const addedKeys = useRef(1000);
  const newKey = () => ++addedKeys.current;
  const [options, setOptions] = useState(() =>
    (listOptions.length > 0 ? listOptions : ["", ""]).map((text, index) => ({ key: index, text, correct: initialCorrect.has(index) })),
  );
  const initialMatch = values.kind === "matching" && isMatchOptions(values.options) ? splitMatching(values.options, values.answer) : null;
  const [pairs, setPairs] = useState(() =>
    (initialMatch?.pairs.length ? initialMatch.pairs : [
      { left: "", right: "" },
      { left: "", right: "" },
    ]).map((pair, index) => ({ key: index, ...pair })),
  );
  const distractors = initialMatch?.distractors.join("\n") ?? "";
  const accepted = values.kind === "text" && Array.isArray(values.answer) ? values.answer.map(String).join("\n") : "";
  const ordering = values.kind === "ordering" ? splitOrdering(listOptions, values.answer).join("\n") : "";
  const words = values.kind === "words" ? wordsMarkup(listOptions, values.answer) : "";
  const fillKey = values.kind === "fill" ? fillKeyText(values.answer) : "";
  // Eng yangi reviziya: saqlash natijasi yoki (holat o'zgargach) serverdagi qiymat.
  const revision = Math.max(state.revision ?? 0, values.revision ?? 0);
  const update = (index: number, patch: Partial<(typeof options)[number]>) =>
    setOptions((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : kind === "single" && patch.correct ? { ...item, correct: false } : item)));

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
        <div className="grid gap-6 sm:grid-cols-3">
          <div>
            <label htmlFor={`${id}-section`} className="text-[0.95rem] font-medium">
              {t("form.section")}
            </label>
            <SectionSelect id={`${id}-section`} sections={sections} value={section} onChange={setSection} invalid={invalid("section")} />
          </div>
          <div>
            <label htmlFor={`${id}-kind`} className="text-[0.95rem] font-medium">
              {t("form.kind")}
            </label>
            <select id={`${id}-kind`} name="kind" value={kind} onChange={(event) => setKind(event.target.value as ExerciseKind)} aria-invalid={invalid("kind")} className={`${inputClass} mt-2 h-12`}>
              {KINDS.map((item) => (
                <option key={item} value={item}>
                  {t(`form.kinds.${item}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-difficulty`} className="text-[0.95rem] font-medium">
              {t("form.difficulty")}
            </label>
            <select id={`${id}-difficulty`} name="difficulty" defaultValue={values.difficulty} aria-invalid={invalid("difficulty")} className={`${inputClass} mt-2 h-12`}>
              {([1, 2, 3] as const).map((level) => (
                <option key={level} value={level}>
                  {t(`exercise.difficulty.${level}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-prompt`} className="text-[0.95rem] font-medium">
            {t("form.prompt")}
          </label>
          {kind === "fill" && (
            <p id={`${id}-prompt-hint`} className="mt-1 text-sm text-muted">
              {t("form.fillPromptHint")}
            </p>
          )}
          <Textarea
            id={`${id}-prompt`}
            name="prompt"
            rows={3}
            maxLength={LIMITS.prompt.max}
            defaultValue={values.prompt}
            aria-describedby={kind === "fill" ? `${id}-prompt-hint` : undefined}
            aria-invalid={invalid("prompt")}
            className={`mt-2 ${textareaClass}`}
          />
        </div>

        {kind === "matching" ? (
          <fieldset aria-invalid={invalid("options") ?? invalid("answer")} className="grid gap-3">
            <legend className="text-[0.95rem] font-medium">{t("form.pairs")}</legend>
            <p id={`${id}-pairs-hint`} className="text-sm text-muted">
              {t("form.pairsHint")}
            </p>
            <ul className="grid gap-3">
              {pairs.map((pair, index) => (
                <li key={pair.key} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                  <div>
                    <label htmlFor={`${id}-left-${pair.key}`} className="sr-only">
                      {t("form.pairLeft", { number: index + 1 })}
                    </label>
                    <input
                      id={`${id}-left-${pair.key}`}
                      name="pair_left"
                      value={pair.left}
                      onChange={(event) => setPairs((items) => items.map((item, i) => (i === index ? { ...item, left: event.target.value } : item)))}
                      maxLength={LIMITS.option}
                      placeholder={t("form.pairLeft", { number: index + 1 })}
                      aria-describedby={`${id}-pairs-hint`}
                      className={`${inputClass} h-11`}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${id}-right-${pair.key}`} className="sr-only">
                      {t("form.pairRight", { number: index + 1 })}
                    </label>
                    <input
                      id={`${id}-right-${pair.key}`}
                      name="pair_right"
                      value={pair.right}
                      onChange={(event) => setPairs((items) => items.map((item, i) => (i === index ? { ...item, right: event.target.value } : item)))}
                      maxLength={LIMITS.option}
                      placeholder={t("form.pairRight", { number: index + 1 })}
                      className={`${inputClass} h-11`}
                    />
                  </div>
                  {pairs.length > LIMITS.pairs.min && (
                    <button type="button" className={smallButton} onClick={() => setPairs((items) => items.filter((_, i) => i !== index))} aria-label={t("form.removePair", { number: index + 1 })}>
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {pairs.length < LIMITS.pairs.max && (
              <div>
                <button type="button" className={quietButton} onClick={() => setPairs((items) => [...items, { key: newKey(), left: "", right: "" }])}>
                  {t("form.addPair")}
                </button>
              </div>
            )}
            <div>
              <label htmlFor={`${id}-distractors`} className="text-[0.95rem] font-medium">
                {t("form.distractors")}
              </label>
              <p id={`${id}-distractors-hint`} className="mt-1 text-sm text-muted">
                {t("form.distractorsHint")}
              </p>
              <Textarea id={`${id}-distractors`} name="distractors" rows={3} defaultValue={distractors} aria-describedby={`${id}-distractors-hint`} className={`mt-2 ${textareaClass}`} />
            </div>
          </fieldset>
        ) : kind === "ordering" ? (
          <div>
            <label htmlFor={`${id}-ordering`} className="text-[0.95rem] font-medium">
              {t("form.orderingItems")}
            </label>
            <p id={`${id}-ordering-hint`} className="mt-1 text-sm text-muted">
              {t("form.orderingHint")}
            </p>
            <Textarea id={`${id}-ordering`} name="ordering" rows={6} defaultValue={ordering} aria-describedby={`${id}-ordering-hint`} aria-invalid={invalid("options")} className={`mt-2 ${textareaClass}`} />
          </div>
        ) : kind === "words" ? (
          <div>
            <label htmlFor={`${id}-words`} className="text-[0.95rem] font-medium">
              {t("form.wordsText")}
            </label>
            <p id={`${id}-words-hint`} className="mt-1 text-sm text-muted">
              {t("form.wordsHint")}
            </p>
            <Textarea id={`${id}-words`} name="words" rows={4} defaultValue={words} aria-describedby={`${id}-words-hint`} aria-invalid={invalid("options") ?? invalid("answer")} className={`mt-2 ${textareaClass}`} />
          </div>
        ) : kind === "fill" ? (
          <div>
            <label htmlFor={`${id}-blanks`} className="text-[0.95rem] font-medium">
              {t("form.fillKey")}
            </label>
            <p id={`${id}-blanks-hint`} className="mt-1 text-sm text-muted">
              {t("form.fillKeyHint")}
            </p>
            <Textarea id={`${id}-blanks`} name="blanks" rows={4} defaultValue={fillKey} aria-describedby={`${id}-blanks-hint`} aria-invalid={invalid("answer")} className={`mt-2 ${textareaClass}`} />
          </div>
        ) : kind === "text" ? (
          <div>
            <label htmlFor={`${id}-accepted`} className="text-[0.95rem] font-medium">
              {t("form.accepted")}
            </label>
            <p id={`${id}-accepted-hint`} className="mt-1 text-sm text-muted">
              {t("form.acceptedHint")}
            </p>
            <Textarea id={`${id}-accepted`} name="accepted" rows={4} defaultValue={accepted} aria-describedby={`${id}-accepted-hint`} aria-invalid={invalid("answer")} className={`mt-2 ${textareaClass}`} />
          </div>
        ) : (
          <fieldset aria-invalid={invalid("options") ?? invalid("answer")}>
            <legend className="text-[0.95rem] font-medium">{t("form.options")}</legend>
            <ul className="mt-3 grid gap-3">
              {options.map((option, index) => (
                <li key={option.key} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <label htmlFor={`${id}-option-${option.key}`} className="sr-only">
                      {t("form.option", { number: index + 1 })}
                    </label>
                    <input
                      id={`${id}-option-${option.key}`}
                      name="option"
                      value={option.text}
                      onChange={(event) => update(index, { text: event.target.value })}
                      maxLength={LIMITS.option}
                      placeholder={t("form.option", { number: index + 1 })}
                      className={`${inputClass} h-11`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex min-h-11 items-center gap-2 text-[0.95rem]">
                      <input
                        type={kind === "single" ? "radio" : "checkbox"}
                        name="correct"
                        value={index}
                        checked={option.correct}
                        onChange={(event) => update(index, { correct: event.target.checked })}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                      {t("form.correctOption", { number: index + 1 })}
                    </label>
                    {options.length > LIMITS.options.min && (
                      <button type="button" className={smallButton} onClick={() => setOptions((items) => items.filter((_, i) => i !== index))} aria-label={t("form.removeOption", { number: index + 1 })}>
                        ×
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {options.length < LIMITS.options.max && (
              <button type="button" className={`${quietButton} mt-3`} onClick={() => setOptions((items) => [...items, { key: newKey(), text: "", correct: false }])}>
                {t("form.addOption")}
              </button>
            )}
          </fieldset>
        )}

        <div>
          <label htmlFor={`${id}-explanation`} className="text-[0.95rem] font-medium">
            {t("form.explanation")}
          </label>
          <Textarea id={`${id}-explanation`} name="explanation" rows={3} maxLength={LIMITS.explanation} defaultValue={values.explanation} aria-invalid={invalid("explanation")} className={`mt-2 ${textareaClass}`} />
        </div>
        <div>
          <label htmlFor={`${id}-audience`} className="text-[0.95rem] font-medium">
            {t("form.audience")}
          </label>
          <select id={`${id}-audience`} name="audience" defaultValue={values.audience} aria-describedby={`${id}-audience-hint`} aria-invalid={invalid("audience")} className={`${inputClass} mt-2 h-12`}>
            {AUDIENCES.map((item) => (
              <option key={item} value={item}>
                {t(`form.audiences.${item}`)}
              </option>
            ))}
          </select>
          <p id={`${id}-audience-hint`} className="mt-1 text-sm text-muted">
            {t("form.audienceHint")}
          </p>
        </div>
        <LectureSelect id={id} section={section} lectures={lectures} value={values.lectureId} invalid={invalid("lecture")} hint={t("form.exerciseLectureHint")} />
        <SourceFields id={id} sourceType={values.sourceType} sourceRef={values.sourceRef} invalid={invalid} />
        <CodeField id={id} code={values.code} invalid={invalid} />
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

/** Holat tugmalari (faqat Admin ko'radi) va hech qachon nashr qilinmagan qoralamani o'chirish. */
export function ContentActions({
  locale,
  kind,
  id,
  status,
  canManage,
  canDelete,
}: {
  locale: string;
  kind: "lecture" | "exercise" | "test";
  id: string;
  status: ContentStatus;
  canManage: boolean;
  canDelete: boolean;
}) {
  const t = useTranslations("Linguistics");
  const [statusState, statusAction, statusPending] = useActionState<LinguisticsActionState, FormData>(setStatusAction, { attempt: 0 });
  const [deleteState, deleteAction, deletePending] = useActionState<LinguisticsActionState, FormData>(deleteContentAction, { attempt: 0 });
  const transitions = statusTransitions(status, canManage, kind === "test").map((item) => ({ next: item.next, label: t(`form.${item.action}`) }));
  const error = statusState.error ?? deleteState.error;
  return (
    <div className="grid gap-3">
      {error && (
        <p role="alert" className="text-[0.95rem] text-danger">
          {t(`errors.${error}`)}
        </p>
      )}
      {statusState.saved && !statusState.error && <Notice>{t("form.statusChanged")}</Notice>}
      <div className="flex flex-wrap gap-3">
        {transitions.map((item) => (
          <form key={item.next} onSubmit={submitWith(statusAction)}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="status" value={item.next} />
            <button type="submit" disabled={statusPending} className={item.next === "published" ? primaryButton : quietButton}>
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
            <input type="hidden" name="kind" value={kind} />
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

/**
 * «Ekspert ko'rigida» eslatmasi: kontent ekspertga yuborilgan, tahrirlanmaydi. Bu ekspert tasdig'i emas — tasdiq alohida
 * «Ekspert ko'rigi» belgisida ko'rinadi.
 */
export function ReviewStatusNote() {
  const t = useTranslations("Linguistics.form");
  return <Notice tone="info">{t("reviewNote")}</Notice>;
}

/**
 * Tartib tugmalari (faqat Admin): bandni bir pog'ona yuqoriga yoki pastga surish. Bazaga to'liq yangi tartib yuboriladi
 * (`lg_reorder`); ro'yxat chegarasida tugma faol emas. Tugma nomi bandning nomi bilan (ekran o'quvchisi uchun).
 */
export function ReorderButtons({ kind, ids, index, label }: { kind: "section" | "lecture" | "exercise"; ids: string[]; index: number; label: string }) {
  const t = useTranslations("Linguistics");
  const [state, action, pending] = useActionState<LinguisticsActionState, FormData>(reorderAction, { attempt: 0 });
  if (ids.length < 2) return null;
  const moves = [
    { key: "up" as const, order: moveItem(ids, index, -1), symbol: "↑" },
    { key: "down" as const, order: moveItem(ids, index, 1), symbol: "↓" },
  ];
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {moves.map((move) => (
        <form key={move.key} onSubmit={submitWith(action)}>
          <input type="hidden" name="kind" value={kind} />
          {move.order?.map((item) => <input key={item} type="hidden" name="id" value={item} />)}
          <button type="submit" disabled={!move.order || pending} aria-label={t(`reorder.${move.key}`, { title: label })} className={`${smallButton} min-w-11 px-3 disabled:opacity-40`}>
            <span aria-hidden="true">{move.symbol}</span>
          </button>
        </form>
      ))}
      {state.error && (
        <span role="alert" className="text-sm text-danger">
          {t(`errors.${state.error}`)}
        </span>
      )}
    </span>
  );
}
