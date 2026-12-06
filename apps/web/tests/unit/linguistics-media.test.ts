import { describe, expect, it } from "vitest";
import { cleanAlt, formatBytes, isImageMime, MEDIA_LIMITS, mapMediaError, mediaExtensionForMime, mediaMimeForFileName, mediaStatus, mediaUrl } from "@/lib/linguistics/media-shared";

describe("L-1 mavzu materiallari (umumiy qism)", () => {
  it("faqat ruxsat etilgan turlar: rasm va hujjatlar, video va boshqalar yo'q", () => {
    expect(mediaExtensionForMime("image/jpeg")).toBe("jpg");
    expect(mediaExtensionForMime("application/pdf")).toBe("pdf");
    for (const mime of ["video/mp4", "image/webp", "image/svg+xml", "text/html", ""]) expect(mediaExtensionForMime(mime)).toBeNull();
    expect(mediaMimeForFileName("Rasm.JPEG")).toBe("image/jpeg");
    expect(mediaMimeForFileName("jadval.xlsx")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(mediaMimeForFileName("dars.mp4")).toBeNull();
    expect(mediaMimeForFileName("noma'lum")).toBeNull();
    expect(isImageMime("image/png")).toBe(true);
    expect(isImageMime("application/pdf")).toBe(false);
  });

  it("muqobil matn tozalanadi va 300 belgigacha kesiladi", () => {
    expect(cleanAlt("  Unli\ttovushlar\n jadvali  ")).toBe("Unli tovushlar jadvali");
    expect(cleanAlt("x".repeat(400))).toHaveLength(MEDIA_LIMITS.alt);
  });

  it("baza xatolari interfeys kodiga va HTTP holatiga aylanadi", () => {
    expect(mapMediaError("PL001", null)).toBe("notFound");
    expect(mapMediaError("PL002", "not_draft")).toBe("notDraft");
    expect(mapMediaError("PL002", "limit")).toBe("limit");
    expect(mapMediaError("PL004", "hour")).toBe("rateLimited");
    expect(mapMediaError("22023", "type")).toBe("type");
    expect(mapMediaError("22023", "file")).toBe("invalid");
    expect(mapMediaError("XX000", null)).toBe("failed");
    expect([mediaStatus("notFound"), mediaStatus("notDraft"), mediaStatus("rateLimited"), mediaStatus("type"), mediaStatus("size"), mediaStatus("failed"), mediaStatus("name")]).toEqual([404, 409, 429, 415, 413, 503, 400]);
  });

  it("manzil va hajm", () => {
    expect(mediaUrl("0193a1b2-0000-7000-8000-000000000001")).toBe("/api/linguistics/media/0193a1b2-0000-7000-8000-000000000001");
    expect(mediaUrl("x", true)).toBe("/api/linguistics/media/x?download=1");
    expect(formatBytes(1536 * 1024, "en")).toBe("1.5 MB");
    expect(formatBytes(300, "en")).toBe("1 KB");
  });
});
