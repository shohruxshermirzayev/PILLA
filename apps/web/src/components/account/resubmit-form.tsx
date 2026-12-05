"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { resubmitAction } from "@/app/[locale]/(app)/actions";
import { type InstitutionOption, ProfileFields, profileFieldElementId } from "@/components/auth/profile-fields";
import { useAuthMessages } from "@/components/auth/use-auth-messages";
import { FormMessage, SubmitButton } from "@/components/forms/fields";
import type { FormState } from "@/lib/auth/form-state";
import type { ResubmissionField } from "@/lib/auth/registration-schema";
import { useHydrated } from "@/lib/use-hydrated";

const FIELD_ORDER: ResubmissionField[] = [
  "lastName",
  "firstName",
  "patronymic",
  "phone",
  "birthDate",
  "birthPlace",
  "institutionId",
  "institutionOther",
  "facultyName",
  "specializationName",
  "studyForm",
  "courseYear",
  "groupName",
];

const ID_PREFIX = "resubmit";

/** Admin qo'shimcha ma'lumot so'ragan arizani to'ldirib qayta yuborish. */
export function ResubmitForm({
  defaults,
  institutions,
  institutionsUnavailable,
  today,
}: {
  defaults: Partial<Record<ResubmissionField, string>>;
  institutions: InstitutionOption[];
  institutionsUnavailable: boolean;
  today: string;
}) {
  const t = useTranslations("Account.status.info_requested");
  const locale = useLocale();
  const [state, action, pending] = useActionState(resubmitAction, { attempt: 0 } as FormState<ResubmissionField>);
  const { fieldError, formError } = useAuthMessages();
  const alertRef = useRef<HTMLDivElement>(null);
  const hydrated = useHydrated();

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

  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-10">
      <input type="hidden" name="locale" value={locale} />
      {message && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}
      <ProfileFields
        idPrefix={ID_PREFIX}
        values={state.values ?? defaults}
        errors={errors}
        institutions={institutions}
        institutionsUnavailable={institutionsUnavailable}
        today={today}
      />
      <div className="border-t border-line pt-8">
        <SubmitButton pending={pending} disabled={!hydrated} label={t("submit")} pendingLabel={t("pending")} />
      </div>
    </form>
  );
}
