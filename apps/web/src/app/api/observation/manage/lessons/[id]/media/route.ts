import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { allowObservationRequest, OBSERVATION_LIMITS } from "@/lib/observation/rate-limit";
import { loadCapabilities, mapDatabaseError } from "@/lib/observation/server";
import { isUuid, MAX_POSTER_BYTES, MAX_TIME_SECONDS, MAX_VIDEO_BYTES } from "@/lib/observation/shared";
import { posterExtension, removeObjects, signatureGuard, uploadObject } from "@/lib/observation/storage";
import { prepareUpload } from "@/lib/files/image-metadata";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/observation/manage/lessons/{id}/media?kind=video|poster — dars videosi (MP4) yoki muqovasi (JPEG, PNG,
 * WebP). Tana — faylning o'zi (multipart emas): katta video xotiraga yig'ilmay, Storage'ga oqim bilan uzatiladi.
 * Faqat kontent tayyorlovchi (Admin yoki modul Experti; bazada ham tekshiriladi). Video uchun `x-duration-seconds`
 * (brauzer o'qigan davomiylik). Fayl turi birinchi baytlardan tekshiriladi. Muvaffaqiyatda eski fayl o'chiriladi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  const kind = request.nextUrl.searchParams.get("kind");
  if (!isUuid(id) || (kind !== "video" && kind !== "poster")) return json({ error: "invalid" }, 400);

  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const length = Number(request.headers.get("content-length"));
  const limit = kind === "video" ? MAX_VIDEO_BYTES : MAX_POSTER_BYTES;
  if (!Number.isInteger(length) || length <= 0) return json({ error: "lengthRequired" }, 411);
  if (length > limit) return json({ error: "tooLarge" }, 413);
  const extension = kind === "video" ? (contentType === "video/mp4" ? "mp4" : null) : posterExtension(contentType);
  if (!extension) return json({ error: "type" }, 415);
  const durationHeader = request.headers.get("x-duration-seconds");
  const duration = durationHeader ? Math.round(Number(durationHeader)) : null;
  if (duration !== null && (!Number.isFinite(duration) || duration < 1 || duration > MAX_TIME_SECONDS)) return json({ error: "invalid" }, 400);
  if (!request.body) return json({ error: "invalid" }, 400);

  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    // Seans tugagan: Admin'ga qayta kirishni aytish (dars mavjudligi hali tekshirilmagan — hech narsa oshkor bo'lmaydi).
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowObservationRequest(OBSERVATION_LIMITS.upload, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });
    const caps = await loadCapabilities(session, String(userId));
    if (!caps?.canEdit) return new Response(null, { status: 404, headers: NO_STORE });

    const path = `lessons/${id}/${kind}-${randomUUID()}.${extension}`;
    // Muqova rasmi: metama'lumot (GPS joylashuv, qurilma, muallif) olib tashlanadi; video — oqim holida.
    const prepared = await prepareUpload(extension, request.body, length);
    if (prepared === "tooLarge") return json({ error: "tooLarge" }, 413);
    // Makrosli hujjat yoki virus: foydalanuvchiga «bu turdagi fayl qabul qilinmaydi»; sabab — server jurnalida.
    if (prepared === "blocked") return json({ error: "type" }, 415);
    // Antivirus yoqilgan, lekin javob bermadi: tekshirilmagan fayl saqlanmaydi.
    if (prepared === "scanUnavailable") return json({ error: "uploadFailed" }, 503);
    if (!prepared) return request.signal.aborted ? json({ error: "cancelled" }, 499) : json({ error: "type" }, 415);
    const uploaded = await uploadObject(session, path, prepared.body.pipeThrough(signatureGuard(kind, prepared.size)), contentType, prepared.size, request.signal);
    // Admin «Bekor qilish» bosdi yoki aloqa uzildi: fayl darsga biriktirilmaydi. Aks holda bekor qilingan, lekin
    // serverga yetib bo'lgan yuklash keyinroq tugab, undan keyin yuklangan yangi videoning o'rnini egallashi mumkin edi.
    if (uploaded === "aborted" || request.signal.aborted) {
      await removeObjects(session, [path]);
      return json({ error: "cancelled" }, 499);
    }
    if (uploaded === "signature") return json({ error: "type" }, 415);
    if (uploaded !== "ok") return json({ error: "uploadFailed" }, 422);

    const { data: previous, error } = await session.rpc("po_attach_lesson_media", {
      p_id: id,
      p_kind: kind,
      p_path: path,
      p_size: prepared.size,
      p_duration: kind === "video" ? duration : null,
    });
    if (error) {
      await removeObjects(session, [path]);
      const mapped = mapDatabaseError(error.code);
      if (mapped === "failed") console.error(`[pilla-web] observation.attach: ${error.code}`);
      return json({ error: mapped }, mapped === "notFound" ? 404 : 409);
    }
    if (typeof previous === "string" && previous !== path) await removeObjects(session, [previous]);
    return json({ ok: true });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
