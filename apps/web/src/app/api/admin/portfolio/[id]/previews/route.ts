import type { NextRequest } from "next/server";
import { adminSession, isSameOrigin, json, mapDatabaseError, NO_STORE } from "@/lib/portfolio/api";
import { isUuid, MAX_PAGES } from "@/lib/portfolio/shared";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/portfolio/{id}/previews — rasm chizish natijasi (JSON):
 *   `{ "revision": "...", "pageCount": 3 }` — hamma sahifa yuklandi (baza har bir rasm borligini tekshiradi);
 *   `{ "revision": "...", "error": "..." }` — chizib bo'lmadi: xato qayd etiladi, Admin qayta urinadi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  if (!isUuid(id)) return json({ error: "notFound" }, 404);
  const access = await adminSession();
  if (!access) return json({ error: "notFound" }, 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const value = (body ?? {}) as Record<string, unknown>;
  if (!isUuid(value.revision)) return json({ error: "invalid" }, 400);

  let result;
  if (typeof value.pageCount === "number") {
    if (!Number.isInteger(value.pageCount) || value.pageCount < 1 || value.pageCount > MAX_PAGES) return json({ error: "invalid" }, 400);
    result = await access.session.rpc("complete_portfolio_previews", { p_id: id, p_revision: value.revision, p_page_count: value.pageCount });
  } else if (typeof value.error === "string") {
    // Xato matni faqat Admin'ga ko'rinadi; boshqaruv belgilari olib tashlanadi.
    const message = value.error.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 500) || "unknown error";
    result = await access.session.rpc("fail_portfolio_previews", { p_id: id, p_revision: value.revision, p_error: message });
  } else {
    return json({ error: "invalid" }, 400);
  }

  if (result.error) {
    const mapped = mapDatabaseError(result.error.code);
    if (mapped === "failed") console.error(`[pilla-web] portfolio.previews: ${result.error.code}`);
    return json({ error: mapped }, mapped === "notFound" ? 404 : mapped === "failed" ? 500 : 409);
  }
  return json({ ok: true });
}
