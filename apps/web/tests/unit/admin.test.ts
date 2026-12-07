import { describe, expect, it } from "vitest";
import { parsePage, sanitizeSearch, USERS_PAGE_SIZE } from "@/lib/admin";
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

describe("Admin foydalanuvchilar sahifalari", () => {
  it("sahifa raqami: musbat butun son, aks holda 1; juda uzun qiymat bazaga bormaydi", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage(["2"])).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-2")).toBe(1);
    expect(parsePage("2.5")).toBe(1);
    expect(parsePage("1e3")).toBe(1);
    expect(parsePage("123456")).toBe(1);
  });

  it("sahifa hajmi 2000 foydalanuvchida 40 sahifa beradi", () => {
    expect(Math.ceil(2000 / USERS_PAGE_SIZE)).toBe(40);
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
    // `staff_mfa_required` yoqilgan xodim: TOTP yoqmaguncha shart bajarilmaydi (baza ham huquq bermaydi).
    expect(mfaSatisfied({ enrolled: false, verified: false, required: true })).toBe(false);
    expect(mfaSatisfied({ enrolled: true, verified: false, required: true })).toBe(false);
    expect(mfaSatisfied({ enrolled: true, verified: true, required: true })).toBe(true);
  });

  it("QR kod SVG matni rasm manziliga aylantiriladi; tayyor manzil o'zgarmaydi", () => {
    expect(qrCodeDataUrl('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toBe(
      `data:image/svg+xml;utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"></svg>')}`,
    );
    expect(qrCodeDataUrl("data:image/svg+xml;utf-8,%3Csvg%3E")).toBe("data:image/svg+xml;utf-8,%3Csvg%3E");
  });
});
