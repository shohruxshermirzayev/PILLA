"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { saveLessonAction, type IntegrationActionState } from "@/app/[locale]/(app)/integration/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { type LessonFields, LIMITS, METHODS, type Method, SUBJECTS, totalMinutes } from "@/lib/integration/shared";
import { Notice, primaryButton, quietButton, sectionTitleClass, smallButton } from "./ui";
import { Textarea } from "@/components/forms/textarea";

/**
 * Integratsiyalashgan dars rejasi muharriri (yangi yoki qoralama/qaytarilgan reja). Bosqichlar va materiallar
 * dinamik ro'yxat: formada JSON sifatida yuboriladi va serverda (Zod) va bazada tekshiriladi.
 */
interface StageDraft {
  key: number;
  title: string;
  minutes: string;
  activities: string;
  methods: Method[];
}
interface MaterialDraft {
  key: number;
  title: string;
  url: string;
  note: string;
}

const textareaClass =
  "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink transition-colors duration-150 placeholder:text-muted/70 hover:border-muted/60 aria-[invalid=true]:border-danger";

export function LessonEditor({
  locale,
  lesson,
}: {
  locale: string;
  lesson?: { id: string; revision: number; fields: LessonFields };
}) {
  const t = useTranslations("Integration");
  const tf = useTranslations("Integration.form");
  const id = useId();
  const fields = lesson?.fields;
  const [state, action, pending] = useActionState<IntegrationActionState, FormData>(saveLessonAction, { attempt: 0 });
  // Qator kalitlari: boshlang'ichlari — tartib raqami (server va brauzerda bir xil, aks holda `id`/`htmlFor` gidratatsiyada
  // mos kelmasdi), yangi qo'shilganlari — shu komponent hisoblagichidan (faqat bosilganda, boshlang'ichlardan katta).
  const addedKeys = useRef(1000);
  const key = () => ++addedKeys.current;
  const [stages, setStagesRaw] = useState<StageDraft[]>(() =>
    (fields?.stages ?? []).map((stage, index) => ({ key: index, title: stage.title, minutes: String(stage.minutes), activities: stage.activities, methods: stage.methods })),
  );
  const [materials, setMaterialsRaw] = useState<MaterialDraft[]>(() =>
    (fields?.materials ?? []).map((material, index) => ({ key: index, title: material.title, url: material.url ?? "", note: material.note })),
  );
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) message.current?.focus();
  }, [state]);

  // Saqlanmagan o'zgarishlar himoyasi: tabni yopish/yangilash — brauzer ogohlantirishi; ilova ichidagi havola —
  // tasdiqlash. Yuborish paytida (muvaffaqiyatli saqlashdan keyingi yo'naltirish) himoya o'chadi; saqlangach tozalanadi.
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const setStages: typeof setStagesRaw = (value) => {
    setStagesRaw(value);
    setDirty(true);
  };
  const setMaterials: typeof setMaterialsRaw = (value) => {
    setMaterialsRaw(value);
    setDirty(true);
  };
  // Server javobi kelganda (render paytidagi moslashtirish — React tavsiyasi): yuborish tugadi; saqlangan bo'lsa toza.
  const [handled, setHandled] = useState(state);
  if (handled !== state) {
    setHandled(state);
    setSubmitting(false);
    if (state.saved) setDirty(false);
  }
  const leaveText = tf("leaveConfirm");
  const guarded = dirty && !submitting;
  useEffect(() => {
    if (!guarded) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      if (!window.confirm(leaveText)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", click, true);
    };
  }, [guarded, leaveText]);

  const revision = state.revision ?? lesson?.revision ?? 0;
  const invalid = (field: string) => (state.error === field ? true : undefined);
  const stagesJson = JSON.stringify(
    stages.map((stage) => ({ title: stage.title, minutes: Number(stage.minutes), activities: stage.activities, methods: stage.methods })),
  );
  const materialsJson = JSON.stringify(materials.map((material) => ({ title: material.title, url: material.url.trim() || null, note: material.note })));
  const updateStage = (index: number, patch: Partial<StageDraft>) => setStages((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const updateMaterial = (index: number, patch: Partial<MaterialDraft>) =>
    setMaterials((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const minutes = totalMinutes(stages.map((stage) => ({ minutes: Number(stage.minutes) })));

  // Forma `action` emas, `onSubmit` orqali yuboriladi: React 19 `action` tugagach formani tozalaydi — xato bo'lsa
  // foydalanuvchi kiritganlari yo'qolardi. Bosilgan tugma (`intent`) FormData'ga submitter sifatida qo'shiladi.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null);
    setSubmitting(true);
    startTransition(() => action(data));
  };

  return (
    <form onSubmit={submit} onChange={() => setDirty(true)} noValidate className="grid gap-8">
      <input type="hidden" name="locale" value={locale} />
      {lesson && <input type="hidden" name="id" value={lesson.id} />}
      {lesson && <input type="hidden" name="revision" value={revision} />}
      <input type="hidden" name="stages" value={stagesJson} />
      <input type="hidden" name="materials" value={materialsJson} />

      {state.error && (
        <FormMessage tone="error" focusRef={message} id={`${id}-error`}>
          {t(`errors.${state.error}`)}
        </FormMessage>
      )}
      {state.saved && !state.error && <Notice>{tf("saved")}</Notice>}

      <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
        <div>
          <label htmlFor={`${id}-title`} className="mb-2 block font-medium">
            {tf("title")}
          </label>
          <input
            id={`${id}-title`}
            name="title"
            required
            maxLength={LIMITS.title.max}
            defaultValue={fields?.title}
            aria-invalid={invalid("title")}
            aria-describedby={invalid("title") ? `${id}-error` : undefined}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor={`${id}-grade`} className="mb-2 block font-medium">
            {tf("grade")}
          </label>
          <select id={`${id}-grade`} name="grade" defaultValue={fields?.grade ?? 3} aria-invalid={invalid("grade")} className={inputClass}>
            {Array.from({ length: LIMITS.grade.max }, (_, i) => i + 1).map((grade) => (
              <option key={grade} value={grade}>
                {tf("gradeOption", { grade })}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset aria-describedby={`${id}-subjects-hint`} aria-invalid={invalid("subjects")} className="grid gap-3">
        <legend className="mb-1 font-medium">{tf("subjects")}</legend>
        <p id={`${id}-subjects-hint`} className="text-sm text-muted">
          {tf("subjectsHint")}
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SUBJECTS.map((subject) => (
            <label key={subject} className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2">
              <input type="checkbox" name="subjects" value={subject} defaultChecked={fields?.subjects.includes(subject)} className="h-5 w-5 accent-[var(--primary)]" />
              <span>{t(`subjects.${subject}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5">
        <div>
          <label htmlFor={`${id}-topic`} className="mb-2 block font-medium">
            {tf("topic")} <span className="font-normal text-muted">({tf("optional")})</span>
          </label>
          <input id={`${id}-topic`} name="topic" maxLength={LIMITS.topic} defaultValue={fields?.topic} aria-invalid={invalid("topic")} className={inputClass} />
        </div>
        <div>
          <label htmlFor={`${id}-objective`} className="mb-2 block font-medium">
            {tf("objective")}
          </label>
          <p id={`${id}-objective-hint`} className="mb-2 text-sm text-muted">
            {tf("objectiveHint")}
          </p>
          <Textarea
            id={`${id}-objective`}
            name="objective"
            rows={4}
            maxLength={LIMITS.objective}
            defaultValue={fields?.objective}
            aria-invalid={invalid("objective")}
            aria-describedby={`${id}-objective-hint`}
            className={textareaClass}
          />
        </div>
        <div>
          <label htmlFor={`${id}-competencies`} className="mb-2 block font-medium">
            {tf("competencies")} <span className="font-normal text-muted">({tf("optional")})</span>
          </label>
          <p id={`${id}-competencies-hint`} className="mb-2 text-sm text-muted">
            {tf("competenciesHint")}
          </p>
          <Textarea
            id={`${id}-competencies`}
            name="competencies"
            rows={3}
            defaultValue={fields?.competencies.join("\n")}
            aria-invalid={invalid("competencies")}
            aria-describedby={`${id}-competencies-hint`}
            className={textareaClass}
          />
        </div>
      </div>

      <section aria-labelledby={`${id}-stages-title`} className="grid gap-4">
        <div>
          <h2 id={`${id}-stages-title`} className={sectionTitleClass}>
            {tf("stages")}
          </h2>
          <p className="mt-1 text-sm text-muted">{tf("stagesHint")}</p>
        </div>
        {state.error === "stages" && <p className="text-sm text-danger">{t("errors.stages")}</p>}
        <ol className="grid gap-4">
          {stages.map((stage, index) => {
            const n = index + 1;
            const base = `${id}-stage-${stage.key}`;
            return (
              <li key={stage.key} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <fieldset className="grid gap-4">
                  <legend className="font-medium">{tf("stage", { n })}</legend>
                  <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                    <div>
                      <label htmlFor={`${base}-title`} className="mb-2 block text-sm font-medium">
                        {tf("stageTitle")}
                      </label>
                      <input
                        id={`${base}-title`}
                        value={stage.title}
                        maxLength={LIMITS.stageTitle}
                        onChange={(event) => updateStage(index, { title: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor={`${base}-minutes`} className="mb-2 block text-sm font-medium">
                        {tf("stageMinutes")}
                      </label>
                      <input
                        id={`${base}-minutes`}
                        type="number"
                        inputMode="numeric"
                        min={LIMITS.stageMinutes.min}
                        max={LIMITS.stageMinutes.max}
                        value={stage.minutes}
                        onChange={(event) => updateStage(index, { minutes: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`${base}-activities`} className="mb-2 block text-sm font-medium">
                      {tf("stageActivities")}
                    </label>
                    <Textarea
                      id={`${base}-activities`}
                      rows={3}
                      maxLength={LIMITS.activities}
                      value={stage.activities}
                      onChange={(event) => updateStage(index, { activities: event.target.value })}
                      className={textareaClass}
                    />
                  </div>
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium">{tf("stageMethods")}</legend>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {METHODS.map((method) => {
                        const checked = stage.methods.includes(method);
                        return (
                          <label key={method} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3 py-2 text-[0.95rem]">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!checked && stage.methods.length >= LIMITS.methodsPerStage}
                              onChange={(event) =>
                                updateStage(index, {
                                  methods: event.target.checked ? [...stage.methods, method] : stage.methods.filter((item) => item !== method),
                                })
                              }
                              className="h-5 w-5 accent-[var(--primary)]"
                            />
                            <span>{t(`methods.${method}`)}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                  <div className="flex flex-wrap gap-2">
                    {index > 0 && (
                      <button
                        type="button"
                        className={smallButton}
                        onClick={() => setStages((items) => items.map((item, i) => (i === index - 1 ? items[index]! : i === index ? items[index - 1]! : item)))}
                      >
                        {tf("moveUp", { n })}
                      </button>
                    )}
                    <button type="button" className={smallButton} onClick={() => setStages((items) => items.filter((_, i) => i !== index))}>
                      {tf("removeStage", { n })}
                    </button>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            className={quietButton}
            disabled={stages.length >= LIMITS.stages}
            onClick={() => setStages((items) => [...items, { key: key(), title: "", minutes: "10", activities: "", methods: [] }])}
          >
            {tf("addStage")}
          </button>
          <p className="text-muted" aria-live="polite">
            {tf("total", { minutes })}
          </p>
        </div>
      </section>

      <section aria-labelledby={`${id}-materials-title`} className="grid gap-4">
        <div>
          <h2 id={`${id}-materials-title`} className={sectionTitleClass}>
            {tf("materials")}
          </h2>
          <p className="mt-1 text-sm text-muted">{tf("materialsHint")}</p>
        </div>
        {state.error === "materials" && <p className="text-sm text-danger">{t("errors.materials")}</p>}
        <ol className="grid gap-4">
          {materials.map((material, index) => {
            const n = index + 1;
            const base = `${id}-material-${material.key}`;
            return (
              <li key={material.key} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <fieldset className="grid gap-4">
                  <legend className="font-medium">{tf("material", { n })}</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`${base}-title`} className="mb-2 block text-sm font-medium">
                        {tf("materialTitle")}
                      </label>
                      <input
                        id={`${base}-title`}
                        value={material.title}
                        maxLength={LIMITS.materialTitle}
                        onChange={(event) => updateMaterial(index, { title: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor={`${base}-url`} className="mb-2 block text-sm font-medium">
                        {tf("materialUrl")} <span className="font-normal text-muted">({tf("optional")})</span>
                      </label>
                      <input
                        id={`${base}-url`}
                        type="url"
                        inputMode="url"
                        placeholder="https://"
                        value={material.url}
                        maxLength={LIMITS.url}
                        onChange={(event) => updateMaterial(index, { url: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`${base}-note`} className="mb-2 block text-sm font-medium">
                      {tf("materialNote")} <span className="font-normal text-muted">({tf("optional")})</span>
                    </label>
                    <Textarea
                      id={`${base}-note`}
                      rows={2}
                      maxLength={LIMITS.note}
                      value={material.note}
                      onChange={(event) => updateMaterial(index, { note: event.target.value })}
                      className={textareaClass}
                    />
                  </div>
                  <div>
                    <button type="button" className={smallButton} onClick={() => setMaterials((items) => items.filter((_, i) => i !== index))}>
                      {tf("removeMaterial", { n })}
                    </button>
                  </div>
                </fieldset>
              </li>
            );
          })}
        </ol>
        <div>
          <button
            type="button"
            className={quietButton}
            disabled={materials.length >= LIMITS.materials}
            onClick={() => setMaterials((items) => [...items, { key: key(), title: "", url: "", note: "" }])}
          >
            {tf("addMaterial")}
          </button>
        </div>
      </section>

      <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:flex-wrap">
        <button type="submit" name="intent" value="save" disabled={pending} className={quietButton}>
          {pending ? tf("saving") : tf("save")}
        </button>
        <button type="submit" name="intent" value="submit" disabled={pending} className={primaryButton}>
          {pending ? tf("saving") : tf("saveAndSubmit")}
        </button>
      </div>
    </form>
  );
}
