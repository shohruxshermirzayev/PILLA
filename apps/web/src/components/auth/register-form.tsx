"use client";

import { useLocale, useTranslations } from "next-intl";
import { type RefObject, useActionState, useEffect, useRef, useState } from "react";
import { signupAction } from "@/app/[locale]/(auth)/actions";
import { Link } from "@/i18n/navigation";
import { describedBy, FieldFrame, FormMessage, SubmitButton, TextField } from "@/components/forms/fields";
import { initialSignupState, type SignupField, type SignupStage, type SignupState } from "@/lib/auth/signup-state";
import { todayInTashkent } from "@/lib/dates";
import { useHydrated } from "@/lib/use-hydrated";
import { PasswordInput } from "./password-input";
import { type InstitutionOption, ProfileFields, profileFieldElementId } from "./profile-fields";
import { useAuthMessages } from "./use-auth-messages";
import { UsernameField } from "./username-field";

/** Xato bo'lsa fokus shu tartibdagi birinchi xatoli maydonga o'tadi (forma yuqoridan pastga). */
const FIELD_ORDER: SignupField[] = [
  "email",
  "code",
  "username",
  "password",
  "passwordConfirm",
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
  "termsAccepted",
];

const ID_PREFIX = "register";
const STAGES: SignupStage[] = ["email", "code", "details"];

type Action = (formData: FormData) => void;

/**
 * Ro'yxatdan o'tish: email → tasdiqlash kodi → ma'lumotlar (`signupAction`). Bosqich amal holatida, shuning uchun
 * JavaScript'siz ham ishlaydi. Pochta serveri sozlanmagan muhitda server kod bosqichini o'tkazib yuboradi.
 * Muassasalar ro'yxati brauzerda olinadi (`/api/institutions`); kelguncha nomi qo'lda yoziladi.
 */
export function RegisterForm() {
  const [state, action, pending] = useActionState(signupAction, initialSignupState);
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [institutionsUnavailable, setInstitutionsUnavailable] = useState(false);
  const locale = useLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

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

  // Javob kelgach: xatoli birinchi maydonga; maydonga bog'lanmagan xato bo'lsa xabarga; xatosiz — yangi bosqich sarlavhasiga.
  useEffect(() => {
    if (state.attempt === 0) return;
    const first = FIELD_ORDER.find((field) => state.fields?.[field]);
    const target = first ? document.getElementById(fieldElementId(first, institutions.length > 0)) : null;
    (target ?? (state.code ? alertRef.current : null) ?? headingRef.current)?.focus();
  }, [state, institutions.length]);

  return (
    <div className="grid gap-8">
      <SignupSteps stage={state.stage} />
      {state.stage === "email" && <EmailStep state={state} action={action} pending={pending} headingRef={headingRef} alertRef={alertRef} />}
      {state.stage === "code" && <CodeStep state={state} action={action} pending={pending} headingRef={headingRef} alertRef={alertRef} />}
      {state.stage === "details" && (
        <DetailsStep
          state={state}
          action={action}
          pending={pending}
          headingRef={headingRef}
          alertRef={alertRef}
          institutions={institutions}
          institutionsUnavailable={institutionsUnavailable}
        />
      )}
    </div>
  );
}

function fieldElementId(field: SignupField, hasInstitutions: boolean): string {
  if (field === "email") return `${ID_PREFIX}-signup-email`;
  if (field === "code") return `${ID_PREFIX}-signup-code`;
  if (field === "termsAccepted") return `${ID_PREFIX}-termsAccepted`;
  return profileFieldElementId(ID_PREFIX, field, hasInstitutions);
}

