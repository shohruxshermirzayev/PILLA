import { normalizeUsername } from './username.js';

/** Parol siyosati (docs/SECURITY_AND_PRIVACY.md §2): kamida 10 belgi. */
export const PASSWORD_MIN_LENGTH = 10;
/**
 * Yuqori chegara: Supabase Auth parolni bcrypt bilan saqlaydi, u esa faqat dastlabki 72 baytni hisobga
 * oladi. Undan uzun parol qabul qilinsa, oxiri hech narsani himoya qilmas edi.
 */
export const PASSWORD_MAX_BYTES = 72;

export type PasswordError = 'too_short' | 'too_long' | 'same_as_username' | 'too_common';

/**
 * Matnning UTF-8 dagi uzunligi (bayt). Paket muhitga bog'liq emas (brauzer, Node.js), shuning uchun
 * `TextEncoder` yoki `Buffer` ishlatilmaydi. Juftsiz surrogat belgi, `TextEncoder` dagidek, almashtiruvchi
 * belgi (U+FFFD, 3 bayt) sifatida sanaladi.
 */
export function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0)!;
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code < 0x10000) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

/**
 * Keng tarqalgan parollar: ochiq ro'yxatlarda eng ko'p uchraydigan, 10 belgi va undan uzunlari
 * (qisqalari uzunlik qoidasidan o'tmaydi). Kichik harflarda saqlanadi.
 *
 * Bu to'liq ro'yxat emas — eng oson topiladigan parollarni to'sadi. Sizib chiqqan parollar bazasi bilan
 * solishtirish yo'q: u tashqi xizmatga murojaatni talab qiladi.
 */
const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  '1234567890',
  '0123456789',
  '0987654321',
  '9876543210',
  '12345678910',
  '123456789a',
  '123456789q',
  'a123456789',
  'q123456789',
  '1234567890a',
  '1234567890q',
  '123456789abc',
  '1234512345',
  '1234554321',
  '1122334455',
  '1029384756',
  '1q2w3e4r5t',
  '1q2w3e4r5t6y',
  'q1w2e3r4t5',
  'q1w2e3r4t5y6',
  '1qaz2wsx3edc',
  '1qazxsw23edc',
  'zaq12wsxcde3',
  'qwertyuiop',
  'qwertyuiop1',
  'qwertyuiop123',
  'qwerty12345',
  'qwerty123456',
  'qwerty1234',
  'qwertyqwerty',
  'asdfghjkl1',
  'asdfghjkl123',
  'asdfghjkl;',
  'zxcvbnm123',
  'zxcvbnm1234',
  'password12',
  'password123',
  'password1234',
  'password12345',
  'passw0rd123',
  'password!1',
  'mypassword',
  'mypassword1',
  'iloveyou12',
  'iloveyou123',
  'iloveyou1234',
  'administrator',
  'admin12345',
  'admin123456',
  'adminadmin',
  'welcome123',
  'welcome1234',
  'letmein123',
  'letmein1234',
  'football123',
  'superman123',
  'sunshine123',
  'princess123',
  'dragon12345',
  'monkey12345',
  'abc123456789',
  'abcd123456',
  'abcdefghij',
  'abcdefghijk',
  'abcdefg123',
  'abcd1234abcd',
  'aa12345678',
  'aaa1234567',
  'qazwsxedcrfv',
  'qazwsxedc1',
  'qazwsx12345',
  'testtest12',
  'test123456',
  'test1234567',
  'changeme123',
  'parol12345',
  'parol123456',
  'salom12345',
  'salom123456',
  'uzbekistan',
  'uzbekistan1',
  'uzbekistan123',
  'ozbekiston',
  'ozbekiston1',
  'toshkent123',
  'namangan123',
  'talaba12345',
  'student123',
  'student1234',
  'пароль12345',
]);

/** Klaviatura qatorlari va ketma-ketliklar: ularning bo'lagidan iborat parol oson topiladi. */
const SEQUENCES = [
  '01234567890123456789',
  '98765432109876543210',
  'abcdefghijklmnopqrstuvwxyz',
  'zyxwvutsrqponmlkjihgfedcba',
  'qwertyuiopasdfghjklzxcvbnm',
  'mnbvcxzlkjhgfdsapoiuytrewq',
  'йцукенгшщзхъфывапролджэячсмитьбю',
];

/** Parol bitta qisqa bo'lakning takroridan iboratmi: "aaaaaaaaaa", "1212121212", "abcabcabcabc". */
function isRepetition(value: string): boolean {
  for (let size = 1; size <= 4; size += 1) {
    const unit = value.slice(0, size);
    if (unit.repeat(Math.ceil(value.length / size)).slice(0, value.length) === value) return true;
  }
  return false;
}

/**
 * Parolni tekshiradi (docs/SECURITY_AND_PRIVACY.md §2): kamida 10 belgi, 72 baytdan uzun emas, username
 * bilan bir xil emas, keng tarqalgan yoki oson topiladigan emas.
 * Xato bo'lsa uning kodi, to'g'ri bo'lsa `null` qaytadi; matnni interfeys tarjima qiladi.
 *
 * Parol o'zgartirilmaydi va qirqilmaydi: boshidagi yoki oxiridagi bo'shliq ham parolning bir qismi.
 */
export function validatePassword(password: string, context: { username?: string } = {}): PasswordError | null {
  if ([...password].length < PASSWORD_MIN_LENGTH) return 'too_short';
  if (utf8ByteLength(password) > PASSWORD_MAX_BYTES) return 'too_long';

  const lowered = password.toLowerCase();
  const username = context.username ? normalizeUsername(context.username) : '';
  // Username'ning o'zi, ikki marta yozilgani yoki unga bir necha raqam va belgi qo'shilgani ("aziza_k2004").
  if (username && lowered.startsWith(username)) {
    const rest = lowered.slice(username.length);
    if (rest === '' || rest === username || /^[0-9!@#$%^&*._-]{1,6}$/.test(rest)) return 'same_as_username';
  }

  if (COMMON_PASSWORDS.has(lowered)) return 'too_common';
  if (isRepetition(lowered)) return 'too_common';
  if (SEQUENCES.some((sequence) => sequence.includes(lowered))) return 'too_common';
  return null;
}
