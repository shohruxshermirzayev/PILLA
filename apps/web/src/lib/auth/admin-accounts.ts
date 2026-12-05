import { authIdentifier, DATABASE_ERRORS, normalizeUsername, normalizeUzPhone, RESERVED_USERNAMES, validateUsername } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { logAuthError } from "./result";

/**
 * Admin emailsiz hisob ochadi (supabase/migrations/20261208110000_admin_created_accounts.sql).
 *
 * 1. Adminning o'z seansi bilan `can_manage_users` — ruxsatsiz chaqiruvda Auth'da hisob yaratilmaydi.
 * 2. Username: Admin yozgani yoki ism-familiyadan hosil qilinadi (band bo'lsa raqam qo'shiladi).
 * 3. Maxfiy kalit bilan faqat Auth hisobi: texnik manzil (D-45) va hech kimga ko'rsatilmaydigan tasodifiy parol —
 *    bu parol saqlanmaydi, u bilan hech kim kira olmaydi.
 * 4. Adminning o'z seansi bilan `admin_create_account`: ruxsat, profil, rol (Admin emas), bir martalik faollashtirish kodi
 *    va audit bitta tranzaksiyada. Bajarilmasa Auth hisobi qaytarib o'chiriladi.
 * 5. Natija — username va kod, faqat shu javobda (bazada xesh). Foydalanuvchi parolni «parolni tiklash» sahifasida o'zi
 *    o'rnatadi (D-56: Admin parolni ko'rmaydi va o'rnatmaydi).
 */
export const CREATABLE_ROLES = ["student", "expert", "tech_admin"] as const;
/** Profil tili (bazadagi cheklov): kirill yozuvi interfeysda tanlanadi, profilda «uz». */
export const PROFILE_LOCALES = ["uz", "ru", "en"] as const;
export type CreatableRole = (typeof CREATABLE_ROLES)[number];

export const ADMIN_ACCOUNT_FIELDS = ["username", "lastName", "firstName", "patronymic", "phone", "role", "locale"] as const;
export type AdminAccountField = (typeof ADMIN_ACCOUNT_FIELDS)[number];

export type AdminAccountError = "INVALID_INPUT" | "USERNAME_TAKEN" | "PHONE_TAKEN" | "NOT_PERMITTED" | "UNAVAILABLE" | "INTERNAL";

export type AdminAccountResult =
  | { ok: true; value: { username: string; code: string } }
  | { ok: false; code: AdminAccountError; fields?: Partial<Record<AdminAccountField, string>> };

export interface AdminAccountInput {
  /** Bo'sh — ism-familiyadan hosil qilinadi. */
  username: string | null;
  lastName: string;
  firstName: string;
  patronymic: string | null;
  phone: string;
  role: CreatableRole;
  locale: (typeof PROFILE_LOCALES)[number];
}

export interface AdminAccountDeps {
  /** Adminning o'z seansi: ruxsat va yozuvlarni baza tekshiradi (D-46). */
  session: SupabaseClient;
  /** Maxfiy kalitli mijoz — faqat Auth hisobini yaratish/qaytarib o'chirish va username bandligi (faqat serverda). */
  admin: SupabaseClient;
}

const name = (max: number) =>
  z.string({ error: "required" }).trim().min(1, { error: "required" }).max(max, { error: "too_long" });

const schema = z.object({
  username: z
    .string()
    .trim()
    .transform((value, context) => {
      if (value === "") return null;
      const error = validateUsername(value);
      if (error) {
        context.issues.push({ code: "custom", message: error, input: value });
        return z.NEVER;
      }
      return normalizeUsername(value);
    }),
  lastName: name(80),
  firstName: name(80),
  patronymic: z
    .string()
    .trim()
    .max(80, { error: "too_long" })
    .transform((value) => (value === "" ? null : value)),
  phone: z.string().transform((value, context) => {
    const normalized = normalizeUzPhone(value);
    if (!normalized) {
      context.issues.push({ code: "custom", message: value.trim() === "" ? "required" : "invalid", input: value });
      return z.NEVER;
    }
    return normalized;
  }),
  role: z.enum(CREATABLE_ROLES, { error: (issue) => (issue.input === "" ? "required" : "invalid") }),
  locale: z.enum(PROFILE_LOCALES, { error: "invalid" }),
});

export function parseAdminAccount(
  raw: Partial<Record<AdminAccountField, string>>,
): { ok: true; value: AdminAccountInput } | { ok: false; fields: Partial<Record<AdminAccountField, string>> } {
  const values = Object.fromEntries(ADMIN_ACCOUNT_FIELDS.map((field) => [field, raw[field] ?? ""]));
  const parsed = schema.safeParse(values);
  if (parsed.success) return { ok: true, value: parsed.data };
  const fields: Partial<Record<AdminAccountField, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as AdminAccountField;
    fields[field] ??= issue.message;
  }
  return { ok: false, fields };
}

/** O'zbek (kirill va lotin), rus harflari → username'ga mos lotin harflari. */
const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "",
  ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h",
};

