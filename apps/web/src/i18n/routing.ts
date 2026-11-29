import { DEFAULT_LOCALE, LOCALES } from "@pilla/shared";
import { defineRouting } from "next-intl/routing";

/**
 * Barcha manzillar til prefiksi bilan boshlanadi: /uz/..., /ru/..., /en/...
 * (docs/12-lokalizatsiya.md §5). Tillar ro'yxati umumiy paketdan olinadi,
 * shunda veb va server bir xil ro'yxatdan foydalanadi.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "always",
});
