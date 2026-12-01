import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { isPortfolioCategory, isPortfolioSection, type PortfolioCategory, type PortfolioSection } from "./shared";

/**
 * Admin portfoliosi: server tomonidagi o'qish va fayl amallari. Ruxsatni baza tekshiradi (RLS va funksiyalar):
 * Admin ma'lumoti va asl PDF faqat Admin seansiga, ochiq ro'yxat esa hammaga (faqat e'lon qilinganlar).
 */

export const ORIGINALS_BUCKET = "portfolio-originals";
export const PREVIEWS_BUCKET = "portfolio-previews";

export interface PublicAchievement {
  id: string;
  category: PortfolioCategory;
  /** Ochiq sahifadagi guruh; belgilanmagan yoki noma'lum bo'lsa `other`. */
  section: PortfolioSection;
  title: string;
  issuer: string | null;
  issuedOn: string | null;
  description: string | null;
  revision: string;
  pageCount: number;
}

export interface AdminAchievement extends Omit<PublicAchievement, "pageCount"> {
  pageCount: number | null;
  status: "draft" | "published";
  previewStatus: "pending" | "ready" | "failed";
  previewError: string | null;
  sizeBytes: number;
  sortOrder: number;
  rotation: 0 | 90 | 180 | 270;
  updatedAt: string;
}

const str = (value: unknown) => (typeof value === "string" ? value : null);

function toPublic(row: Record<string, unknown>): PublicAchievement | null {
  const category = row.category;
  if (!isPortfolioCategory(category) || typeof row.page_count !== "number") return null;
  return {
    id: String(row.id),
    category,
    section: isPortfolioSection(row.section) ? row.section : "other",
    title: String(row.title),
    issuer: str(row.issuer),
    issuedOn: str(row.issued_on),
    description: str(row.description),
    revision: String(row.revision),
    pageCount: row.page_count,
  };
}

/** E'lon qilingan yutuqlar (sahifadagi tartibda). */
export async function loadPublishedAchievements(client: SupabaseClient): Promise<{ ok: true; items: PublicAchievement[] } | { ok: false }> {
  const { data, error } = await client.rpc("published_portfolio_achievements");
  if (error) return { ok: false };
  const items = ((data ?? []) as Record<string, unknown>[]).map(toPublic).filter((item): item is PublicAchievement => item !== null);
  return { ok: true, items };
}

const ADMIN_COLUMNS =
  "id, category, section, title, issuer, issued_on, description, revision, page_count, page_rotation, status, preview_status, preview_error, size_bytes, sort_order, updated_at";

function toAdmin(row: Record<string, unknown>): AdminAchievement {
  return {
    id: String(row.id),
    category: isPortfolioCategory(row.category) ? row.category : "other",
    section: isPortfolioSection(row.section) ? row.section : "other",
    title: String(row.title),
    issuer: str(row.issuer),
    issuedOn: str(row.issued_on),
    description: str(row.description),
    revision: String(row.revision),
    pageCount: typeof row.page_count === "number" ? row.page_count : null,
    status: row.status === "published" ? "published" : "draft",
    previewStatus: row.preview_status === "ready" ? "ready" : row.preview_status === "failed" ? "failed" : "pending",
    previewError: str(row.preview_error),
    sizeBytes: Number(row.size_bytes),
    sortOrder: Number(row.sort_order),
    rotation: ([0, 90, 180, 270] as const).find((value) => value === Number(row.page_rotation)) ?? 0,
    updatedAt: String(row.updated_at),
  };
}

