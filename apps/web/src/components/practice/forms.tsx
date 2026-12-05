"use client";

import { useTranslations } from "next-intl";
import { type ChangeEvent, createContext, type FormEvent, type ReactNode, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import type { PracticeActionState } from "@/app/[locale]/(app)/practice/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { Textarea, useHydrated } from "@/components/forms/textarea";
import { useRouter } from "@/i18n/navigation";
import { ACCEPT_DOCUMENTS, ACCEPT_WITH_VIDEO, FILE_KINDS, type FileKind, mimeForFileName } from "@/lib/practice/shared";

const initial: PracticeActionState = { attempt: 0 };
export const primaryClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75";
export const quietClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";
const textareaClass = "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink hover:border-muted/60 aria-[invalid=true]:border-danger";

type Action = (previous: PracticeActionState, formData: FormData) => Promise<PracticeActionState>;

/** Forma xatosi qaysi maydonga tegishli — maydonlar `aria-invalid` ni shundan oladi. */
const InvalidField = createContext<string | undefined>(undefined);

export interface Intent {
  value: string;
  label: string;
  tone?: "primary" | "quiet" | "danger";
  confirm?: string;
}

/**
 * A modulining umumiy formasi: yashirin maydonlar, bir yoki bir nechta tugma (`intent`), ixtiyoriy tasdiq, xato
 * (maydon nomi bilan) va muvaffaqiyat xabari. `onSubmit` bilan yuboriladi — xatoda yozilgan matn yo'qolmaydi.
 */
export function PracticeForm({
  action,
  hidden = {},
  label,
  pendingLabel,
  confirm,
  success,
  tone = "primary",
  intents,
  ariaLabel,
  resetOnSuccess = false,
  inline = false,
  children,
  className = "",
}: {
  action: Action;
  hidden?: Record<string, string>;
  label?: string;
  pendingLabel?: string;
  confirm?: string;
  success?: string;
  tone?: "primary" | "quiet" | "danger";
  intents?: Intent[];
  ariaLabel?: string;
  resetOnSuccess?: boolean;
  inline?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  const t = useTranslations("Practice");
  const [state, run, pending] = useActionState(action, initial);
  const message = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [submitted, setSubmitted] = useState(0);
  useEffect(() => {
    if (state.error) message.current?.focus();
    if (state.done && resetOnSuccess && state.attempt === submitted) form.current?.reset();
  }, [state, resetOnSuccess, submitted]);
  // Gidratatsiyagacha tugmalar o'chiq: aks holda forma brauzerning oddiy GET yuborishi bilan ketardi (matn manzil satriga tushardi).
  const hydrated = useHydrated();
  const buttons: Intent[] = intents ?? [{ value: "", label: label ?? "", tone, confirm }];
  const buttonClass = (value?: Intent["tone"]) => (value === "quiet" ? quietClass : value === "danger" ? `${quietClass} text-danger` : primaryClass);
  const fieldLabel = state.field && t.has(`fields.${state.field}` as never) ? t(`fields.${state.field}` as never) : null; // kalit t.has bilan tekshirilgan
  const errorText = state.error
    ? (state.error === "invalid" || state.error === "incomplete") && fieldLabel
      ? t(state.error === "incomplete" ? "errors.incompleteField" : "errors.invalidField", { field: fieldLabel })
      : t(`errors.${state.error}`)
    : null;
  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const chosen = buttons.find((button) => button.value === (submitter?.value ?? "")) ?? buttons[0];
        if (chosen?.confirm && !window.confirm(chosen.confirm)) return;
        const data = new FormData(event.currentTarget);
        if (submitter?.name === "intent" && submitter.value) data.set("intent", submitter.value);
        setSubmitted(state.attempt + 1);
        startTransition(() => run(data));
      }}
      className={inline ? `inline-flex flex-wrap items-center gap-2 ${className}` : `grid gap-4 ${className}`}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {errorText && (
        <FormMessage tone="error" focusRef={message}>
          {errorText}
        </FormMessage>
      )}
      {state.done && success && <FormMessage tone="success">{success}</FormMessage>}
      {state.done && state.info && "added" in state.info && <FormMessage tone="success">{t("manage.groupResult", { added: state.info.added ?? 0, skipped: state.info.skipped ?? 0 })}</FormMessage>}
      <InvalidField.Provider value={state.error === "invalid" || state.error === "incomplete" ? state.field : undefined}>{children}</InvalidField.Provider>
      <div className="flex flex-wrap gap-3">
        {buttons.map((button) => (
          <button
            key={button.value || "default"}
            type="submit"
            name={button.value ? "intent" : undefined}
            value={button.value || undefined}
            disabled={pending || !hydrated}
            aria-label={buttons.length === 1 ? ariaLabel : undefined}
            className={buttonClass(button.tone)}
          >
            {pending && pendingLabel ? pendingLabel : button.label}
          </button>
        ))}
      </div>
    </form>
  );
}

