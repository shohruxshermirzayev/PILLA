import type { Locale } from "next-intl";

/**
 * Shaxs ismining interfeys tiliga mos KO'RINISHI (faqat ko'rsatish uchun). Bazadagi `profiles` va autentifikatsiya
 * ma'lumotlari o'zgarmaydi; foydalanuvchi nomi (login) hech qachon o'zgartirilmaydi — bu funksiyaga faqat ism va
 * familiya beriladi.
 *
 * Avtomatik transliteratsiya qilinmaydi (ism yozilishi egasi tasdiqlagan bo'lishi kerak): faqat quyidagi ro'yxatdagi
 * ismlar almashtiriladi. Ro'yxatdagi har qanday yozilish (lotin, kirill, inglizcha) bir xil ism deb tanib olinadi.
 */
const GIVEN_NAMES: readonly Readonly<Record<Locale, string>>[] = [
  // Egasi tasdiqlagan (2026-12-06): uz — Mahliyo, ru — Махлиё, en — Makhliyo; uz-Cyrl — loyiha sahifasidagi «Маҳлиё».
  { uz: "Mahliyo", "uz-Cyrl": "Маҳлиё", ru: "Махлиё", en: "Makhliyo" },
];

const INDEX = new Map<string, Readonly<Record<Locale, string>>>();
for (const entry of GIVEN_NAMES) {
  for (const spelling of Object.values(entry)) INDEX.set(spelling.toLocaleLowerCase("ru"), entry);
}

/** Matndagi ro'yxatdagi ismlarni (butun so'z sifatida) joriy tilga moslaydi; qolgan so'zlar o'zgarmaydi. */
export function localizePersonName(value: string, locale: Locale): string {
  if (!value) return value;
  return value.replace(/[\p{L}\p{M}ʻʼ’'-]+/gu, (word) => INDEX.get(word.toLocaleLowerCase("ru"))?.[locale] ?? word);
}

/** Bir nechta qismdan (familiya, ism, otasining ismi) to'liq ism: bo'shlari tashlanadi, har qismi joriy tilga moslanadi. */
export function joinPersonName(parts: readonly (string | null | undefined)[], locale: Locale): string {
  return parts
    .filter((part): part is string => typeof part === "string" && part.trim() !== "")
    .map((part) => localizePersonName(part, locale))
    .join(" ");
}
