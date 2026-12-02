"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { type ChangePasswordState, changePasswordAction } from "@/app/[locale]/(app)/actions";
import { PasswordInput } from "@/components/auth/password-input";
import { useAuthMessages } from "@/components/auth/use-auth-messages";
import { describedBy, FieldFrame, FormMessage, SubmitButton } from "@/components/forms/fields";

const FIELDS = ["currentPassword", "password", "passwordConfirm"] as const;
const initial: ChangePasswordState = { attempt: 0 };

/** Hisob sahifasi: parolni almashtirish (joriy parol, yangi parol ikki marta). */
export function ChangePasswordForm() {
  const t = useTranslations("Account.password");
  const tf = useTranslations("Auth.fields.password");
  const locale = useLocale();
  const [state, action, pending] = useActionState(changePasswordAction, initial);
  const { fieldError, formError } = useAuthMessages();
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.attempt === 0) return;
    const first = FIELDS.find((field) => state.fields?.[field]);
    (first ? document.getElementById(`change-${first}`) : alertRef.current)?.focus();
  }, [state]);

  const errors = Object.fromEntries(FIELDS.map((field) => [field, fieldError(field, state.fields?.[field])])) as Record<(typeof FIELDS)[number], string | undefined>;
  const message = state.changed ? undefined : state.fields ? undefined : formError(state);
  const labels: Record<(typeof FIELDS)[number], string> = { currentPassword: t("current"), password: t("new"), passwordConfirm: t("confirm") };
  const autoComplete: Record<(typeof FIELDS)[number], string> = { currentPassword: "current-password", password: "new-password", passwordConfirm: "new-password" };

  return (
    <section aria-labelledby="change-password-title" className="mt-12 rounded-2xl border border-line bg-surface p-5 sm:p-8">
      <h2 id="change-password-title" className="text-xl font-semibold">
        {t("title")}
      </h2>
      <p className="mt-2 max-w-[62ch] text-[0.95rem] text-muted">{t("intro")}</p>
      <form key={state.attempt} action={action} noValidate className="mt-6 grid max-w-md gap-5">
        <input type="hidden" name="locale" value={locale} />
        {state.changed && (
          <FormMessage tone="success" focusRef={alertRef}>
            {t("changed")}
          </FormMessage>
        )}
        {message && (
          <FormMessage tone="error" focusRef={alertRef}>
            {message}
          </FormMessage>
        )}
        {FIELDS.map((field) => (
          <FieldFrame
            key={field}
            id={`change-${field}`}
            label={labels[field]}
            hint={field === "password" ? tf("hint") : undefined}
            error={errors[field]}
          >
            <PasswordInput
              id={`change-${field}`}
              name={field}
              autoComplete={autoComplete[field]}
              required
              aria-invalid={errors[field] ? true : undefined}
              aria-describedby={describedBy(`change-${field}`, { hint: field === "password" ? "hint" : undefined, error: errors[field] })}
            />
          </FieldFrame>
        ))}
        <div className="pt-1">
          <SubmitButton pending={pending} label={t("submit")} pendingLabel={t("pending")} />
        </div>
      </form>
    </section>
  );
}
