"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { type CreateAccountState, createAccountAction } from "@/app/[locale]/(app)/admin/actions";
import { useAuthMessages } from "@/components/auth/use-auth-messages";
import { FormMessage, SelectField, SubmitButton, TextField } from "@/components/forms/fields";
import { Link } from "@/i18n/navigation";
import { useHydrated } from "@/lib/use-hydrated";

const ROLES = ["student", "expert", "tech_admin"] as const;
const PROFILE_LOCALES = ["uz", "ru", "en"] as const;

/**
 * Admin emailsiz hisob ochadi. Natija — username va bir martalik faollashtirish kodi: faqat shu javobda ko'rinadi.
 * Parol yo'q: foydalanuvchi uni kod bilan «parolni tiklash» sahifasida o'zi o'rnatadi (D-56).
 */
export function CreateAccountForm() {
  // Har yangi hisob uchun forma qaytadan (bo'sh holat bilan) chiziladi.
  const [round, setRound] = useState(0);
  return <CreateAccount key={round} onAnother={() => setRound((value) => value + 1)} />;
}

function CreateAccount({ onAnother }: { onAnother: () => void }) {
  const t = useTranslations("Admin.users.create");
  const tf = useTranslations("Auth.fields");
  const tr = useTranslations("Account.home.roles");
  const tl = useTranslations("Locale");
  const tAuth = useTranslations("Auth");
  const { fieldError } = useAuthMessages();
  const [state, action, pending] = useActionState(createAccountAction, { attempt: 0 } as CreateAccountState);
  const hydrated = useHydrated();
  const resultRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Javobdan keyin fokus natijaga yoki xatoga (ekran o'quvchi va klaviatura uchun).
  useEffect(() => {
    if (state.attempt === 0) return;
    (state.created ? resultRef : errorRef).current?.focus();
  }, [state]);

  if (state.created) {
    return (
      <div ref={resultRef} tabIndex={-1} role="status" className="card mt-8 grid gap-5 p-5 sm:p-8">
        <h2 className="font-serif text-2xl font-medium">{t("done.title")}</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1">
            <dt className="text-sm text-muted">{t("done.username")}</dt>
            <dd className="font-mono text-lg font-semibold select-all" data-testid="created-username">
              {state.created.username}
            </dd>
          </div>
          <div className="grid gap-1">
            <dt className="text-sm text-muted">{t("done.code")}</dt>
            <dd className="font-mono text-lg font-semibold tracking-wider select-all" data-testid="created-code">
              {state.created.code}
            </dd>
          </div>
        </dl>
        <ol className="grid list-decimal gap-1 pl-5 text-[0.95rem]">
          <li>{t("done.step1")}</li>
          <li>{t("done.step2")}</li>
          <li>{t("done.step3")}</li>
        </ol>
        <p className="text-sm text-muted">{t("done.note")}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/recover" className="btn btn-secondary text-[0.95rem]">
            {t("done.recoverLink")}
          </Link>
          <button type="button" className="btn btn-primary text-[0.95rem]" onClick={onAnother}>
            {t("done.another")}
          </button>
        </div>
      </div>
    );
  }

  const values = state.values ?? {};
  const error = (field: string) => fieldError(field, state.fields?.[field as keyof typeof state.fields]);
  const formError = state.error ? t(`errors.${state.error}`) : state.fields ? tAuth("errors.INVALID_INPUT") : undefined;

  return (
    <form action={action} noValidate className="card mt-8 grid gap-5 p-5 sm:p-8">
      {formError && (
        <FormMessage tone="error" focusRef={errorRef}>
          {formError}
        </FormMessage>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField id="account-last-name" name="lastName" label={tf("lastName.label")} defaultValue={values.lastName} error={error("lastName")} autoComplete="off" maxLength={80} />
        <TextField id="account-first-name" name="firstName" label={tf("firstName.label")} defaultValue={values.firstName} error={error("firstName")} autoComplete="off" maxLength={80} />
        <TextField
          id="account-patronymic"
          name="patronymic"
          label={tf("patronymic.label")}
          optionalLabel={tAuth("register.optional")}
          defaultValue={values.patronymic}
          error={error("patronymic")}
          autoComplete="off"
          maxLength={80}
        />
        <TextField
          id="account-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          label={tf("phone.label")}
          placeholder={tf("phone.placeholder")}
          defaultValue={values.phone}
          error={error("phone")}
          autoComplete="off"
        />
        <SelectField id="account-role" name="role" label={t("role")} hint={t("roleHint")} defaultValue={values.role ?? "student"} error={error("role")}>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {tr(role)}
            </option>
          ))}
        </SelectField>
        <SelectField id="account-locale" name="locale" label={t("locale")} defaultValue={values.locale ?? "uz"} error={error("locale")}>
          {PROFILE_LOCALES.map((locale) => (
            <option key={locale} value={locale}>
              {tl(locale)}
            </option>
          ))}
        </SelectField>
      </div>
      <TextField
        id="account-username"
        name="username"
        label={tf("username.label")}
        optionalLabel={tAuth("register.optional")}
        hint={t("usernameHint")}
        defaultValue={values.username}
        error={error("username")}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={30}
      />
      <div>
        <SubmitButton pending={pending} disabled={!hydrated} label={t("submit")} pendingLabel={t("pending")} />
      </div>
    </form>
  );
}
