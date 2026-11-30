"use server";

import { DATABASE_ERRORS } from "@pilla/shared";
import { hasLocale, type Locale } from "next-intl";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { type FormState, formText } from "@/lib/auth/form-state";
import { parseResubmission, RESUBMISSION_FIELDS, type ResubmissionField } from "@/lib/auth/registration-schema";
import { logAuthError } from "@/lib/auth/result";
import { EnvironmentError } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Hisob sahifasining server amali: arizani qayta yuborish. Chiqish — `POST /api/auth/logout`. */

function localeFrom(formData: FormData): Locale {
  const value = formText(formData, "locale");
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

/**
 * Admin qo'shimcha ma'lumot so'ragan arizani to'ldirib qayta yuborish. Foydalanuvchining o'z seansi
 * bilan: baza faqat o'z arizasini va faqat "ma'lumot so'ralgan" holatda o'zgartirishga ruxsat beradi.
 */
export async function resubmitAction(
  previous: FormState<ResubmissionField>,
  formData: FormData,
): Promise<FormState<ResubmissionField>> {
  const locale = localeFrom(formData);
  const raw: Record<string, string> = Object.fromEntries(RESUBMISSION_FIELDS.map((field) => [field, formText(formData, field)]));
  const choice = formText(formData, "institution");
  raw.institutionId = choice === "other" ? "" : choice;
  raw.institutionOther = choice === "" || choice === "other" ? formText(formData, "institutionOther") : "";
  const values: Partial<Record<ResubmissionField, string>> = { ...raw, institutionId: choice };
  const next = (extra: Omit<FormState<ResubmissionField>, "attempt" | "values">): FormState<ResubmissionField> => ({
    attempt: previous.attempt + 1,
    values,
    ...extra,
  });

  const parsed = parseResubmission(raw);
  if (!parsed.ok) return next({ code: "INVALID_INPUT", fields: parsed.fields });
  const value = parsed.value;

  let databaseCode: string | undefined;
  try {
    const session = createSupabaseServerClient(await cookies());
    const { error, status } = await session.rpc("resubmit_registration", {
      p_phone: value.phone,
      p_first_name: value.firstName,
      p_last_name: value.lastName,
      p_patronymic: value.patronymic,
      p_institution_id: value.institutionId,
      p_institution_other: value.institutionOther,
      p_faculty_name: value.facultyName,
      p_specialization_name: value.specializationName,
      p_course_year: value.courseYear,
      p_group_name: value.groupName,
      p_birth_date: value.birthDate,
      p_birth_place: value.birthPlace,
    });
    if (error) {
      databaseCode = error.code;
      if (error.code !== DATABASE_ERRORS.invalidState) logAuthError("resubmit", { code: error.code, status });
    }
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return next({ code: "UNAVAILABLE" });
  }

  switch (databaseCode) {
    case undefined:
      break;
    case DATABASE_ERRORS.phoneTaken:
      return next({ code: "INVALID_INPUT", fields: { phone: "taken" } });
    case "23503":
      return next({ code: "INVALID_INPUT", fields: { institutionId: "invalid" } });
    case "23514":
      return next({ code: "INVALID_INPUT" });
    case DATABASE_ERRORS.invalidState:
      // Ariza holati o'zgargan (masalan, Admin allaqachon qaror qilgan): sahifa yangi holatni ko'rsatadi.
      break;
    default:
      return next({ code: "INTERNAL" });
  }
  redirect(getPathname({ href: "/app", locale }));
}
