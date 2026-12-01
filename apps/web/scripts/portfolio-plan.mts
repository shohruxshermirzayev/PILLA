// Portfolio hujjatlarini Admin sahifasi orqali joylash: manifest tekshiruvi va har bir hujjat uchun qadamlar rejasi.
// Sof funksiyalar (brauzer va fayl tizimisiz) — `tests/unit/portfolio-plan.test.ts` da tekshiriladi.
// Brauzer qismi: `scripts/portfolio-upload.mts`.

import { PORTFOLIO_CATEGORIES, PORTFOLIO_SECTIONS, type PortfolioCategory, type PortfolioSection } from "../src/lib/portfolio/shared.ts";

export type Rotation = 0 | 90 | 180 | 270;

export interface ManifestDocument {
  /** Hujjat fayli (manifest papkasi + `baseDir` ga nisbatan). */
  file: string;
  category: PortfolioCategory;
  section: PortfolioSection;
  title: string;
  issuer: string | null;
  issuedOn: string | null;
  /** Qisqa tavsif (ixtiyoriy; hujjat sahifasida ko'rinadi). */
  description: string | null;
  sortOrder: number;
  /** Qo'shimcha burish, soat mili bo'yicha (90° soat miliga teskari = 270). */
  rotation: Rotation;
  /** `true` — e'lon qilinadi, `false` — qoralamada qoladi. */
  publish: boolean;
}

export interface ExcludedDocument {
  file: string;
  /** Nima uchun yuklanmaydi (hisobot uchun). */
  reason: string;
}

export interface Manifest {
  baseDir: string;
  photo: string | null;
  /** Hech qachon yuklanmasligi kerak bo'lgan fayllar (asl nusxalar): xeshi bo'yicha taqqoslanadi. */
  forbidden: string[];
  /** Egasining qarori bilan hozircha yuklanmaydiganlar: ular ham xeshi bo'yicha bloklanadi. */
  excluded: ExcludedDocument[];
  documents: ManifestDocument[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const optionalText = (value: unknown) => (value === null || value === undefined || value === "" ? null : typeof value === "string" ? value : undefined);

/** Manifestni tekshirish. Xatolar ro'yxati bo'sh bo'lmasa — hech narsa yuklanmaydi. */
export function parseManifest(raw: unknown): { ok: true; manifest: Manifest } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(raw)) return { ok: false, errors: ["manifest obyekt emas"] };
  const baseDir = typeof raw.baseDir === "string" ? raw.baseDir : ".";
  const photo = optionalText(raw.photo);
  if (photo === undefined) errors.push("photo: matn yoki null bo'lishi kerak");
  const forbidden = Array.isArray(raw.forbidden) && raw.forbidden.every((item) => typeof item === "string") ? (raw.forbidden as string[]) : null;
  if (!forbidden) errors.push("forbidden: fayl yo'llari ro'yxati bo'lishi kerak");
  const excludedRaw = raw.excluded ?? [];
  const excluded =
    Array.isArray(excludedRaw) && excludedRaw.every((item) => isRecord(item) && typeof item.file === "string" && typeof item.reason === "string" && item.reason.trim() !== "")
      ? (excludedRaw as ExcludedDocument[])
      : null;
  if (!excluded) errors.push("excluded: { file, reason } ro'yxati bo'lishi kerak (sabab majburiy)");
  if (!Array.isArray(raw.documents) || raw.documents.length === 0) return { ok: false, errors: [...errors, "documents: bo'sh"] };

