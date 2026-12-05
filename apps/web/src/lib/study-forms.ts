/**
 * Ta'lim shakli kodlari: kunduzgi (full_time), sirtqi (part_time), kechki (evening). Profilda
 * (`profiles.study_form`, supabase/migrations/20261207110000_profile_study_form.sql) va A modulidagi
 * biriktirishda (`pp_enrollments.study_form`) bir xil. Brauzer va server uchun umumiy.
 */
export const STUDY_FORMS = ["full_time", "part_time", "evening"] as const;
export type StudyForm = (typeof STUDY_FORMS)[number];

export const isStudyForm = (value: unknown): value is StudyForm =>
  typeof value === "string" && (STUDY_FORMS as readonly string[]).includes(value);
