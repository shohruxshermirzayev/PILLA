import {
  AUTH_IDENTIFIER_DOMAIN,
  LOCALES,
  normalizeUsername,
  normalizeUzPhone,
  validatePassword,
  validateUsername,
} from "@pilla/shared";
import { z } from "zod";
import { todayInTashkent } from "@/lib/dates";
import { STUDY_FORMS, type StudyForm } from "@/lib/study-forms";

export { todayInTashkent };

/**
 * Ro'yxatdan o'tish formasining sxemasi (BR-01, BR-02; docs/SECURITY_AND_PRIVACY.md §2).
 *
 * Xato matn emas, kod bilan qaytadi (`required`, `too_short`, ...): matnni interfeys foydalanuvchi
 * tilida ko'rsatadi. Qoidalar bazadagi cheklovlar bilan bir xil yoki ulardan qattiqroq: baza oxirgi
 * to'siq, bu yerda esa foydalanuvchiga qaysi maydon noto'g'ri ekani aytiladi.
 */

/** Bo'sh satr — "to'ldirilmagan" degani (forma bo'sh maydonni bo'sh satr qilib yuboradi). */
const blankToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const text = (min: number, max: number) =>
  z
    .string({ error: "required" })
    .trim()
    .min(1, { error: "required" })
    .min(min, { error: "too_short" })
    .max(max, { error: "too_long" });

const optionalText = (min: number, max: number) =>
  z.preprocess(
    blankToUndefined,
    z.string({ error: "invalid" }).trim().min(min, { error: "too_short" }).max(max, { error: "too_long" }).optional(),
  );

/** Eng erta tug'ilgan sana: bazadagi cheklov bilan bir xil. */
const EARLIEST_BIRTH_DATE = "1930-01-01";

/** Kurs: formadan satr bo'lib keladi. Butun son bo'lmagan qiymat son emas deb qaraladi. */
const courseYearFromForm = (value: unknown) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
};


/** Haqiqiy email manzili: kichik harfga keltiriladi, ≤ 254 belgi; texnik manzillar domeni emas (D-45). */
export const emailAddress = z
  .string({ error: "invalid" })
  .trim()
  .toLowerCase()
  .max(254, { error: "too_long" })
  .pipe(z.email({ error: "invalid" }))
  .refine((value) => !value.endsWith(`@${AUTH_IDENTIFIER_DOMAIN}`), { error: "invalid" });

const registrationSchema = z.object({
  username: z
    .string({ error: "required" })
    .superRefine((value, context) => {
      if (value.trim() === "") return context.addIssue({ code: "custom", message: "required" });
      const error = validateUsername(value);
      if (error) context.addIssue({ code: "custom", message: error });
    })
    .transform(normalizeUsername),
  // Parol qirqilmaydi va o'zgartirilmaydi: bo'shliq ham uning bir qismi.
  password: z.string({ error: "required" }).min(1, { error: "required" }),
  passwordConfirm: z.string({ error: "required" }).min(1, { error: "required" }),
  phone: z.string({ error: "required" }).transform((value, context) => {
    const normalized = normalizeUzPhone(value);
    if (!normalized) {
      context.issues.push({ code: "custom", message: value.trim() === "" ? "required" : "invalid", input: value });
      return z.NEVER;
    }
    return normalized;
  }),
  firstName: text(1, 80),
  lastName: text(1, 80),
  patronymic: text(1, 80),
  // Muassasa ma'lumotnomadan tanlanadi yoki "boshqa" deb matn bilan yoziladi (D-47).
  institutionId: z.preprocess(blankToUndefined, z.uuid({ error: "invalid" }).optional()),
  institutionOther: optionalText(2, 200),
  facultyName: text(2, 200),
  specializationName: text(2, 200),
  courseYear: z.preprocess(
    courseYearFromForm,
    z
      .number({ error: (issue) => (issue.input === undefined ? "required" : "invalid") })
      .int({ error: "invalid" })
      .min(1, { error: "invalid" })
      .max(6, { error: "invalid" }),
  ),
  groupName: text(1, 40),
  // Ta'lim shakli: ro'yxatdan tanlanadi (kunduzgi, sirtqi, kechki). Bazada ixtiyoriy, formada majburiy.
  studyForm: z.preprocess(
    blankToUndefined,
    z.enum(STUDY_FORMS, { error: (issue) => (issue.input === undefined ? "required" : "invalid") }),
  ),
  birthDate: z.preprocess(blankToUndefined, z.iso.date({ error: "invalid" }).optional()),
  birthPlace: optionalText(2, 200),
  email: z.preprocess(blankToUndefined, emailAddress.optional()),
  locale: z.enum(LOCALES, { error: "invalid" }),
  // Maxfiylik siyosati va Foydalanish shartlariga rozilik: belgilanmagan katakcha formada umuman yuborilmaydi.
  termsAccepted: z.literal("on", { error: "required" }),
});

