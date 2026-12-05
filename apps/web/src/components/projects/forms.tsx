"use client";

import { useTranslations } from "next-intl";
import { type ChangeEvent, type FormEvent, type ReactNode, startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { type ProjectActionState, saveProjectAction } from "@/app/[locale]/(app)/projects/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { Textarea } from "@/components/forms/textarea";
import { useRouter } from "@/i18n/navigation";
import { ACCEPT, KINDS, LIMITS, mimeForFileName, type ProjectKind } from "@/lib/projects/shared";

const initial: ProjectActionState = { attempt: 0 };
const primary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75";
const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";
const textareaClass = "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink hover:border-muted/60 aria-[invalid=true]:border-danger";

type Action = (previous: ProjectActionState, formData: FormData) => Promise<ProjectActionState>;


/**
 * Umumiy amal formasi: yashirin maydonlar, ixtiyoriy tasdiq, xato va muvaffaqiyat xabari. Forma `onSubmit` bilan
 * yuboriladi (`action` emas): React 19 xatoda ham formani tozalardi — yozilgan matn yo'qolmaydi.
 */
export function ActionForm({
  action,
  hidden,
  label,
  pendingLabel,
  confirm,
  success,
  tone = "primary",
  ariaLabel,
  children,
  className = "",
}: {
  action: Action;
  hidden: Record<string, string>;
  label: string;
  pendingLabel?: string;
  confirm?: string;
  success?: string;
  tone?: "primary" | "quiet" | "danger";
  ariaLabel?: string;
  children?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("Projects");
  const [state, run, pending] = useActionState(action, initial);
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) message.current?.focus();
  }, [state]);
  const buttonClass = tone === "primary" ? primary : tone === "danger" ? `${quiet} text-danger` : quiet;
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
      className={`grid gap-3 ${className}`}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state.error && (
        <FormMessage tone="error" focusRef={message}>
          {t(`errors.${state.error}`)}
        </FormMessage>
      )}
      {state.done && success && <FormMessage tone="success">{success}</FormMessage>}
      {children}
      <div>
        <button type="submit" disabled={pending} aria-label={ariaLabel} className={buttonClass}>
          {pending && pendingLabel ? pendingLabel : label}
        </button>
      </div>
    </form>
  );
}

/** Matn maydoni (forma ichida). */
export function TextArea({ name, label, hint, rows = 4, maxLength, defaultValue, required }: { name: string; label: string; hint?: string; rows?: number; maxLength: number; defaultValue?: string; required?: boolean }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mb-2 text-sm text-muted">
          {hint}
        </p>
      )}
      <Textarea id={id} name={name} rows={rows} maxLength={maxLength} defaultValue={defaultValue} required={required} aria-describedby={hint ? `${id}-hint` : undefined} className={textareaClass} />
    </div>
  );
}

export function TextInput({
  name,
  label,
  hint,
  maxLength,
  autoComplete = "off",
  defaultValue,
  required,
  type = "text",
  min,
  max,
}: {
  name: string;
  label: string;
  hint?: string;
  maxLength?: number;
  autoComplete?: string;
  defaultValue?: string;
  required?: boolean;
  /** `date` — sana (YYYY-MM-DD); `min`/`max` bilan chegaralanadi (yakuniy tekshiruv bazada). */
  type?: "text" | "date";
  min?: string;
  max?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mb-2 text-sm text-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        name={name}
        type={type}
        maxLength={maxLength}
        min={min}
        max={max}
        required={required}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={inputClass}
      />
    </div>
  );
}

export function Checkbox({ name, label, value, defaultChecked }: { name: string; label: string; value?: string; defaultChecked?: boolean }) {
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]" />
      <span>{label}</span>
    </label>
  );
}

/** Ro'yxatdan tanlash (forma ichida). */
export function SelectField({
  name,
  label,
  hint,
  options,
  defaultValue,
}: {
  name: string;
  label: string;
  hint?: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mb-2 text-sm text-muted">
          {hint}
        </p>
      )}
      <select id={id} name={name} defaultValue={defaultValue} aria-describedby={hint ? `${id}-hint` : undefined} className={inputClass}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Bir nechta variantdan bittasi (radio) yoki bir nechtasi (checkbox) — `fieldset` va `legend` bilan. */
