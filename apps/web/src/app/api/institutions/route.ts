import { hasLocale } from "next-intl";
import { connection, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { loadInstitutions } from "@/lib/institutions";

/**
 * GET /api/institutions?locale=uz — faol muassasalar ro'yxati (ro'yxatdan o'tish formasi uchun).
 *
 * Ochiq ma'lumot (RLS: faol yozuvlarni hamma o'qiydi). Forma sahifasi oldindan tayyorlanadi va ro'yxatni
 * brauzerda shu manzildan oladi: shu tufayli forma JavaScript'siz ham ishlaydi (muassasa nomi qo'lda yoziladi).
 */
export async function GET(request: NextRequest): Promise<Response> {
  await connection();
  const requested = request.nextUrl.searchParams.get("locale") ?? "";
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const result = await loadInstitutions(locale);
  if (!result.ok) {
    return Response.json({ error: { code: "UNAVAILABLE" } }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(
    { items: result.items },
    // Ro'yxat kam o'zgaradi: brauzer 5 daqiqa saqlaydi.
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