  const documents: ManifestDocument[] = [];
  const titles = new Set<string>();
  const files = new Set<string>();
  raw.documents.forEach((entry, index) => {
    const at = `documents[${index}]`;
    if (!isRecord(entry)) {
      errors.push(`${at}: obyekt emas`);
      return;
    }
    const title = typeof entry.title === "string" ? entry.title.normalize("NFC").trim() : "";
    const issuer = optionalText(entry.issuer);
    const issuedOn = optionalText(entry.issuedOn);
    const description = optionalText(entry.description);
    const rotation = entry.rotation ?? 0;
    const sortOrder = entry.sortOrder ?? 0;
    if (typeof entry.file !== "string" || !entry.file.toLowerCase().endsWith(".pdf")) errors.push(`${at}.file: PDF fayl yo'li kerak`);
    if (!(PORTFOLIO_CATEGORIES as readonly unknown[]).includes(entry.category)) errors.push(`${at}.category: noma'lum`);
    if (!(PORTFOLIO_SECTIONS as readonly unknown[]).includes(entry.section)) errors.push(`${at}.section: noma'lum`);
    if (title.length < 1 || title.length > 200) errors.push(`${at}.title: 1–200 belgi`);
    if (issuer === undefined || (issuer !== null && issuer.length > 200)) errors.push(`${at}.issuer: 200 belgigacha matn yoki null`);
    if (issuedOn === undefined || (issuedOn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(issuedOn))) errors.push(`${at}.issuedOn: YYYY-MM-DD yoki null`);
    if (description === undefined || (description !== null && description.length > 2000)) errors.push(`${at}.description: 2000 belgigacha matn yoki null`);
    if (![0, 90, 180, 270].includes(rotation as number)) errors.push(`${at}.rotation: 0, 90, 180 yoki 270`);
    if (!Number.isInteger(sortOrder) || Math.abs(sortOrder as number) > 100000) errors.push(`${at}.sortOrder: butun son`);
    if (typeof entry.publish !== "boolean") errors.push(`${at}.publish: true yoki false`);
    if (titles.has(title)) errors.push(`${at}.title: takrorlangan (nom hujjatni topish kaliti)`);
    if (typeof entry.file === "string" && files.has(entry.file)) errors.push(`${at}.file: takrorlangan`);
    titles.add(title);
    if (typeof entry.file === "string") files.add(entry.file);
    documents.push({
      file: String(entry.file),
      category: entry.category as PortfolioCategory,
      section: entry.section as PortfolioSection,
      title,
      issuer: issuer ?? null,
      issuedOn: issuedOn ?? null,
      description: description?.normalize("NFC").trim() || null,
      sortOrder: sortOrder as number,
      rotation: rotation as Rotation,
      publish: entry.publish === true,
    });
  });
  for (const item of excluded ?? []) {
    if (files.has(item.file)) errors.push(`excluded: "${item.file}" bir vaqtda documents ro'yxatida ham bor`);
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, manifest: { baseDir, photo: photo ?? null, forbidden: forbidden ?? [], excluded: excluded ?? [], documents } };
}

/** Admin sahifasidan o'qilgan joriy holat. */
export interface ExistingDocument {
  id: string;
  category: string;
  section: string;
  title: string;
  issuer: string | null;
  issuedOn: string | null;
  description: string | null;
  sortOrder: number;
  rotation: Rotation;
  status: "draft" | "published";
  previewStatus: "pending" | "ready" | "failed";
}

export type Step =
  | { kind: "create" }
  | { kind: "updateDetails" }
  | { kind: "rotate"; rotation: Rotation }
  | { kind: "renderPreviews" }
  | { kind: "publish" }
  | { kind: "unpublish" };

/**
 * Bitta hujjat uchun qadamlar. Qayta ishga tushirilganda faqat yetishmagani bajariladi: hujjat bor bo'lsa qayta
 * yaratilmaydi, ma'lumot mos bo'lsa tahrirlanmaydi, burchak to'g'ri bo'lsa burilmaydi, holat to'g'ri bo'lsa
 * o'zgartirilmaydi. Hammasi joyida bo'lsa — bo'sh ro'yxat.
 *
 * Rasm chizish brauzerda avtomatik boshlanadi (holat "kutilmoqda" bo'lsa); `renderPreviews` uni kutishni bildiradi.
 * Burish va tahrirlash e'lonni bekor qilishi mumkin (burish — albatta), shuning uchun e'lon doim oxirida.
 */
export function planDocument(wanted: ManifestDocument, existing: ExistingDocument | null): Step[] {
  const steps: Step[] = [];
  if (!existing) {
    steps.push({ kind: "create" }, { kind: "renderPreviews" });
    if (wanted.rotation !== 0) steps.push({ kind: "rotate", rotation: wanted.rotation }, { kind: "renderPreviews" });
    if (wanted.publish) steps.push({ kind: "publish" });
    return steps;
  }

  const detailsDiffer =
    existing.category !== wanted.category ||
    existing.section !== wanted.section ||
    existing.issuer !== wanted.issuer ||
    existing.issuedOn !== wanted.issuedOn ||
    existing.description !== wanted.description ||
    existing.sortOrder !== wanted.sortOrder;
  if (detailsDiffer) steps.push({ kind: "updateDetails" });

  let previewStatus = existing.previewStatus;
  let status = existing.status;
  if (previewStatus !== "ready") {
    steps.push({ kind: "renderPreviews" });
    previewStatus = "ready";
  }
  if (existing.rotation !== wanted.rotation) {
    steps.push({ kind: "rotate", rotation: wanted.rotation }, { kind: "renderPreviews" });
    status = "draft";
  }
  if (wanted.publish && (status !== "published" || existing.previewStatus !== "ready")) steps.push({ kind: "publish" });
  if (!wanted.publish && status === "published") steps.push({ kind: "unpublish" });
  return steps;
}