export const REGISTRATION_FIELDS = [
  "username",
  "password",
  "passwordConfirm",
  "phone",
  "firstName",
  "lastName",
  "patronymic",
  "institutionId",
  "institutionOther",
  "facultyName",
  "specializationName",
  "courseYear",
  "groupName",
  "studyForm",
  "birthDate",
  "birthPlace",
  "email",
  "locale",
  "termsAccepted",
] as const;

export type RegistrationField = (typeof REGISTRATION_FIELDS)[number];

/** Tekshirilgan va me'yorlashtirilgan ariza. */
export interface Registration {
  username: string;
  password: string;
  phone: string;
  firstName: string;
  lastName: string;
  patronymic: string;
  institutionId: string | null;
  institutionOther: string | null;
  facultyName: string;
  specializationName: string;
  courseYear: number;
  groupName: string;
  studyForm: StudyForm;
  birthDate: string | null;
  birthPlace: string | null;
  email: string | null;
  locale: (typeof LOCALES)[number];
  /** Rozilik berildi (aks holda ariza qabul qilinmaydi); versiya — `TERMS_VERSION`. */
  termsAccepted: true;
}

export type ParsedRegistration =
  | { ok: true; value: Registration }
  | { ok: false; fields: Partial<Record<RegistrationField, string>> };

/**
 * Formadan kelgan qiymatlarni tekshiradi. `today` — tug'ilgan sanani solishtirish uchun (testlarda
 * belgilangan sana beriladi); `YYYY-MM-DD` ko'rinishida, Toshkent vaqti bo'yicha.
 */
export function parseRegistration(raw: Record<string, unknown>, today: string = todayInTashkent()): ParsedRegistration {
  const result = registrationSchema.safeParse(raw);
  const fields: Partial<Record<RegistrationField, string>> = {};

  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      // Har bir maydon uchun birinchi xato ko'rsatiladi.
      if (typeof field === "string" && isRegistrationField(field) && !(field in fields)) fields[field] = issue.message;
    }
  }

  // Bir nechta maydonga bog'liq qoidalar sxemadan alohida tekshiriladi: boshqa maydonda xato bo'lsa ham
  // foydalanuvchi barcha xatolarni birdan ko'radi.
  const password = typeof raw.password === "string" ? raw.password : "";
  if (!fields.password && password !== "") {
    const passwordError = validatePassword(password, { username: typeof raw.username === "string" ? raw.username : undefined });
    if (passwordError) fields.password = passwordError;
  }
  if (!fields.password && !fields.passwordConfirm && raw.passwordConfirm !== password) {
    fields.passwordConfirm = "mismatch";
  }

  // Muassasa: ma'lumotnomadan tanlanadi yoki nomi yoziladi — bittasi shart.
  const isBlank = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "");
  if (!fields.institutionId && !fields.institutionOther && isBlank(raw.institutionId) && isBlank(raw.institutionOther)) {
    fields.institutionId = "required";
  }

  const birthDate = typeof raw.birthDate === "string" ? raw.birthDate.trim() : "";
  if (birthDate && !fields.birthDate) {
    if (birthDate > today) fields.birthDate = "in_future";
    else if (birthDate < EARLIEST_BIRTH_DATE) fields.birthDate = "too_early";
  }

  if (!result.success || Object.keys(fields).length > 0) return { ok: false, fields };

  const value = result.data;
  return {
    ok: true,
    value: {
      username: value.username,
      password: value.password,
      phone: value.phone,
      firstName: value.firstName,
      lastName: value.lastName,
      patronymic: value.patronymic,
      // Ma'lumotnomadan tanlangan bo'lsa, qo'lda yozilgan nom hisobga olinmaydi.
      institutionId: value.institutionId ?? null,
      institutionOther: value.institutionId ? null : (value.institutionOther ?? null),
      facultyName: value.facultyName,
      specializationName: value.specializationName,
      courseYear: value.courseYear,
      groupName: value.groupName,
      studyForm: value.studyForm,
      birthDate: value.birthDate ?? null,
      birthPlace: value.birthPlace ?? null,
      email: value.email ?? null,
      locale: value.locale,
      termsAccepted: true,
    },
  };
}

