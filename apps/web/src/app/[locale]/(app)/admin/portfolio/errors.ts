/** Yuklash manzillari qaytaradigan `?error=` kodlari (faqat ma'lum kodlar ko'rsatiladi). */
const ERROR_KEYS = [
  "title",
  "category",
  "section",
  "issuer",
  "issuedOn",
  "description",
  "sortOrder",
  "fileMissing",
  "fileTooLarge",
  "fileType",
  "duplicate",
  "notFound",
  "invalidState",
  "invalid",
  "failed",
] as const;

export type PortfolioErrorKey = (typeof ERROR_KEYS)[number];

export function portfolioErrorKey(value: unknown): PortfolioErrorKey | null {
  return typeof value === "string" && (ERROR_KEYS as readonly string[]).includes(value) ? (value as PortfolioErrorKey) : null;
}
