import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { allowProjectsRequest, PROJECT_LIMITS } from "@/lib/projects/rate-limit";
import { cleanFileName, extensionForMime, isUuid, mapDatabaseError, mimeForFileName } from "@/lib/projects/shared";
import { inspectUpload, removeUnattached, uploadObject } from "@/lib/projects/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { prepareUpload } from "@/lib/files/image-metadata";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/** Bucket chegarasi (bazadagi sozlama bundan katta bo'lmaydi, `pj_set_settings`: ≤ 50 MB). Aniq chegarani baza tekshiradi. */
const HARD_LIMIT = 52_428_800;

/**
 * POST /api/projects/{id}/files — loyihaga fayl (PDF, DOCX, PPTX, XLSX, PNG, JPEG). Tana — faylning o'zi (multipart
 * emas), `x-file-name` — asl nom (URL-kodlangan; kengaytmasi turga mos bo'lishi shart).
 *
 * Ishonch chegarasi server: (1) ruxsat bazada oldindan so'raladi (`pj_can_upload`, foydalanuvchi nomidan); (2) fayl
 * oqim davomida tekshiriladi (birinchi baytlar, aniq o'lcham, SHA-256) va Storage'ga SERVER nomidan yoziladi — foydalanuvchi
 * nomidan yozish siyosati yo'q; (3) tekshirilgan xesh, tur va o'lcham `pj_register_upload` (service_role) bilan qayd
 * etiladi; (4) fayl `pj_add_file` bilan foydalanuvchi nomidan biriktiriladi (muallif, holat, chegaralar yana tekshiriladi).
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
  // Nom kengaytmasi e'lon qilingan turga mos (yuklab olishda nom shu ko'rinishda boradi; bazada ham tekshiriladi).
  if (!name || mimeForFileName(name) !== contentType) return json({ error: "fileName" }, 400);
  if (!request.body) return json({ error: "invalid" }, 400);

  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowProjectsRequest(PROJECT_LIMITS.upload, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    // Ruxsat faylni qabul qilishdan OLDIN: muallif emas, holat qulflangan, yuklash o'chiq yoki chegarada — tana o'qilmaydi.
    const permitted = await session.rpc("pj_can_upload", { p_project: id });
    if (permitted.error) {
      const mapped = mapDatabaseError(permitted.error.code, permitted.error.hint);
      if (mapped === "failed") console.error(`[pilla-web] projects.can_upload: ${permitted.error.code}`);
      return json({ error: mapped === "failed" ? "uploadFailed" : "denied" }, mapped === "failed" ? 503 : 403);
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

    // Server tekshirgan xesh, tur va o'lcham — bazaga faqat maxfiy kalit bilan yoziladi.
    const registered = await createSupabaseAdminClient().rpc("pj_register_upload", {
      p_user: String(userId),
      p_path: path,
      p_sha256: inspected.digest(),
      p_mime: contentType,
      p_size: prepared.size,
    });
    if (registered.error) {
      await removeUnattached([path]);
      const mapped = mapDatabaseError(registered.error.code, registered.error.hint);
      console.error(`[pilla-web] projects.register_upload: ${registered.error.code}`);
      return json({ error: mapped === "duplicate" ? "duplicate" : "uploadFailed" }, mapped === "duplicate" ? 409 : 422);
    }

    const { error } = await session.rpc("pj_add_file", { p_project: id, p_id: fileId, p_path: path, p_name: name });
    if (error) {
      await removeUnattached([path]);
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
