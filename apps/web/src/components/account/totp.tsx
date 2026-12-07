"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { recoverMfaAction, regenerateRecoveryCodesAction, startTotpAction, type TotpState, verifyTotpAction } from "@/app/[locale]/(app)/actions";
import { describedBy, FieldFrame, FormMessage, inputClass, SubmitButton } from "@/components/forms/fields";
import { useRouter } from "@/i18n/navigation";
import { minutesUntilRetry } from "@/lib/auth/form-state";
import { useHydrated } from "@/lib/use-hydrated";

/** Xato matni: kod formati, noto'g'ri kod yoki umumiy xato. */
function useTotpError(state: TotpState): { field?: string; form?: string } {
  const t = useTranslations("Mfa.errors");
  const errors = useTranslations("Auth.errors");
  switch (state.error) {
    case "format":
      return { field: t("format") };
    case "invalid":
      return { field: t("invalid") };
    case "RATE_LIMITED":
      return { form: errors("RATE_LIMITED", { minutes: minutesUntilRetry(state.retryAfterSeconds) }) };
    case "UNAVAILABLE":
      return { form: errors("UNAVAILABLE") };
    default:
      return {};
  }
}

/** 6 xonali kod maydoni va yuborish tugmasi. */
function CodeForm({
  factorId,
  state,
  action,
  pending,
  submitLabel,
  pendingLabel,
}: {
  factorId: string;
  state: TotpState;
  action: (formData: FormData) => void;
  pending: boolean;
  submitLabel: string;
  pendingLabel: string;
}) {
  const t = useTranslations("Mfa");
  const locale = useLocale();
  const { field, form } = useTotpError(state);
  const input = useRef<HTMLInputElement>(null);
  const hydrated = useHydrated();
  useEffect(() => {
    if (state.error) input.current?.focus();
  }, [state]);

  return (
    <form key={state.attempt} action={action} noValidate className="grid gap-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="factorId" value={factorId} />
      {form && <FormMessage tone="error">{form}</FormMessage>}
      <FieldFrame id="totp-code" label={t("code.label")} error={field} className="max-w-xs">
        <input
          ref={input}
          id="totp-code"
          name="code"
          className={`${inputClass} font-mono text-lg tracking-[0.3em]`}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          placeholder={t("code.placeholder")}
          required
          aria-invalid={field ? true : undefined}
          aria-describedby={describedBy("totp-code", { error: field })}
        />
      </FieldFrame>
      <div>
        <SubmitButton pending={pending} disabled={!hydrated} label={submitLabel} pendingLabel={pendingLabel} />
      </div>
    </form>
  );
}

/** Kirishda: tasdiqlangan omil bor, kod so'raladi. */
export function TotpVerify({ factorId }: { factorId: string }) {
  const t = useTranslations("Mfa.verify");
  const [state, action, pending] = useActionState(verifyTotpAction, { attempt: 0 } as TotpState);
  return (
    <section aria-labelledby="totp-verify" className="card p-6 sm:p-8">
      <h1 id="totp-verify" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
        {t("title")}
      </h1>
      <p className="mt-3 mb-6 max-w-[60ch] text-muted">{t("body")}</p>
      <CodeForm factorId={factorId} state={state} action={action} pending={pending} submitLabel={t("submit")} pendingLabel={t("pending")} />
      <RecoveryCodeForm />
    </section>
  );
}

/** Kirishda: TOTP qurilmasi yo'q — bir martalik tiklash kodi bilan TOTP'ni o'chirish. */
function RecoveryCodeForm() {
  const t = useTranslations("Mfa.recovery");
  const errors = useTranslations("Auth.errors");
  const locale = useLocale();
  const [state, action, pending] = useActionState(recoverMfaAction, { attempt: 0 } as TotpState);
  const hydrated = useHydrated();
  const field = state.error === "invalid" ? t("invalid") : state.error === "format" ? t("format") : undefined;
  const form =
    state.error === "RATE_LIMITED"
      ? errors("RATE_LIMITED", { minutes: minutesUntilRetry(state.retryAfterSeconds) })
      : state.error === "UNAVAILABLE"
        ? errors("UNAVAILABLE")
        : undefined;
  return (
    <details className="mt-8 border-t border-line pt-6" open={Boolean(state.error)}>
      <summary className="cursor-pointer font-medium">{t("useTitle")}</summary>
      <p className="mt-3 max-w-[60ch] text-sm text-muted">{t("useBody")}</p>
      <form key={state.attempt} action={action} noValidate className="mt-4 grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        {form && <FormMessage tone="error">{form}</FormMessage>}
        <FieldFrame id="mfa-recovery-code" label={t("codeLabel")} error={field} className="max-w-xs">
          <input
            id="mfa-recovery-code"
            name="recoveryCode"
            className={`${inputClass} font-mono`}
            autoComplete="off"
            spellCheck={false}
            maxLength={24}
            placeholder="1a2b-3c4d-5e6f-7a8b"
            required
            aria-invalid={field ? true : undefined}
            aria-describedby={describedBy("mfa-recovery-code", { error: field })}
          />
        </FieldFrame>
        <div>
          <SubmitButton pending={pending} disabled={!hydrated} label={t("submit")} pendingLabel={t("pending")} />
        </div>
      </form>
    </details>
  );
}

