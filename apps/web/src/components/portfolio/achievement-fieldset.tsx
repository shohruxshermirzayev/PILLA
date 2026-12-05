import { useTranslations } from "next-intl";
import { inputClass } from "@/components/forms/fields";
import { DESCRIPTION_MAX, ISSUER_MAX, PORTFOLIO_CATEGORIES, PORTFOLIO_SECTIONS, TITLE_MAX } from "@/lib/portfolio/shared";
import { Textarea } from "@/components/forms/textarea";

export interface AchievementValues {
  category: string;
  section: string;
  title: string;
  issuer: string | null;
  issuedOn: string | null;
  description: string | null;
  sortOrder: number;
}

/** Yutuq maydonlari: yaratish (oddiy forma) va tahrirlash (server amali) formalarida bir xil. */
export function AchievementFieldset({ idPrefix, values, invalid }: { idPrefix: string; values?: AchievementValues; invalid?: string }) {
  const t = useTranslations("Portfolio.fields");
  const field = (name: string) => ({
    id: `${idPrefix}-${name}`,
    name,
    "aria-invalid": invalid === name ? true : undefined,
  });
  const label = (name: string, text: string, optional = false) => (
    <label htmlFor={`${idPrefix}-${name}`} className="text-[0.95rem] font-medium">
      {text}
      {optional && <span className="ml-1.5 font-normal text-muted">{t("optional")}</span>}
    </label>
  );

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        {label("title", t("title"))}
        <input {...field("title")} required maxLength={TITLE_MAX} defaultValue={values?.title} className={`${inputClass} mt-2`} />
      </div>
      <div>
        {label("category", t("category"))}
        <select {...field("category")} required defaultValue={values?.category ?? "certificate"} className={`${inputClass} mt-2`}>
          {PORTFOLIO_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {t(`categories.${category}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        {label("section", t("section"))}
        <select
          {...field("section")}
          required
          defaultValue={values?.section ?? "other"}
          aria-describedby={`${idPrefix}-section-hint`}
          className={`${inputClass} mt-2`}
        >
          {PORTFOLIO_SECTIONS.map((section) => (
            <option key={section} value={section}>
              {t(`sections.${section}`)}
            </option>
          ))}
        </select>
        <p id={`${idPrefix}-section-hint`} className="mt-1.5 text-sm text-muted">
          {t("sectionHint")}
        </p>
      </div>
      <div>
        {label("issuedOn", t("issuedOn"), true)}
        <input {...field("issuedOn")} type="date" min="1950-01-01" defaultValue={values?.issuedOn ?? ""} className={`${inputClass} mt-2`} />
      </div>
      <div className="sm:col-span-2">
        {label("issuer", t("issuer"), true)}
        <input {...field("issuer")} maxLength={ISSUER_MAX} defaultValue={values?.issuer ?? ""} className={`${inputClass} mt-2`} />
      </div>
      <div className="sm:col-span-2">
        {label("description", t("description"), true)}
        <Textarea
          {...field("description")}
          rows={3}
          maxLength={DESCRIPTION_MAX}
          defaultValue={values?.description ?? ""}
          className={`${inputClass} mt-2 h-auto min-h-24 py-3`}
        />
      </div>
      <div>
        {label("sortOrder", t("sortOrder"), true)}
        <input
          {...field("sortOrder")}
          type="number"
          step={1}
          min={-100000}
          max={100000}
          defaultValue={values?.sortOrder ?? 0}
          aria-describedby={`${idPrefix}-sortOrder-hint`}
          className={`${inputClass} mt-2`}
        />
        <p id={`${idPrefix}-sortOrder-hint`} className="mt-1.5 text-sm text-muted">
          {t("sortOrderHint")}
        </p>
      </div>
    </div>
  );
}
