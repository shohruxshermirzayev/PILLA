import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { adminSession, formLocale, isSameOrigin, mapDatabaseError, NO_STORE, redirect } from "@/lib/portfolio/api";
import { findDuplicateOriginal, loadAdminAchievement, ORIGINALS_BUCKET, originalPath, removeAchievementFiles, sha256Hex } from "@/lib/portfolio/server";
import { isUuid, readPdfUpload } from "@/lib/portfolio/shared";

type Context = { params: Promise<{ id: string }> };

/**
 * GET /api/admin/portfolio/{id}/original — asl PDF'ni yuklab olish. Faqat Admin (Storage RLS). Fayl doim
 * yuklab olinadigan ilova sifatida beriladi (brauzer ichida ochilmaydi).
 */
export async function GET(_request: NextRequest, { params }: Context): Promise<Response> {
  const { id } = await params;
  const notFound = new Response(null, { status: 404, headers: NO_STORE });
  if (!isUuid(id)) return notFound;
  const access = await adminSession();
  if (!access) return notFound;

  const loaded = await loadAdminAchievement(access.session, id);
  if (!loaded.ok) return new Response(null, { status: 503, headers: NO_STORE });
  if (!loaded.item) return notFound;

  const { data, error } = await access.session.storage.from(ORIGINALS_BUCKET).download(originalPath(id, loaded.item.revision));
  if (error || !data) return notFound;
  return new Response(data.stream(), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="portfolio-${id}.pdf"`,
      "Content-Length": String(data.size),
      ...NO_STORE,
    },
  });
}

/**
 * POST /api/admin/portfolio/{id}/original — asl PDF'ni almashtirish (multipart, oddiy forma). Yutuq qoralamaga
 * qaytadi va rasmlar yangi hujjatdan qayta chiziladi; eski PDF va eski rasmlar o'chiriladi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  const notFound = new Response(null, { status: 404, headers: NO_STORE });
  // Avval Admin seansi: kirmagan so'rovning tanasi (fayl) umuman o'qilmaydi.
  if (!isUuid(id)) return notFound;
  const access = await adminSession();
  if (!access) return notFound;
  let formData: FormData | null = null;
  try {
    formData = await request.formData();
  } catch {
    // Tana forma emas.
  }
  const locale = formLocale(formData);
  const page = `/${locale}/admin/portfolio/${id}`;
  const back = (error: string) => redirect(`${page}?error=${error}`);
  if (!formData) return back("failed");
  const file = await readPdfUpload(formData.get("file"));
  if (!file.ok) return back(file.error);

  const revision = randomUUID();
  const path = originalPath(id, revision);
  const { session } = access;
  const sha256 = sha256Hex(file.bytes);

  // Shu fayl boshqa hujjat sifatida allaqachon yuklangan bo'lsa — almashtirilmaydi.
  const duplicate = await findDuplicateOriginal(session, sha256, id);
  if (duplicate === "error") return back("failed");
  if (duplicate) return back("duplicate");
  const upload = await session.storage.from(ORIGINALS_BUCKET).upload(path, file.bytes, { contentType: "application/pdf", upsert: false });
  if (upload.error) {
    console.error(`[pilla-web] portfolio.replace.upload: ${upload.error.message}`);
    return back("failed");
  }
  const { error } = await session.rpc("replace_portfolio_original", {
    p_id: id,
    p_revision: revision,
    p_sha256: sha256,
    p_size: file.bytes.byteLength,
  });
  if (error) {
    await session.storage.from(ORIGINALS_BUCKET).remove([path]);
    const mapped = mapDatabaseError(error.code);
    if (mapped === "failed") console.error(`[pilla-web] portfolio.replace: ${error.code}`);
    return back(mapped);
  }

  await removeAchievementFiles(session, id, revision);
  return redirect(`${page}?replaced=1`);
}
