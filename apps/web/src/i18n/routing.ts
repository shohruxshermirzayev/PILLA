import { DEFAULT_LOCALE, LOCALES } from "@pilla/shared";
import { defineRouting } from "next-intl/routing";

/**
 * Barcha manzillar til prefiksi bilan boshlanadi: /uz, /uz-Cyrl, /ru, /en
 * (docs/LOCALIZATION_AND_ACCESSIBILITY.md §2). Tillar ro'yxati umumiy paketdan.
 *
 * Manzildagi prefiks til kodining o'zi. Kirill uchun alohida kichik harfli prefiks (/uz-cyrl) sinab
 * ko'rilgan: yig'ilgan serverda u cheksiz yo'naltirishga olib keladi (Next.js manzilni tayyor sahifa
 * nomiga, next-intl esa prefiksga qaytaradi). Shu sababli maxsus prefiks ishlatilmaydi.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "always",
});
