import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { inputClass } from "@/components/forms/fields";
import { Link } from "@/i18n/navigation";
import { type Analytics, type AnalyticsQuery, BUCKETS, MODULES, PRESETS, STUDY_FORMS } from "@/lib/analytics/shared";
import { localizedName } from "@/lib/institutions";

/**
 * Filtrlar — bitta qatorda, grafiklar ustida; oddiy GET forma (JavaScript'siz ham ishlaydi), tanlov URL'da saqlanadi —
 * havolani ulashsa, xuddi shu kesim ochiladi. Variantlar bazadagi haqiqiy hisoblardan (sinov hisoblarisiz).
 */
export async function AnalyticsFilters({ a, query, locale, action, resetHref }: { a: Analytics | null; query: AnalyticsQuery; locale: Locale; action: string; resetHref: string }) {
  const t = await getTranslations("Admin.analytics");
  const tf = await getTranslations("Auth.fields");
  const f = query.filters;
  const select = `${inputClass} mt-1.5 h-11 w-full pr-8`;
  const field = "min-w-0";
  const label = "text-sm font-medium";
  const options = a?.options;
  return (
    <form method="get" action={action} role="search" aria-label={t("filters.label")} className="card mt-6 px-5 py-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        {/* Davr nomlari uzunroq («So'nggi 90 kun»): keng ekranda ikki ustun. */}
        <div className={`${field} xl:col-span-2`}>
          <label htmlFor="an-period" className={label}>
            {t("filters.period")}
          </label>
          <select id="an-period" name="period" defaultValue={query.preset} className={select}>
            {PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {t(`presets.${preset}`)}
              </option>
            ))}
          </select>
        </div>
        <div className={field}>
          <label htmlFor="an-from" className={label}>
            {t("filters.from")}
          </label>
          <input id="an-from" name="from" type="date" defaultValue={query.preset === "custom" ? (query.from ?? "") : ""} max={query.to} className={`${inputClass} mt-1.5 h-11`} aria-describedby="an-custom-hint" />
        </div>
        <div className={field}>
          <label htmlFor="an-to" className={label}>
            {t("filters.to")}
          </label>
          <input id="an-to" name="to" type="date" defaultValue={query.preset === "custom" ? query.to : ""} className={`${inputClass} mt-1.5 h-11`} aria-describedby="an-custom-hint" />
        </div>
        <div className={field}>
          <label htmlFor="an-bucket" className={label}>
            {t("filters.bucket")}
          </label>
          <select id="an-bucket" name="bucket" defaultValue={query.bucket ?? ""} className={select}>
            <option value="">{t("buckets.auto")}</option>
            {BUCKETS.map((bucket) => (
              <option key={bucket} value={bucket}>
                {t(`buckets.${bucket}`)}
              </option>
            ))}
          </select>
        </div>
        <div className={field}>
          <label htmlFor="an-module" className={label}>
            {t("filters.module")}
          </label>
          <select id="an-module" name="module" defaultValue={f.module ?? ""} className={select}>
            <option value="">{t("filters.all")}</option>
            {MODULES.map((key) => (
              <option key={key} value={key}>
                {t(`modules.${key}`)}
              </option>
            ))}
          </select>
        </div>
        <div className={field}>
          <label htmlFor="an-institution" className={label}>
            {t("filters.institution")}
          </label>
          <select id="an-institution" name="institution" defaultValue={f.institution ?? ""} className={select}>
            <option value="">{t("filters.all")}</option>
            {(options?.institutions ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {localizedName(item.name, locale) ?? "—"}
              </option>
            ))}
          </select>
        </div>
        {(
          [
            ["faculty", options?.faculties ?? [], f.faculty],
            ["specialization", options?.specializations ?? [], f.specialization],
            ["group", options?.groups ?? [], f.group],
          ] as const
        ).map(([key, values, current]) => (
          <div key={key} className={field}>
            <label htmlFor={`an-${key}`} className={label}>
              {t(`filters.${key}`)}
            </label>
            <select id={`an-${key}`} name={key} defaultValue={current ?? ""} className={select}>
              <option value="">{t("filters.all")}</option>
              {/* Tanlangan qiymat ro'yxatda bo'lmasa ham (yozilishi boshqacha) — saqlanadi. */}
              {current && !values.some((value) => value.toLowerCase() === current.toLowerCase()) && <option value={current}>{current}</option>}
              {values.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        ))}
        <div className={field}>
          <label htmlFor="an-course" className={label}>
            {t("filters.course")}
          </label>
          <select id="an-course" name="course" defaultValue={f.course ? String(f.course) : ""} className={select}>
            <option value="">{t("filters.all")}</option>
            {[1, 2, 3, 4, 5, 6].map((course) => (
              <option key={course} value={course}>
                {t("distribution.courseLabel", { course })}
              </option>
            ))}
          </select>
        </div>
        <div className={field}>
          <label htmlFor="an-study-form" className={label}>
            {t("filters.studyForm")}
          </label>
          <select id="an-study-form" name="studyForm" defaultValue={f.studyForm ?? ""} className={select}>
            <option value="">{t("filters.all")}</option>
            {STUDY_FORMS.map((form) => (
              <option key={form} value={form}>
                {tf(`studyForm.options.${form}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary">
          {t("filters.apply")}
        </button>
        <Link href={resetHref} className="inline-flex min-h-11 items-center px-2 text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
          {t("filters.reset")}
        </Link>
        <p id="an-custom-hint" className="text-sm text-muted">
          {t("filters.customHint")}
        </p>
      </div>
    </form>
  );
}
