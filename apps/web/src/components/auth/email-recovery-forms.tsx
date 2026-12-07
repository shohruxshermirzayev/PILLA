"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { emailRecoveryCompleteAction, emailRecoveryRequestAction } from "@/app/[locale]/(auth)/actions";
import { describedBy, FieldFrame, FormMessage, SubmitButton, TextField } from "@/components/forms/fields";
import type { EmailRecoveryCompleteField, EmailRecoveryRequestField } from "@/lib/auth/email-recovery";
import { type FormState, initialFormState } from "@/lib/auth/form-state";
import { PasswordInput } from "./password-input";
import { useAuthMessages } from "./use-auth-messages";

type RequestState = FormState<EmailRecoveryRequestField> & { sent?: boolean };

/**
 * «Havolani emailga yuborish» formasi. Javob hisob bor-yo'qligidan qat'i nazar bir xil; pochta sozlanmagan serverda
 * sahifa bu formani umuman ko'rsatmaydi (`recover/page.tsx`), server ham `EMAIL_UNAVAILABLE` qaytaradi.
 */
export function EmailRecoveryRequestForm() {
  const t = useTranslations("Auth.recover.email");
  const locale = useLocale();
  const [state, action, pending] = useActionState(emailRecoveryRequestAction, initialFormState as RequestState);
  const { fieldError, formError } = useAuthMessages();
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.attempt === 0) return;
    (state.fields?.identifier ? document.getElementById("recover-email-identifier") : alertRef.current)?.focus();
  }, [state]);

  const message = state.fields ? undefined : formError(state);
  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-5">
      <input type="hidden" name="locale" value={locale} />
      {state.sent && (
        <FormMessage tone="success" focusRef={alertRef}>
          {t("sent")}
        </FormMessage>
      )}
      {message && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}
      <TextField
        id="recover-email-identifier"
        name="identifier"
        label={t("identifier")}
        hint={t("identifierHint")}
        defaultValue={state.sent ? undefined : state.values?.identifier}
        error={fieldError("identifier", state.fields?.identifier)}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={254}
      />
      <div>
        <SubmitButton pending={pending} label={t("submit")} pendingLabel={t("pending")} />
      </div>
    </form>
  );
}

const COMPLETE_ORDER = ["password", "passwordConfirm"] as const;

/**
 * Havoladagi token bilan yangi parol o'rnatish. Token URL'ning `#token=` qismidan o'qiladi va manzil satridan darhol
 * olib tashlanadi (tarixda, skrinshotda, ulashilgan havolada qolmasin); forma bilan POST qilinadi.
 */
export function EmailRecoveryCompleteForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [token, setToken] = useState<string | null>(null);
  const [state, action, pending] = useActionState(emailRecoveryCompleteAction, initialFormState as FormState<EmailRecoveryCompleteField>);
  const { fieldError, formError } = useAuthMessages();
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const match = /(?:^|[#&])token=([0-9a-fA-F]{64})(?:&|$)/.exec(window.location.hash);
    // Hash faqat brauzerda mavjud: tashqi tizim (URL) dan bir marta o'qiladi.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(match ? match[1]!.toLowerCase() : "");
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  useEffect(() => {
    if (state.attempt === 0) return;
    const first = COMPLETE_ORDER.find((field) => state.fields?.[field]);
    (first ? document.getElementById(`recover-link-${first}`) : alertRef.current)?.focus();
  }, [state]);

  if (token === null) return <p className="text-muted">{t("recover.link.checking")}</p>;
  if (token === "") {
    return (
      <FormMessage tone="error" focusRef={alertRef}>
        {t("errors.RECOVERY_LINK_INVALID")}
      </FormMessage>
    );
  }

  const errors = {
    password: fieldError("password", state.fields?.password),
    passwordConfirm: fieldError("passwordConfirm", state.fields?.passwordConfirm),
  };
  const message = state.fields ? undefined : formError(state);
  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="token" value={token} />
      {message && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}
      <FieldFrame id="recover-link-password" label={t("recover.newPassword")} hint={t("fields.password.hint")} error={errors.password}>
        <PasswordInput
          id="recover-link-password"
          name="password"
          autoComplete="new-password"
          required
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={describedBy("recover-link-password", { hint: "hint", error: errors.password })}
        />
      </FieldFrame>
      <TextField
        id="recover-link-passwordConfirm"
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
