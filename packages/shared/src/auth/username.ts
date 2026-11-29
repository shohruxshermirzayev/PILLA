export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;

/** Tizim va qo'llab-quvvatlash bilan adashtirilishi mumkin bo'lgan nomlar. */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'admin',
  'administrator',
  'api',
  'help',
  'mentor',
  'moderator',
  'pilla',
  'root',
  'support',
  'system',
  'yordam',
]);

export type UsernameError = 'too_short' | 'too_long' | 'invalid_start' | 'invalid_chars' | 'reserved';

/** Saqlash va solishtirish uchun ko'rinish: username harf registriga bog'liq emas (AUTH-02). */
export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

/**
 * Username qoidalari (docs/13-autentifikatsiya-va-xavfsizlik.md §2.1):
 * 3–30 belgi; lotin harfi bilan boshlanadi; lotin harflari, raqam, `_` va `.`.
 * Xato bo'lsa uning kodi, to'g'ri bo'lsa `null` qaytadi; matnni interfeys tarjima qiladi.
 */
export function validateUsername(input: string): UsernameError | null {
  const username = normalizeUsername(input);
  if (username.length < USERNAME_MIN_LENGTH) return 'too_short';
  if (username.length > USERNAME_MAX_LENGTH) return 'too_long';
  if (!/^[a-z]/.test(username)) return 'invalid_start';
  if (!/^[a-z0-9_.]+$/.test(username)) return 'invalid_chars';
  if (RESERVED_USERNAMES.has(username)) return 'reserved';
  return null;
}
