import type { NextRequest } from "next/server";
import { adminSession, formLocale, isSameOrigin, NO_STORE, redirect } from "@/lib/portfolio/api";
import { PROFILE_BUCKET, PROFILE_OBJECT } from "@/lib/portfolio/server";
import { detectPhotoMime, MAX_PHOTO_BYTES } from "@/lib/portfolio/shared";
import { stripImageMetadata } from "@/lib/files/image-metadata";

/**
 * POST /api/admin/portfolio/photo — loyiha boshqaruvchisi suratini yuklash yoki almashtirish (`file`), yoki
 * o'chirish (`action=delete`). Oddiy forma; faqat Admin (Storage siyosati ham tekshiradi). Tur fayl imzosidan.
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
  const back = (query: string) => redirect(`/${locale}/admin/portfolio?${query}#owner-photo`);
  if (!formData) return back("photoError=failed");
  const bucket = access.session.storage.from(PROFILE_BUCKET);

  if (formData.get("action") === "delete") {
    const { error } = await bucket.remove([PROFILE_OBJECT]);
    if (error) {
      console.error(`[pilla-web] portfolio.photo.delete: ${error.message}`);
      return back("photoError=failed");
    }
    return back("photo=deleted");
  }

  const file = formData.get("file");
  if (!file || typeof file === "string" || file.size === 0) return back("photoError=fileMissing");
  if (file.size > MAX_PHOTO_BYTES) return back("photoError=photoTooLarge");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectPhotoMime(bytes);
  if (!mime) return back("photoError=photoType");
  // Ochiq sahifadagi rasm: GPS joylashuv, qurilma va muallif ma'lumotlari saqlanmaydi.
  const clean = stripImageMetadata(mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp", bytes);
  if (!clean) return back("photoError=photoType");

  const { error } = await bucket.upload(PROFILE_OBJECT, clean, { contentType: mime, upsert: true, cacheControl: "3600" });
  if (error) {
    console.error(`[pilla-web] portfolio.photo: ${error.message}`);
    return back("photoError=failed");
  }
  return back("photo=saved");
}
