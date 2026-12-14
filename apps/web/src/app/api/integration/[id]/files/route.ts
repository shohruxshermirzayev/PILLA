import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { prepareUpload } from "@/lib/files/image-metadata";
import { cleanFileName, extensionForMime, FILE_LIMITS, INTEGRATION_BUCKET, mimeForFileName } from "@/lib/integration/files";
import { isUuid } from "@/lib/integration/shared";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { inspectUpload } from "@/lib/practice/storage";
import { allowProjectsRequest } from "@/lib/projects/rate-limit";
import { removeUnattached, uploadObject } from "@/lib/projects/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

const UPLOAD_LIMIT = { name: "il-upload", limit: 60, windowMs: 10 * 60_000 };

/** Baza xatosi → javob kodi (PL001 — topilmadi/ruxsat yo'q, PL002 — holat, 22023 — qiymat). */
function databaseError(error: { code?: string | null; hint?: string | null }): { code: string; status: number } {
  const hint = typeof error.hint === "string" ? error.hint : "";
  if (error.code === "PL001") return { code: "denied", status: 403 };
  if (error.code === "PL002") return hint === "duplicate" ? { code: "duplicate", status: 409 } : hint === "quota" ? { code: "quota", status: 409 } : { code: "denied", status: 409 };
  if (error.code === "22023") return hint === "fileName" ? { code: "fileName", status: 400 } : { code: "tooLarge", status: 413 };
  return { code: "uploadFailed", status: 422 };
}

/**
 * POST /api/integration/{lessonId}/files — dars rejasiga fayl (PDF, DOCX, PPTX, XLSX, PNG, JPEG, MP4; 50 MB gacha).
 * Tana — faylning o'zi; `x-file-name` — URL-kodlangan asl nom.
 *
 * Ishonch chegarasi server: (1) `il_can_upload` foydalanuvchi nomidan, tana o'qilishidan oldin; (2) tayyorlash
 * (metama'lumot, makros, antivirus), oqim tekshiruvi (imzo, aniq o'lcham, SHA-256) va Storage'ga SERVER nomidan yozish;
 * (3) `il_register_upload` (service_role); (4) `il_add_file` muallif nomidan.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id: rawId } = await params;
  if (!isUuid(rawId)) return json({ error: "invalid" }, 400);
  const id = rawId.toLowerCase();

  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  const length = Number(request.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0) return json({ error: "lengthRequired" }, 411);
  if (length > FILE_LIMITS.maxBytes) return json({ error: "tooLarge" }, 413);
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
  if (!request.body) return json({ error: "invalid" }, 400);

  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowProjectsRequest(UPLOAD_LIMIT, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const permitted = await session.rpc("il_can_upload", { p_lesson: id, p_size: length });
    if (permitted.error) {
      console.error(`[pilla-web] integration.can_upload: ${String(permitted.error.code).slice(0, 40)}`);
      return json({ error: "uploadFailed" }, 503);
    }
    if (permitted.data !== true) {
      await request.body.cancel().catch(() => undefined);
      return json({ error: "denied" }, 403);
    }

    const fileId = randomUUID();
    const path = `${id}/${fileId}.${ext}`;
    const prepared = await prepareUpload(ext, request.body, length);
    if (prepared === "tooLarge") return json({ error: "tooLarge" }, 413);
    if (prepared === "blocked") return json({ error: "type" }, 415);
    if (prepared === "scanUnavailable") return json({ error: "uploadFailed" }, 503);
    if (!prepared) return request.signal.aborted ? json({ error: "cancelled" }, 499) : json({ error: "type" }, 415);
    const inspected = inspectUpload(ext, prepared.size);
    const uploaded = await uploadObject(path, prepared.body.pipeThrough(inspected.stream), contentType, prepared.size, request.signal, INTEGRATION_BUCKET);
    if (uploaded === "aborted" || request.signal.aborted) {
      await removeUnattached([path], INTEGRATION_BUCKET);
      return json({ error: "cancelled" }, 499);
    }
    if (uploaded === "signature") return json({ error: "type" }, 415);
    if (uploaded === "tooLarge") return json({ error: "tooLarge" }, 413);
    if (uploaded === "duplicate") return json({ error: "duplicate" }, 409);
    if (uploaded !== "ok") return json({ error: "uploadFailed" }, 422);

    const registered = await createSupabaseAdminClient().rpc("il_register_upload", {
      p_user: String(userId),
      p_path: path,
      p_sha256: inspected.digest(),
      p_mime: contentType,
      p_size: prepared.size,
    });
    if (registered.error) {
      await removeUnattached([path], INTEGRATION_BUCKET);
      console.error(`[pilla-web] integration.register_upload: ${String(registered.error.code).slice(0, 40)}`);
      const mapped = databaseError(registered.error);
      return json({ error: mapped.code === "duplicate" ? "duplicate" : "uploadFailed" }, mapped.code === "duplicate" ? 409 : 422);
    }

    const added = await session.rpc("il_add_file", { p_lesson: id, p_id: fileId, p_path: path, p_name: name });
    if (added.error) {
      await removeUnattached([path], INTEGRATION_BUCKET);
      const mapped = databaseError(added.error);
      if (mapped.code === "uploadFailed") console.error(`[pilla-web] integration.add_file: ${String(added.error.code).slice(0, 40)}`);
      return json({ error: mapped.code }, mapped.status);
    }
    return json({ ok: true, id: fileId });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
