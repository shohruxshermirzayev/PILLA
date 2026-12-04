import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

/**
 * Forma maydonlari (docs/UX_UI_DESIGN_SYSTEM.md §7): yorliq, maydon, izoh va xato bitta tartibda.
 * Izoh va xato maydonga `aria-describedby` bilan bog'lanadi; xatoli maydon `aria-invalid` bilan belgilanadi.
 * Hook ishlatilmaydi: server va brauzer komponentlarida birdek ishlaydi.
 */

export const inputClass =
  "block h-12 w-full rounded-[10px] border border-line bg-surface px-4 text-base text-ink transition-colors duration-150 " +
  "placeholder:text-muted/70 hover:border-muted/60 aria-[invalid=true]:border-danger disabled:opacity-60";

interface FieldFrameProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** "ixtiyoriy" yorlig'i: berilsa maydon majburiy emas deb ko'rsatiladi. */
  optionalLabel?: string;
  /** Holat matni (masalan, "bu nom bo'sh"): ekran o'quvchiga muloyim e'lon qilinadi. */
  status?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Maydonning izoh va xato elementlari identifikatorlari. */
export function describedBy(id: string, { hint, error, status }: { hint?: string; error?: string; status?: boolean }) {
  return [hint && `${id}-hint`, status && `${id}-status`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
}

export function FieldFrame({ id, label, hint, error, optionalLabel, status, className, children }: FieldFrameProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-3 text-[0.95rem] font-medium">
        <span>{label}</span>
        {optionalLabel && <span className="text-sm font-normal text-muted">{optionalLabel}</span>}
      </label>
      <div className="mt-2">{children}</div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm leading-snug text-muted">
          {hint}
        </p>
      )}
      <div id={`${id}-status`} aria-live="polite" className="empty:hidden">
        {status}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 text-sm leading-snug text-danger">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true" focusable="false">
            <path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4.25a.9.9 0 0 1 .9.9v3.9a.9.9 0 1 1-1.8 0v-3.9a.9.9 0 0 1 .9-.9Zm0 8.5a1.05 1.05 0 1 1 0-2.1 1.05 1.05 0 0 1 0 2.1Z" />
          </svg>
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optionalLabel?: string;
  className?: string;
};

export function TextField({ id, label, hint, error, optionalLabel, className, ...input }: TextFieldProps) {
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} optionalLabel={optionalLabel} className={className}>
      <input
        id={id}
        className={inputClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, { hint, error })}
        required={!optionalLabel}
        {...input}
      />
    </FieldFrame>
  );
}

type SelectFieldProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "className"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
};

export function SelectField({ id, label, hint, error, className, children, ...select }: SelectFieldProps) {
  return (
    <FieldFrame id={id} label={label} hint={hint} error={error} className={className}>
      <div className="relative">
        <select
          id={id}
          className={`${inputClass} appearance-none pr-11`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, { hint, error })}
          required
          {...select}
        >
          {children}
        </select>
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </FieldFrame>
  );
}

/** Forma darajasidagi xabar. `tone="error"` — xato (ekran o'quvchiga darhol e'lon qilinadi). */
export function FormMessage({
  tone,
  children,
  id,
  focusRef,
}: {
  tone: "error" | "success";
  children: ReactNode;
  id?: string;
  focusRef?: React.Ref<HTMLDivElement>;
}) {
  const color =
    tone === "error"
      ? "border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] text-danger"
      : // Matn asosiy rangda: yashil matn yashil fon ustida sahifa fonida 4,5:1 ga yetmasdi (WCAG 1.4.3, axe). Holat —
        // chegara va fon rangida.
        "border-[color-mix(in_srgb,var(--success)_55%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] text-ink";
  return (
    <div
      id={id}
      ref={focusRef}
      tabIndex={-1}
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-xl border px-4 py-3 text-[0.95rem] leading-snug ${color}`}
    >
      {children}
    </div>
  );
}

export function SubmitButton({
  pending,
  label,
  pendingLabel,
  disabled = false,
}: {
  pending: boolean;
  label: string;
  pendingLabel: string;
  /** Qo'shimcha sabab bilan o'chiq (masalan, sahifa hali jonlanmagan). */
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-disabled={pending || disabled}
      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75 sm:w-auto sm:min-w-56"
    >
      {pending && (
        <svg viewBox="0 0 24 24" className="h-4 w-4 animate-spin motion-reduce:animate-none" fill="none" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
          <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}
      {pending ? pendingLabel : label}
    </button>
  );
}
