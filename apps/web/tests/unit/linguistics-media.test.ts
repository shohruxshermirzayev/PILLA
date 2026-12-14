import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  cleanAlt,
  formatBytes,
  isAudioMime,
  isImageMime,
  isVideoMime,
  MEDIA_LIMITS,
  MEDIA_TYPES,
  mapMediaError,
  maxMediaBytes,
  mediaExtensionForMime,
  mediaMimeForFileName,
  mediaStatus,
  mediaUrl,
} from "@/lib/linguistics/media-shared";
import { signatureMatches } from "@/lib/practice/storage";

const AUDIO_VIDEO = readFileSync(new URL("../../../../supabase/migrations/20261216110000_linguistic_audio_video.sql", import.meta.url), "utf8");

describe("L-1 mavzu materiallari (umumiy qism)", () => {
  it("faqat ruxsat etilgan turlar: rasm, hujjat, audio (MP3, M4A, WAV) va MP4 video; boshqalar yo'q", () => {
    expect(mediaExtensionForMime("image/jpeg")).toBe("jpg");
    expect(mediaExtensionForMime("application/pdf")).toBe("pdf");
    expect(mediaExtensionForMime("audio/mpeg")).toBe("mp3");
    expect(mediaExtensionForMime("audio/mp4")).toBe("m4a");
    expect(mediaExtensionForMime("audio/wav")).toBe("wav");
    expect(mediaExtensionForMime("video/mp4")).toBe("mp4");
    for (const mime of ["video/webm", "audio/ogg", "image/webp", "image/svg+xml", "text/html", ""]) expect(mediaExtensionForMime(mime)).toBeNull();
    expect(mediaMimeForFileName("Rasm.JPEG")).toBe("image/jpeg");
    expect(mediaMimeForFileName("jadval.xlsx")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(mediaMimeForFileName("dars.mp4")).toBe("video/mp4");
    expect(mediaMimeForFileName("Talaffuz.M4A")).toBe("audio/mp4");
    expect(mediaMimeForFileName("ovoz.ogg")).toBeNull();
    expect(mediaMimeForFileName("noma'lum")).toBeNull();
    expect(isImageMime("image/png")).toBe(true);
    expect(isImageMime("application/pdf")).toBe(false);
    expect([isAudioMime("audio/wav"), isAudioMime("video/mp4"), isVideoMime("video/mp4"), isVideoMime("audio/mp4")]).toEqual([true, false, true, false]);
  });

  it("hajm chegarasi turga bog'liq va bazadagi bilan bir xil: audio/video — 50 MB, qolgani — 10 MB", () => {
    expect(maxMediaBytes("audio/mpeg")).toBe(52_428_800);
    expect(maxMediaBytes("video/mp4")).toBe(52_428_800);
    expect(maxMediaBytes("application/pdf")).toBe(10_485_760);
    expect(maxMediaBytes("image/png")).toBe(MEDIA_LIMITS.fileBytes);
    const max = /function private\.lg_media_max_bytes[\s\S]*?when p_mime in \(([^)]*)\) then (\d+) else (\d+)/.exec(AUDIO_VIDEO)!;
    const big = [...max[1]!.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
    expect(big).toEqual(Object.values(MEDIA_TYPES).filter((mime) => isAudioMime(mime) || isVideoMime(mime)).sort());
    expect([Number(max[2]), Number(max[3])]).toEqual([MEDIA_LIMITS.mediaBytes, MEDIA_LIMITS.fileBytes]);
  });

  it("audio imzosi: MP3 (ID3 yoki kadr sinxroni), M4A (ftyp), WAV (RIFF…WAVE); boshqa fayl rad etiladi", () => {
    const bytes = (...values: number[]) => new Uint8Array(values);
    expect(signatureMatches("mp3", bytes(0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0, 0))).toBe(true);
    expect(signatureMatches("mp3", bytes(0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0, 0, 0, 0, 0))).toBe(true);
    expect(signatureMatches("mp3", bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0))).toBe(false); // JPEG
    expect(signatureMatches("m4a", bytes(0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20))).toBe(true);
    expect(signatureMatches("m4a", bytes(0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0, 0))).toBe(false);
    expect(signatureMatches("wav", bytes(0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x41, 0x56, 0x45))).toBe(true);
    expect(signatureMatches("wav", bytes(0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))).toBe(false); // RIFF WEBP
    expect(signatureMatches("wav", new TextEncoder().encode("<html><body>xx"))).toBe(false);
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