function useInvalid(keys: string[]) {
  const field = useContext(InvalidField);
  return field && keys.includes(field) ? true : undefined;
}

interface FieldProps {
  name: string;
  label: string;
  hint?: string;
  /** Baza qaytaradigan maydon nomlari (agar forma nomidan farq qilsa). */
  errorKeys?: string[];
  optional?: string;
}

function Label({ id, label, optional }: { id: string; label: string; optional?: string }) {
  return (
    <label htmlFor={id} className="mb-2 flex items-baseline justify-between gap-3 font-medium">
      <span>{label}</span>
      {optional && <span className="text-sm font-normal text-muted">{optional}</span>}
    </label>
  );
}

function Hint({ id, hint }: { id: string; hint?: string }) {
  return hint ? (
    <p id={`${id}-hint`} className="mb-2 text-sm text-muted">
      {hint}
    </p>
  ) : null;
}

export function TextField({
  name,
  label,
  hint,
  errorKeys,
  optional,
  defaultValue,
  type = "text",
  maxLength,
  min,
  max,
  required,
  autoComplete = "off",
  inputMode,
}: FieldProps & {
  defaultValue?: string | number;
  type?: "text" | "date" | "number";
  maxLength?: number;
  min?: number | string;
  max?: number | string;
  required?: boolean;
  autoComplete?: string;
  inputMode?: "numeric" | "text";
}) {
  const id = useId();
  const invalid = useInvalid(errorKeys ?? [name]);
  return (
    <div className="min-w-0">
      <Label id={id} label={label} optional={optional} />
      <Hint id={id} hint={hint} />
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        maxLength={maxLength}
        min={min}
        max={max}
        required={required}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-describedby={hint ? `${id}-hint` : undefined}
        aria-invalid={invalid}
        className={inputClass}
      />
    </div>
  );
}

export function AreaField({ name, label, hint, errorKeys, optional, defaultValue, rows = 4, maxLength }: FieldProps & { defaultValue?: string; rows?: number; maxLength: number }) {
  const id = useId();
  const invalid = useInvalid(errorKeys ?? [name]);
  return (
    <div className="min-w-0">
      <Label id={id} label={label} optional={optional} />
      <Hint id={id} hint={hint} />
      <Textarea id={id} name={name} rows={rows} maxLength={maxLength} defaultValue={defaultValue} aria-describedby={hint ? `${id}-hint` : undefined} aria-invalid={invalid} className={textareaClass} />
    </div>
  );
}

