import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { json, NO_STORE } from "@/lib/observation/http";
import { allowPracticeRequest, PRACTICE_LIMITS } from "@/lib/practice/rate-limit";
import { isUuid } from "@/lib/practice/shared";
import { streamObject } from "@/lib/practice/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ fileId: string }> };

/** `Content-Disposition`: ASCII zaxira nom va asl nom (RFC 6266 / 5987). Rasm va video brauzerda ochiladi. */
function disposition(name: string, inline: boolean): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\;]/g, "_") || "file";
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * GET /api/practice/files/{fileId} — faylni ochish yoki yuklab olish (`?download=1`). Fayl yozuvi RLS bilan o'qiladi
 * (egasi, Admin, ruxsat etilgan faylni — rahbar), obyekt foydalanuvchining o'z tokeni bilan oqim (Storage RLS — ikkinchi
 * tekshiruv). Ko'ra olmaydigan foydalanuvchiga — 404 (fayl borligi oshkor qilinmaydi).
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
    const allowed = await allowPracticeRequest(PRACTICE_LIMITS.download, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const { data, error } = await session.from("pp_files").select("object_path, file_name, mime_type").eq("id", fileId).is("removed_at", null).maybeSingle();
    if (error) console.error(`[pilla-web] practice.download: ${String(error.code).slice(0, 40)}`);
    const row = data as { object_path?: string; file_name?: string; mime_type?: string } | null;
    if (!row?.object_path) return new Response(null, { status: 404, headers: NO_STORE });
    const upstream = await streamObject(session, row.object_path, request.signal);
    if (!upstream?.body) return new Response(null, { status: 404, headers: NO_STORE });
    const mime = row.mime_type ?? "application/octet-stream";
    const inline = request.nextUrl.searchParams.get("download") !== "1" && /^(image\/(png|jpeg)|video\/mp4|application\/pdf)$/.test(mime);
    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": mime,
        ...(upstream.headers.get("content-length") ? { "Content-Length": upstream.headers.get("content-length")! } : {}),
        "Content-Disposition": disposition(row.file_name ?? "file", inline),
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
