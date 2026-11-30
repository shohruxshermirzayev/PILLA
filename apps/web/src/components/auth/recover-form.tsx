"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { recoverAction } from "@/app/[locale]/(auth)/actions";
import { describedBy, FieldFrame, FormMessage, SubmitButton, TextField } from "@/components/forms/fields";
import { type FormState, initialFormState } from "@/lib/auth/form-state";
import type { RecoverField } from "@/lib/auth/recover";
import { PasswordInput } from "./password-input";
import { useAuthMessages } from "./use-auth-messages";

const FIELD_ORDER = ["username", "code", "password", "passwordConfirm"] as const;

export function RecoverForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, action, pending] = useActionState(recoverAction, initialFormState as FormState<RecoverField>);
  const { fieldError, formError } = useAuthMessages();
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.attempt === 0) return;
    const first = FIELD_ORDER.find((field) => state.fields?.[field]);
    (first ? document.getElementById(`recover-${first}`) : alertRef.current)?.focus();
  }, [state]);

  const errors = Object.fromEntries(FIELD_ORDER.map((field) => [field, fieldError(field, state.fields?.[field])])) as Record<
    (typeof FIELD_ORDER)[number],
    string | undefined
  >;
  const message = state.fields ? undefined : formError(state);

  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-6">
      <input type="hidden" name="locale" value={locale} />
      {message && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}
      <TextField
        id="recover-username"
        name="username"
        label={t("fields.username.label")}
        defaultValue={state.values?.username}
        error={errors.username}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={64}
      />
      <TextField
        id="recover-code"
        name="code"
        label={t("fields.code.label")}
        hint={t("fields.code.hint")}
        error={errors.code}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        placeholder="XXXX-XXXX-XXXX"
        maxLength={32}
      />
      <FieldFrame id="recover-password" label={t("recover.newPassword")} hint={t("fields.password.hint")} error={errors.password}>
        <PasswordInput
          id="recover-password"
          name="password"
          autoComplete="new-password"
          required
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={describedBy("recover-password", { hint: "hint", error: errors.password })}
        />
      </FieldFrame>
      <TextField
        id="recover-passwordConfirm"
        name="passwordConfirm"
        type="password"
        label={t("fields.passwordConfirm.label")}
        error={errors.passwordConfirm}
        autoComplete="new-password"
      />
      <div className="pt-2">
        <SubmitButton pending={pending} label={t("recover.submit")} pendingLabel={t("recover.pending")} />
      </div>
    </form>
  );
}
