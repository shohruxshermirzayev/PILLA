/**
 * Admin portfoliosi: brauzer va server uchun umumiy qoidalar (docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md).
 * Chegaralar bazadagi qoidalarga teng (supabase/migrations/20261201130000_admin_portfolio.sql): u yerda ham tekshiriladi.
 */

export const PORTFOLIO_CATEGORIES = ["certificate", "diploma", "award", "copyright", "other"] as const;
export type PortfolioCategory = (typeof PORTFOLIO_CATEGORIES)[number];

/**
 * Ochiq sahifadagi guruhlar — shu tartibda ko'rsatiladi (daraja bo'yicha). Tartibni o'zgartirish uchun shu ro'yxatni
 * tahrirlash kifoya. Yangi guruh: bazadagi tekshiruvga kod (migratsiya) va 4 tilda `Portfolio.sections.*` nomi.
 * `other` — guruhi belgilanmagan yutuqlar, oxirida.
 */
export const PORTFOLIO_SECTIONS = [
  "state_award",
  "international",
  "copyright",
  "national_certificate",
  "professional_development",
  "institute",
  "other",
] as const;
export type PortfolioSection = (typeof PORTFOLIO_SECTIONS)[number];

export function isPortfolioSection(value: unknown): value is PortfolioSection {
  return typeof value === "string" && (PORTFOLIO_SECTIONS as readonly string[]).includes(value);
}

/** Guruhlashga kerakli maydonlar. */
export interface SectionedItem {
  section: PortfolioSection;
  issuedOn: string | null;
  sortOrder?: number;
}

/**
 * Yutuqlarni guruhlarga ajratish: guruhlar `PORTFOLIO_SECTIONS` tartibida, bo'sh guruhlar tashlab ketiladi.
 * Guruh ichida yangisi birinchi (`issuedOn` kamayish), sanasizlar oxirida; teng bo'lsa — `sortOrder`, keyin kelgan tartib.
 */
export function groupBySection<T extends SectionedItem>(items: readonly T[]): { section: PortfolioSection; items: T[] }[] {
  const indexed = items.map((item, index) => ({ item, index }));
  return PORTFOLIO_SECTIONS.map((section) => ({
    section,
    items: indexed
      .filter(({ item }) => item.section === section)
      .sort((a, b) => {
        const dateA = a.item.issuedOn ?? "";
        const dateB = b.item.issuedOn ?? "";
        if (dateA !== dateB) return dateA < dateB ? 1 : -1;
        const sortA = a.item.sortOrder ?? 0;
        const sortB = b.item.sortOrder ?? 0;
        return sortA !== sortB ? sortA - sortB : a.index - b.index;
      })
      .map(({ item }) => item),
  })).filter((group) => group.items.length > 0);
}

/** Asl PDF: 20 MB (bucket chegarasi). */
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
/** Sahifa rasmi (JPEG): 5 MB (bucket chegarasi). */
export const MAX_PAGE_BYTES = 5 * 1024 * 1024;
/** Bir hujjatdagi sahifalar soni. */
export const MAX_PAGES = 20;
/** Sahifa rasmining uzun tomoni (piksel): sertifikat matni kattalashtirilganda ham o'qiladi. */
export const PAGE_IMAGE_LONG_SIDE = 2000;

export const TITLE_MAX = 200;
export const ISSUER_MAX = 200;
export const DESCRIPTION_MAX = 2000;

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function isPortfolioCategory(value: unknown): value is PortfolioCategory {
  return typeof value === "string" && (PORTFOLIO_CATEGORIES as readonly string[]).includes(value);
}

/** PDF fayl imzosi: `%PDF-` (fayl boshidagi 1024 bayt ichida, PDF me'yori shunga ruxsat beradi). */
export function looksLikePdf(bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, Math.min(bytes.length, 1024));
  const signature = [0x25, 0x50, 0x44, 0x46, 0x2d];
  for (let start = 0; start + signature.length <= head.length; start += 1) {
    if (signature.every((byte, offset) => head[start + offset] === byte)) return true;
  }
  return false;
}

/** JPEG fayl imzosi: `FF D8 FF`. */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** Sahifa raqami: 1..MAX_PAGES. */
export function parsePageNumber(value: unknown): number | null {
  if (typeof value !== "string" || !/^[1-9][0-9]?$/.test(value)) return null;
  const page = Number(value);
  return page <= MAX_PAGES ? page : null;
}

export interface AchievementFields {
  category: PortfolioCategory;
  section: PortfolioSection;
  title: string;
  issuer: string | null;
  issuedOn: string | null;
  description: string | null;
  sortOrder: number;
}

export type AchievementFieldError = "title" | "category" | "section" | "issuer" | "issuedOn" | "description" | "sortOrder";

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.normalize("NFC").trim() : "";
};

