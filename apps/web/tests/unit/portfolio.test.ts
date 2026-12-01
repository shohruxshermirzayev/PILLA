import { describe, expect, it } from "vitest";
import { isSameOrigin } from "@/lib/portfolio/api";
import {
  detectPhotoMime,
  groupBySection,
  imageVersion,
  isPortfolioSection,
  looksLikeJpeg,
  looksLikePdf,
  MAX_PDF_BYTES,
  pageImageUrl,
  parseAchievementFields,
  parseIssuedOn,
  parsePageNumber,
  PORTFOLIO_SECTIONS,
  readPdfUpload,
  type PortfolioSection,
} from "@/lib/portfolio/shared";

/** Admin portfoliosi: kiritilgan qiymat va fayl tekshiruvlari (src/lib/portfolio/shared.ts). */
const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new TextEncoder().encode(text);

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("fayl imzolari", () => {
  it("PDF: `%PDF-` boshida yoki birinchi 1024 bayt ichida", () => {
    expect(looksLikePdf(ascii("%PDF-1.7\n..."))).toBe(true);
    expect(looksLikePdf(new Uint8Array([...new Uint8Array(100), ...ascii("%PDF-1.4")]))).toBe(true);
    expect(looksLikePdf(new Uint8Array([...new Uint8Array(1100), ...ascii("%PDF-1.4")]))).toBe(false);
    expect(looksLikePdf(ascii("<html>%PDF"))).toBe(false);
  });

  it("JPEG va surat turlari faqat imzodan aniqlanadi", () => {
    expect(looksLikeJpeg(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(looksLikeJpeg(ascii("GIF89a"))).toBe(false);
    expect(detectPhotoMime(bytes(0xff, 0xd8, 0xff, 0xdb))).toBe("image/jpeg");
    expect(detectPhotoMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("image/png");
    expect(detectPhotoMime(ascii("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(detectPhotoMime(ascii("<svg xmlns='http://www.w3.org/2000/svg'>"))).toBeNull();
  });
});

describe("yuklangan PDF", () => {
  it("bo'sh, katta yoki PDF bo'lmagan fayl rad etiladi", async () => {
    expect(await readPdfUpload(null)).toEqual({ ok: false, error: "fileMissing" });
    expect(await readPdfUpload(new File([], "a.pdf", { type: "application/pdf" }))).toEqual({ ok: false, error: "fileMissing" });
    expect(await readPdfUpload(new File([new Uint8Array(MAX_PDF_BYTES + 1)], "a.pdf", { type: "application/pdf" }))).toEqual({
      ok: false,
      error: "fileTooLarge",
    });
    expect(await readPdfUpload(new File(["%PDF-1.7"], "a.exe", { type: "application/octet-stream" }))).toEqual({ ok: false, error: "fileType" });
    // Nomi va turi PDF, ichi esa HTML.
    expect(await readPdfUpload(new File(["<html></html>"], "a.pdf", { type: "application/pdf" }))).toEqual({ ok: false, error: "fileType" });
  });

  it("haqiqiy PDF baytlari o'zgarmasdan qaytadi", async () => {
    const result = await readPdfUpload(new File(["%PDF-1.7 body"], "sertifikat.pdf", { type: "application/pdf" }));
    expect(result.ok && new TextDecoder().decode(result.bytes)).toBe("%PDF-1.7 body");
  });
});

describe("yutuq formasi", () => {
  const today = new Date("2026-12-01T00:00:00Z");

  it("to'g'ri maydonlar tozalanadi; bo'sh ixtiyoriy maydon — null", () => {
    expect(parseAchievementFields(form({ category: "diploma", title: "  Magistr diplomi ", issuer: "", issuedOn: "2020-06-30", description: "" }), today)).toEqual({
      ok: true,
      value: { category: "diploma", section: "other", title: "Magistr diplomi", issuer: null, issuedOn: "2020-06-30", description: null, sortOrder: 0 },
    });
  });

  it("guruh: tanlangani saqlanadi, bo'sh bo'lsa `other`, noma'lumi rad etiladi", () => {
    const parse = (section: string) => parseAchievementFields(form({ category: "award", title: "A", section }), today);
    expect(parse("state_award")).toMatchObject({ ok: true, value: { section: "state_award" } });
    expect(parse("")).toMatchObject({ ok: true, value: { section: "other" } });
    expect(parse("olympiad")).toEqual({ ok: false, error: "section" });
  });

  it("birinchi noto'g'ri maydon qaytadi", () => {
    expect(parseAchievementFields(form({ category: "passport", title: "A" }), today)).toEqual({ ok: false, error: "category" });
    expect(parseAchievementFields(form({ category: "award", title: "   " }), today)).toEqual({ ok: false, error: "title" });
    expect(parseAchievementFields(form({ category: "award", title: "a".repeat(201) }), today)).toEqual({ ok: false, error: "title" });
    expect(parseAchievementFields(form({ category: "award", title: "A", issuedOn: "2030-01-01" }), today)).toEqual({ ok: false, error: "issuedOn" });
    expect(parseAchievementFields(form({ category: "award", title: "A", sortOrder: "1.5" }), today)).toEqual({ ok: false, error: "sortOrder" });
    expect(parseAchievementFields(form({ category: "award", title: "A", description: "x".repeat(2001) }), today)).toEqual({ ok: false, error: "description" });
  });

  it("sana: me'yoriy shakl, mavjud kun, 1950 dan bugungacha", () => {
    expect(parseIssuedOn("", today)).toBeNull();
    expect(parseIssuedOn("2024-02-29", today)).toBe("2024-02-29");
    expect(parseIssuedOn("2023-02-29", today)).toBe(false);
    expect(parseIssuedOn("1949-12-31", today)).toBe(false);
    expect(parseIssuedOn("01.06.2020", today)).toBe(false);
  });
});

describe("sahifa raqami va manzil", () => {
  it("1..20, faqat raqam", () => {
    expect(parsePageNumber("1")).toBe(1);
    expect(parsePageNumber("20")).toBe(20);
    expect(parsePageNumber("21")).toBeNull();
    expect(parsePageNumber("0")).toBeNull();
    expect(parsePageNumber("01")).toBeNull();
    expect(parsePageNumber("1.jpg")).toBeNull();
    expect(parsePageNumber(null)).toBeNull();
  });

  it("rasm manzili o'z serverimizda", () => {
    expect(pageImageUrl("a", "b", 2)).toBe("/api/portfolio/a/b/2");
  });
});

describe("Origin tekshiruvi", () => {
  const request = (headers: Record<string, string>) => new Request("http://pilla.test/api/admin/portfolio", { method: "POST", headers });
  it("boshqa saytdan kelgan so'rov rad etiladi", () => {
    expect(isSameOrigin(request({ host: "pilla.test", origin: "http://pilla.test" }))).toBe(true);
    expect(isSameOrigin(request({ host: "pilla.test" }))).toBe(true);
    expect(isSameOrigin(request({ host: "pilla.test", origin: "https://evil.example" }))).toBe(false);
    expect(isSameOrigin(request({ host: "pilla.test", origin: "null" }))).toBe(false);
  });
});

describe("guruhlash (ochiq sahifa)", () => {
  type Item = { id: string; section: PortfolioSection; issuedOn: string | null; sortOrder?: number };
  const item = (id: string, section: PortfolioSection, issuedOn: string | null, sortOrder = 0): Item => ({ id, section, issuedOn, sortOrder });
  const ids = (groups: { section: PortfolioSection; items: Item[] }[]) => groups.map((group) => [group.section, group.items.map((x) => x.id)]);

  it("guruhlar belgilangan tartibda: davlat → xalqaro → mualliflik → Milliy sertifikat → malaka oshirish → institut → boshqa", () => {
    expect(PORTFOLIO_SECTIONS).toEqual(["state_award", "international", "copyright", "national_certificate", "professional_development", "institute", "other"]);
    const groups = groupBySection([
      item("faxriy", "institute", "2025-09-30"),
      item("cambridge", "international", "2026-08-08"),
      item("alochi", "state_award", "2019-12-06"),
      item("milliy", "national_certificate", "2025-12-09"),
    ]);
    expect(groups.map((group) => group.section)).toEqual(["state_award", "international", "national_certificate", "institute"]);
  });

  it("guruh ichida yangisi birinchi: kelgan tartib va tartib raqamidan qat'i nazar", () => {
    // Egasining qarori: 2026-11-06 dagi sertifikat (jadvalda 140-qator) guruh boshiga chiqadi.
    const groups = groupBySection([
      item("pedagogika-288", "professional_development", "2026-04-30", 110),
      item("ms-126", "professional_development", "2026-04-27", 120),
      item("davlat-tili", "professional_development", "2025-09-30", 130),
      item("tazyiq", "professional_development", "2026-11-06", 140),
      item("innovatsion", "professional_development", "2025-06-08", 150),
    ]);
    expect(ids(groups)).toEqual([["professional_development", ["tazyiq", "pedagogika-288", "ms-126", "davlat-tili", "innovatsion"]]]);
  });

  it("bir xil sana: kichik tartib raqami oldin, teng bo'lsa kelgan tartib; sanasizlar oxirida", () => {
    const groups = groupBySection([
      item("c", "professional_development", "2025-06-08", 190),
      item("nodate", "professional_development", null, 0),
      item("a", "professional_development", "2025-06-08", 150),
      item("b1", "professional_development", "2025-06-08", 160),
      item("b2", "professional_development", "2025-06-08", 160),
    ]);
    expect(ids(groups)).toEqual([["professional_development", ["a", "b1", "b2", "c", "nodate"]]]);
  });

  it("bo'sh ro'yxat — guruh yo'q; noma'lum guruh kodi tanilmaydi", () => {
    expect(groupBySection([])).toEqual([]);
    expect(isPortfolioSection("state_award")).toBe(true);
    expect(isPortfolioSection("olympiad")).toBe(false);
    expect(isPortfolioSection(null)).toBe(false);
  });
});

describe("rasm manzili va versiyasi", () => {
  it("ochiq sahifa uchun so'rov parametrisiz (optimallashtiruvchi shablonga mos)", () => {
    expect(pageImageUrl("a", "b", 1)).toBe("/api/portfolio/a/b/1");
  });

  it("Admin uchun versiya bilan: rasm qayta chizilganda manzil o'zgaradi (brauzer keshi eskisini ko'rsatmaydi)", () => {
    const before = pageImageUrl("a", "b", 1, imageVersion("2026-12-01T10:00:00.000Z"));
    const after = pageImageUrl("a", "b", 1, imageVersion("2026-12-01T10:00:05.000Z"));
    expect(before).toBe("/api/portfolio/a/b/1?v=1796119200000");
    expect(after).not.toBe(before);
    expect(imageVersion("noto'g'ri")).toBeUndefined();
    expect(imageVersion(null)).toBeUndefined();
  });
});
