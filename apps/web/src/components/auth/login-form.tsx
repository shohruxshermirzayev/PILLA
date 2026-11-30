"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { signInAction } from "@/app/[locale]/(auth)/actions";
import { describedBy, FieldFrame, FormMessage, SubmitButton, TextField } from "@/components/forms/fields";
import { type FormState, initialFormState } from "@/lib/auth/form-state";
import type { SignInField } from "@/lib/auth/sign-in";
import { PasswordInput } from "./password-input";
import { useAuthMessages } from "./use-auth-messages";

export function LoginForm({ notice }: { notice?: string }) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, action, pending] = useActionState(signInAction, initialFormState as FormState<SignInField>);
  const { fieldError, formError } = useAuthMessages();
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.attempt === 0) return;
    const first = (["username", "password"] as const).find((field) => state.fields?.[field]);
    (first ? document.getElementById(`login-${first}`) : alertRef.current)?.focus();
  }, [state]);

  const usernameError = fieldError("username", state.fields?.username);
  const passwordError = fieldError("password", state.fields?.password);
  // Maydon xatolari ostida ko'rsatiladi; umumiy xabar faqat maydonga bog'lanmagan xato uchun.
  const message = state.fields ? undefined : formError(state);

  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-6">
      <input type="hidden" name="locale" value={locale} />
      {notice && !state.code && <FormMessage tone="success">{notice}</FormMessage>}
      {message && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}
      <TextField
        id="login-username"
        name="username"
        label={t("fields.username.label")}
        defaultValue={state.values?.username}
        error={usernameError}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={64}
      />
      <FieldFrame id="login-password" label={t("fields.password.label")} error={passwordError}>
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          required
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={describedBy("login-password", { error: passwordError })}
        />
      </FieldFrame>
      <div className="pt-2">
        <SubmitButton pending={pending} label={t("login.submit")} pendingLabel={t("login.pending")} />
      </div>
    </form>
  );
}
