/**
 * I moduli — dars rejasi fayllari: brauzer va server uchun umumiy qoidalar. Qiymatlar bazadagi bilan bir xil
 * (supabase/migrations/20261216100000_integration_files.sql); baza yakuniy tekshiruvchi.
 *
 * Turlar amaliyot moduli bilan bir xil (dars ishlanmasi, taqdimot, tarqatma, jadval, rasm, qisqa video), shuning uchun
 * tur ro'yxati va nom tekshiruvi o'sha yerdan olinadi — ikki joyda yuritilmaydi.
 */
export { cleanFileName, extensionForMime, type FileExtension, mimeForFileName } from "@/lib/practice/shared";
export { ACCEPT_WITH_VIDEO as FILE_ACCEPT } from "@/lib/practice/shared";

/** Yopiq Storage bucket (faqat server yozadi). */
export const INTEGRATION_BUCKET = "integration-files";

export const FILE_LIMITS = {
  /** Bitta fayl: 50 MB (bucket va baza chegarasi bilan bir xil). */
  maxBytes: 52_428_800,
  /** Bitta rejadagi faol fayllar. */
  maxFiles: 10,
} as const;

/** Brauzerda ochib ko'rsa bo'ladigan turlar (HTML yoki skript emas; `nosniff` bilan beriladi). */
export const INLINE_MIMES: ReadonlySet<string> = new Set(["application/pdf", "image/png", "image/jpeg", "video/mp4"]);

export interface LessonFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
}

export const fileUrl = (id: string, mode: "download" | "inline" = "download") => `/api/integration/files/${id}${mode === "inline" ? "?inline=1" : ""}`;