/** Yangi tiklash kodlari: bir marta ko'rsatiladi; «saqladim» — yashiriladi va sahifa yangilanadi. */
function RecoveryCodesList({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const t = useTranslations("Mfa.recovery");
  const router = useRouter();
  return (
    <div className="grid gap-4" role="status">
      <p className="max-w-[62ch] text-sm leading-relaxed text-muted">{t("body")}</p>
      <ol data-testid="mfa-recovery-codes" className="grid w-fit grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl bg-surface-2 px-4 py-3 font-mono text-[0.95rem]">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ol>
      <div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            onDone();
            router.refresh();
          }}
        >
          {t("done")}
        </button>
      </div>
    </div>
  );
}

/** TOTP yoqilgan: hisob sahifasidagi holat va tiklash kodlari. */
export function TotpEnabled({ recoveryCodesLeft }: { recoveryCodesLeft: number | null }) {
  const t = useTranslations("Mfa.enabled");
  const r = useTranslations("Mfa.recovery");
  const errors = useTranslations("Auth.errors");
  const [state, regenerate, pending] = useActionState(regenerateRecoveryCodesAction, { attempt: 0 } as TotpState);
  const [dismissed, setDismissed] = useState(-1);
  const hydrated = useHydrated();
  const codes = dismissed === state.attempt ? undefined : state.recoveryCodes;
  return (
    <section aria-labelledby="totp-enabled" className="mt-8 card p-5 sm:p-8">
      <h2 id="totp-enabled" className="text-xl font-semibold">
        {t("title")}
      </h2>
      <p className="mt-2 max-w-[62ch] text-[0.95rem] text-muted">{t("body")}</p>
      <h3 className="mt-6 font-semibold">{r("title")}</h3>
      {codes ? (
        <div className="mt-3">
          <RecoveryCodesList codes={codes} onDone={() => setDismissed(state.attempt)} />
        </div>
      ) : (
        <form action={regenerate} className="mt-3 grid gap-3">
          {recoveryCodesLeft === 0 ? (
            <FormMessage tone="error">{r("missing")}</FormMessage>
          ) : (
            recoveryCodesLeft !== null && <p className="text-sm text-muted">{r("remaining", { count: recoveryCodesLeft })}</p>
          )}
          {state.error && <FormMessage tone="error">{errors("UNAVAILABLE")}</FormMessage>}
          {recoveryCodesLeft !== 0 && <p className="text-sm text-muted">{r("regenerateHint")}</p>}
          <div>
            <SubmitButton
              pending={pending}
              disabled={!hydrated}
              label={recoveryCodesLeft === 0 ? r("create") : r("regenerate")}
              pendingLabel={r("regenerating")}
            />
          </div>
        </form>
      )}
    </section>
  );
}

/** Xodim uchun TOTP majburiy (bayroq yoqilgan), hali yoqilmagan: boshqa narsa ko'rsatilmaydi. */
export function TotpRequired() {
  return <TotpSetup required />;
}

/** TOTP'ni yoqish (ixtiyoriy, D-67): QR kod va kalit, so'ng kod bilan tasdiqlash. Hisob sahifasidagi bo'lim. */
export function TotpSetup({ required = false }: { required?: boolean }) {
  const t = useTranslations("Mfa.setup");
  const tr = useTranslations("Mfa.required");
  const [started, start, starting] = useActionState(startTotpAction, { attempt: 0 } as TotpState);
  const [verified, verify, verifying] = useActionState(verifyTotpAction, { attempt: 0 } as TotpState);
  const enrollment = started.enrollment;
  const startError = useTotpError(started).form;
  const hydrated = useHydrated();

  return (
    <section aria-labelledby="totp-setup" className="mt-8 card p-6 sm:p-8">
      <h2 id="totp-setup" className="text-xl font-semibold">
        {required ? tr("title") : t("title")}
      </h2>
      {required && <p className="mt-3 max-w-[62ch] leading-relaxed font-medium">{tr("body")}</p>}
      <p className="mt-3 max-w-[62ch] leading-relaxed text-muted">{t("body")}</p>

      {!enrollment ? (
        <form action={start} className="mt-6 grid gap-4">
          {startError && <FormMessage tone="error">{startError}</FormMessage>}
          <div>
            <SubmitButton pending={starting} disabled={!hydrated} label={t("start")} pendingLabel={t("starting")} />
          </div>
        </form>
      ) : (
        <ol className="mt-8 grid gap-8">
          <li className="grid gap-4">
            <p className="font-medium">1. {t("step1")}</p>
            <div className="w-fit rounded-xl border border-line bg-white p-3">
              {/* QR kodni Auth xizmati o'zi chizadi (SVG); tashqi xizmatga murojaat yo'q. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={enrollment.qrCode} alt={t("qrAlt")} width={192} height={192} className="h-48 w-48" />
            </div>
            <div>
              <p className="text-sm text-muted">{t("secretLabel")}</p>
              <code data-testid="totp-secret" className="mt-1.5 block w-fit rounded-lg bg-surface-2 px-3 py-2 font-mono text-[0.95rem] break-all">
                {enrollment.secret}
              </code>
            </div>
          </li>
          <li className="grid gap-4">
            <p className="font-medium">2. {t("step2")}</p>
            <CodeForm
              factorId={enrollment.factorId}
              state={verified}
              action={verify}
              pending={verifying}
              submitLabel={t("submit")}
              pendingLabel={t("pending")}
            />
          </li>
        </ol>
      )}
    </section>
  );
}
