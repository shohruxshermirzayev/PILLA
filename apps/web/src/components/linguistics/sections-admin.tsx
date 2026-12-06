"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState, useEffect, useId, useRef } from "react";
import { deleteSectionAction, type SectionActionState, saveSectionAction, setSectionStatusAction } from "@/app/[locale]/(app)/linguistics/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { Textarea } from "@/components/forms/textarea";
import { SECTION_LIMITS, SECTION_LOCALES, type SectionLocale, type SectionStatus } from "@/lib/linguistics/sections";
import { Notice, primaryButton, smallButton } from "./ui";

/**
 * L-1 bo'limlarini boshqarish (faqat Admin): bo'lim formasi va ro'yxatdagi amallar. Ruxsat va qoidalar bazada
 * (`lg_save_section`, `lg_set_section_status`, `lg_delete_section`); bu yerda forma shakli va tushunarli sabablar.
 */
const textareaClass =
  "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink transition-colors duration-150 placeholder:text-muted/70 hover:border-muted/60 aria-[invalid=true]:border-danger";
const labelClass = "text-[0.95rem] font-medium";
/** Kiritish maydoni tili (ekran o'quvchisi va imlo tekshiruvi uchun). */
const LANG: Record<SectionLocale, string> = { uz: "uz-Latn", "uz-Cyrl": "uz-Cyrl", ru: "ru", en: "en" };

function submitWith(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}

const STATUS_DOT: Record<SectionStatus, string> = { active: "bg-success", archived: "bg-warning" };

export function SectionStatusBadge({ status }: { status: SectionStatus }) {
  const t = useTranslations("Linguistics.sectionsAdmin.status");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm whitespace-nowrap text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {t(status)}
    </span>
  );
}

export interface SectionFormValues {
  code: string;
  position: number;
  title: Record<SectionLocale, string>;
  description: Record<SectionLocale, string>;
}

