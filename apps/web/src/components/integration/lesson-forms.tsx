"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef } from "react";
import { deleteLessonAction, type IntegrationActionState, reviewLessonAction } from "@/app/[locale]/(app)/integration/actions";
import { FormMessage } from "@/components/forms/fields";
import { primaryButton, quietButton } from "./ui";
import { Textarea } from "@/components/forms/textarea";

const initial: IntegrationActionState = { attempt: 0 };

/** Qoralamani o'chirish (tasdiq so'raladi). */
export function DeleteLessonForm({ id, locale }: { id: string; locale: string }) {
  const t = useTranslations("Integration");
  const [state, action, pending] = useActionState(deleteLessonAction, initial);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(t("form.deleteConfirm"))) event.preventDefault();
      }}
      className="grid gap-3"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="locale" value={locale} />
      {state.error && <FormMessage tone="error">{t(`errors.${state.error}`)}</FormMessage>}
      <div>
        <button type="submit" disabled={pending} className={`${quietButton} text-danger`}>
          {pending ? t("form.deleting") : t("form.delete")}
        </button>
      </div>
    </form>
  );
}

/** Ko'rib chiqish qarori: tasdiqlash yoki izoh bilan qaytarish. */
export function ReviewLessonForm({ id, locale }: { id: string; locale: string }) {
  const t = useTranslations("Integration");
  const tr = useTranslations("Integration.review");
  const uid = useId();
  const [state, action, pending] = useActionState(reviewLessonAction, initial);
  const message = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) message.current?.focus();
  }, [state]);
  return (
    <form
      // `action` emas: React 19 xato bo'lganda ham formani tozalardi (yozilgan izoh yo'qolardi).
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      noValidate
      className="grid gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="locale" value={locale} />
      {state.error && (
        <FormMessage tone="error" focusRef={message}>
          {t(`errors.${state.error}`)}
        </FormMessage>
      )}
      <fieldset aria-invalid={state.error === "decision" ? true : undefined}>
        <legend className="mb-3 font-medium">{tr("decision")}</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-4">
          {(["approved", "returned"] as const).map((decision) => (
            <label key={decision} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-4 py-2">
              <input type="radio" name="decision" value={decision} required className="h-5 w-5 accent-[var(--primary)]" />
              <span>{decision === "approved" ? tr("approve") : tr("return")}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${uid}-comment`} className="mb-2 block font-medium">
          {tr("comment")}
        </label>
        <p id={`${uid}-comment-hint`} className="mb-2 text-sm text-muted">
          {tr("commentHint")}
        </p>
        <Textarea
          id={`${uid}-comment`}
          name="comment"
          rows={4}
          maxLength={2000}
          aria-describedby={`${uid}-comment-hint`}
          aria-invalid={state.error === "comment" ? true : undefined}
          className="block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink hover:border-muted/60 aria-[invalid=true]:border-danger"
        />
      </div>
      <div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? tr("submitting") : tr("submit")}
        </button>
      </div>
    </form>
  );
}
