import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSecretKey, serverEnv } from "@/lib/env";
import { forwardableRange } from "@/lib/files/range";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { FileExtension } from "./shared";

/**
 * L-2 fayllari Storage'da (`project-files`, yopiq). Brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi (CSP).
 * Yozish: FAQAT server (maxfiy kalit) — fayl imzosi, o'lchami va SHA-256 oqim davomida tekshirilgandan keyin; foydalanuvchi
 * nomidan yozish siyosati yo'q, shuning uchun tekshiruvni chetlab o'tib Storage'ga yozib bo'lmaydi. Ruxsat yozishdan oldin
 * (`pj_can_upload`) va biriktirishda (`pj_add_file`, foydalanuvchi nomidan) bazada tekshiriladi.
 * O'qish: FOYDALANUVCHINING O'Z TOKENI bilan oqim — ruxsatni Storage RLS beradi (muallif, Admin, biriktirilgan Expert yoki
 * to'lov qilgan foydalanuvchi).
 */
export const PROJECT_BUCKET = "project-files";

const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

async function accessToken(session: SupabaseClient): Promise<string | null> {
  const { data } = await session.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Fayl turi birinchi baytlardan: PDF, ZIP (DOCX/PPTX/XLSX — Office Open XML), PNG, JPEG. */
export function signatureMatches(ext: FileExtension, head: Uint8Array): boolean {
  const starts = (bytes: number[]) => bytes.every((byte, index) => head[index] === byte);
  switch (ext) {
    case "pdf":
      return starts([0x25, 0x50, 0x44, 0x46, 0x2d]);
    case "docx":
    case "pptx":
    case "xlsx":
      return starts([0x50, 0x4b, 0x03, 0x04]);
    case "png":
      return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpg":
      return starts([0xff, 0xd8, 0xff]);
  }
}

/**
 * Yuklanayotgan oqimni tekshiradi: fayl imzosi, e'lon qilingan o'lcham (ortiq ham, kam ham emas) va SHA-256 xeshini
 * hisoblaydi (mijoz bergan xeshga ishonilmaydi). Mos kelmasa oqim xato bilan to'xtaydi — Storage'ga yarim fayl yozilmaydi.
 */
export function inspectUpload(ext: FileExtension, expectedLength: number): { stream: TransformStream<Uint8Array, Uint8Array>; digest: () => string } {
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
        if (head.byteLength < 8 && seen < expectedLength) return;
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

/** Obyektni server nomidan yozadi (maxfiy kalit). Chaqiruvchi ruxsatni oldindan tekshirgan bo'lishi shart. */
export async function uploadObject(
  path: string,
  body: ReadableStream<Uint8Array>,
  contentType: string,
  contentLength: number,
  signal?: AbortSignal,
  bucket: string = PROJECT_BUCKET,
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
    console.error("[pilla-web] projects.upload: fetch failed");
    return "failed";
  }
  if (!response.ok) {
    await response.body?.cancel();
    // Bucket chegarasi (o'lcham) yoki bir xil yo'l — boshqa holatlar server xatosi.
    if (response.status === 413) return "tooLarge";
    if (response.status === 409) return "duplicate";
    console.error(`[pilla-web] projects.upload: status=${response.status}`);
    return "failed";
  }
  return "ok";
}

/** Server yozgan, lekin bazaga biriktirilmagan obyektni o'chirish (maxfiy kalit bilan). */
export async function removeUnattached(paths: string[], bucket: string = PROJECT_BUCKET): Promise<void> {
  if (paths.length === 0) return;
  try {
    const { error } = await createSupabaseAdminClient().storage.from(bucket).remove(paths);
    if (error) console.error("[pilla-web] projects.remove-unattached: failed");
  } catch {
    console.error("[pilla-web] projects.remove-unattached: failed");
  }
}

/**
 * Faylni o'qish (foydalanuvchi tokeni bilan — Storage RLS). Ruxsat yo'q yoki fayl yo'q — null.
 * `range` (faqat bitta oraliq, `forwardableRange`) berilsa Storage'ga uzatiladi: video/audio oldinga-orqaga o'tishi va
 * iPhone Safari'da ijro uchun kerak. Javob 206 yoki 416 bo'lishi mumkin.
 */
export async function streamObject(
  session: SupabaseClient,
  path: string,
  signal?: AbortSignal,
  bucket: string = PROJECT_BUCKET,
  range: string | null = null,
): Promise<Response | null> {
  const token = await accessToken(session);
  if (!token) return null;
  const env = serverEnv();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, apikey: env.SUPABASE_PUBLISHABLE_KEY };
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

export async function removeObjects(session: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await session.storage.from(PROJECT_BUCKET).remove(paths);
  if (error) console.error("[pilla-web] projects.remove: failed");
}
