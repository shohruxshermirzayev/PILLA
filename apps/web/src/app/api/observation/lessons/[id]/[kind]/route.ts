import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { allowObservationRequest, OBSERVATION_LIMITS } from "@/lib/observation/rate-limit";
import { loadLessonMediaPaths } from "@/lib/observation/server";
import { isUuid } from "@/lib/observation/shared";
import { streamObject } from "@/lib/observation/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const MEDIA_TYPES: Record<string, string> = { mp4: "video/mp4", jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const mediaType = (path: string) => MEDIA_TYPES[path.slice(path.lastIndexOf(".") + 1)] ?? "application/octet-stream";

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
    const allowed = await allowObservationRequest(OBSERVATION_LIMITS.media, String(data.claims.sub));
    if (!allowed.ok) return new Response(null, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });
    const paths = await loadLessonMediaPaths(session, id);
    const path = kind === "video" ? paths?.video : paths?.poster;
    if (!path) return notFound;
    // Mijoz so'rovni to'xtatsa (sahifadan chiqish, boshqa joyga o'tish) Storage'dan oqim ham to'xtaydi.
    const upstream = await streamObject(session, path, kind === "video" ? request.headers.get("range") : null, request.signal);
    if (!upstream) return notFound;
    if (upstream.status === 416) {
      // So'ralgan oraliq fayldan tashqarida: bo'sh tana (Storage'ning JSON xato matni video sifatida uzatilmaydi).
      await upstream.body?.cancel();
      const size = /^bytes \*\/\d+$/.test(upstream.headers.get("content-range") ?? "") ? upstream.headers.get("content-range")! : null;
      return new Response(null, { status: 416, headers: { "Cache-Control": "private, no-store", ...(size ? { "Content-Range": size } : {}) } });
    }
    // Maxfiy fayl: brauzer va oraliq keshlar saqlamaydi; boshqa sayt sahifasiga joylab bo'lmaydi.
    const headers = new Headers({
      "Cache-Control": "private, no-store",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Disposition": "inline",
      // Tur Storage javobidan emas, saqlash yo'lidan olinadi (bazadagi tekshiruv bilan cheklangan kengaytmalar).
      "Content-Type": mediaType(path),
    });
    for (const name of ["content-length", "content-range", "etag", "last-modified"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (kind === "video") headers.set("Accept-Ranges", "bytes");
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
