"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";
import {
  type AdminActionState,
  anonymizeAccountAction,
  assignExpertAction,
  type RecoveryCodeState,
  recoveryCodeAction,
  reviewAction,
  revokeExpertAssignmentAction,
  roleAction,
  setBlockedAction,
  setTestAccountAction,
} from "@/app/[locale]/(app)/admin/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { useHydrated } from "@/lib/use-hydrated";
import { Textarea } from "@/components/forms/textarea";

function useAdminError(state: AdminActionState): string | undefined {
  const t = useTranslations("Admin.errors");
  return state.error ? t(state.error) : undefined;
}

const primaryButton = "btn btn-primary text-[0.95rem]";
const quietButton = "btn btn-secondary text-[0.95rem]";
const dangerButton = "btn btn-danger text-[0.95rem]";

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
        <Textarea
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

/**
 * Hisobni o'chirish (anonimlashtirish, audit H3): yopiq bo'limda, qaytarib bo'lmasligi aytiladi, foydalanuvchi nomini
 * yozib tasdiqlanadi.
 */
export function AnonymizeForm({ userId, username, label }: { userId: string; username: string; label: string }) {
  const t = useTranslations("Admin.users.anonymize");
  const [state, action, pending] = useActionState(anonymizeAccountAction, { attempt: 0 } as AdminActionState);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useAdminError(state);
  const id = useId();
  return (
    <details className="rounded-xl border border-line px-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-[0.95rem] text-danger">{t("open")}</summary>
      <form action={action} className="grid gap-2 pb-3">
        <p className="text-sm text-muted">{t("warning")}</p>
        <input type="hidden" name="userId" value={userId} />
        <input type="hidden" name="username" value={username} />
        <label htmlFor={`${id}-confirm`} className="text-sm font-medium">
          {t("confirmLabel", { username })}
        </label>
        <input id={`${id}-confirm`} name="confirm" autoComplete="off" spellCheck={false} className={inputClass} />
        <button type="submit" disabled={busy} className={dangerButton} aria-label={`${t("submit")}: ${label}`}>
          {t("submit")}
        </button>
        {error && <p className="text-sm text-danger">{error}</p>}
      </form>
    </details>
  );
}

/** Sinov hisobi belgisi: belgilangan hisob analitikaga kirmaydi (D-75). */
export function TestAccountForm({ userId, isTest, label }: { userId: string; isTest: boolean; label: string }) {
  const t = useTranslations("Admin.users");
  const [state, action, pending] = useActionState(setTestAccountAction, { attempt: 0 } as AdminActionState);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useAdminError(state);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="test" value={isTest ? "false" : "true"} />
      <button type="submit" disabled={busy} className={quietButton} aria-label={`${isTest ? t("unmarkTest") : t("markTest")}: ${label}`}>
        {isTest ? t("unmarkTest") : t("markTest")}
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

/**
 * Expert'ning modullarga biriktirilishi (D-64): joriy biriktirishlar (bekor qilish tugmasi bilan) va yangi biriktirish
 * (modul, muassasa, ixtiyoriy guruh). Expert faqat biriktirilgan muassasa (guruh) talabalarining ishlarini ko'radi.
 */
export function ExpertAssignments({
  expertId,
  label,
  assignments,
  modules,
  institutions,
}: {
  expertId: string;
  label: string;
  assignments: { id: string; moduleLabel: string; institutionLabel: string; groupName: string | null }[];
  modules: { code: string; label: string }[];
  institutions: { id: string; label: string }[];
}) {
  const t = useTranslations("Admin.users.assignments");
  const [assignState, assign, assigning] = useActionState(assignExpertAction, { attempt: 0 } as AdminActionState);
  const [revokeState, revoke, revoking] = useActionState(revokeExpertAssignmentAction, { attempt: 0 } as AdminActionState);
  const hydrated = useHydrated();
  const busy = assigning || revoking || !hydrated;
  // Har forma o'z xatosini ko'rsatadi: biri muvaffaqiyatli bo'lsa, ikkinchisining eski xatosi chalg'itmaydi.
  const assignError = useAdminError(assignState);
  const revokeError = useAdminError(revokeState);
  const id = useId();

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-3 rounded-xl border border-line px-4 py-3">
      <h3 id={`${id}-title`} className="text-[0.95rem] font-medium">
        {t("title")}
      </h3>
      {assignments.length === 0 ? (
        <p className="text-sm text-muted">{t("none")}</p>
      ) : (
        <ul className="grid gap-2" aria-label={`${t("title")}: ${label}`}>
          {assignments.map((item) => {
            const text = `${item.moduleLabel} — ${item.institutionLabel}${item.groupName ? `, ${item.groupName}` : ""}`;
            return (
              <li key={item.id}>
                <form action={revoke} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="assignmentId" value={item.id} />
                  <span className="text-sm">{text}</span>
                  <button type="submit" disabled={busy} className={`${quietButton} min-h-11 px-4 text-sm`} aria-label={t("revoke", { assignment: text })}>
                    {t("revokeShort")}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
      {revokeError && (
        <p role="alert" className="text-sm text-danger">
          {revokeError}
        </p>
      )}
      {institutions.length > 0 && (
        <form action={assign} className="grid gap-2 sm:grid-cols-[1fr_1fr_10rem_auto] sm:items-end">
          <input type="hidden" name="expertId" value={expertId} />
          <div>
            <label htmlFor={`${id}-module`} className="text-sm font-medium">
              {t("module")}
            </label>
            <select id={`${id}-module`} name="moduleCode" className={`${inputClass} mt-1 h-11`} defaultValue={modules[0]?.code}>
              {modules.map((module) => (
                <option key={module.code} value={module.code}>
                  {module.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-institution`} className="text-sm font-medium">
              {t("institution")}
            </label>
            <select id={`${id}-institution`} name="institutionId" className={`${inputClass} mt-1 h-11`} defaultValue={institutions[0]?.id}>
              {institutions.map((institution) => (
                <option key={institution.id} value={institution.id}>
                  {institution.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-group`} className="text-sm font-medium">
              {t("group")}
            </label>
            <input id={`${id}-group`} name="groupName" maxLength={40} className={`${inputClass} mt-1 h-11`} />
          </div>
          <button type="submit" disabled={busy} className={quietButton}>
            {t("assign")}
          </button>
        </form>
      )}
      {assignError && (
        <p role="alert" className="text-sm text-danger">
          {assignError}
        </p>
      )}
    </section>
  );
}
