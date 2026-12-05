"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { registerAction } from "@/app/[locale]/(auth)/actions";
import { describedBy, FieldFrame, FormMessage, SubmitButton, TextField } from "@/components/forms/fields";
import { type FormState, initialFormState } from "@/lib/auth/form-state";
import type { RegistrationField } from "@/lib/auth/registration-schema";
import { todayInTashkent } from "@/lib/dates";
import { useHydrated } from "@/lib/use-hydrated";
import { PasswordInput } from "./password-input";
import { type InstitutionOption, ProfileFields, profileFieldElementId } from "./profile-fields";
import { useAuthMessages } from "./use-auth-messages";
import { UsernameField } from "./username-field";

/** Xato bo'lsa fokus shu tartibdagi birinchi xatoli maydonga o'tadi (forma yuqoridan pastga). */
const FIELD_ORDER: RegistrationField[] = [
  "username",
  "password",
  "passwordConfirm",
  "lastName",
  "firstName",
  "patronymic",
  "phone",
  "birthDate",
  "birthPlace",
  "email",
  "institutionId",
  "institutionOther",
  "facultyName",
  "specializationName",
  "studyForm",
  "courseYear",
  "groupName",
];

const ID_PREFIX = "register";

/**
 * Ro'yxatdan o'tish formasi. Sahifa oldindan tayyorlanadi; muassasalar ro'yxati brauzerda olinadi
 * (`/api/institutions`). Ro'yxat kelguncha yoki JavaScript'siz muassasa nomi qo'lda yoziladi — forma baribir ishlaydi.
 */
export function RegisterForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [institutionsUnavailable, setInstitutionsUnavailable] = useState(false);
  // Bugungi sana faqat brauzerda (sahifa oldindan tayyorlanadi): server chizgan va brauzer chizgan
  // qiymat farq qilmasligi uchun jonlangandan keyin.
  const hydrated = useHydrated();
  const today = hydrated ? todayInTashkent() : undefined;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/institutions?locale=${encodeURIComponent(locale)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { items: InstitutionOption[] };
        setInstitutions(body.items);
      })
      .catch(() => {
        if (!controller.signal.aborted) setInstitutionsUnavailable(true);
      });
    return () => controller.abort();
  }, [locale]);
  const [state, action, pending] = useActionState(registerAction, initialFormState as FormState<RegistrationField>);
  const { fieldError, formError } = useAuthMessages();
  const alertRef = useRef<HTMLDivElement>(null);

  // Javob kelgach: xatoli birinchi maydonga, maydonga bog'lanmagan xato bo'lsa xabarga fokus.
  useEffect(() => {
    if (state.attempt === 0) return;
    const first = FIELD_ORDER.find((field) => state.fields?.[field]);
    const target = first ? document.getElementById(profileFieldElementId(ID_PREFIX, first, institutions.length > 0)) : null;
    (target ?? alertRef.current)?.focus();
  }, [state, institutions.length]);

  const errors: Partial<Record<string, string>> = Object.fromEntries(
    Object.entries(state.fields ?? {}).map(([field, code]) => [field, fieldError(field, code)]),
  );
  const message = formError(state);
  const values = state.values ?? {};

  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-10">
      <input type="hidden" name="locale" value={locale} />
      {message && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-5 font-serif text-xl font-medium">{t("register.sections.account")}</legend>
        <UsernameField id={`${ID_PREFIX}-username`} defaultValue={values.username} error={errors.username} />
        <FieldFrame
          id={`${ID_PREFIX}-password`}
          label={t("fields.password.label")}
          hint={t("fields.password.hint")}
          error={errors.password}
        >
          <PasswordInput
            id={`${ID_PREFIX}-password`}
            name="password"
            autoComplete="new-password"
            required
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={describedBy(`${ID_PREFIX}-password`, { hint: "hint", error: errors.password })}
          />
        </FieldFrame>
        <TextField
          id={`${ID_PREFIX}-passwordConfirm`}
          name="passwordConfirm"
          type="password"
          label={t("fields.passwordConfirm.label")}
          error={errors.passwordConfirm}
          autoComplete="new-password"
          spellCheck={false}
        />
      </fieldset>

      <ProfileFields
        idPrefix={ID_PREFIX}
        values={values}
        errors={errors}
        institutions={institutions}
        institutionsUnavailable={institutionsUnavailable}
        today={today}
        includeEmail
      />

      <div className="border-t border-line pt-8">
        <SubmitButton pending={pending} label={t("register.submit")} pendingLabel={t("register.pending")} />
      </div>
    </form>
  );
}
