import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSecretKey, serverEnv } from "@/lib/env";
import { forwardableRange } from "@/lib/files/range";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { FileExtension } from "./shared";

/**
 * A fayllari Storage'da (`practice-files`, yopiq). Ishonch chegarasi L-2 bilan bir xil: yozish FAQAT server (maxfiy kalit)
 * orqali — fayl imzosi, aniq o'lcham va SHA-256 oqim davomida tekshirilgandan keyin; foydalanuvchi nomidan yozish siyosati
 * yo'q. Ruxsat yozishdan oldin (`pp_can_upload`) va biriktirishda (`pp_add_file`, talaba nomidan) bazada tekshiriladi.
 * O'qish: foydalanuvchining o'z tokeni bilan oqim — ruxsatni Storage RLS beradi (egasi, Admin, voyaga yetmaganlar belgisi
 * qo'yilgan va yopilmagan faylni — rahbar).
 */
export const PRACTICE_BUCKET = "practice-files";

const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

async function accessToken(session: SupabaseClient): Promise<string | null> {
  const { data } = await session.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Imzo tekshiriladigan turlar: amaliyot fayllari va L moduli audio materiallari. */
export type SignatureExtension = FileExtension | "mp3" | "m4a" | "wav";

/**
 * Fayl turi birinchi baytlardan: PDF, ZIP (Office Open XML), PNG, JPEG, MP4/M4A (`ftyp` 4–7 baytlarda),
 * MP3 (ID3 teg yoki MPEG kadr sinxroni), WAV (`RIFF` … `WAVE`).
 */
export function signatureMatches(ext: SignatureExtension, head: Uint8Array): boolean {
  const at = (offset: number, bytes: number[]) => bytes.every((byte, index) => head[offset + index] === byte);
  switch (ext) {
    case "pdf":
      return at(0, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case "docx":
    case "pptx":
    case "xlsx":
      return at(0, [0x50, 0x4b, 0x03, 0x04]);
    case "png":
      return at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
      return at(0, [0xff, 0xd8, 0xff]);
    case "mp4":
    case "m4a":
      return at(4, [0x66, 0x74, 0x79, 0x70]);
    case "mp3":
      return at(0, [0x49, 0x44, 0x33]) || (head[0] === 0xff && head[1] !== undefined && (head[1] & 0xe0) === 0xe0);
    case "wav":
      return at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x41, 0x56, 0x45]);
  }
}

/**
 * Oqimni tekshiradi: fayl imzosi, e'lon qilingan o'lcham (ortiq ham, kam ham emas) va SHA-256 (mijozga ishonilmaydi).
 * Mos kelmasa oqim xato bilan to'xtaydi — Storage'ga yarim fayl yozilmaydi.
 */
export function inspectUpload(ext: SignatureExtension, expectedLength: number): { stream: TransformStream<Uint8Array, Uint8Array>; digest: () => string } {
  const hash = createHash("sha256");
  let head = new Uint8Array(0);
  let checked = false;
  let seen = 0;
  let hex = "";
  const stream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > expectedLength) {
        controller.error(new Error("body larger than declared"));
        return;
      }
      hash.update(chunk);
      if (!checked) {
        const merged = new Uint8Array(head.byteLength + chunk.byteLength);
        merged.set(head);
        merged.set(chunk, head.byteLength);
        head = merged;
        // WAV imzosi 12 baytda (`RIFF` + o'lcham + `WAVE`); qolgan turlarga 8 bayt yetadi.
        if (head.byteLength < 12 && seen < expectedLength) return;
        if (!signatureMatches(ext, head)) {
          controller.error(new Error("unexpected file signature"));
          return;
        }
        checked = true;
        controller.enqueue(head);
        head = new Uint8Array(0);
        return;
      }
      controller.enqueue(chunk);
    },
    flush(controller) {
      if (!checked || seen !== expectedLength) {
        controller.error(new Error("file too small"));
        return;
      }
      hex = hash.digest("hex");
    },
  });
  return { stream, digest: () => hex };
}

export type UploadResult = "ok" | "signature" | "failed" | "aborted" | "tooLarge" | "duplicate";

