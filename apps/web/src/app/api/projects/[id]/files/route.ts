import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { allowProjectsRequest, PROJECT_LIMITS } from "@/lib/projects/rate-limit";
import { cleanFileName, extensionForMime, isUuid, mapDatabaseError } from "@/lib/projects/shared";
import { inspectUpload, removeObjects, uploadObject } from "@/lib/projects/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/** Bucket chegarasi (bazadagi sozlama bundan katta bo'lmaydi, `pj_set_settings`: ≤ 50 MB). Aniq chegarani baza tekshiradi. */
const HARD_LIMIT = 52_428_800;

/**
 * POST /api/projects/{id}/files — loyihaga fayl (PDF, DOCX, PPTX, XLSX, PNG, JPEG). Tana — faylning o'zi (multipart
 * emas), `x-file-name` — asl nom (URL-kodlangan). Tur birinchi baytlardan tekshiriladi, xesh serverda hisoblanadi.
 * Ruxsat: Storage siyosati va `pj_add_file` (faol muallif, tahrirlanadigan holat, yuklash yoqilgan, chegaralar).
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "invalid" }, 400);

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
  if (!name) return json({ error: "fileName" }, 400);
  if (!request.body) return json({ error: "invalid" }, 400);

  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = allowProjectsRequest(PROJECT_LIMITS.upload, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const fileId = randomUUID();
    const path = `${id}/${fileId}.${ext}`;
    const inspected = inspectUpload(ext, length);
    const uploaded = await uploadObject(session, path, request.body.pipeThrough(inspected.stream), contentType, length, request.signal);
    if (uploaded === "aborted" || request.signal.aborted) {
      await removeObjects(session, [path]);
      return json({ error: "cancelled" }, 499);
    }
    if (uploaded === "signature") return json({ error: "type" }, 415);
    // Storage siyosati rad etdi: muallif emas yoki loyiha topilmadi, yuklash o'chiq yoki fayllar soni chegarasida.
    if (uploaded === "denied") return json({ error: "denied" }, 403);
    if (uploaded !== "ok") return json({ error: "uploadFailed" }, 422);

    const { error } = await session.rpc("pj_add_file", {
      p_project: id,
      p_id: fileId,
      p_path: path,
      p_name: name,
      p_sha256: inspected.digest(),
      p_mime: contentType,
      p_size: length,
    });
    if (error) {
      await removeObjects(session, [path]);
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] projects.attach: ${error.code}`);
      return json({ error: mapped }, mapped === "notFound" ? 404 : 409);
    }
    return json({ ok: true, id: fileId });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
