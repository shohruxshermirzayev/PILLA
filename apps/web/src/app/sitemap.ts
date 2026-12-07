import { DEFAULT_LOCALE, LOCALES } from "@pilla/shared";
import type { MetadataRoute } from "next";
import { indexingAllowed, languageAlternates, PUBLIC_PATHS, siteUrl } from "@/lib/seo";

/** sitemap.xml: ochiq sahifalar, har biri barcha tillardagi muqobillari bilan (hreflang). Staging'da bo'sh. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!indexingAllowed()) return [];
  const base = siteUrl();
  const absolute = (path: string) => new URL(path, base).toString();
  return PUBLIC_PATHS.map((path) => ({
    url: absolute(`/${DEFAULT_LOCALE}${path}`),
    alternates: {
      languages: Object.fromEntries(
        Object.entries(languageAlternates(path)).filter(([key]) => (LOCALES as readonly string[]).includes(key)).map(([key, value]) => [key, absolute(value)]),
      ),
    },
  }));
}