/** Bosqichlar haqiqiy ketma-ketlik: `<ol>`, joriy bosqich `aria-current="step"`, o'tilganlari ekran o'quvchiga aytiladi. */
function SignupSteps({ stage }: { stage: SignupStage }) {
  const t = useTranslations("Auth.signup.steps");
  const current = STAGES.indexOf(stage);
  return (
    <ol aria-label={t("label")} className="grid grid-cols-3 gap-2 text-sm">
      {STAGES.map((item, index) => (
        <li key={item} aria-current={index === current ? "step" : undefined} className="grid gap-2">
          <span
            aria-hidden="true"
            className={`h-1 rounded-full ${index < current ? "bg-gold-ink" : index === current ? "bg-[linear-gradient(90deg,var(--accent),var(--firuza))]" : "bg-line"}`}
          />
          <span className={index === current ? "font-medium text-ink" : "text-muted"}>
            {index + 1}. {t(item)}
            {index < current && <span className="sr-only"> — {t("done")}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

interface StepProps {
  state: SignupState;
  action: Action;
  pending: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
  alertRef: RefObject<HTMLDivElement | null>;
}

function Hidden({ intent, email }: { intent: string; email?: string }) {
  const locale = useLocale();
  return (
    <>
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="locale" value={locale} />
      {email !== undefined && <input type="hidden" name="email" value={email} />}
    </>
  );
}

function StepHeading({ headingRef, children }: { headingRef: StepProps["headingRef"]; children: string }) {
  return (
    <h2 ref={headingRef} tabIndex={-1} className="font-serif text-xl font-medium outline-none">
      {children}
    </h2>
  );
}

function EmailStep({ state, action, pending, headingRef, alertRef }: StepProps) {
  const t = useTranslations("Auth");
  const { fieldError, formError } = useAuthMessages();
  const message = formError(state);
  const id = `${ID_PREFIX}-signup-email`;
  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-5">
      <Hidden intent="request" />
      <div className="grid gap-2">
        <StepHeading headingRef={headingRef}>{t("signup.email.title")}</StepHeading>
        <p className="text-[0.95rem] leading-relaxed text-muted">{t("signup.email.body")}</p>
      </div>
      {message && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}
      <TextField
        id={id}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        spellCheck={false}
        label={t("fields.email.label")}
        placeholder={t("fields.email.placeholder")}
        defaultValue={state.values?.email ?? state.email ?? ""}
        error={fieldError("email", state.fields?.email)}
      />
      <div>
        <SubmitButton pending={pending} label={t("signup.email.submit")} pendingLabel={t("signup.email.pending")} />
      </div>
    </form>
  );
}

function CodeStep({ state, action, pending, headingRef, alertRef }: StepProps) {
  const t = useTranslations("Auth");
  const { fieldError, formError } = useAuthMessages();
  const email = state.email ?? "";
  const id = `${ID_PREFIX}-signup-code`;
  const codeError = state.fields?.code;
  const error = codeError === "wrong" ? t("signup.code.wrong", { attempts: state.attemptsLeft ?? 0 }) : fieldError("signupCode", codeError);
  const message = formError(state);
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <StepHeading headingRef={headingRef}>{t("signup.code.title")}</StepHeading>
        <p className="text-[0.95rem] leading-relaxed break-words text-muted">{t("signup.code.body", { email })}</p>
      </div>
      {message && !codeError && (
        <FormMessage tone="error" focusRef={alertRef}>
          {message}
        </FormMessage>
      )}
      {state.resent && !state.code && <FormMessage tone="success">{t("signup.code.resent")}</FormMessage>}
      <form key={state.attempt} action={action} noValidate className="grid gap-5">
        <Hidden intent="verify" email={email} />
        <FieldFrame id={id} label={t("signup.code.label")} hint={t("signup.code.hint")} error={error}>
          <input
            id={id}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={9}
            required
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id, { hint: "hint", error })}
            className="block h-14 w-full max-w-60 rounded-[10px] border border-line bg-surface px-4 font-mono text-2xl tracking-[0.3em] text-ink transition-colors duration-150 hover:border-muted/60 aria-[invalid=true]:border-danger"
          />
        </FieldFrame>
        <div>
          <SubmitButton pending={pending} label={t("signup.code.submit")} pendingLabel={t("signup.code.pending")} />
        </div>
      </form>
      <div className="flex flex-wrap gap-x-2 gap-y-1 border-t border-line pt-4">
        <form action={action}>
          <Hidden intent="resend" email={email} />
          <button type="submit" disabled={pending} className="btn btn-quiet">
            {t("signup.code.resend")}
          </button>
        </form>
        <form action={action}>
          <Hidden intent="change" email={email} />
          <button type="submit" disabled={pending} className="btn btn-quiet">
            {t("signup.code.change")}
          </button>
        </form>
      </div>
    </div>
  );
}

function DetailsStep({
  state,
  action,
  pending,
  headingRef,
  alertRef,
  institutions,
  institutionsUnavailable,
}: StepProps & { institutions: InstitutionOption[]; institutionsUnavailable: boolean }) {
  const t = useTranslations("Auth");
  const { fieldError, formError } = useAuthMessages();
  // Bugungi sana faqat brauzerda (sahifa oldindan tayyorlanadi): server va brauzer chizgan qiymat farq qilmasligi uchun.
  const hydrated = useHydrated();
  const today = hydrated ? todayInTashkent() : undefined;
  const errors: Partial<Record<string, string>> = Object.fromEntries(
    Object.entries(state.fields ?? {}).map(([field, code]) => [field, fieldError(field, code)]),
  );
  const message = formError(state);
  const values = state.values ?? {};
  const email = state.email ?? "";

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-field)] border border-line bg-surface-2 px-4 py-3">
        <p className="min-w-0 text-[0.95rem]">
          <span className="block text-sm text-muted">{state.verified ? t("signup.details.verified") : t("signup.details.unverified")}</span>
          <span className="font-medium break-all">{email}</span>
        </p>
        <form action={action}>
          <Hidden intent="change" email={email} />
          <button type="submit" disabled={pending} className="btn btn-quiet">
            {t("signup.details.change")}
          </button>
        </form>
      </div>

      <form key={state.attempt} action={action} noValidate className="grid gap-10">
        <Hidden intent="register" email={email} />
        <input type="hidden" name="verified" value={state.verified ? "1" : "0"} />
        {message && (
          <FormMessage tone="error" focusRef={alertRef}>
            {message}
          </FormMessage>
        )}

        <fieldset className="grid gap-5 sm:grid-cols-2">
          <legend className="mb-5 font-serif text-xl font-medium">
            <span ref={headingRef} tabIndex={-1} className="outline-none">
              {t("register.sections.account")}
            </span>
          </legend>
          <UsernameField id={`${ID_PREFIX}-username`} defaultValue={values.username} error={errors.username} />
          <FieldFrame id={`${ID_PREFIX}-password`} label={t("fields.password.label")} hint={t("fields.password.hint")} error={errors.password}>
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
        />

        <TermsConsent checked={values.termsAccepted === "on"} error={errors.termsAccepted} />

        <div className="border-t border-line pt-8">
          <SubmitButton pending={pending} label={t("register.submit")} pendingLabel={t("register.pending")} />
        </div>
      </form>
    </div>
  );
}