/**
 * Obyektni server nomidan yozadi (maxfiy kalit). Chaqiruvchi ruxsatni oldindan tekshirgan bo'lishi shart.
 * `bucket` — boshqa modul (masalan, ichki chat) xuddi shu tekshirilgan yo'ldan foydalanishi uchun.
 */
export async function uploadObject(
  path: string,
  body: ReadableStream<Uint8Array>,
  contentType: string,
  contentLength: number,
  signal?: AbortSignal,
  bucket: string = PRACTICE_BUCKET,
): Promise<UploadResult> {
  if (signal?.aborted) return "aborted";
  const env = serverEnv();
  const key = requireSecretKey();
  let response: Response;
  try {
    response = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${bucket}/${encodePath(path)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key,
        "Content-Type": contentType,
        "Content-Length": String(contentLength),
        "x-upsert": "false",
        "cache-control": "private, max-age=0",
      },
      body,
      duplex: "half",
      signal,
    } as RequestInit & { duplex: "half" });
  } catch (error) {
    if (signal?.aborted) return "aborted";
    const message = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : "";
    if (/unexpected file signature|body larger than declared|file too small/.test(message)) return "signature";
    console.error("[pilla-web] practice.upload: fetch failed");
    return "failed";
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 413) return "tooLarge";
    if (response.status === 409) return "duplicate";
    console.error(`[pilla-web] practice.upload: status=${response.status}`);
    return "failed";
  }
  return "ok";
}

/** Server yozgan, lekin bazaga biriktirilmagan obyektni o'chirish (maxfiy kalit bilan). */
export async function removeUnattached(paths: string[], bucket: string = PRACTICE_BUCKET): Promise<void> {
  if (paths.length === 0) return;
  try {
    const { error } = await createSupabaseAdminClient().storage.from(bucket).remove(paths);
    if (error) console.error("[pilla-web] practice.remove-unattached: failed");
  } catch {
    console.error("[pilla-web] practice.remove-unattached: failed");
  }
}

/** Faylni o'qish (foydalanuvchi tokeni bilan — Storage RLS). Ruxsat yoki fayl yo'q — null. */
export async function streamObject(session: SupabaseClient, path: string, signal?: AbortSignal): Promise<Response | null> {
  const token = await accessToken(session);
  if (!token) return null;
  const env = serverEnv();
  let upstream: Response;
  try {
    upstream = await fetch(`${env.SUPABASE_URL}/storage/v1/object/authenticated/${PRACTICE_BUCKET}/${encodePath(path)}`, {
      headers: { Authorization: `Bearer ${token}`, apikey: env.SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
      signal,
    });
  } catch {
    return null;
  }
  if (upstream.status !== 200) {
    await upstream.body?.cancel();
    return null;
  }
  return upstream;
}

/**
 * Obyektni server nomidan o'qish (maxfiy kalit). Faqat ruxsat bazada (foydalanuvchi seansi bilan) tasdiqlangandan
 * keyin chaqiriladi — masalan, ichki chat fayli (`ch_file_for_download`), uning bucket'ida o'qish siyosati yo'q.
 */
export async function streamObjectAsServer(path: string, bucket: string, signal?: AbortSignal, range: string | null = null): Promise<Response | null> {
  const env = serverEnv();
  const key = requireSecretKey();
  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, apikey: key };
  // Audio/video ijrosi uchun bitta oraliq uzatiladi (206 yoki 416 ham qabul qilinadi).
  const forwarded = forwardableRange(range);
  if (forwarded) headers.Range = forwarded;
  let upstream: Response;
  try {
    upstream = await fetch(`${env.SUPABASE_URL}/storage/v1/object/authenticated/${bucket}/${encodePath(path)}`, {
      headers,
      cache: "no-store",
      signal,
    });
  } catch {
    return null;
  }
  if (upstream.status !== 200 && !(forwarded && (upstream.status === 206 || upstream.status === 416))) {
    await upstream.body?.cancel();
    return null;
  }
  return upstream;
}

/** Olib tashlangan fayl obyektini foydalanuvchi nomidan o'chirish (Storage siyosati: faqat yuklagan, fayl olib tashlangan). */
export async function removeObjects(session: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await session.storage.from(PRACTICE_BUCKET).remove(paths);
  if (error) console.error("[pilla-web] practice.remove: failed");
}
