/**
 * Interfeys tillari (docs/LOCALIZATION_AND_ACCESSIBILITY.md §1). Birinchisi standart til.
 * `uz-Cyrl` matni `uz` matnidan transliteratsiya bilan yaratiladi (D-33).
 */
export const LOCALES = ['uz', 'uz-Cyrl', 'ru', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'uz';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
