import { hasLocale } from "next-intl";
import { cookies } from "next/headers";
import { connection, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { signOut } from "@/lib/auth/sign-out";
import { EnvironmentError } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * POST /api/auth/logout — chiqish (docs/API_SPECIFICATION.md §3). Oddiy HTML forma yuboradi.
 *
 * Server amali emas, oddiy manzil: javob 303 bilan bosh sahifaga to'liq o'tish. Brauzer sahifani qaytadan
 * yuklaydi va xotirada saqlangan avvalgi sahifalar (masalan, hisob sahifasi) tozalanadi — umumiy
 * kompyuterda keyingi foydalanuvchi "orqaga" tugmasi bilan ularni ko'ra olmaydi.
 *
 * Boshqa saytdan yuborilgan so'rov rad etiladi (Origin tekshiruvi). Seans cookie'si `SameSite=Lax`
 * bo'lgani uchun bunday so'rovga u baribir qo'shilmaydi.
 */
export async function POST(request: NextRequest): Promise<Response> {
  await connection();

  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && host && safeHost(origin) !== host) {
    return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  let locale: string = routing.defaultLocale;
  try {
    const value = (await request.formData()).get("locale");
    if (typeof value === "string" && hasLocale(routing.locales, value)) locale = value;
  } catch {
    // Forma bo'lmasa standart til.
  }

  try {
    const cookieStore = await cookies();
    await signOut(createSupabaseServerClient(cookieStore), cookieStore);
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
  }

  // Nisbiy manzil: server proksi ortida bo'lsa ham brauzer to'g'ri domenda qoladi.
  return new Response(null, { status: 303, headers: { Location: `/${locale}`, "Cache-Control": "no-store" } });
}

function safeHost(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}
