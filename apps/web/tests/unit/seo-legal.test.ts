import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import cyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { TERMS_VERSION } from "@/lib/legal";
import { indexingAllowed, languageAlternates, pageAlternates, PUBLIC_PATHS, siteUrl } from "@/lib/seo";

afterEach(() => vi.unstubAllEnvs());

describe("SEO yordamchilari", () => {
  it("SITE_URL bo'lmasa yoki noto'g'ri bo'lsa lokal manzil", () => {
    expect(siteUrl("https://pilla.example").origin).toBe("https://pilla.example");
    expect(siteUrl(undefined).origin).toBe("http://localhost:3000");
    expect(siteUrl("manzil emas").origin).toBe("http://localhost:3000");
  });

  it("faqat production indekslanadi", () => {
    expect(indexingAllowed("production")).toBe(true);
    for (const env of [undefined, "", "staging", "Production"]) expect(indexingAllowed(env)).toBe(false);
  });

  it("hreflang: to'rt til va x-default; kanonik manzil sahifa tilida", () => {
    expect(languageAlternates("/privacy")).toEqual({
      uz: "/uz/privacy",
      "uz-Cyrl": "/uz-Cyrl/privacy",
      ru: "/ru/privacy",
      en: "/en/privacy",
      "x-default": "/uz/privacy",
    });
    expect(pageAlternates("ru", "").canonical).toBe("/ru");
  });

  it("staging: robots.txt hammasini yopadi, sitemap bo'sh", () => {
    vi.stubEnv("DEPLOY_ENV", "staging");
    vi.stubEnv("SITE_URL", "https://staging.pilla.example");
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
    expect(sitemap()).toEqual([]);
  });

  it("production: robots.txt yopiq bo'limlarni yopadi va sitemap'ni ko'rsatadi; sitemap to'liq manzillar bilan", () => {
    vi.stubEnv("DEPLOY_ENV", "production");
    vi.stubEnv("SITE_URL", "https://pilla.example");
    const rules = robots();
    expect(rules.sitemap).toBe("https://pilla.example/sitemap.xml");
    expect(JSON.stringify(rules.rules)).toContain("/*/admin");
    const entries = sitemap();
    expect(entries).toHaveLength(PUBLIC_PATHS.length);
    expect(entries.map((entry) => entry.url)).toContain("https://pilla.example/uz/privacy");
    expect(entries[0]!.alternates?.languages).toMatchObject({ "uz-Cyrl": "https://pilla.example/uz-Cyrl", en: "https://pilla.example/en" });
  });
});

describe("huquqiy hujjatlar matni", () => {
  const locales = { uz, "uz-Cyrl": cyrl, ru, en };

  it("versiya bazadagi cheklov formatiga mos (profiles_terms_version_format)", () => {
    expect(TERMS_VERSION).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]{1,20})?$/);
  });

  it.each(["privacy", "terms"] as const)("%s: barcha tillarda bir xil bo'limlar, har biri sarlavha va matn bilan", (kind) => {
    const keys = Object.keys(uz.Legal[kind].sections);
    expect(keys.length).toBeGreaterThan(5);
    for (const [locale, messages] of Object.entries(locales)) {
      const sections = messages.Legal[kind].sections as Record<string, { title: string; body: string }>;
      expect(Object.keys(sections), locale).toEqual(keys);
      for (const section of Object.values(sections)) {
        expect(section.title.trim(), locale).not.toBe("");
        expect(section.body.trim(), locale).not.toBe("");
      }
    }
  });

  it("loyiha ekani har bir tilda aytiladi (versiya bilan)", () => {
    for (const messages of Object.values(locales)) expect(messages.Legal.draftNotice).toContain("{version}");
  });

  it("kirill matnida cookie va xizmat nomlari lotincha qoladi", () => {
    expect(cyrl.Legal.privacy.sections.cookies.body).toContain("pilla-session");
    expect(cyrl.Legal.privacy.sections.processors.body).toContain("Google Gemini API");
  });
});