export function SelectField({ name, label, hint, errorKeys, optional, defaultValue, options }: FieldProps & { defaultValue?: string; options: { value: string; label: string }[] }) {
  const id = useId();
  const invalid = useInvalid(errorKeys ?? [name]);
  return (
    <div className="min-w-0">
      <Label id={id} label={label} optional={optional} />
      <Hint id={id} hint={hint} />
      <select id={id} name={name} defaultValue={defaultValue} aria-describedby={hint ? `${id}-hint` : undefined} aria-invalid={invalid} className={inputClass}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CheckField({ name, label, hint, defaultChecked, value }: { name: string; label: string; hint?: string; defaultChecked?: boolean; value?: string }) {
  const id = useId();
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} aria-describedby={hint ? `${id}-hint` : undefined} className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]" />
      <span>
        <span className="font-medium">{label}</span>
        {hint && (
          <span id={`${id}-hint`} className="mt-1 block text-sm text-muted">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}

/** Bir nechta qiymat (masalan, kurslar): fieldset + legend. */
export function ChecksField({ name, legend, options, defaultValues = [] }: { name: string; legend: string; options: { value: string; label: string }[]; defaultValues?: string[] }) {
  const invalid = useInvalid([name]);
  return (
    <fieldset aria-invalid={invalid}>
      <legend className="mb-2 font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-5">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name={name} value={option.value} defaultChecked={defaultValues.includes(option.value)} className="h-5 w-5 shrink-0 accent-[var(--primary)]" />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Radio guruhi (qaror: tasdiqlash / qaytarish; baho darajasi). */
export function RadioField({ name, legend, options, defaultValue, compact = false }: { name: string; legend: string; options: { value: string; label: string; hint?: string }[]; defaultValue?: string; compact?: boolean }) {
  const invalid = useInvalid([name]);
  return (
    <fieldset aria-invalid={invalid}>
      <legend className="mb-2 font-medium">{legend}</legend>
      <div className={compact ? "flex flex-wrap gap-2" : "grid gap-2"}>
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 items-start gap-3 rounded-xl border border-line px-4 py-2">
            <input type="radio" name={name} value={option.value} defaultChecked={defaultValue === option.value} className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]" />
            <span>
              <span>{option.label}</span>
              {option.hint && <span className="mt-0.5 block text-sm text-muted">{option.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type UploadError = "type" | "tooLarge" | "denied" | "duplicate" | "quota" | "fileName" | "cancelled" | "video" | "hidden" | "failed";

/**
 * Fayl yuklash: tur (reja, metodik material, rasm, video, hujjat), «voyaga yetmaganlar yo'q» tasdig'i va ixtiyoriy
 * biriktirish (qoralama ishga). Fayl server orqali oqim sifatida yuboriladi; yakuniy tekshiruv serverda va bazada.
 */
export function PracticeUploader({
  enrollmentId,
  maxBytes,
  maxVideoBytes,
  videoEnabled,
  attach,
  compact = false,
}: {
  enrollmentId: string;
  maxBytes: number;
  maxVideoBytes: number;
  videoEnabled: boolean;
  attach?: { type: "entry" | "lesson" | "submission"; id: string };
  compact?: boolean;
}) {
  const t = useTranslations("Practice.files");
  const k = useTranslations("Practice.fileKinds");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<FileKind>("plan");
  const [minors, setMinors] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<UploadError | null>(null);
  const [done, setDone] = useState(false);
  const id = useId();
  // Gidratatsiyagacha fayl tanlab bo'lmaydi (aks holda tanlangan fayl hech qayerga yuborilmasdi).
  const hydrated = useHydrated();

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setDone(false);
    const mime = mimeForFileName(file.name);
    if (!mime || file.size <= 0) return setError("type");
    const isVideo = mime === "video/mp4";
    if (isVideo && !videoEnabled) return setError("video");
    if (file.size > (isVideo ? maxVideoBytes : maxBytes)) return setError("tooLarge");
    setBusy(file.name);
    try {
      const headers: Record<string, string> = {
        "Content-Type": mime,
        "x-file-name": encodeURIComponent(file.name),
        "x-file-kind": isVideo ? "video" : kind,
        "x-minors-cleared": minors ? "1" : "0",
      };
      if (attach) {
        headers["x-attach-type"] = attach.type;
        headers["x-attach-id"] = attach.id;
      }
      const response = await fetch(`/api/practice/${enrollmentId}/files`, { method: "POST", headers, body: file });
      if (response.ok) {
        setDone(true);
        router.refresh();
        return;
      }
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      const code = body.error;
      if (code === "type" || code === "tooLarge" || code === "denied" || code === "duplicate" || code === "quota" || code === "fileName" || code === "cancelled" || code === "video" || code === "hidden") setError(code);
      else if (code === "notFound" || code === "status" || code === "uploads" || code === "period") setError("denied");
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
        {videoEnabled ? t("hintVideo", { size: Math.round(maxBytes / 1_048_576), video: Math.round(maxVideoBytes / 1_048_576) }) : t("hint", { size: Math.round(maxBytes / 1_048_576) })}
      </p>
      {error && <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage>}
      {done && <FormMessage tone="success">{t("uploaded")}</FormMessage>}
      {busy && (
        <p role="status" className="text-[0.95rem]">
          {t("uploading", { name: busy })}
        </p>
      )}
      <div className={compact ? "grid gap-3" : "grid gap-3 sm:grid-cols-2"}>
        <div>
          <label htmlFor={`${id}-kind`} className="mb-2 block font-medium">
            {t("kind")}
          </label>
          <select id={`${id}-kind`} value={kind} onChange={(event) => setKind(event.target.value as FileKind)} className={inputClass}>
            {FILE_KINDS.filter((value) => value !== "video").map((value) => (
              <option key={value} value={value}>
                {k(value)}
              </option>
            ))}
          </select>
        </div>
        <label className="flex min-h-11 items-start gap-3 self-end">
          <input type="checkbox" checked={minors} onChange={(event) => setMinors(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--primary)]" />
          <span className="text-[0.95rem]">{t("minorsCleared")}</span>
        </label>
      </div>
      <div>
        {/* Tizim fayl oynasi ko'rinmas maydon orqali; klaviatura va ekran o'quvchi oddiy tugma bilan ishlaydi. */}
        <input ref={input} type="file" accept={videoEnabled ? ACCEPT_WITH_VIDEO : ACCEPT_DOCUMENTS} onChange={upload} disabled={!hydrated} tabIndex={-1} aria-hidden="true" className="hidden" />
        <button type="button" onClick={() => input.current?.click()} disabled={!hydrated || Boolean(busy)} aria-describedby={`${id}-hint`} className={quietClass}>
          {attach ? t("chooseAttach") : t("choose")}
        </button>
      </div>
    </div>
  );
}
