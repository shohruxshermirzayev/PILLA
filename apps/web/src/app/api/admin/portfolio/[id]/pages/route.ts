import type { NextRequest } from "next/server";
import { adminSession, isSameOrigin, json, mapDatabaseError, NO_STORE } from "@/lib/portfolio/api";
import { pagePath, PREVIEWS_BUCKET } from "@/lib/portfolio/server";
import { isUuid, looksLikeJpeg, MAX_PAGE_BYTES, parsePageNumber } from "@/lib/portfolio/shared";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/portfolio/{id}/pages — bitta sahifa rasmi (multipart: `revision`, `page`, `file`).
 *
 * Rasmni Admin brauzeri pdf.js bilan chizadi (`src/components/portfolio/preview-generator.tsx`): server PDF'ni
 * ochmaydi va ijro etmaydi. Server faqat JPEG imzosi, hajm va sahifa raqamini tekshiradi; yo'l, reviziya va
 * ruxsatni Storage siyosati tekshiradi. Qayta urinishda sahifa ustidan yoziladi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "notFound" }, 404);
  const access = await adminSession();
  if (!access) return json({ error: "notFound" }, 404);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const revision = formData.get("revision");
  const page = parsePageNumber(formData.get("page"));
  const file = formData.get("file");
  if (!isUuid(revision) || page === null || !file || typeof file === "string" || file.size === 0 || file.size > MAX_PAGE_BYTES) {
    return json({ error: "invalid" }, 400);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLikeJpeg(bytes)) return json({ error: "invalid" }, 400);

  const { error } = await access.session.storage
    .from(PREVIEWS_BUCKET)
    .upload(pagePath(id, revision, page), bytes, { contentType: "image/jpeg", upsert: true, cacheControl: "300" });
  if (error) {
    console.error(`[pilla-web] portfolio.page: ${error.message}`);
    return json({ error: mapDatabaseError(undefined) }, 500);
  }
  return json({ ok: true });
}
