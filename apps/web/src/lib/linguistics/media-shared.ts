/**
 * L-1 mavzu materiallari (rasm va fayllar) — mijoz va server uchun umumiy qismlar (D-76). Ruxsat va chegaralar bazada
 * (supabase/migrations/20261210110000_linguistic_media.sql); bu yerda — oldindan tekshirish va xato kodlari.
 */
export const MEDIA_BUCKET = "lg-media";

export const MEDIA_LIMITS = {
  /** Rasm va hujjat (baza bilan bir xil). */
  fileBytes: 10 * 1024 * 1024,
  /** Audio va video (fonetika namunalari, nutq mashqlari; bucket chegarasi). */
  mediaBytes: 50 * 1024 * 1024,
  /** Bitta mavzuda. */
  perLecture: 30,
  alt: 300,
  name: 200,
} as const;

/** Ruxsat etilgan turlar: kengaytma → MIME. */
export const MEDIA_TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  mp4: "video/mp4",
} as const;
export type MediaExtension = keyof typeof MEDIA_TYPES;

/** `<input accept>` uchun. */
export const MEDIA_ACCEPT = [".png", ".jpg", ".jpeg", ".pdf", ".docx", ".pptx", ".xlsx", ".mp3", ".m4a", ".wav", ".mp4", ...Object.values(MEDIA_TYPES)].join(",");

export function mediaExtensionForMime(mime: string): MediaExtension | null {
  const entry = (Object.entries(MEDIA_TYPES) as [MediaExtension, string][]).find(([, value]) => value === mime);
  return entry ? entry[0] : null;
}

/** Fayl nomi bo'yicha MIME (brauzer bermasa yoki noto'g'ri bersa). `.jpeg` → `jpg`. */
export function mediaMimeForFileName(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "jpeg") return MEDIA_TYPES.jpg;
  return ext in MEDIA_TYPES ? MEDIA_TYPES[ext as MediaExtension] : null;
}

export const isImageMime = (mime: string) => mime === MEDIA_TYPES.png || mime === MEDIA_TYPES.jpg;
export const isAudioMime = (mime: string) => mime === MEDIA_TYPES.mp3 || mime === MEDIA_TYPES.m4a || mime === MEDIA_TYPES.wav;
export const isVideoMime = (mime: string) => mime === MEDIA_TYPES.mp4;

/** Tur bo'yicha eng katta hajm (baza `private.lg_media_max_bytes` bilan bir xil). */
export const maxMediaBytes = (mime: string) => (isAudioMime(mime) || isVideoMime(mime) ? MEDIA_LIMITS.mediaBytes : MEDIA_LIMITS.fileBytes);

/** Muqobil matn: boshqaruv belgilarisiz, bo'shliqlar bittaga, 300 belgigacha. */
export function cleanAlt(raw: string): string {
  return raw.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MEDIA_LIMITS.alt);
}

/** Materialni ochish (rasm, PDF) yoki yuklab olish manzili. */
export const mediaUrl = (id: string, download = false) => `/api/linguistics/media/${id}${download ? "?download=1" : ""}`;

export type MediaItem = {
  id: string;
  fileName: string;
  alt: string;
  mime: string;
  size: number;
  createdAt: string;
};

export type MediaError = "notFound" | "notDraft" | "limit" | "type" | "size" | "name" | "alt" | "rateLimited" | "invalid" | "failed";

/** Baza xatosi → interfeys kodi (PL001 — ko'ra olmaydi yoki yo'q; PL002 — holat; PL004 — tez-tez; 22023 — maydon). */
export function mapMediaError(code: string | undefined, hint: string | null | undefined): MediaError {
  if (code === "PL001") return "notFound";
  if (code === "PL002") return hint === "limit" ? "limit" : hint === "not_draft" ? "notDraft" : "invalid";
  if (code === "PL004") return "rateLimited";
  if (code === "22023") return hint === "type" ? "type" : hint === "size" ? "size" : hint === "name" ? "name" : hint === "alt" ? "alt" : "invalid";
  return "failed";
}

export function mediaStatus(error: MediaError): number {
  switch (error) {
    case "notFound":
      return 404;
    case "notDraft":
    case "limit":
      return 409;
    case "rateLimited":
      return 429;
    case "type":
      return 415;
    case "size":
      return 413;
    case "failed":
      return 503;
    default:
      return 400;
  }
}

/** Hajm: 1,2 MB / 340 KB (interfeys tilidagi raqam bilan). */
export function formatBytes(bytes: number, locale: string): string {
  const format = (n: number) => new Intl.NumberFormat(locale === "uz-Cyrl" ? "uz-Cyrl-UZ" : locale, { maximumFractionDigits: 1 }).format(n);
  return bytes >= 1024 * 1024 ? `${format(bytes / (1024 * 1024))} MB` : `${format(Math.max(1, Math.round(bytes / 1024)))} KB`;
}