function latinPart(value: string): string {
  // Avval kirill harflari (NFKD «й» ni «и» + belgiga ajratib yuborardi), so'ng lotin harflaridagi belgilar olib tashlanadi.
  return [...value.toLowerCase().normalize("NFC")]
    .map((char) => CYRILLIC[char] ?? char)
    .join("")
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

/** Ism-familiyadan username asosi: `familiya.ism` (lotin harflarida, 3–27 belgi; raqam qo'shishga joy qoladi). */
export function usernameBase(firstName: string, lastName: string): string {
  const last = latinPart(lastName);
  const first = latinPart(firstName);
  let base = [last, first].filter(Boolean).join(".").slice(0, 27).replace(/\.$/, "");
  if (!/^[a-z]/.test(base)) base = `u${base}`.slice(0, 27);
  if (base.length < 3 || RESERVED_USERNAMES.has(base)) base = `${base}.user`.replace(/^\./, "").slice(0, 27);
  return base;
}

/** Asos, so'ng asos2, asos3, ... — birinchi bo'sh nom (ko'pi bilan 50 urinish). `null` — bo'sh nom topilmadi. */
async function firstAvailableUsername(admin: SupabaseClient, base: string): Promise<string | null | "unavailable"> {
  for (let index = 1; index <= 50; index += 1) {
    const candidate = index === 1 ? base : `${base}${index}`;
    if (validateUsername(candidate)) continue;
    const { data, error } = await admin.rpc("username_available", { p_username: candidate });
    if (error) {
      logAuthError("admin_account.username_available", { code: error.code });
      return "unavailable";
    }
    if (data === true) return candidate;
  }
  return null;
}

/** Hech kimga ko'rsatilmaydigan va saqlanmaydigan parol: 256 bit, 43 belgi (bcrypt chegarasidan ancha kichik). */
export function unusablePassword(): string {
  return randomBytes(32).toString("base64url");
}

export async function createAdminAccount(deps: AdminAccountDeps, raw: Partial<Record<AdminAccountField, string>>): Promise<AdminAccountResult> {
  const parsed = parseAdminAccount(raw);
  if (!parsed.ok) return { ok: false, code: "INVALID_INPUT", fields: parsed.fields };
  const input = parsed.value;

  const permitted = await deps.session.rpc("can_manage_users");
  if (permitted.error) {
    logAuthError("admin_account.can_manage", { code: permitted.error.code, status: permitted.status });
    return { ok: false, code: "UNAVAILABLE" };
  }
  if (permitted.data !== true) return { ok: false, code: "NOT_PERMITTED" };

  let username = input.username;
  if (username) {
    const { data, error } = await deps.admin.rpc("username_available", { p_username: username });
    if (error) return { ok: false, code: "UNAVAILABLE" };
    if (data !== true) return { ok: false, code: "USERNAME_TAKEN", fields: { username: "taken" } };
  } else {
    const found = await firstAvailableUsername(deps.admin, usernameBase(input.firstName, input.lastName));
    if (found === "unavailable") return { ok: false, code: "UNAVAILABLE" };
    if (!found) return { ok: false, code: "INVALID_INPUT", fields: { username: "required" } };
    username = found;
  }

  const created = await deps.admin.auth.admin.createUser({
    email: authIdentifier(username),
    password: unusablePassword(),
    // Texnik manzilga xat yuborilmaydi (D-45).
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    const code = created.error?.code;
    if (code === "email_exists" || code === "user_already_exists") return { ok: false, code: "USERNAME_TAKEN", fields: { username: "taken" } };
    logAuthError("admin_account.create_user", { code, status: created.error?.status });
    return { ok: false, code: "UNAVAILABLE" };
  }
  const userId = created.data.user.id;

  const { data, error, status } = await deps.session.rpc("admin_create_account", {
    p_user_id: userId,
    p_username: username,
    p_phone: input.phone,
    p_first_name: input.firstName,
    p_last_name: input.lastName,
    p_patronymic: input.patronymic,
    p_role: input.role,
    p_locale: input.locale,
  });
  if (!error && typeof data === "string") return { ok: true, value: { username, code: data } };

  // Profil yaratilmadi: Auth hisobi qaytarib olinadi (profilsiz hisob qolmasin).
  const rollback = await deps.admin.auth.admin.deleteUser(userId);
  if (rollback.error) logAuthError("admin_account.rollback_failed", { code: rollback.error.code });
  switch (error?.code) {
    case DATABASE_ERRORS.usernameTaken:
      return { ok: false, code: "USERNAME_TAKEN", fields: { username: "taken" } };
    case DATABASE_ERRORS.phoneTaken:
      return { ok: false, code: "PHONE_TAKEN", fields: { phone: "taken" } };
    case DATABASE_ERRORS.notFound:
      return { ok: false, code: "NOT_PERMITTED" };
    case DATABASE_ERRORS.invalidState:
      return { ok: false, code: "INVALID_INPUT", fields: { role: "invalid" } };
    default:
      logAuthError("admin_account.create_profile", { code: error?.code, status });
      return { ok: false, code: status >= 500 || status === 0 ? "UNAVAILABLE" : "INTERNAL" };
  }
}
