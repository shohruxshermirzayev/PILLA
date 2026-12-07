/**
 * Kirish va ro'yxatdan o'tish amallarining natijasi.
 *
 * Xato kod bilan qaytadi; matnni interfeys foydalanuvchi tilida ko'rsatadi (docs/API_SPECIFICATION.md §2).
 * Kodlar ataylab kam: foydalanuvchiga nima qilish kerakligini aytadi, ichki sababni oshkor qilmaydi.
 */
export const AUTH_ERROR_CODES = [
  /** Maydonlar noto'g'ri to'ldirilgan: tafsilot `fields` da. */
  "INVALID_INPUT",
  "USERNAME_TAKEN",
  "PHONE_TAKEN",
  "EMAIL_TAKEN",
  /** Username yoki parol noto'g'ri. Qaysi biri ekani aytilmaydi (username bor-yo'qligi oshkor bo'lmaydi). */
  "INVALID_CREDENTIALS",
  /** Tiklash kodi yoki foydalanuvchi nomi mos kelmadi. Qaysi biri ekani, kod eskirgani yoki ishlatilgani aytilmaydi. */
  "INVALID_RECOVERY",
  /** Ro'yxatdan o'tish uchun email tasdiqlanmagan yoki tasdiq muddati (30 daqiqa) o'tgan: email qadami qaytadan. */
  "EMAIL_NOT_VERIFIED",
  /** Email'dagi tiklash havolasi yaroqsiz: noto'g'ri, eskirgan (1 soat), ishlatilgan yoki yangisi so'ralgan. */
  "RECOVERY_LINK_INVALID",
  /** Email orqali amal (tiklash xati) bu serverda o'chiq: pochta yoki sayt manzili sozlanmagan. Xat yuborilmagan. */
  "EMAIL_UNAVAILABLE",
  /** Urinishlar chegarasiga yetildi: `retryAfterSeconds` dan keyin qayta urinish mumkin. */
  "RATE_LIMITED",
  /** Bog'liq xizmat (baza, Auth) javob bermayapti: keyinroq qayta urinish kerak. */
  "UNAVAILABLE",
  /** Kutilmagan ichki xato. */
  "INTERNAL",
] as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

export interface AuthFailure<Field extends string = string> {
  ok: false;
  code: AuthErrorCode;
  /** Maydon nomi → xato kodi (faqat `INVALID_INPUT` da). */
  fields?: Partial<Record<Field, string>>;
  retryAfterSeconds?: number;
  /** Email kodi noto'g'ri bo'lganda qolgan urinishlar soni. */
  attemptsLeft?: number;
}

export type AuthResult<T, Field extends string = string> = { ok: true; value: T } | AuthFailure<Field>;

export const succeed = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });

export const fail = <Field extends string = string>(
  code: AuthErrorCode,
  extra: Omit<AuthFailure<Field>, "ok" | "code"> = {},
): AuthFailure<Field> => ({ ok: false, code, ...extra });

/**
 * Server jurnaliga xato yozadi. Faqat hodisa nomi va texnik kod: username, telefon, parol, token va
 * boshqa shaxsiy ma'lumot jurnalga tushmaydi (docs/SECURITY_AND_PRIVACY.md §1).
 */
export function logAuthError(event: string, detail: { code?: string | number | null; status?: number | null } = {}): void {
  const parts = [`[pilla-web] auth.${event}`];
  if (detail.status != null) parts.push(`status=${detail.status}`);
  if (detail.code != null) parts.push(`code=${String(detail.code).slice(0, 40)}`);
  console.error(parts.join(" "));
}
