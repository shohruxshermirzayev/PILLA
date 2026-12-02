import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { loadLessonMediaPaths } from "@/lib/observation/server";
import { isUuid } from "@/lib/observation/shared";
import { streamObject } from "@/lib/observation/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string; kind: string }> };

/**
 * GET /api/observation/lessons/{id}/video | /poster — dars videosi (Range bilan, oldinga-orqaga o'tish uchun) yoki
 * muqovasi. Foydalanuvchining o'z seansi bilan: darsni ko'ra oladigan (RLS) va faylni o'qiy oladigan (Storage RLS)
 * foydalanuvchiga. Kirmagan, ruxsatsiz yoki fayl yo'q — bir xil 404. Brauzer keshida ham faqat shaxsiy.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  const { id, kind } = await params;
  const notFound = new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!isUuid(id) || (kind !== "video" && kind !== "poster")) return notFound;
  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    if (!data?.claims?.sub) return notFound;
    const paths = await loadLessonMediaPaths(session, id);
    const path = kind === "video" ? paths?.video : paths?.poster;
    if (!path) return notFound;
    const upstream = await streamObject(session, path, kind === "video" ? request.headers.get("range") : null);
    if (!upstream) return notFound;
    const headers = new Headers({ "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" });
    for (const name of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (kind === "video") headers.set("Accept-Ranges", "bytes");
    headers.set("Content-Disposition", "inline");
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
