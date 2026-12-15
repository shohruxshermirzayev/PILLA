import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { prepareUpload } from "@/lib/files/image-metadata";
import { allowMediaRequest, MEDIA_RATE } from "@/lib/linguistics/media";
import { cleanAlt, isImageMime, MEDIA_BUCKET, MEDIA_LIMITS, mapMediaError, maxMediaBytes, mediaExtensionForMime, mediaMimeForFileName, mediaStatus } from "@/lib/linguistics/media-shared";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { cleanFileName, isUuid } from "@/lib/practice/shared";
import { inspectUpload, removeUnattached, uploadObject } from "@/lib/practice/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/linguistics/lectures/{lectureId}/media — qoralama mavzuga rasm (PNG, JPEG) yoki fayl (PDF, DOCX, PPTX, XLSX),
 * 10 MB gacha. Tana — faylning o'zi. Sarlavhalar: `x-file-name` (URL-kodlangan asl nom), `x-alt` (URL-kodlangan rasm
 * tavsifi; rasm uchun majburiy).
 *
 * Ishonch chegarasi (D-76): (1) `lg_media_reserve` foydalanuvchi nomidan — muharrir, mavzu qoralama, tur, o'lcham, son;
 * (2) oqim tekshiruvi (imzo, aniq o'lcham, SHA-256; rasmdan EXIF/GPS olib tashlanadi) va Storage'ga SERVER nomidan yozish;
 * (3) `lg_attach_media` (service_role) — faqat band qilingan yo'l, Storage'dagi o'lcham va tur qayta tekshiriladi.
 * Xatoda yozilgan obyekt o'chiriladi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id: rawId } = await params;
  if (!isUuid(rawId)) return json({ error: "notFound" }, 404);
  const lectureId = rawId.toLowerCase();

  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0) return json({ error: "lengthRequired" }, 411);
  if (length > MEDIA_LIMITS.mediaBytes) return json({ error: "size" }, 413);
  const ext = mediaExtensionForMime(contentType);
  if (!ext) return json({ error: "type" }, 415);
  // Rasm va hujjat — 10 MB, audio va video — 50 MB (baza ham tekshiradi).
  if (length > maxMediaBytes(contentType)) return json({ error: "size" }, 413);
  let rawName = "";
  let rawAlt = "";
  try {
    rawName = decodeURIComponent(request.headers.get("x-file-name") ?? "");
    rawAlt = decodeURIComponent(request.headers.get("x-alt") ?? "");
  } catch {
    return json({ error: "name" }, 400);
  }
  const name = cleanFileName(rawName);
  if (!name || mediaMimeForFileName(name) !== contentType) return json({ error: "name" }, 400);
  const alt = cleanAlt(rawAlt);
  // O'quv rasmi tavsifsiz bo'lmaydi: ekran o'quvchisi foydalanuvchisi ham mazmunini bilsin.
  if (isImageMime(contentType) && !alt) return json({ error: "alt" }, 400);
  if (!request.body) return json({ error: "invalid" }, 400);

  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowMediaRequest(MEDIA_RATE.upload, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    // 1) Ruxsat va yo'l — foydalanuvchi nomidan (e'lon qilingan hajm bilan; tozalangan rasm undan katta bo'lmaydi).
    const reserved = await session.rpc("lg_media_reserve", { p_lecture: lectureId, p_ext: ext, p_size: length });
    if (reserved.error || typeof reserved.data !== "string") {
      await request.body.cancel().catch(() => undefined);
      const mapped = mapMediaError(reserved.error?.code, reserved.error?.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.media.reserve: ${String(reserved.error?.code).slice(0, 40)}`);
      return json({ error: mapped }, mediaStatus(mapped));
    }
    const path = reserved.data;

    // 2) Tekshirish va yozish — server nomidan.
    const prepared = await prepareUpload(ext, request.body, length);
    if (prepared === "tooLarge") return json({ error: "size" }, 413);
    // Makrosli hujjat yoki virus: foydalanuvchiga «bu turdagi fayl qabul qilinmaydi»; sabab — server jurnalida.
    if (prepared === "blocked") return json({ error: "type" }, 415);
    // Antivirus yoqilgan, lekin javob bermadi: tekshirilmagan fayl saqlanmaydi.
    if (prepared === "scanUnavailable") return json({ error: "failed" }, 503);
    if (!prepared) return request.signal.aborted ? json({ error: "cancelled" }, 499) : json({ error: "type" }, 415);
    const inspected = inspectUpload(ext, prepared.size);
    const uploaded = await uploadObject(path, prepared.body.pipeThrough(inspected.stream), contentType, prepared.size, request.signal, MEDIA_BUCKET);
    if (uploaded === "aborted" || request.signal.aborted) {
      await removeUnattached([path], MEDIA_BUCKET);
      return json({ error: "cancelled" }, 499);
    }
    if (uploaded === "signature") return json({ error: "type" }, 415);
    if (uploaded === "tooLarge") return json({ error: "size" }, 413);
    if (uploaded !== "ok") return json({ error: "failed" }, 503);

    // 3) Ro'yxatga olish — faqat band qilingan yo'l.
    const attached = await createSupabaseAdminClient().rpc("lg_attach_media", {
      p_path: path,
      p_name: name,
      p_alt: alt,
      p_sha256: inspected.digest(),
      p_mime: contentType,
      p_size: prepared.size,
    });
    if (attached.error) {
      await removeUnattached([path], MEDIA_BUCKET);
      const mapped = mapMediaError(attached.error.code, attached.error.hint);
      if (mapped === "failed" || mapped === "invalid") console.error(`[pilla-web] linguistics.media.attach: ${String(attached.error.code).slice(0, 40)}`);
      return json({ error: mapped }, mediaStatus(mapped));
    }
    return json({ ok: true, id: String(attached.data) });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
