import { latinToCyrillic } from "@pilla/shared";
import { SECTION_CODE_PATTERN } from "./shared";

/**
 * L-1 bo'limlar katalogi (`lg_sections`, 20261210100000_linguistic_admin_content.sql): brauzer va server uchun umumiy
 * turlar va sof yordamchilar. Nom va tavsif 4 tilda (uz, uz-Cyrl, ru, en); o'zbekcha (lotin) nom majburiy, qolgan til
 * bo'lmasa — o'zbekcha (kirill sahifasida lotindan o'giriladi). Chegaralar bazadagi `lg_i18n_valid` bilan bir xil.
 */
export const SECTION_LOCALES = ["uz", "uz-Cyrl", "ru", "en"] as const;
export type SectionLocale = (typeof SECTION_LOCALES)[number];
export type I18nText = Partial<Record<SectionLocale, string>>;

export const SECTION_STATUSES = ["active", "archived"] as const;
export type SectionStatus = (typeof SECTION_STATUSES)[number];

export const SECTION_LIMITS = { title: { min: 2, max: 120 }, description: 1000, position: 999 } as const;

/** Brauzer komponentlariga beriladigan bo'lim: kod, joriy tildagi nom va holat (tartib — ro'yxat tartibi). */
export interface SectionOption {
  code: string;
  title: string;
  status: SectionStatus;
}

/** Bazadagi 4 tilli matndan joriy til qiymati: o'z tili, bo'lmasa o'zbekcha (kirillda — lotindan o'girilgan). */
export function localizedText(value: unknown, locale: string): string {
  if (!value || typeof value !== "object") return "";
  const text = value as Record<string, unknown>;
  const own = text[locale];
  if (typeof own === "string" && own.trim() !== "") return own;
  const uz = typeof text.uz === "string" ? text.uz : "";
  return locale === "uz-Cyrl" && uz ? latinToCyrillic(uz) : uz;
}

/** Bazadagi 4 tilli matnni forma qiymatlariga (bo'sh qatorlar bilan). */
export function i18nFields(value: unknown): Record<SectionLocale, string> {
  const text = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(SECTION_LOCALES.map((locale) => [locale, typeof text[locale] === "string" ? (text[locale] as string) : ""])) as Record<SectionLocale, string>;
}

/** Bo'lim nomi: katalogda yo'q kod (masalan, o'chirilgan yoki ko'rinmaydigan bo'lim) — kodning o'zi. */
export function sectionTitle(sections: readonly SectionOption[], code: string | null | undefined): string {
  if (!code) return "";
  return sections.find((section) => section.code === code)?.title ?? code;
}

/** Katalog tartibi bo'yicha solishtirish (katalogda yo'q kodlar — oxirida, kod bo'yicha). */
export function compareBySection(sections: readonly SectionOption[]) {
  const rank = new Map(sections.map((section, index) => [section.code, index]));
  return (a: string | null | undefined, b: string | null | undefined) => {
    const ra = a ? (rank.get(a) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
    const rb = b ? (rank.get(b) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
    return ra - rb || String(a ?? "").localeCompare(String(b ?? ""));
  };
}

/**
 * Bandlarni bo'limlar bo'yicha guruhlash: katalog tartibida, bo'sh guruhlarsiz. Katalogda yo'q bo'lim kodi (masalan,
 * talabaga ko'rinmaydigan) — oxirida, nomi o'rnida kod bilan (ma'lumot yashirinib qolmaydi).
 */
export function groupBySection<T>(sections: readonly SectionOption[], items: readonly T[], sectionOf: (item: T) => string): { section: SectionOption; items: T[] }[] {
  const known = new Set(sections.map((section) => section.code));
  const unknown = [...new Set(items.map(sectionOf).filter((code) => !known.has(code)))].sort();
  return [...sections, ...unknown.map((code): SectionOption => ({ code, title: code, status: "archived" }))]
    .map((section) => ({ section, items: items.filter((item) => sectionOf(item) === section.code) }))
    .filter((group) => group.items.length > 0);
}

/**
 * Yangi kontent uchun bo'limlar: faqat faollari (arxivdagi bo'limga baza yozdirmaydi). Mavjud kontent arxivdagi bo'limda
 * bo'lsa, u ham ro'yxatda qoladi (tanlov yo'qolib, boshqa bo'limga jimgina o'tib ketmasin).
 */
export function selectableSections(sections: readonly SectionOption[], current: string | null): SectionOption[] {
  const list = sections.filter((section) => section.status === "active" || section.code === current);
  if (current && !list.some((section) => section.code === current)) list.push({ code: current, title: current, status: "archived" });
  return list;
}

export interface SectionFields {
  code: string;
  title: I18nText;
  description: I18nText;
  position: number;
}
export type SectionField = "code" | "title" | "description" | "position";

/** Forma: `code`, `position`, `title_<til>`, `description_<til>` (til — uz, uz-Cyrl, ru, en). Bo'sh qiymatlar tashlanadi. */
export function parseSectionForm(formData: FormData): { ok: true; value: SectionFields } | { ok: false; field: SectionField } {
  const code = String(formData.get("code") ?? "")
    .trim()
    .toLowerCase();
  if (!SECTION_CODE_PATTERN.test(code)) return { ok: false, field: "code" };
  const collect = (prefix: string) => {
    const out: I18nText = {};
    for (const locale of SECTION_LOCALES) {
      const value = String(formData.get(`${prefix}_${locale}`) ?? "").trim();
      if (value !== "") out[locale] = value;
    }
    return out;
  };
  const title = collect("title");
  if ((title.uz ?? "").length < SECTION_LIMITS.title.min || Object.values(title).some((value) => value.length > SECTION_LIMITS.title.max)) return { ok: false, field: "title" };
  const description = collect("description");
  if (Object.values(description).some((value) => value.length > SECTION_LIMITS.description)) return { ok: false, field: "description" };
  const positionValue = String(formData.get("position") ?? "").trim();
  const position = positionValue === "" ? 0 : /^\d{1,3}$/.test(positionValue) ? Number(positionValue) : Number.NaN;
  if (!Number.isInteger(position) || position < 0 || position > SECTION_LIMITS.position) return { ok: false, field: "position" };
  return { ok: true, value: { code, title, description, position } };
}

export type SectionError = SectionField | "codeTaken" | "inUse" | "published" | "notFound" | "invalid" | "failed";

/** Baza xato kodi → bo'lim formasi xatosi (sabab matni foydalanuvchiga chiqmaydi). */
export function mapSectionError(code: string | undefined, hint?: string | null): SectionError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL002") return hint === "in_use" ? "inUse" : hint === "published" ? "published" : "invalid";
  if (code === "22023") {
    if (hint === "code_taken") return "codeTaken";
    return hint === "code" || hint === "title" || hint === "description" || hint === "position" ? hint : "invalid";
  }
  if (code === "23514" || code === "23505") return "invalid";
  return "failed";
}
