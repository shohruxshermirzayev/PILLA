"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useId } from "react";
import {
  deleteAchievementAction,
  type PortfolioActionState,
  restartPreviewsAction,
  setRotationAction,
  setAchievementStatusAction,
  updateAchievementAction,
} from "@/app/[locale]/(app)/admin/portfolio/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { useHydrated } from "@/lib/use-hydrated";
import { AchievementFieldset, type AchievementValues } from "./achievement-fieldset";
import { dangerButton, primaryButton, quietButton } from "./buttons";

function useError(state: PortfolioActionState): string | undefined {
  const t = useTranslations("Portfolio.errors");
  return state.error ? t(state.error) : undefined;
}

const initial: PortfolioActionState = { attempt: 0 };

/** Yutuq ma'lumotini tahrirlash. */
export function EditAchievementForm({ id, values }: { id: string; values: AchievementValues }) {
  const t = useTranslations("Portfolio.admin");
  const [state, action, pending] = useActionState(updateAchievementAction, initial);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useError(state);
  const prefix = useId();
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="id" value={id} />
      {error && <FormMessage tone="error">{error}</FormMessage>}
      {state.saved && !error && <FormMessage tone="success">{t("saved")}</FormMessage>}
      <AchievementFieldset idPrefix={prefix} values={values} invalid={state.error} />
      <div>
        <button type="submit" disabled={busy} className={primaryButton}>
          {t("save")}
        </button>
      </div>
    </form>
  );
}

/** E'lon qilish yoki qoralamaga qaytarish. */
export function StatusForm({ id, published, canPublish }: { id: string; published: boolean; canPublish: boolean }) {
  const t = useTranslations("Portfolio.admin");
  const [state, action, pending] = useActionState(setAchievementStatusAction, initial);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useError(state);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={published ? "draft" : "published"} />
      <button type="submit" disabled={busy || (!published && !canPublish)} className={published ? quietButton : primaryButton}>
        {published ? t("unpublish") : t("publish")}
      </button>
      {!published && !canPublish && <p className="text-sm text-muted">{t("publishNeedsPreview")}</p>}
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  );
}

/** Sahifa rasmlarini qayta yaratish: holat "kutilmoqda" ga qaytadi va brauzer rasmlarni qayta chizadi. */
export function RestartPreviewsForm({ id }: { id: string }) {
  const t = useTranslations("Portfolio.admin");
  const [state, action, pending] = useActionState(restartPreviewsAction, initial);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useError(state);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={busy} className={quietButton}>
        {t("regenerate")}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  );
}

/** Sahifani burish (yonboshlab skaner qilingan hujjat): rasmlar yangi burchak bilan qayta chiziladi. */
export function RotationForm({ id, rotation }: { id: string; rotation: number }) {
  const t = useTranslations("Portfolio.admin");
  const [state, action, pending] = useActionState(setRotationAction, initial);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useError(state);
  const select = useId();
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label htmlFor={select} className="text-[0.95rem] font-medium">
          {t("rotation")}
        </label>
        <select id={select} name="rotation" defaultValue={String(rotation)} className={`${inputClass} mt-2 w-auto pr-8`}>
          {[0, 90, 180, 270].map((value) => (
            <option key={value} value={value}>
              {t(`rotations.r${value}` as "rotations.r0")}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" disabled={busy} className={quietButton}>
        {t("rotate")}
      </button>
      {error && <p className="w-full text-sm text-danger">{error}</p>}
    </form>
  );
}

/** O'chirish: tasdiqlash belgisi bilan. */
export function DeleteAchievementForm({ id, title }: { id: string; title: string }) {
  const t = useTranslations("Portfolio.admin");
  const locale = useLocale();
  const [state, action, pending] = useActionState(deleteAchievementAction, initial);
  const hydrated = useHydrated();
  const busy = pending || !hydrated;
  const error = useError(state);
  const checkbox = useId();
  return (
    <form action={action} className="grid gap-3" aria-label={`${t("delete")}: ${title}`}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="locale" value={locale} />
      <label htmlFor={checkbox} className="flex min-h-11 items-center gap-3 text-[0.95rem]">
        <input id={checkbox} type="checkbox" name="confirm" value="yes" required className="h-5 w-5" />
        {t("deleteConfirm")}
      </label>
      <div>
        <button type="submit" disabled={busy} className={dangerButton}>
          {t("delete")}
        </button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  );
}
