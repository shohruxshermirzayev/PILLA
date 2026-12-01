import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { PROFILE_BUCKET, PROFILE_OBJECT } from "@/lib/portfolio/server";
import { isPhotoMime } from "@/lib/portfolio/shared";
import { createSupabaseAnonClient } from "@/lib/supabase/server";

/**
 * GET /api/portfolio/photo — loyiha boshqaruvchisining surati (ochiq sahifa sarlavhasi). Storage'dan anon nomidan
 * o'qiladi; brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi (CSP). Manzilda `?v=` — yangilanish vaqti,
 * surat almashtirilganda kesh yangilanadi.
 */
export async function GET(): Promise<Response> {
  await connection();
  const notFound = new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const { data, error } = await createSupabaseAnonClient().storage.from(PROFILE_BUCKET).download(PROFILE_OBJECT);
    if (error || !data || !isPhotoMime(data.type)) return notFound;
    return new Response(data.stream(), {
      headers: { "Content-Type": data.type, "Content-Length": String(data.size), "Cache-Control": "public, max-age=3600" },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
