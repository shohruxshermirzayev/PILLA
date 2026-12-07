import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { allowChatRequest, CHAT_RATE } from "@/lib/chat/server";
import { CHAT_BUCKET, CHAT_LIMITS, cleanBody, isChatId, mapChatError } from "@/lib/chat/shared";
import { EnvironmentError } from "@/lib/env";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { cleanFileName, extensionForMime, mimeForFileName } from "@/lib/practice/shared";
import { inspectUpload, removeUnattached, uploadObject } from "@/lib/practice/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { prepareUpload } from "@/lib/files/image-metadata";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/chat/{threadId}/files — suhbatga fayl (PDF, DOCX, PPTX, XLSX, PNG, JPEG; 10 MB gacha). Tana — faylning o'zi.
 * Sarlavhalar: `x-file-name` (URL-kodlangan asl nom), `x-client-id` (takroriy yuborishdan himoya), ixtiyoriy `x-body`
 * (URL-kodlangan izoh matni).
 *
 * Ishonch chegarasi A moduli bilan bir xil: (1) `ch_can_upload` foydalanuvchi nomidan; (2) oqim tekshiruvi (imzo, aniq
 * o'lcham, SHA-256) va Storage'ga SERVER nomidan yozish; (3) `ch_attach_file` (service_role) — yo'l, MIME, o'lcham va
 * suhbatga kirish huquqini qayta tekshiradi. Xatoda yozilgan obyekt o'chiriladi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id: rawId } = await params;
  if (!isChatId(rawId)) return json({ error: "invalid" }, 400);
  const id = rawId.toLowerCase();

  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0) return json({ error: "lengthRequired" }, 411);
  if (length > CHAT_LIMITS.fileBytes) return json({ error: "tooLarge" }, 413);
  const ext = extensionForMime(contentType);
  if (!ext || ext === "mp4") return json({ error: "type" }, 415);
  let rawName = "";
  let rawBody = "";
  try {
    rawName = decodeURIComponent(request.headers.get("x-file-name") ?? "");
    rawBody = decodeURIComponent(request.headers.get("x-body") ?? "");
  } catch {
    return json({ error: "fileName" }, 400);
  }
  const name = cleanFileName(rawName);
  if (!name || mimeForFileName(name) !== contentType) return json({ error: "fileName" }, 400);
  const body = cleanBody(rawBody);
  if (body.length > CHAT_LIMITS.bodyMax) return json({ error: "invalid" }, 400);
  const client = request.headers.get("x-client-id");
  if (!isChatId(client)) return json({ error: "invalid" }, 400);
  if (!request.body) return json({ error: "invalid" }, 400);

  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowChatRequest(CHAT_RATE.upload, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const permitted = await session.rpc("ch_can_upload", { p_thread: id, p_size: length });
    if (permitted.error) {
      console.error(`[pilla-web] chat.can_upload: ${String(permitted.error.code).slice(0, 40)}`);
      return json({ error: "failed" }, 503);
    }
    if (permitted.data !== true) {
      await request.body.cancel().catch(() => undefined);
      return json({ error: "denied" }, 403);
    }

    const path = `${id}/${randomUUID()}.${ext}`;
    // Rasm: metama'lumot (GPS joylashuv, qurilma, muallif) olib tashlanadi; hajm va xesh — tozalangan fayl bo'yicha.
    const prepared = await prepareUpload(ext, request.body, length);
    if (prepared === "tooLarge") return json({ error: "tooLarge" }, 413);
    // Makrosli hujjat yoki virus: foydalanuvchiga «bu turdagi fayl qabul qilinmaydi»; sabab — server jurnalida.
    if (prepared === "blocked") return json({ error: "type" }, 415);
    // Antivirus yoqilgan, lekin javob bermadi: tekshirilmagan fayl saqlanmaydi.
    if (prepared === "scanUnavailable") return json({ error: "failed" }, 503);
    if (!prepared) return request.signal.aborted ? json({ error: "cancelled" }, 499) : json({ error: "type" }, 415);
    const inspected = inspectUpload(ext, prepared.size);
    const uploaded = await uploadObject(path, prepared.body.pipeThrough(inspected.stream), contentType, prepared.size, request.signal, CHAT_BUCKET);
    if (uploaded === "aborted" || request.signal.aborted) {
      await removeUnattached([path], CHAT_BUCKET);
      return json({ error: "cancelled" }, 499);
    }
    if (uploaded === "signature") return json({ error: "type" }, 415);
    if (uploaded === "tooLarge") return json({ error: "tooLarge" }, 413);
    if (uploaded !== "ok") return json({ error: "failed" }, 422);

    const attached = await createSupabaseAdminClient().rpc("ch_attach_file", {
      p_user: String(userId),
      p_path: path,
      p_name: name,
      p_sha256: inspected.digest(),
      p_mime: contentType,
      p_size: prepared.size,
      p_client: client.toLowerCase(),
      p_body: body,
    });
    if (attached.error) {
      await removeUnattached([path], CHAT_BUCKET);
      const mapped = mapChatError(attached.error.code, attached.error.hint);
      if (mapped === "failed") console.error(`[pilla-web] chat.attach_file: ${String(attached.error.code).slice(0, 40)}`);
      const status = mapped === "notFound" ? 404 : mapped === "rateLimited" ? 429 : mapped === "invalid" ? 400 : 409;
      return json({ error: mapped === "notFound" ? "denied" : mapped }, status);
    }
    return json({ ok: true, id: String(attached.data) });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
