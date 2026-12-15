import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { rangeHeaders } from "@/lib/files/range";
import { INLINE_MIMES, INTEGRATION_BUCKET } from "@/lib/integration/files";
import { isUuid } from "@/lib/integration/shared";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { allowProjectsRequest } from "@/lib/projects/rate-limit";
import { removeUnattached, streamObject } from "@/lib/projects/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ fileId: string }> };

const DOWNLOAD_LIMIT = { name: "il-download", limit: 120, windowMs: 60_000 };
const REMOVE_LIMIT = { name: "il-remove", limit: 60, windowMs: 10 * 60_000 };

/** `Content-Disposition`: ASCII zaxira nom va asl nom (RFC 6266 / 5987). */
function disposition(kind: "inline" | "attachment", name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\;]/g, "_") || "file";
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * GET /api/integration/files/{fileId}[?inline=1] — faylni ochish yoki yuklab olish. Huquqni baza beradi
 * (`il_file_for_download`: muallif yoki ko'rib chiquvchi). Fayl foydalanuvchining o'z tokeni bilan Storage'dan oqim
 * sifatida uzatiladi (Storage RLS ikkinchi tekshiruv). Brauzerda faqat PDF, rasm va video ochiladi; qolganlari yuklanadi.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  const { fileId } = await params;
  if (!isUuid(fileId)) return new Response(null, { status: 404, headers: NO_STORE });
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowProjectsRequest(DOWNLOAD_LIMIT, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const { data, error } = await session.rpc("il_file_for_download", { p_file: fileId.toLowerCase() });
    if (error) {
      console.error(`[pilla-web] integration.download: ${String(error.code).slice(0, 40)}`);
      return new Response(null, { status: 404, headers: NO_STORE });
    }
    const row = (Array.isArray(data) ? data[0] : data) as { object_path?: string; file_name?: string; mime_type?: string } | null;
    if (!row?.object_path) return new Response(null, { status: 404, headers: NO_STORE });
    const mime = row.mime_type ?? "application/octet-stream";
    const inline = request.nextUrl.searchParams.get("inline") === "1" && INLINE_MIMES.has(mime);
    // Video ijrosi (oldinga-orqaga o'tish, iPhone Safari) uchun oraliq so'rovlar.
    const media = inline && mime.startsWith("video/");
    const upstream = await streamObject(session, row.object_path, request.signal, INTEGRATION_BUCKET, media ? request.headers.get("range") : null);
    if (!upstream) return new Response(null, { status: 404, headers: NO_STORE });
    if (upstream.status === 416) {
      await upstream.body?.cancel();
      const size = /^bytes \*\/\d+$/.test(upstream.headers.get("content-range") ?? "") ? upstream.headers.get("content-range")! : null;
      return new Response(null, { status: 416, headers: { ...NO_STORE, ...(size ? { "Content-Range": size } : {}) } });
    }
    if (!upstream.body) return new Response(null, { status: 404, headers: NO_STORE });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...NO_STORE,
        "Content-Type": mime,
        ...rangeHeaders(upstream),
        ...(media ? { "Accept-Ranges": "bytes" } : {}),
        "Content-Disposition": disposition(inline ? "inline" : "attachment", row.file_name ?? "file"),
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        // Ochilgan fayl sayt nomidan skript ishga tushira olmaydi.
        "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}

/** DELETE /api/integration/files/{fileId} — faylni olib tashlash (muallif, reja tahrirlanadigan holatda). */
export async function DELETE(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { fileId } = await params;
  if (!isUuid(fileId)) return json({ error: "invalid" }, 400);
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowProjectsRequest(REMOVE_LIMIT, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const { data, error } = await session.rpc("il_remove_file", { p_file: fileId.toLowerCase() });
    if (error) {
      if (error.code === "PL001") return json({ error: "notFound" }, 404);
      if (error.code === "PL002") return json({ error: "denied" }, 409);
      console.error(`[pilla-web] integration.remove_file: ${String(error.code).slice(0, 40)}`);
      return json({ error: "failed" }, 422);
    }
    // Yozuv tarix uchun qoladi; obyekt serverdan o'chiriladi (o'chirilmasa ham fayl hech kimga berilmaydi).
    if (typeof data === "string" && data) await removeUnattached([data], INTEGRATION_BUCKET);
    return json({ ok: true });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
