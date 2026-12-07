import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { adminSession, formLocale, isSameOrigin, mapDatabaseError, NO_STORE, redirect } from "@/lib/portfolio/api";
import { findDuplicateOriginal, ORIGINALS_BUCKET, originalPath, sha256Hex } from "@/lib/portfolio/server";
import { parseAchievementFields, readPdfUpload } from "@/lib/portfolio/shared";

/**
 * POST /api/admin/portfolio — yangi yutuq: forma maydonlari va asl PDF (multipart). Oddiy HTML forma yuboradi
 * (JavaScript'siz ham ishlaydi); javob 303 bilan yutuq sahifasiga, u yerda sahifa rasmlari chiziladi.
 *
 * Server amali emas: server amallari tanasi 1 MB bilan cheklangan, PDF esa 20 MB gacha. `src/proxy.ts`
 * `/api` manzillarini o'tkazib yuboradi, shuning uchun tana to'liq shu yerga yetadi.
 *
 * Asl PDF o'zgartirilmasdan saqlanadi; xesh serverda hisoblanadi. Fayl Admin seansi bilan yuklanadi (Storage
 * RLS), keyin baza funksiyasi uni yutuqqa bog'laydi. Funksiya rad etsa, fayl darhol o'chiriladi.
 */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  // Avval Admin seansi: kirmagan so'rovning tanasi (fayl) umuman o'qilmaydi.
  const access = await adminSession();
  if (!access) return new Response(null, { status: 404, headers: NO_STORE });

  let formData: FormData | null = null;
  try {
    formData = await request.formData();
  } catch {
    // Tana forma emas.
  }
  const locale = formLocale(formData);
  const back = (error: string) => redirect(`/${locale}/admin/portfolio?error=${error}`);
  if (!formData) return back("failed");

  const fields = parseAchievementFields(formData);
  if (!fields.ok) return back(fields.error);
  const file = await readPdfUpload(formData.get("file"));
  if (!file.ok) return back(file.error);

  const id = randomUUID();
  const revision = randomUUID();
  const path = originalPath(id, revision);
  const { session } = access;
  const sha256 = sha256Hex(file.bytes);

  // Aynan shu fayl allaqachon yuklangan bo'lsa — qayta yuklanmaydi (mavjud hujjatga havola bilan qaytariladi).
  const duplicate = await findDuplicateOriginal(session, sha256);
  if (duplicate === "error") return back("failed");
  if (duplicate) return redirect(`/${locale}/admin/portfolio?error=duplicate&existing=${duplicate.id}`);

  const upload = await session.storage.from(ORIGINALS_BUCKET).upload(path, file.bytes, { contentType: "application/pdf", upsert: false });
  if (upload.error) {
    console.error(`[pilla-web] portfolio.upload: ${upload.error.message}`);
    return back("failed");
  }

  const { error } = await session.rpc("create_portfolio_achievement", {
    p_id: id,
    p_revision: revision,
    p_category: fields.value.category,
    p_title: fields.value.title,
    p_issuer: fields.value.issuer,
    p_issued_on: fields.value.issuedOn,
    p_description: fields.value.description,
    p_sha256: sha256,
    p_size: file.bytes.byteLength,
    p_section: fields.value.section,
    p_sort_order: fields.value.sortOrder,
  });
  if (error) {
    await session.storage.from(ORIGINALS_BUCKET).remove([path]);
    const mapped = mapDatabaseError(error.code);
    if (mapped === "failed") console.error(`[pilla-web] portfolio.create: ${error.code}`);
    return back(mapped);
  }

  return redirect(`/${locale}/admin/portfolio/${id}`);
}
