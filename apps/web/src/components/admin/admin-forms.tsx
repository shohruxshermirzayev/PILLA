"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";
import { type AdminActionState, type RecoveryCodeState, recoveryCodeAction, reviewAction, roleAction, setBlockedAction } from "@/app/[locale]/(app)/admin/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { useHydrated } from "@/lib/use-hydrated";

function useAdminError(state: AdminActionState): string | undefined {
  const t = useTranslations("Admin.errors");
  return state.error ? t(state.error) : undefined;
}

const buttonBase =
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[0.95rem] font-medium transition-colors duration-150 disabled:cursor-wait disabled:opacity-70";
const primaryButton = `${buttonBase} bg-primary text-primary-fg hover:bg-primary-hover`;
const quietButton = `${buttonBase} border border-line hover:border-muted/60`;
const dangerButton = `${buttonBase} border border-[color-mix(in_srgb,var(--danger)_55%,transparent)] text-danger hover:bg-[color-mix(in_srgb,var(--danger)_8%,transparent)]`;

/** Ariza bo'yicha qaror: tasdiqlash, ma'lumot so'rash yoki rad etish (izoh bilan). */
export function ReviewForm({ profileId, applicantName }: { profileId: string; applicantName: string }) {
  const t = useTranslations("Admin.registrations");
  const [state, action, pending] = useActionState(reviewAction, { attempt: 0 } as AdminActionState);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useAdminError(state);
  const id = useId();
  const reasonError = state.error === "reasonRequired" ? error : undefined;

  return (
    <form action={action} className="grid gap-4" aria-label={applicantName}>
      <input type="hidden" name="profileId" value={profileId} />
      {error && !reasonError && <FormMessage tone="error">{error}</FormMessage>}
      <div>
        <label htmlFor={`${id}-reason`} className="text-[0.95rem] font-medium">
          {t("reasonLabel")}
        </label>
        <textarea
          id={`${id}-reason`}
          name="reason"
          rows={2}
          maxLength={1000}
          className={`${inputClass} mt-2 h-auto min-h-20 py-3`}
          aria-invalid={reasonError ? true : undefined}
          aria-describedby={`${id}-hint${reasonError ? ` ${id}-error` : ""}`}
        />
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
          {t("reasonHint")}
        </p>
        {reasonError && (
          <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">
            {reasonError}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" name="decision" value="approved" disabled={busy} className={primaryButton}>
          {t("approve")}
        </button>
        <button type="submit" name="decision" value="info_requested" disabled={busy} className={quietButton}>
          {t("requestInfo")}
        </button>
        <button type="submit" name="decision" value="rejected" disabled={busy} className={dangerButton}>
          {t("reject")}
        </button>
        {pending && (
          <span role="status" className="self-center text-sm text-muted">
            {t("pending")}
          </span>
        )}
      </div>
    </form>
  );
}

/** Bloklash yoki blokdan chiqarish. */
export function BlockForm({ profileId, blocked, label }: { profileId: string; blocked: boolean; label: string }) {
  const t = useTranslations("Admin.users");
  const [state, action, pending] = useActionState(setBlockedAction, { attempt: 0 } as AdminActionState);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useAdminError(state);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="profileId" value={profileId} />
      <input type="hidden" name="blocked" value={blocked ? "false" : "true"} />
      <button type="submit" disabled={busy} className={blocked ? quietButton : dangerButton} aria-label={`${blocked ? t("unblock") : t("block")}: ${label}`}>
        {blocked ? t("unblock") : t("block")}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  );
}

/** Rollar: har birini olib tashlash tugmasi va yangi rol berish. */
export function RoleForms({
  userId,
  roles,
  assignable,
  roleLabels,
  label,
}: {
  userId: string;
  roles: string[];
  assignable: string[];
  roleLabels: Record<string, string>;
  label: string;
}) {
  const t = useTranslations("Admin.users");
  const [state, action, pending] = useActionState(roleAction, { attempt: 0 } as AdminActionState);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useAdminError(state);
  const id = useId();
  const available = assignable.filter((role) => !roles.includes(role));

  return (
    <div className="grid gap-3">
      <ul className="flex flex-wrap gap-2" aria-label={`${t("roles")}: ${label}`}>
        {roles.length === 0 && <li className="text-sm text-muted">{t("noRoles")}</li>}
        {roles.map((role) => (
          <li key={role}>
            <form action={action} className="inline-flex">
              <input type="hidden" name="userId" value={userId} />
              <input type="hidden" name="role" value={role} />
              <input type="hidden" name="operation" value="revoke" />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm transition-colors duration-150 hover:border-muted/60"
                aria-label={t("revoke", { role: roleLabels[role] ?? role })}
              >
                {roleLabels[role] ?? role}
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
                  <path d="m5 5 10 10M15 5 5 15" strokeLinecap="round" />
                </svg>
              </button>
            </form>
          </li>
        ))}
      </ul>
      {available.length > 0 && (
        <form action={action} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="userId" value={userId} />
          <input type="hidden" name="operation" value="grant" />
          <div>
            <label htmlFor={`${id}-role`} className="sr-only">
              {t("grant")}: {label}
            </label>
            <select id={`${id}-role`} name="role" className={`${inputClass} h-11 w-auto pr-8`} defaultValue={available[0]}>
              {available.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role] ?? role}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={busy} className={quietButton}>
            {t("grantSubmit")}
          </button>
        </form>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Parolni tiklash kodi: Admin kodni bir marta ko'radi va foydalanuvchiga xavfsiz yo'l bilan beradi. */
export function RecoveryCodeForm({ userId, label }: { userId: string; label: string }) {
  const t = useTranslations("Admin.users.recovery");
  const [state, action, pending] = useActionState(recoveryCodeAction, { attempt: 0 } as RecoveryCodeState);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useAdminError(state);
  return (
    <div className="grid gap-2">
      <form action={action}>
        <input type="hidden" name="userId" value={userId} />
        <button type="submit" disabled={busy} className={quietButton} aria-label={`${t("create")}: ${label}`}>
          {t("create")}
        </button>
      </form>
      {error && <p className="text-sm text-danger">{error}</p>}
      {state.code && (
        <div role="status" className="grid max-w-xs gap-1 rounded-xl border border-line bg-surface-2 px-4 py-3">
          <p className="text-sm text-muted">{t("codeLabel")}</p>
          <p className="font-mono text-lg font-semibold tracking-wider select-all">{state.code}</p>
          <p className="text-sm text-muted">{t("codeNote")}</p>
        </div>
      )}
    </div>
  );
}
