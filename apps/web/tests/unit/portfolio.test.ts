import { describe, expect, it } from "vitest";
import { isSameOrigin } from "@/lib/portfolio/api";
import {
  detectPhotoMime,
  looksLikeJpeg,
  looksLikePdf,
  MAX_PDF_BYTES,
  pageImageUrl,
  parseAchievementFields,
  parseIssuedOn,
  parsePageNumber,
  readPdfUpload,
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
      value: { category: "diploma", title: "Magistr diplomi", issuer: null, issuedOn: "2020-06-30", description: null, sortOrder: 0 },
    });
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
