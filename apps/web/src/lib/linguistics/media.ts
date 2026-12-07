import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type LimitRule, SlidingWindowLimiter } from "@/lib/observation/rate-limit";
import type { MediaItem } from "./media-shared";
import { type LimitOutcome, takeLimit } from "@/lib/rate-limit/shared";

const MINUTE = 60_000;
/** Server xotirasidagi qo'shimcha to'siq (asosiy chegara bazada: soatiga 60 ta yuklash, mavzuda 30 ta material). */
export const MEDIA_RATE = {
  upload: { name: "lg-media-upload", limit: 30, windowMs: 10 * MINUTE },
  write: { name: "lg-media-write", limit: 60, windowMs: MINUTE },
  download: { name: "lg-media-download", limit: 240, windowMs: MINUTE },
} as const satisfies Record<string, LimitRule>;

const holder = globalThis as unknown as { __pillaMediaLimiter?: SlidingWindowLimiter };
const limiter = (holder.__pillaMediaLimiter ??= new SlidingWindowLimiter());

export async function allowMediaRequest(rule: LimitRule, subject: string): Promise<LimitOutcome> {
  const result = await takeLimit(rule, subject, limiter);
  if (!result.ok) console.error(`[pilla-web] linguistics.media.rate_limited: ${rule.name}`);
  return result;
}

type Row = { id: string; file_name: string; alt_text: string; mime_type: string; size_bytes: number | string; created_at: string };

/**
 * Mavzu materiallari foydalanuvchi seansi bilan (RLS: mavzuni ko'ra olgan — materialini ham). Xatoda bo'sh ro'yxat va
 * jurnalga qisqa yozuv: material sahifani buzmasligi kerak.
 */
export async function loadLectureMedia(session: SupabaseClient, lectureId: string): Promise<MediaItem[]> {
  const { data, error } = await session
    .from("lg_media")
    .select("id, file_name, alt_text, mime_type, size_bytes, created_at")
    .eq("lecture_id", lectureId)
    .order("created_at")
    .order("id")
    .limit(60);
  if (error) {
    console.error(`[pilla-web] linguistics.media.load: ${String(error.code).slice(0, 40)}`);
    return [];
  }
  return ((data ?? []) as Row[]).map((row) => ({
    id: row.id,
    fileName: row.file_name,
    alt: row.alt_text,
    mime: row.mime_type,
    size: Number(row.size_bytes),
    createdAt: row.created_at,
  }));
}
