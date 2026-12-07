import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { allowPracticeRequest, PRACTICE_LIMITS } from "@/lib/practice/rate-limit";
import { cleanFileName, extensionForMime, isFileKind, isUuid, mapDatabaseError, mimeForFileName } from "@/lib/practice/shared";
import { inspectUpload, removeUnattached, uploadObject } from "@/lib/practice/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { prepareUpload } from "@/lib/files/image-metadata";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/** Bucket chegarasi (bazadagi sozlama bundan katta bo'lmaydi). Aniq chegarani (hujjat/video) baza tekshiradi. */
const HARD_LIMIT = 52_428_800;
const ATTACH_TYPES = new Set(["entry", "lesson", "submission"]);

/**
 * POST /api/practice/{enrollmentId}/files — amaliyotga fayl (PDF, DOCX, PPTX, XLSX, PNG, JPEG; yoqilgan bo'lsa MP4).
 * Tana — faylning o'zi. Sarlavhalar: `x-file-name` (URL-kodlangan asl nom), `x-file-kind` (plan, material, photo, video,
 * document, other), `x-minors-cleared` (`1` — talaba voyaga yetmaganlarni aniqlovchi ma'lumot yo'qligini tasdiqlaydi),
 * ixtiyoriy `x-attach-type` + `x-attach-id` (yuklangach shu qoralama ishga biriktiriladi).
 *
 * Ishonch chegarasi server: (1) `pp_can_upload` foydalanuvchi nomidan; (2) oqim tekshiruvi (imzo, aniq o'lcham, SHA-256)
 * va Storage'ga SERVER nomidan yozish; (3) `pp_register_upload` (service_role); (4) `pp_add_file` talaba nomidan.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id: rawId } = await params;
  if (!isUuid(rawId)) return json({ error: "invalid" }, 400);
  // Storage yo'li va bazadagi tekshiruv kichik harfli UUID kutadi.
  const id = rawId.toLowerCase();

  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0) return json({ error: "lengthRequired" }, 411);
  if (length > HARD_LIMIT) return json({ error: "tooLarge" }, 413);
  const ext = extensionForMime(contentType);
  if (!ext) return json({ error: "type" }, 415);
  let rawName = "";
  try {
    rawName = decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {
    return json({ error: "fileName" }, 400);
  }
  const name = cleanFileName(rawName);
  if (!name || mimeForFileName(name) !== contentType) return json({ error: "fileName" }, 400);
  const kind = request.headers.get("x-file-kind") ?? (ext === "mp4" ? "video" : "document");
  if (!isFileKind(kind)) return json({ error: "invalid" }, 400);
  const minorsCleared = request.headers.get("x-minors-cleared") === "1";
  const attachType = request.headers.get("x-attach-type");
  const attachId = request.headers.get("x-attach-id");
  if ((attachType || attachId) && (!attachType || !ATTACH_TYPES.has(attachType) || !isUuid(attachId))) return json({ error: "invalid" }, 400);
  if (!request.body) return json({ error: "invalid" }, 400);

  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowPracticeRequest(PRACTICE_LIMITS.upload, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    // Ruxsat tanani o'qishdan OLDIN (foydalanuvchi tokeni bilan — service_role'da bu funksiya har doim false).
    const permitted = await session.rpc("pp_can_upload", { p_enrollment: id, p_video: ext === "mp4", p_size: length });
    if (permitted.error) {
      console.error(`[pilla-web] practice.can_upload: ${String(permitted.error.code).slice(0, 40)}`);
      return json({ error: "uploadFailed" }, 503);
    }
    if (permitted.data !== true) {
      await request.body.cancel().catch(() => undefined);
      return json({ error: "denied" }, 403);
    }

    const fileId = randomUUID();
    const path = `${id}/${fileId}.${ext}`;
    // Rasm: metama'lumot (GPS joylashuv, qurilma, muallif) olib tashlanadi; hajm va xesh — tozalangan fayl bo'yicha.
    const prepared = await prepareUpload(ext, request.body, length);
    if (prepared === "tooLarge") return json({ error: "tooLarge" }, 413);
    // Makrosli hujjat yoki virus: foydalanuvchiga «bu turdagi fayl qabul qilinmaydi»; sabab — server jurnalida.
    if (prepared === "blocked") return json({ error: "type" }, 415);
    // Antivirus yoqilgan, lekin javob bermadi: tekshirilmagan fayl saqlanmaydi.
    if (prepared === "scanUnavailable") return json({ error: "uploadFailed" }, 503);
    if (!prepared) return request.signal.aborted ? json({ error: "cancelled" }, 499) : json({ error: "type" }, 415);
    const inspected = inspectUpload(ext, prepared.size);
    const uploaded = await uploadObject(path, prepared.body.pipeThrough(inspected.stream), contentType, prepared.size, request.signal);
    if (uploaded === "aborted" || request.signal.aborted) {
      await removeUnattached([path]);
      return json({ error: "cancelled" }, 499);
    }
    if (uploaded === "signature") return json({ error: "type" }, 415);
    if (uploaded === "tooLarge") return json({ error: "tooLarge" }, 413);
    if (uploaded === "duplicate") return json({ error: "duplicate" }, 409);
    if (uploaded !== "ok") return json({ error: "uploadFailed" }, 422);

    const registered = await createSupabaseAdminClient().rpc("pp_register_upload", {
      p_user: String(userId),
      p_path: path,
      p_sha256: inspected.digest(),
      p_mime: contentType,
      p_size: prepared.size,
    });
    if (registered.error) {
      await removeUnattached([path]);
      const mapped = mapDatabaseError(registered.error.code, registered.error.hint);
      console.error(`[pilla-web] practice.register_upload: ${String(registered.error.code).slice(0, 40)}`);
      return json({ error: mapped === "duplicate" ? "duplicate" : "uploadFailed" }, mapped === "duplicate" ? 409 : 422);
    }

    const added = await session.rpc("pp_add_file", { p_enrollment: id, p_id: fileId, p_path: path, p_name: name, p_kind: kind, p_minors_cleared: minorsCleared });
    if (added.error) {
      await removeUnattached([path]);
      const mapped = mapDatabaseError(added.error.code, added.error.hint);
      if (mapped === "failed") console.error(`[pilla-web] practice.add_file: ${String(added.error.code).slice(0, 40)}`);
      const hint = typeof added.error.hint === "string" ? added.error.hint : "";
      const code = mapped === "invalid" ? (hint === "fileName" ? "fileName" : hint === "file" ? "tooLarge" : "uploadFailed") : mapped;
      return json({ error: code }, mapped === "notFound" ? 404 : 409);
    }
    if (attachType && attachId) {
      const attached = await session.rpc("pp_attach", { p_target_type: attachType, p_target_id: attachId, p_file: fileId });
      // Fayl saqlandi; biriktirish bo'lmasa ham u «Fayllar» bo'limida qoladi.
      if (attached.error) return json({ ok: true, id: fileId, attached: false });
    }
    return json({ ok: true, id: fileId, attached: Boolean(attachType) });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
