import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { json, NO_STORE } from "@/lib/observation/http";
import { allowProjectsRequest, PROJECT_LIMITS } from "@/lib/projects/rate-limit";
import { isUuid, mapDatabaseError } from "@/lib/projects/shared";
import { streamObject } from "@/lib/projects/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ fileId: string }> };

/** `Content-Disposition` uchun: ASCII zaxira nom va asl nom (RFC 6266 / 5987). */
function disposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\;]/g, "_") || "file";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * GET /api/projects/files/{fileId} — faylni yuklab olish. Huquqni baza beradi (`pj_file_for_download`): muallif, Admin,
 * biriktirilgan Expert yoki tasdiqlangan to'lov bilan olingan huquq; har bir yuklab olish yoziladi. To'lov kerak — 402.
 * Fayl foydalanuvchining o'z tokeni bilan Storage'dan oqim sifatida uzatiladi (Storage RLS ikkinchi tekshiruv).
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
    const allowed = await allowProjectsRequest(PROJECT_LIMITS.download, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const { data, error } = await session.rpc("pj_file_for_download", { p_file: fileId });
    if (error) {
      const mapped = mapDatabaseError(error.code, error.hint);
      if (mapped === "payment") return json({ error: "payment" }, 402);
      if (mapped === "failed") console.error(`[pilla-web] projects.download: ${error.code}`);
      return new Response(null, { status: 404, headers: NO_STORE });
    }
    const row = (Array.isArray(data) ? data[0] : data) as { object_path?: string; file_name?: string; mime_type?: string; size_bytes?: number } | null;
    if (!row?.object_path) return new Response(null, { status: 404, headers: NO_STORE });
    const upstream = await streamObject(session, row.object_path, request.signal);
    if (!upstream?.body) return new Response(null, { status: 404, headers: NO_STORE });
    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": row.mime_type ?? "application/octet-stream",
        ...(upstream.headers.get("content-length") ? { "Content-Length": upstream.headers.get("content-length")! } : {}),
        "Content-Disposition": disposition(row.file_name ?? "file"),
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
