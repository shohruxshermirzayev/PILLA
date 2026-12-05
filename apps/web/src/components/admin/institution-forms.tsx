"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import {
  archiveInstitutionAction,
  createInstitutionAction,
  type InstitutionActionState,
  updateInstitutionAction,
} from "@/app/[locale]/(app)/admin/institutions/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { useHydrated } from "@/components/forms/textarea";

const LOCALES = ["uz", "uz-Cyrl", "ru", "en"] as const;
type Names = Partial<Record<(typeof LOCALES)[number], string>>;

const buttonBase =
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[0.95rem] font-medium transition-colors duration-150 disabled:cursor-wait disabled:opacity-70";
const primaryButton = `${buttonBase} bg-primary text-primary-fg hover:bg-primary-hover`;
const quietButton = `${buttonBase} border border-line hover:border-muted/60`;

function useResult(state: InstitutionActionState) {
  const t = useTranslations("Admin.institutions");
  return state.error ? t(`errors.${state.error}`) : null;
}

/** Nom maydonlari (4 til; o'zbekcha majburiy). `create` — yangi muassasa, aks holda tahrirlash. */
export function InstitutionForm({ id, names, label }: { id?: string; names?: Names; label: string }) {
  const t = useTranslations("Admin.institutions");
  const [state, run, pending] = useActionState(id ? updateInstitutionAction : createInstitutionAction, { attempt: 0 } as InstitutionActionState);
  const [submitted, setSubmitted] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const hydrated = useHydrated();
  const fieldId = useId();
  const error = useResult(state);
  useEffect(() => {
    if (state.error) message.current?.focus();
    if (state.done && !id && state.attempt === submitted) form.current?.reset();
  }, [state, id, submitted]);
  return (
    <form
      ref={form}
      noValidate
      aria-label={label}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setSubmitted(state.attempt + 1);
        startTransition(() => run(data));
      }}
      className="grid gap-3"
    >
      {id && <input type="hidden" name="id" value={id} />}
      {error && (
        <FormMessage tone="error" focusRef={message}>
          {error}
        </FormMessage>
      )}
      {state.done && <FormMessage tone="success">{id ? t("saved") : t("created")}</FormMessage>}
      <div className="grid gap-3 sm:grid-cols-2">
        {LOCALES.map((locale) => (
          <div key={locale}>
            <label htmlFor={`${fieldId}-${locale}`} className="mb-1.5 block text-[0.95rem] font-medium">
              {t(`fields.${locale}`)}
            </label>
            <input
              id={`${fieldId}-${locale}`}
              name={`name_${locale}`}
              defaultValue={names?.[locale] ?? ""}
              required={locale === "uz"}
              maxLength={200}
              lang={locale}
              aria-invalid={state.error === "invalid" || state.error === "taken" ? (locale === "uz" ? true : undefined) : undefined}
              className={inputClass}
              autoComplete="off"
            />
          </div>
        ))}
      </div>
      <div>
        <button type="submit" disabled={pending || !hydrated} className={id ? quietButton : primaryButton}>
          {pending ? t("saving") : id ? t("save") : t("create")}
        </button>
      </div>
    </form>
  );
}

export function ArchiveInstitutionForm({ id, archived, label }: { id: string; archived: boolean; label: string }) {
  const t = useTranslations("Admin.institutions");
  const [state, run, pending] = useActionState(archiveInstitutionAction, { attempt: 0 } as InstitutionActionState);
  const hydrated = useHydrated();
  const error = useResult(state);
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!archived && !window.confirm(t("archiveConfirm", { name: label }))) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
      className="grid gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="archived" value={archived ? "0" : "1"} />
      {error && <FormMessage tone="error">{error}</FormMessage>}
      <button type="submit" disabled={pending || !hydrated} aria-label={`${archived ? t("restore") : t("archive")}: ${label}`} className={quietButton}>
        {archived ? t("restore") : t("archive")}
      </button>
    </form>
  );
}
