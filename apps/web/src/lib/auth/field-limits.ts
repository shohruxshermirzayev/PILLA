/**
 * Forma maydonlarining uzunlik chegaralari: xato matnida ("kamida {min} ta belgi") ko'rsatiladi.
 * Qiymatlar `registration-schema.ts` dagi qoidalar va bazadagi cheklovlar bilan bir xil (test tekshiradi).
 * Alohida fayl: brauzer kodiga butun sxema (zod) emas, faqat shu raqamlar tushadi.
 */
export const FIELD_LENGTHS: Readonly<Record<string, { min: number; max: number }>> = {
  username: { min: 3, max: 30 },
  firstName: { min: 1, max: 80 },
  lastName: { min: 1, max: 80 },
  patronymic: { min: 1, max: 80 },
  institutionOther: { min: 2, max: 200 },
  facultyName: { min: 2, max: 200 },
  specializationName: { min: 2, max: 200 },
  groupName: { min: 1, max: 40 },
  birthPlace: { min: 2, max: 200 },
  email: { min: 3, max: 254 },
};
