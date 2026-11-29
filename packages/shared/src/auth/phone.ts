const COUNTRY_CODE = '998';
const NATIONAL_LENGTH = 9;

// Raqam, bo'shliq va odatda yoziladigan ajratgichlar. Harf aralashgan qiymat rad etiladi.
const ALLOWED = /^[\d\s()+.-]+$/;

/**
 * O'zbekiston telefon raqamini `+998XXXXXXXXX` ko'rinishiga keltiradi
 * (docs/13-autentifikatsiya-va-xavfsizlik.md §2.1). Yaroqsiz bo'lsa `null`.
 *
 * Faqat tuzilish tekshiriladi; operator kodlari ro'yxati ataylab yo'q,
 * chunki yangi kodlar qo'shilib turadi.
 */
export function normalizeUzPhone(input: string): string | null {
  const trimmed = input.trim();
  if (!ALLOWED.test(trimmed)) return null;
  // "+" faqat boshida bo'lishi mumkin.
  if (trimmed.lastIndexOf('+') > 0) return null;

  const digits = trimmed.replace(/\D/g, '');
  let national: string;
  if (digits.length === NATIONAL_LENGTH && !trimmed.startsWith('+')) {
    national = digits;
  } else if (digits.length === COUNTRY_CODE.length + NATIONAL_LENGTH && digits.startsWith(COUNTRY_CODE)) {
    national = digits.slice(COUNTRY_CODE.length);
  } else {
    return null;
  }

  if (national.startsWith('0')) return null;
  return `+${COUNTRY_CODE}${national}`;
}

/** Ko'rsatish uchun: `+998 90 123 45 67`. Me'yoriy bo'lmagan qiymat o'zgarmay qaytadi. */
export function formatUzPhone(e164: string): string {
  const match = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  if (!match) return e164;
  const [, code, a, b, c] = match;
  return `+998 ${code} ${a} ${b} ${c}`;
}