function isRegistrationField(value: string): value is RegistrationField {
  return (REGISTRATION_FIELDS as readonly string[]).includes(value);
}

/**
 * Arizani to'ldirib qayta yuborish (Admin qo'shimcha ma'lumot so'raganda): username, parol, email va til
 * o'zgarmaydi — qolgan maydonlar ro'yxatdan o'tishdagi qoidalar bilan tekshiriladi.
 */
export const RESUBMISSION_FIELDS = [
  "phone",
  "firstName",
  "lastName",
  "patronymic",
  "institutionId",
  "institutionOther",
  "facultyName",
  "specializationName",
  "courseYear",
  "groupName",
  "studyForm",
  "birthDate",
  "birthPlace",
] as const satisfies readonly RegistrationField[];

export type ResubmissionField = (typeof RESUBMISSION_FIELDS)[number];
export type Resubmission = Pick<Registration, ResubmissionField>;

const resubmissionSchema = registrationSchema.pick({
  phone: true,
  firstName: true,
  lastName: true,
  patronymic: true,
  institutionId: true,
  institutionOther: true,
  facultyName: true,
  specializationName: true,
  courseYear: true,
  groupName: true,
  studyForm: true,
  birthDate: true,
  birthPlace: true,
});

export type ParsedResubmission =
  | { ok: true; value: Resubmission }
  | { ok: false; fields: Partial<Record<ResubmissionField, string>> };

export function parseResubmission(raw: Record<string, unknown>, today: string = todayInTashkent()): ParsedResubmission {
  const result = resubmissionSchema.safeParse(raw);
  const fields: Partial<Record<ResubmissionField, string>> = {};
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && isResubmissionField(field) && !(field in fields)) fields[field] = issue.message;
    }
  }
  const isBlank = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "");
  if (!fields.institutionId && !fields.institutionOther && isBlank(raw.institutionId) && isBlank(raw.institutionOther)) {
    fields.institutionId = "required";
  }
  const birthDate = typeof raw.birthDate === "string" ? raw.birthDate.trim() : "";
  if (birthDate && !fields.birthDate) {
    if (birthDate > today) fields.birthDate = "in_future";
    else if (birthDate < EARLIEST_BIRTH_DATE) fields.birthDate = "too_early";
  }
  if (!result.success || Object.keys(fields).length > 0) return { ok: false, fields };

  const value = result.data;
  return {
    ok: true,
    value: {
      phone: value.phone,
      firstName: value.firstName,
      lastName: value.lastName,
      patronymic: value.patronymic,
      institutionId: value.institutionId ?? null,
      institutionOther: value.institutionId ? null : (value.institutionOther ?? null),
      facultyName: value.facultyName,
      specializationName: value.specializationName,
      courseYear: value.courseYear,
      groupName: value.groupName,
      studyForm: value.studyForm,
      birthDate: value.birthDate ?? null,
      birthPlace: value.birthPlace ?? null,
    },
  };
}

function isResubmissionField(value: string): value is ResubmissionField {
  return (RESUBMISSION_FIELDS as readonly string[]).includes(value);
}

