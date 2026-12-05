"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { SelectField, TextField } from "@/components/forms/fields";
import { STUDY_FORMS } from "@/lib/study-forms";

export interface InstitutionOption {
  id: string;
  label: string;
}

/** Shaxsiy va o'qish ma'lumotlari: ro'yxatdan o'tish va arizani qayta yuborish formalarida bir xil. */
export interface ProfileFieldsProps {
  idPrefix: string;
  /** Avvalgi qiymatlar (xatodan keyin yoki saqlangan ariza). `institutionId` — tanlangan variant. */
  values: Partial<Record<string, string>>;
  /** Maydon → foydalanuvchi tilidagi xato matni. */
  errors: Partial<Record<string, string>>;
  institutions: InstitutionOption[];
  institutionsUnavailable: boolean;
  /** Bugungi sana (`YYYY-MM-DD`): tug'ilgan sana maydonining yuqori chegarasi (ma'lum bo'lsa). */
  today?: string;
  /** Elektron pochta maydoni (faqat ro'yxatdan o'tishda: keyin alohida tasdiqlanadi). */
  includeEmail?: boolean;
}

export const OTHER_INSTITUTION = "other";

/** Xato bo'lgan birinchi maydonga fokus berish uchun elementning identifikatori. */
export function profileFieldElementId(idPrefix: string, field: string, hasInstitutionList: boolean): string {
  if (field === "institutionId") return hasInstitutionList ? `${idPrefix}-institution` : `${idPrefix}-institutionOther`;
  return `${idPrefix}-${field}`;
}

export function ProfileFields({
  idPrefix,
  values,
  errors,
  institutions,
  institutionsUnavailable,
  today,
  includeEmail = false,
}: ProfileFieldsProps) {
  const t = useTranslations("Auth");
  const id = (field: string) => `${idPrefix}-${field}`;
  const hasList = institutions.length > 0;
  const [choice, setChoice] = useState(values.institutionId ?? "");
  // Ro'yxat sahifa ochilgandan keyin kelishi mumkin: shu paytgacha yozilgan muassasa nomi yo'qolmaydi.
  const [otherName, setOtherName] = useState(values.institutionOther ?? "");
  const showOther = !hasList || choice === OTHER_INSTITUTION || (choice === "" && otherName.trim() !== "");
  const optional = t("register.optional");

  return (
    <>
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-5 font-serif text-xl font-medium">{t("register.sections.person")}</legend>
        <TextField
          id={id("lastName")}
          name="lastName"
          label={t("fields.lastName.label")}
          defaultValue={values.lastName}
          error={errors.lastName}
          autoComplete="family-name"
          maxLength={80}
        />
        <TextField
          id={id("firstName")}
          name="firstName"
          label={t("fields.firstName.label")}
          defaultValue={values.firstName}
          error={errors.firstName}
          autoComplete="given-name"
          maxLength={80}
        />
        <TextField
          id={id("patronymic")}
          name="patronymic"
          label={t("fields.patronymic.label")}
          defaultValue={values.patronymic}
          error={errors.patronymic}
          autoComplete="additional-name"
          maxLength={80}
        />
        <TextField
          id={id("phone")}
          name="phone"
          type="tel"
          inputMode="tel"
          label={t("fields.phone.label")}
          placeholder={t("fields.phone.placeholder")}
          defaultValue={values.phone}
          error={errors.phone}
          autoComplete="tel"
          maxLength={24}
        />
        <TextField
          id={id("birthDate")}
          name="birthDate"
          type="date"
          label={t("fields.birthDate.label")}
          optionalLabel={optional}
          defaultValue={values.birthDate}
          error={errors.birthDate}
          autoComplete="bday"
          min="1930-01-01"
          max={today}
        />
        <TextField
          id={id("birthPlace")}
          name="birthPlace"
          label={t("fields.birthPlace.label")}
          optionalLabel={optional}
          defaultValue={values.birthPlace}
          error={errors.birthPlace}
          maxLength={200}
        />
        {includeEmail && (
          <TextField
            id={id("email")}
            name="email"
            type="email"
            inputMode="email"
            className="sm:col-span-2"
            label={t("fields.email.label")}
            hint={t("fields.email.hint")}
            placeholder={t("fields.email.placeholder")}
            optionalLabel={optional}
            defaultValue={values.email}
            error={errors.email}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
          />
        )}
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-5 font-serif text-xl font-medium">{t("register.sections.study")}</legend>
        {hasList ? (
          <SelectField
            id={id("institution")}
            name="institution"
            className="sm:col-span-2"
            label={t("fields.institution.label")}
            error={showOther ? undefined : errors.institutionId}
            value={choice === "" && otherName.trim() !== "" ? OTHER_INSTITUTION : choice}
            onChange={(event) => setChoice(event.target.value)}
          >
            <option value="" disabled>
              {t("fields.institution.placeholder")}
            </option>
            {institutions.map((institution) => (
              <option key={institution.id} value={institution.id}>
                {institution.label}
              </option>
            ))}
            <option value={OTHER_INSTITUTION}>{t("fields.institution.other")}</option>
          </SelectField>
        ) : null}
        {showOther && (
          <TextField
            id={id("institutionOther")}
            name="institutionOther"
            className="sm:col-span-2"
            label={hasList ? t("fields.institutionOther.label") : t("fields.institution.label")}
            hint={institutionsUnavailable ? t("register.institutionsUnavailable") : undefined}
            value={otherName}
            onChange={(event) => setOtherName(event.target.value)}
            error={errors.institutionOther ?? errors.institutionId}
            autoComplete="organization"
            maxLength={200}
          />
        )}
        <TextField
          id={id("facultyName")}
          name="facultyName"
          label={t("fields.facultyName.label")}
          defaultValue={values.facultyName}
          error={errors.facultyName}
          maxLength={200}
        />
        <TextField
          id={id("specializationName")}
          name="specializationName"
          label={t("fields.specializationName.label")}
          defaultValue={values.specializationName}
          error={errors.specializationName}
          maxLength={200}
        />
        <SelectField
          id={id("studyForm")}
          name="studyForm"
          label={t("fields.studyForm.label")}
          defaultValue={values.studyForm ?? ""}
          error={errors.studyForm}
        >
          <option value="" disabled>
            {t("fields.studyForm.placeholder")}
          </option>
          {STUDY_FORMS.map((form) => (
            <option key={form} value={form}>
              {t(`fields.studyForm.options.${form}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={id("courseYear")}
          name="courseYear"
          label={t("fields.courseYear.label")}
          defaultValue={values.courseYear ?? ""}
          error={errors.courseYear}
        >
          <option value="" disabled>
            {t("fields.courseYear.placeholder")}
          </option>
          {[1, 2, 3, 4, 5, 6].map((year) => (
            <option key={year} value={year}>
              {t("fields.courseYear.option", { year })}
            </option>
          ))}
        </SelectField>
        <TextField
          id={id("groupName")}
          name="groupName"
          label={t("fields.groupName.label")}
          defaultValue={values.groupName}
          error={errors.groupName}
          maxLength={40}
        />
      </fieldset>
    </>
  );
}
