import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";
import { MEDIA_BUCKET } from "./server";

/**
 * P moduli fayllari Storage'da (`observation-media`, yopiq). Brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi
 * (CSP): fayllar server orqali, FOYDALANUVCHINING O'Z TOKENI bilan oqim sifatida uzatiladi — ruxsatni Storage RLS
 * beradi. Katta video xotiraga yig'ilmaydi: so'rov va javob tanasi to'g'ridan-to'g'ri uzatiladi.
 */

const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

async function accessToken(session: SupabaseClient): Promise<string | null> {
  const { data } = await session.auth.getSession();
  return data.session?.access_token ?? null;
}

/**
 * Storage'ga uzatiladigan `Range`: faqat bitta oraliq — `bytes=100-`, `bytes=100-199` yoki oxiri `bytes=-500`.
 * Bo'sh (`bytes=-`), bir nechta oraliq yoki boshqa birlik — null (to'liq fayl beriladi; HTTP buni ruxsat etadi).
 */
export function forwardableRange(range: string | null): string | null {
  return range && /^bytes=(\d+-\d*|-\d+)$/.test(range) ? range : null;
}

/** Faylni o'qish (Range qo'llab-quvvatlanadi). Ruxsat yo'q yoki fayl yo'q — null. */
export async function streamObject(session: SupabaseClient, path: string, range: string | null, signal?: AbortSignal): Promise<Response | null> {
  const token = await accessToken(session);
  if (!token) return null;
  const env = serverEnv();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, apikey: env.SUPABASE_PUBLISHABLE_KEY };
  const forwarded = forwardableRange(range);
  if (forwarded) headers.Range = forwarded;
  let upstream: Response;
  try {
    upstream = await fetch(`${env.SUPABASE_URL}/storage/v1/object/authenticated/${MEDIA_BUCKET}/${encodePath(path)}`, { headers, cache: "no-store", signal });
  } catch {
    // Mijoz uzildi (AbortError) yoki Storage javob bermadi — fayl berilmaydi.
    return null;
  }
  // 416 (so'ralgan oraliq fayldan tashqarida) brauzerga o'zicha uzatiladi.
  if (upstream.status !== 200 && upstream.status !== 206 && upstream.status !== 416) {
    await upstream.body?.cancel();
    return null;
  }
  return upstream;
}

/** Faylni yuklash (tana oqim sifatida). Muvaffaqiyatli bo'lsa true. */
/** `aborted` — mijoz yuklashni bekor qildi yoki aloqa uzildi (`signal`): fayl biriktirilmasligi kerak. */
export type UploadResult = "ok" | "signature" | "failed" | "aborted";

export async function uploadObject(
  session: SupabaseClient,
  path: string,
  body: ReadableStream<Uint8Array>,
  contentType: string,
  contentLength: number,
  signal?: AbortSignal,
): Promise<UploadResult> {
  if (signal?.aborted) return "aborted";
  const token = await accessToken(session);
  if (!token) return "failed";
  const env = serverEnv();
  let response: Response;
  try {
    response = await fetch(`${env.SUPABASE_URL}/storage/v1/object/${MEDIA_BUCKET}/${encodePath(path)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": contentType,
      "Content-Length": String(contentLength),
      "x-upsert": "false",
      "cache-control": "max-age=3600",
    },
    body,
    // Node fetch: oqim tanasi uchun majburiy.
    duplex: "half",
    // Mijoz uzilsa Storage'ga yuklash ham to'xtaydi (qisman obyekt qolmaydi — J-3).
    signal,
  } as RequestInit & { duplex: "half" });
  } catch (error) {
    if (signal?.aborted) return "aborted";
    // Oqim fayl imzosi tekshiruvida to'xtatilgan (signatureGuard) yoki Storage javob bermadi.
    const message = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : "";
    if (/unexpected file signature|body larger than declared|file too small/.test(message)) return "signature";
    console.error("[pilla-web] observation.upload: fetch failed");
    return "failed";
  }
  if (!response.ok) {
    console.error(`[pilla-web] observation.upload: status=${response.status}`);
    await response.body?.cancel();
    return "failed";
  }
  return "ok";
}

export async function removeObjects(session: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await session.storage.from(MEDIA_BUCKET).remove(paths);
  if (error) console.error(`[pilla-web] observation.remove: ${error.message}`);
}

/**
 * Fayl turini birinchi baytlardan tekshiradigan oqim: MP4 (`ftyp` 4-baytdan), JPEG, PNG, WebP. Mos kelmasa oqim
 * xato bilan to'xtaydi — Storage'ga to'liq bo'lmagan fayl yozilmaydi (yuklash rad etiladi). Bayt soni ham sanaladi.
 */
export function signatureGuard(kind: "video" | "poster", expectedLength: number): TransformStream<Uint8Array, Uint8Array> {
  let head = new Uint8Array(0);
  let checked = false;
  let seen = 0;
  const ok = (bytes: Uint8Array) => {
    const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
    if (kind === "video") return ascii(4, 8) === "ftyp";
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = bytes[0] === 0x89 && ascii(1, 4) === "PNG";
    const webp = ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    return jpeg || png || webp;
  };
  return new TransformStream({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > expectedLength) {
        controller.error(new Error("body larger than declared"));
        return;
      }
      if (!checked) {
        const merged = new Uint8Array(head.byteLength + chunk.byteLength);
        merged.set(head);
        merged.set(chunk, head.byteLength);
        head = merged;
        if (head.byteLength < 12) return;
        if (!ok(head)) {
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
      if (!checked) controller.error(new Error("file too small"));
    },
  });
}

/** Fayl turi → kengaytma. */
export function posterExtension(contentType: string): "jpg" | "png" | "webp" | null {
  if (contentType === "image/jpeg") return "jpg";
  if (contentType === "image/png") return "png";
  if (contentType === "image/webp") return "webp";
  return null;
}