/** Bo'lim formasi: kod faqat yaratishda; nom 4 tilda (o'zbekcha lotin majburiy), tavsif, tartib raqami. */
export function SectionForm({ locale, values, create }: { locale: string; values: SectionFormValues; create: boolean }) {
  const t = useTranslations("Linguistics.sectionsAdmin");
  const id = useId();
  const [state, action, pending] = useActionState<SectionActionState, FormData>(saveSectionAction, { attempt: 0 });
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error) errorRef.current?.focus();
  }, [state]);
  const invalid = (field: string) => (state.error === field || (field === "code" && state.error === "codeTaken") ? true : undefined);
  return (
    <form onSubmit={submitWith(action)} className="grid gap-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="create" value={create ? "true" : "false"} />
      <div ref={errorRef} tabIndex={-1} className="outline-none">
        {state.error && <FormMessage tone="error">{t(`errors.${state.error}`)}</FormMessage>}
      </div>
      <div className="grid gap-6 sm:grid-cols-[1fr_10rem]">
        <div>
          <label htmlFor={`${id}-code`} className={labelClass}>
            {t("form.code")}
          </label>
          {create ? (
            <input
              id={`${id}-code`}
              name="code"
              required
              maxLength={40}
              defaultValue={values.code}
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={`${id}-code-hint`}
              aria-invalid={invalid("code")}
              className={`${inputClass} mt-2 h-12 font-mono`}
            />
          ) : (
            <>
              <input type="hidden" name="code" value={values.code} />
              <input id={`${id}-code`} readOnly value={values.code} aria-describedby={`${id}-code-hint`} className={`${inputClass} mt-2 h-12 font-mono text-muted`} />
            </>
          )}
          <p id={`${id}-code-hint`} className="mt-1 text-sm text-muted">
            {create ? t("form.codeHint") : t("form.codeFixed")}
          </p>
        </div>
        <div>
          <label htmlFor={`${id}-position`} className={labelClass}>
            {t("form.position")}
          </label>
          <input
            id={`${id}-position`}
            name="position"
            type="number"
            inputMode="numeric"
            min={0}
            max={SECTION_LIMITS.position}
            defaultValue={values.position}
            aria-invalid={invalid("position")}
            className={`${inputClass} mt-2 h-12`}
          />
        </div>
      </div>
      <fieldset aria-invalid={invalid("title")} className="grid gap-4">
        <legend className={labelClass}>{t("form.title")}</legend>
        <p id={`${id}-title-hint`} className="text-sm text-muted">
          {t("form.titleHint")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {SECTION_LOCALES.map((language) => (
            <div key={language}>
              <label htmlFor={`${id}-title-${language}`} className="text-sm text-muted">
                {t(`languages.${language}`)}
                {language === "uz" && ` (${t("form.required")})`}
              </label>
              <input
                id={`${id}-title-${language}`}
                name={`title_${language}`}
                lang={LANG[language]}
                required={language === "uz"}
                maxLength={SECTION_LIMITS.title.max}
                defaultValue={values.title[language]}
                aria-describedby={`${id}-title-hint`}
                aria-invalid={language === "uz" ? invalid("title") : undefined}
                className={`${inputClass} mt-1 h-12`}
              />
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset aria-invalid={invalid("description")} className="grid gap-4">
        <legend className={labelClass}>{t("form.description")}</legend>
        <p id={`${id}-description-hint`} className="text-sm text-muted">
          {t("form.descriptionHint")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {SECTION_LOCALES.map((language) => (
            <div key={language}>
              <label htmlFor={`${id}-description-${language}`} className="text-sm text-muted">
                {t(`languages.${language}`)}
              </label>
              <Textarea
                id={`${id}-description-${language}`}
                name={`description_${language}`}
                lang={LANG[language]}
                rows={3}
                maxLength={SECTION_LIMITS.description}
                defaultValue={values.description[language]}
                aria-describedby={`${id}-description-hint`}
                className={`mt-1 ${textareaClass}`}
              />
            </div>
          ))}
        </div>
      </fieldset>
      <div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? t("form.saving") : create ? t("form.create") : t("form.save")}
        </button>
      </div>
    </form>
  );
}

/**
 * Ro'yxatdagi amallar (ota element — `flex flex-wrap` qator): arxivlash yoki faollashtirish, bo'sh bo'limni o'chirish (tasdiq bilan). Bajarib bo'lmaydigan amal
 * o'rnida sababi yoziladi (chop etilgan kontent bor — arxivlanmaydi; kontent bor — o'chirilmaydi).
 */
export function SectionRowActions({ code, title, status, published, total }: { code: string; title: string; status: SectionStatus; published: number; total: number }) {
  const t = useTranslations("Linguistics.sectionsAdmin");
  const [statusState, statusAction, statusPending] = useActionState<SectionActionState, FormData>(setSectionStatusAction, { attempt: 0 });
  const [deleteState, deleteAction, deletePending] = useActionState<SectionActionState, FormData>(deleteSectionAction, { attempt: 0 });
  const error = statusState.error ?? deleteState.error;
  const archiveBlocked = status === "active" && published > 0;
  // Tugmalar ota qatorga (Tahrirlash va tartib tugmalari yoniga) qo'shiladi; sabab va xabarlar — alohida qatorda, to'liq kenglikda.
  const messages = archiveBlocked || total > 0 || (statusState.saved && !statusState.error) || error;
  return (
    <>
      <div className="contents">
        <form onSubmit={submitWith(statusAction)}>
          <input type="hidden" name="code" value={code} />
          <input type="hidden" name="status" value={status === "active" ? "archived" : "active"} />
          <button type="submit" disabled={statusPending || archiveBlocked} aria-label={t(status === "active" ? "archiveNamed" : "activateNamed", { title })} className={`${smallButton} disabled:opacity-50`}>
            {status === "active" ? t("archive") : t("activate")}
          </button>
        </form>
        {total === 0 && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!window.confirm(t("deleteConfirm", { title }))) return;
              const data = new FormData(event.currentTarget);
              startTransition(() => deleteAction(data));
            }}
          >
            <input type="hidden" name="code" value={code} />
            <button type="submit" disabled={deletePending} aria-label={t("deleteNamed", { title })} className={smallButton}>
              {t("delete")}
            </button>
          </form>
        )}
      </div>
      {messages && (
        <div className="grid basis-full gap-2">
          {archiveBlocked && <p className="text-sm text-muted">{t("archiveBlocked", { count: published })}</p>}
          {total > 0 && <p className="text-sm text-muted">{t("deleteBlocked")}</p>}
          {statusState.saved && !statusState.error && <Notice>{t(status === "active" ? "activated" : "archived")}</Notice>}
          {error && (
            <p role="alert" className="text-[0.95rem] text-danger">
              {t(`errors.${error}`)}
            </p>
          )}
        </div>
      )}
    </>
  );
}
