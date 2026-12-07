import { DEFAULT_LOCALE, LOCALES } from "@pilla/shared";

/**
 * Qidiruv tizimlari uchun umumiy yordamchilar: saytning to'liq manzili, til muqobillari (hreflang) va kanonik manzil.
 *
 * `SITE_URL` yig'ish vaqtida ham kerak: oldindan tayyorlanadigan sahifalar (robots.txt, sitemap.xml, meta teglar) shu
 * qiymat bilan yoziladi. Docker'da u build argumenti sifatida beriladi (`apps/web/Dockerfile`). Berilmasa — lokal
 * manzil; bunday yig'ish production uchun yaroqsiz (`DEPLOY_ENV=production` da startup tekshiruvi SITE_URL ni talab qiladi).
 */
export function siteUrl(raw: string | undefined = process.env.SITE_URL): URL {
  try {
    if (raw) return new URL(raw);
  } catch {
    // Noto'g'ri qiymat env tekshiruvida aytiladi; bu yerda lokal manzil bilan davom etiladi.
  }
  return new URL("http://localhost:3000");
}

/** Faqat production saytni qidiruv tizimlari indekslaydi; staging va lokal nusxa yopiq. */
export function indexingAllowed(env: string | undefined = process.env.DEPLOY_ENV): boolean {
  return env === "production";
}

/** `path` — tilsiz yo'l (`""` — bosh sahifa, `"/privacy"`). Har bir til uchun manzil va `x-default`. */
export function languageAlternates(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(LOCALES.map((locale) => [locale, `/${locale}${path}`])),
    "x-default": `/${DEFAULT_LOCALE}${path}`,
  };
}

/** Sahifa metama'lumotidagi `alternates`: kanonik manzil shu tilda, muqobillar — barcha tillarda. */
export function pageAlternates(locale: string, path: string) {
  return { canonical: `/${locale}${path}`, languages: languageAlternates(path) };
}

/** Ochiq (kirishsiz) sahifalar — sitemap.xml ga kiradi. */
export const PUBLIC_PATHS = ["", "/portfolio", "/register", "/login", "/privacy", "/terms"] as const;
