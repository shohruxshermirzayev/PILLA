import { describe, expect, it } from "vitest";
import { CHAT_LIMITS, cleanBody, deliveryState, isChatId, isChatStatus, mapChatError } from "@/lib/chat/shared";

describe("ichki chat: umumiy yordamchilar", () => {
  it("baza xato kodlarini interfeys xatosiga aylantiradi", () => {
    expect(mapChatError("PL001")).toBe("notFound");
    expect(mapChatError("PL002", "closed")).toBe("closed");
    expect(mapChatError("PL002", "duplicate")).toBe("duplicate");
    expect(mapChatError("PL004", "messages")).toBe("rateLimited");
    expect(mapChatError("22023", "body")).toBe("invalid");
    expect(mapChatError("42501")).toBe("failed");
    expect(mapChatError(undefined)).toBe("failed");
  });

  it("faqat UUID ni identifikator deb qabul qiladi", () => {
    expect(isChatId("0190f2a0-1234-7abc-8def-0123456789ab")).toBe(true);
    expect(isChatId("0190F2A0-1234-7ABC-8DEF-0123456789AB")).toBe(true);
    expect(isChatId("../0190f2a0-1234-7abc-8def-0123456789ab")).toBe(false);
    expect(isChatId("")).toBe(false);
    expect(isChatId(null)).toBe(false);
  });

  it("holat qiymatlari", () => {
    expect(isChatStatus("open")).toBe(true);
    expect(isChatStatus("closed")).toBe(true);
    expect(isChatStatus("archived")).toBe(false);
  });

  it("matnni NFC ga keltiradi, qator oxirlarini va chetdagi bo'shliqni tozalaydi", () => {
    expect(cleanBody("  salom\r\ndunyo  ")).toBe("salom\ndunyo");
    expect(cleanBody("õ")).toBe("õ");
    expect(cleanBody(42)).toBe("");
  });

  it("chegaralar bazadagi bilan bir xil", () => {
    expect(CHAT_LIMITS).toMatchObject({ subjectMin: 2, subjectMax: 120, bodyMax: 4000, fileBytes: 10_485_760 });
  });
});

describe("deliveryState — o'z xabari: yuborildi yoki o'qildi", () => {
  it("qarshi tomon xabar vaqtigacha yoki keyin o'qigan — o'qildi; avval yoki hech qachon — yuborildi", () => {
    const at = "2026-12-06T10:00:00.000Z";
    expect(deliveryState(at, null)).toBe("sent");
    expect(deliveryState(at, "2026-12-06T09:59:59.999Z")).toBe("sent");
    expect(deliveryState(at, at)).toBe("read");
    expect(deliveryState(at, "2026-12-06T10:00:00.5+00:00")).toBe("read");
  });
});