/** Admin: barcha yutuqlar (qoralamalar ham). Admin bo'lmasa baza bo'sh ro'yxat qaytaradi. */
export async function loadAdminAchievements(session: SupabaseClient): Promise<{ ok: true; items: AdminAchievement[] } | { ok: false }> {
  const { data, error } = await session
    .from("portfolio_achievements")
    .select(ADMIN_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return { ok: false };
  return { ok: true, items: ((data ?? []) as unknown as Record<string, unknown>[]).map(toAdmin) };
}

export async function loadAdminAchievement(session: SupabaseClient, id: string): Promise<{ ok: true; item: AdminAchievement | null } | { ok: false }> {
  const { data, error } = await session.from("portfolio_achievements").select(ADMIN_COLUMNS).eq("id", id).maybeSingle();
  if (error) return { ok: false };
  return { ok: true, item: data ? toAdmin(data as unknown as Record<string, unknown>) : null };
}

/**
 * Shu xeshli (aynan shu fayl) boshqa yutuq bormi — bir PDF ikki marta yuklanmasin. `exceptId` — almashtirilayotgan
 * yutuqning o'zi. Admin seansi bilan (jadvalni faqat Admin o'qiydi); so'rov bajarilmasa `"error"`.
 */
export async function findDuplicateOriginal(session: SupabaseClient, sha256: string, exceptId?: string): Promise<{ id: string } | null | "error"> {
  let query = session.from("portfolio_achievements").select("id").eq("sha256", sha256).limit(1);
  if (exceptId) query = query.neq("id", exceptId);
  const { data, error } = await query;
  if (error) return "error";
  const row = (data ?? [])[0] as { id?: unknown } | undefined;
  return row && typeof row.id === "string" ? { id: row.id } : null;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export const originalPath = (id: string, revision: string) => `${id}/${revision}.pdf`;
export const pagePath = (id: string, revision: string, page: number) => `${id}/${revision}/${page}.jpg`;

/**
 * Yutuqqa tegishli fayllarni o'chirish (Storage API orqali, Admin seansi bilan). `keepRevision` berilsa, shu
 * reviziyaning fayllari qoladi (asl PDF almashtirilganda eskisini tozalash uchun). Xato bo'lsa jurnalga yoziladi:
 * qolgan fayl hech kimga ochiq emas (ochiq ko'rinish joriy reviziyaga bog'liq).
 */
export async function removeAchievementFiles(session: SupabaseClient, id: string, keepRevision?: string): Promise<void> {
  const originals = await session.storage.from(ORIGINALS_BUCKET).list(id, { limit: 100 });
  const pdfs = (originals.data ?? []).map((entry) => `${id}/${entry.name}`).filter((name) => !keepRevision || name !== originalPath(id, keepRevision));
  const previewFolders = await session.storage.from(PREVIEWS_BUCKET).list(id, { limit: 100 });
  const images: string[] = [];
  for (const folder of previewFolders.data ?? []) {
    if (keepRevision && folder.name === keepRevision) continue;
    const pages = await session.storage.from(PREVIEWS_BUCKET).list(`${id}/${folder.name}`, { limit: 100 });
    for (const page of pages.data ?? []) images.push(`${id}/${folder.name}/${page.name}`);
  }
  const results = await Promise.all([
    pdfs.length ? session.storage.from(ORIGINALS_BUCKET).remove(pdfs) : null,
    images.length ? session.storage.from(PREVIEWS_BUCKET).remove(images) : null,
  ]);
  for (const result of results) {
    if (result?.error) console.error(`[pilla-web] portfolio.removeFiles: ${result.error.message}`);
  }
}

export const PROFILE_BUCKET = "portfolio-profile";
export const PROFILE_OBJECT = "owner";

/** Surat bormi va qachon yangilangan (manzildagi `v` keshni yangilash uchun). Ruxsat: hammaga (Storage siyosati). */
export async function loadOwnerPhoto(client: SupabaseClient): Promise<{ version: string } | null> {
  const { data, error } = await client.storage.from(PROFILE_BUCKET).list("", { search: PROFILE_OBJECT, limit: 10 });
  if (error) return null;
  const entry = (data ?? []).find((item) => item.name === PROFILE_OBJECT);
  if (!entry) return null;
  return { version: String(Date.parse(entry.updated_at ?? entry.created_at ?? "") || 0) };
}
