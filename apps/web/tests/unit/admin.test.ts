import { describe, expect, it } from "vitest";
import { sanitizeSearch } from "@/lib/admin";
import { mfaSatisfied, qrCodeDataUrl, requiresMfa } from "@/lib/auth/mfa";

describe("Admin qidiruvi", () => {
  it("harflar, raqamlar, bo'shliq, nuqta, pastki chiziq, tutuq va chiziqcha saqlanadi", () => {
    expect(sanitizeSearch("  Aziza_K.99 ")).toBe("Aziza_K.99");
    expect(sanitizeSearch("Oʻrinboyeva")).toBe("Oʻrinboyeva");
    expect(sanitizeSearch("Каримова-Азиза")).toBe("Каримова-Азиза");
  });

  it("PostgREST filtri sintaksisini buzadigan belgilar olib tashlanadi", () => {
    expect(sanitizeSearch("aziza,status.eq.active")).toBe("azizastatus.eq.active");
    expect(sanitizeSearch("a)or(id.is.null")).toBe("aorid.is.null");
    expect(sanitizeSearch('a"b*c%d\\e')).toBe("abcde");
  });

  it("60 belgidan uzun qidiruv qisqartiriladi", () => {
    expect(sanitizeSearch("a".repeat(100))).toHaveLength(60);
  });
});

describe("ikki bosqichli kirish", () => {
  it("xodim rollari (Admin, Expert) — TOTP tavsiya etiladigan rollar; Student va Technical Administrator emas", () => {
    expect(requiresMfa(["admin"])).toBe(true);
    expect(requiresMfa(["student", "expert"])).toBe(true);
    expect(requiresMfa(["student"])).toBe(false);
    expect(requiresMfa(["tech_admin"])).toBe(false);
    expect(requiresMfa([])).toBe(false);
  });

  it("TOTP ixtiyoriy (D-67): yoqilmagan bo'lsa parol yetarli, yoqilgan bo'lsa kod bilan tasdiqlangan seans kerak", () => {
    expect(mfaSatisfied({ enrolled: false, verified: false })).toBe(true);
    expect(mfaSatisfied({ enrolled: true, verified: false })).toBe(false);
    expect(mfaSatisfied({ enrolled: true, verified: true })).toBe(true);
  });

  it("QR kod SVG matni rasm manziliga aylantiriladi; tayyor manzil o'zgarmaydi", () => {
    expect(qrCodeDataUrl('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toBe(
      `data:image/svg+xml;utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"></svg>')}`,
    );
    expect(qrCodeDataUrl("data:image/svg+xml;utf-8,%3Csvg%3E")).toBe("data:image/svg+xml;utf-8,%3Csvg%3E");
  });
});
