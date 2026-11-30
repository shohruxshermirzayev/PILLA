import type { Locale } from "next-intl";

/**
 * Tillarning qisqa nomi, har biri o'z yozuvida. Tarjima qilinmaydi:
 * rus tilini izlayotgan odam "Рус" ni har qanday interfeys tilida taniydi.
 *
 * Bu fayl ataylab "use client" siz: undan server va brauzer komponentlari
 * birga foydalanadi.
 */
export const LOCALE_SHORT_NAMES: Record<Locale, string> = {
  uz: "Oʻz",
  "uz-Cyrl": "Ўз",
  ru: "Рус",
  en: "Eng",
};