export function ChoiceGroup({
  name,
  legend,
  hint,
  options,
  multiple = false,
  defaultValues = [],
}: {
  name: string;
  legend: string;
  hint?: string;
  options: { value: string; label: string }[];
  multiple?: boolean;
  defaultValues?: string[];
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className="mb-2 font-medium">{legend}</legend>
      {hint && (
        <p id={`${id}-hint`} className="mb-2 text-sm text-muted">
          {hint}
        </p>
      )}
      <div className="grid gap-2">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-4 py-2">
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              value={option.value}
              defaultChecked={defaultValues.includes(option.value)}
              className="h-5 w-5 shrink-0 accent-[var(--primary)]"
            />
            <span className="min-w-0 break-words">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export interface ProjectFormValues {
  id: string | null;
  revision: number;
  kind: ProjectKind;
  title: string;
  summary: string;
  body: string;
  allowDownload: boolean;
}

/** Loyiha ma'lumotlari: yaratish yoki tahrirlash. Yuklab olishga ruxsat belgisi faqat egasiga ko'rinadi. */
export function ProjectForm({ values, locale, isOwner }: { values: ProjectFormValues; locale: string; isOwner: boolean }) {
  const t = useTranslations("Projects");
  const f = useTranslations("Projects.form");
  const uid = useId();
  const [state, run, pending] = useActionState(saveProjectAction, initial);
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) message.current?.focus();
  }, [state]);
  const invalid = (field: string) => (state.error === field ? true : undefined);
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
      className="grid gap-5"
    >
      <input type="hidden" name="locale" value={locale} />
      {values.id && <input type="hidden" name="id" value={values.id} />}
      {/* Reviziya serverdan keladi: fayl yoki muallif o'zgarsa sahifa yangilanadi va qiymat almashadi (matn saqlanadi). */}
      <input type="hidden" name="revision" value={String(values.revision)} />
      {state.error && (
        <FormMessage tone="error" focusRef={message}>
          {t(`errors.${state.error}`)}
        </FormMessage>
      )}
      {state.done && <FormMessage tone="success">{f("saved")}</FormMessage>}
      <div>
        <label htmlFor={`${uid}-title`} className="mb-2 block font-medium">
          {f("title")}
        </label>
        <p id={`${uid}-title-hint`} className="mb-2 text-sm text-muted">
          {f("titleHint")}
        </p>
        <input
          id={`${uid}-title`}
          name="title"
          required
          minLength={LIMITS.title.min}
          maxLength={LIMITS.title.max}
          defaultValue={values.title}
          aria-describedby={`${uid}-title-hint`}
          aria-invalid={invalid("title")}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`${uid}-kind`} className="mb-2 block font-medium">
          {f("kind")}
        </label>
        <select id={`${uid}-kind`} name="kind" defaultValue={values.kind} aria-invalid={invalid("kind")} className={inputClass}>
          {KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kinds.${kind}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${uid}-summary`} className="mb-2 block font-medium">
          {f("summary")}
        </label>
        <p id={`${uid}-summary-hint`} className="mb-2 text-sm text-muted">
          {f("summaryHint")}
        </p>
        <Textarea
          id={`${uid}-summary`}
          name="summary"
          rows={3}
          maxLength={LIMITS.summary}
          defaultValue={values.summary}
          aria-describedby={`${uid}-summary-hint`}
          aria-invalid={invalid("summary")} className={textareaClass} />
      </div>
      <div>
        <label htmlFor={`${uid}-body`} className="mb-2 block font-medium">
          {f("body")}
        </label>
        <p id={`${uid}-body-hint`} className="mb-2 text-sm text-muted">
          {f("bodyHint")}
        </p>
        <Textarea
          id={`${uid}-body`}
          name="body"
          rows={8}
          maxLength={LIMITS.body}
          defaultValue={values.body}
          aria-describedby={`${uid}-body-hint`}
          aria-invalid={invalid("body")} className={textareaClass} />
      </div>
      {isOwner && (
        <div>
          <input type="hidden" name="allowDownloadField" value="1" />
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" name="allowDownload" defaultChecked={values.allowDownload} aria-describedby={`${uid}-allow-hint`} className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]" />
            <span>
              <span className="font-medium">{f("allowDownload")}</span>
              <span id={`${uid}-allow-hint`} className="mt-1 block text-sm text-muted">
                {f("allowDownloadHint")}
              </span>
            </span>
          </label>
        </div>
      )}
      <div>
        <button type="submit" disabled={pending} className={primary}>
          {pending ? f("saving") : values.id ? f("save") : f("create")}
        </button>
      </div>
    </form>
  );
}

type UploadError = "type" | "tooLarge" | "denied" | "duplicate" | "quota" | "fileName" | "cancelled" | "failed";

/**
 * Fayl yuklash: fayl tanlanishi bilan server orqali Storage'ga oqim sifatida yuboriladi (tana — faylning o'zi).
 * O'lcham va tur avval brauzerda tekshiriladi (tez javob), yakuniy tekshiruv serverda va bazada.
 */
export function FileUploader({ projectId, maxBytes, hint }: { projectId: string; maxBytes: number; hint: string }) {
  const t = useTranslations("Projects.files");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<UploadError | null>(null);
  const [done, setDone] = useState(false);
  const id = useId();

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setDone(false);
    const mime = mimeForFileName(file.name);
    if (!mime) return setError("type");
    if (file.size <= 0) return setError("type");
    if (file.size > maxBytes) return setError("tooLarge");
    setBusy(file.name);
    try {
      const response = await fetch(`/api/projects/${projectId}/files`, {
        method: "POST",
        headers: { "Content-Type": mime, "x-file-name": encodeURIComponent(file.name) },
        body: file,
      });
      if (response.ok) {
        setDone(true);
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      const code = body.error;
      if (code === "type" || code === "tooLarge" || code === "denied" || code === "duplicate" || code === "quota" || code === "fileName" || code === "cancelled") setError(code);
      else if (code === "notFound" || code === "status" || code === "uploads") setError("denied");
      else setError("failed");
    } catch {
      setError("failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-3">
      <p id={`${id}-hint`} className="text-sm text-muted">
        {hint}
      </p>
      {error && <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage>}
      {done && <FormMessage tone="success">{t("uploaded")}</FormMessage>}
      {busy && (
        <p role="status" className="text-[0.95rem]">
          {t("uploading", { name: busy })}
        </p>
      )}
      <div>
        {/* Tizim fayl oynasi ko'rinmas maydon orqali; klaviatura va ekran o'quvchi oddiy tugma bilan ishlaydi. */}
        <input ref={input} id={id} type="file" accept={ACCEPT} onChange={upload} tabIndex={-1} aria-hidden="true" className="hidden" />
        <button type="button" onClick={() => input.current?.click()} disabled={Boolean(busy)} aria-describedby={`${id}-hint`} className={quiet}>
          {t("choose")}
        </button>
      </div>
    </div>
  );
}

/** Admin qarori: tasdiqlash, o'zgartirishga qaytarish yoki rad etish; qaytarish va rad etishda izoh (talablar) shart. */
export function DecisionForm({ versionId, projectId, locale, action }: { versionId: string; projectId: string; locale: string; action: Action }) {
  const t = useTranslations("Projects");
  const m = useTranslations("Projects.manage");
  const uid = useId();
  const [state, run, pending] = useActionState(action, initial);
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) message.current?.focus();
  }, [state]);
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
      className="grid gap-5"
    >
      <input type="hidden" name="versionId" value={versionId} />
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="locale" value={locale} />
      {state.error && (
        <FormMessage tone="error" focusRef={message}>
          {t(`errors.${state.error}`)}
        </FormMessage>
      )}
      {state.done && <FormMessage tone="success">{m("decided")}</FormMessage>}
      <fieldset aria-invalid={state.error === "decision" ? true : undefined}>
        <legend className="mb-3 font-medium">{m("decision")}</legend>
        <div className="grid gap-2">
          {(
            [
              ["approved", m("approve")],
              ["changes_requested", m("requestChanges")],
              ["rejected", m("reject")],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-4 py-2">
              <input type="radio" name="decision" value={value} className="h-5 w-5 shrink-0 accent-[var(--primary)]" />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${uid}-note`} className="mb-2 block font-medium">
          {m("note")}
        </label>
        <p id={`${uid}-note-hint`} className="mb-2 text-sm text-muted">
          {m("noteHint")}
        </p>
        <Textarea
          id={`${uid}-note`}
          name="note"
          rows={5}
          maxLength={LIMITS.decisionNote}
          aria-describedby={`${uid}-note-hint`}
          aria-invalid={state.error === "note" ? true : undefined} className={textareaClass} />
      </div>
      <div>
        <button type="submit" disabled={pending} className={primary}>
          {pending ? m("submitting") : m("submit")}
        </button>
      </div>
    </form>
  );
}