/** Sana `YYYY-MM-DD`, 1950 yildan bugungacha. */
export function parseIssuedOn(value: string, today = new Date()): string | null | false {
  if (value === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  if (date.getUTCFullYear() < 1950 || date.getTime() > today.getTime() + 24 * 60 * 60 * 1000) return false;
  return value;
}

/** Yutuq formasi maydonlari. Xato bo'lsa birinchi noto'g'ri maydon nomi qaytadi. */
export function parseAchievementFields(
  formData: FormData,
  today = new Date(),
): { ok: true; value: AchievementFields } | { ok: false; error: AchievementFieldError } {
  const category = text(formData, "category");
  if (!isPortfolioCategory(category)) return { ok: false, error: "category" };
  const sectionRaw = text(formData, "section");
  const section = sectionRaw === "" ? "other" : sectionRaw;
  if (!isPortfolioSection(section)) return { ok: false, error: "section" };
  const title = text(formData, "title");
  if (title.length < 1 || title.length > TITLE_MAX) return { ok: false, error: "title" };
  const issuer = text(formData, "issuer");
  if (issuer.length > ISSUER_MAX) return { ok: false, error: "issuer" };
  const issuedOn = parseIssuedOn(text(formData, "issuedOn"), today);
  if (issuedOn === false) return { ok: false, error: "issuedOn" };
  const description = text(formData, "description");
  if (description.length > DESCRIPTION_MAX) return { ok: false, error: "description" };
  const sortRaw = text(formData, "sortOrder");
  const sortOrder = sortRaw === "" ? 0 : Number(sortRaw);
  if (!Number.isInteger(sortOrder) || Math.abs(sortOrder) > 100000) return { ok: false, error: "sortOrder" };
  return {
    ok: true,
    value: { category, section, title, issuer: issuer || null, issuedOn, description: description || null, sortOrder },
  };
}

export type PdfFileError = "fileMissing" | "fileTooLarge" | "fileType";

/** Yuklangan asl hujjat: PDF turi, imzosi va hajmi. Baytlar qaytariladi (xesh va yuklash uchun). */
export async function readPdfUpload(value: FormDataEntryValue | null): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: PdfFileError }> {
  if (!value || typeof value === "string" || value.size === 0) return { ok: false, error: "fileMissing" };
  if (value.size > MAX_PDF_BYTES) return { ok: false, error: "fileTooLarge" };
  if (value.type !== "application/pdf" && !value.name.toLowerCase().endsWith(".pdf")) return { ok: false, error: "fileType" };
  const bytes = new Uint8Array(await value.arrayBuffer());
  if (!looksLikePdf(bytes)) return { ok: false, error: "fileType" };
  return { ok: true, bytes };
}

/**
 * Rasm manzili (server orqali; brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi — CSP).
 *
 * `version` — Admin sahifalari uchun: burish yoki qayta yaratishda rasm shu manzilga qayta yoziladi, brauzer esa uni
 * 5 daqiqa keshlaydi; versiya (yutuq yangilangan vaqt) o'zgargani uchun yangi rasm darhol ko'rinadi. Ochiq sahifada
 * ishlatilmaydi: rasm optimallashtiruvchisi so'rov parametrli manzilni qabul qilmaydi (`next.config.ts`).
 */
export function pageImageUrl(id: string, revision: string, page: number, version?: string): string {
  const base = `/api/portfolio/${id}/${revision}/${page}`;
  return version ? `${base}?v=${encodeURIComponent(version)}` : base;
}

/** Vaqt belgisidan qisqa versiya (millisekund). Noto'g'ri qiymat — `undefined`. */
export function imageVersion(timestamp: string | null | undefined): string | undefined {
  const time = timestamp ? Date.parse(timestamp) : Number.NaN;
  return Number.isFinite(time) ? String(time) : undefined;
}

/** Loyiha boshqaruvchisi surati: 5 MB gacha JPEG, PNG yoki WebP. */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export type PhotoMime = "image/jpeg" | "image/png" | "image/webp";

/** Rasm turi faqat fayl imzosidan aniqlanadi (brauzer aytgan turga ishonilmaydi). */
export function detectPhotoMime(bytes: Uint8Array): PhotoMime | null {
  if (looksLikeJpeg(bytes)) return "image/jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length > 8 && png.every((byte, index) => bytes[index] === byte)) return "image/png";
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export function isPhotoMime(value: unknown): value is PhotoMime {
  return value === "image/jpeg" || value === "image/png" || value === "image/webp";
}

/**
 * `[id]` sahifalari uchun yig'ish paytidagi namunaviy parametr (Cache Components kamida bittasini talab qiladi:
 * sahifa qobig'i oldindan tayyorlanadi). Bunday yutuq yo'q — so'rovda "topilmadi" qaytadi.
 */
export const PLACEHOLDER_ID = "00000000-0000-0000-0000-000000000000";