/**
 * Maxfiylik siyosati va Foydalanish shartlariga rozilik (majburiy; server ham tekshiradi). Havolalar yorliqdan
 * tashqarida: ularni bosish katakchani o'zgartirmaydi; yangi oynada ochiladi, kiritilgan ma'lumot yo'qolmaydi.
 */
function TermsConsent({ checked, error }: { checked: boolean; error?: string }) {
  const t = useTranslations("Auth.fields.termsAccepted");
  const id = `${ID_PREFIX}-termsAccepted`;
  return (
    <div className="grid gap-2">
      <p id={`${id}-hint`} className="text-sm leading-snug text-muted">
        {t("hint")}{" "}
        <Link href="/privacy" target="_blank" className="font-medium text-ink underline decoration-thread decoration-2 underline-offset-4">
          {t("privacy")}
        </Link>
        {" · "}
        <Link href="/terms" target="_blank" className="font-medium text-ink underline decoration-thread decoration-2 underline-offset-4">
          {t("terms")}
        </Link>
      </p>
      <label htmlFor={id} className="flex items-start gap-3 text-[0.95rem] font-medium">
        <input
          id={id}
          type="checkbox"
          name="termsAccepted"
          defaultChecked={checked}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, { hint: "hint", error })}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--primary)]"
        />
        <span>{t("label")}</span>
      </label>
      {error && (
        <p id={`${id}-error`} className="text-sm leading-snug text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
