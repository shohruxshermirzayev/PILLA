import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { pagePath, PREVIEWS_BUCKET } from "@/lib/portfolio/server";
import { isUuid, parsePageNumber } from "@/lib/portfolio/shared";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string; revision: string; page: string }> };

/**
 * GET /api/portfolio/{id}/{revision}/{page} — hujjat sahifasining rasmi.
 *
 * So'rov egasining seansi bilan (kirmagan bo'lsa — anon) Storage'dan o'qiladi, ruxsatni Storage siyosati beradi:
 * e'lon qilingan yutuqning joriy reviziyasi sahifalari hammaga, qoralama va eski reviziya faqat Admin'ga.
 * Brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi (CSP) — rasm shu server manzili orqali.
 * Yo'q va ruxsat yo'q — bir xil 404.
 */
export async function GET(_request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  const { id, revision, page: pageParam } = await params;
  const page = parsePageNumber(pageParam);
  const notFound = new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!isUuid(id) || !isUuid(revision) || page === null) return notFound;

  try {
    const client = await getSupabaseServerClient();
    const { data, error } = await client.storage.from(PREVIEWS_BUCKET).download(pagePath(id, revision, page));
    if (error || !data) return notFound;
    return new Response(data.stream(), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(data.size),
        // Shaxsiy kesh: e'lon bekor qilinsa, umumiy keshlarda rasm qolib ketmaydi.
        "Cache-Control": "private, max-age=300",
        "Content-Disposition": `inline; filename="page-${page}.jpg"`,
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
