import type { MetadataRoute } from "next";
import { indexingAllowed, siteUrl } from "@/lib/seo";

/**
 * robots.txt. Faqat `DEPLOY_ENV=production` bilan yig'ilgan sayt indekslanadi; staging va lokal nusxa butunlay yopiq.
 * Kirish talab qiladigan bo'limlar va API qidiruv tizimiga kerak emas (ular baribir kirish sahifasiga yo'naltiradi).
 */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  if (!indexingAllowed()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/*/app", "/*/admin", "/*/mentor", "/*/messages", "/*/notifications", "/*/recover"],
    },
    sitemap: new URL("/sitemap.xml", base).toString(),
    host: base.origin,
  };
}
