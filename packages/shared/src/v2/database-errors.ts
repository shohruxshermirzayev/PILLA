/**
 * Baza funksiyalari qaytaradigan xato kodlari (SQLSTATE) — supabase/migrations dagi funksiyalar bilan
 * bir xil. Server ularni HTTP javobiga va foydalanuvchi tilidagi matnga aylantiradi; matnning o'zi
 * bazadan olinmaydi.
 *
 * Test (supabase/tests/registration.test.ts) har bir kod haqiqatan shu holatda qaytishini tekshiradi.
 */
export const DATABASE_ERRORS = {
  /** Topilmadi yoki ruxsat yo'q: obyekt mavjudligi oshkor qilinmaydi. */
  notFound: 'PL001',
  /** Holat bu amalga mos emas (masalan, allaqachon tasdiqlangan ariza). */
  invalidState: 'PL002',
  /** O'z hisobi ustidan bajarib bo'lmaydigan amal. */
  ownAccount: 'PL003',
  /** Tizimda kamida bitta faol Admin qolishi kerak. */
  lastAdmin: 'PL004',
  /** Ichki nomuvofiqlik: Auth hisobi username'ga mos emas. Foydalanuvchi xatosi emas. */
  identityMismatch: 'PL005',
  usernameTaken: 'PL010',
  phoneTaken: 'PL011',
  emailTaken: 'PL012',
  /** Shu o'zbekcha nomli muassasa allaqachon bor (arxivlangani ham). */
  institutionNameTaken: 'PL013',
} as const;

export type DatabaseErrorCode = (typeof DATABASE_ERRORS)[keyof typeof DATABASE_ERRORS];

const CODES: ReadonlySet<string> = new Set(Object.values(DATABASE_ERRORS));

export function isDatabaseErrorCode(value: unknown): value is DatabaseErrorCode {
  return typeof value === 'string' && CODES.has(value);
}
