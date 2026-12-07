import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { allowChatRequest, CHAT_RATE } from "@/lib/chat/server";
import { CHAT_BUCKET, isChatId } from "@/lib/chat/shared";
import { EnvironmentError } from "@/lib/env";
import { json, NO_STORE } from "@/lib/observation/http";
import { streamObjectAsServer } from "@/lib/practice/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ fileId: string }> };

function disposition(name: string, inline: boolean): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\;]/g, "_") || "file";
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * GET /api/chat/files/{fileId} — suhbat faylini ochish yoki yuklab olish (`?download=1`). Ruxsat foydalanuvchi seansi
 * bilan bazada (`ch_file_for_download`: suhbat ishtirokchisi; yashirilgan xabar fayli — faqat Admin). Shundan keyingina
 * obyekt server kaliti bilan o'qiladi (bucket'da foydalanuvchi o'qish siyosati yo'q). Ko'ra olmaydiganga — 404.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  const { fileId } = await params;
  if (!isChatId(fileId)) return new Response(null, { status: 404, headers: NO_STORE });
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowChatRequest(CHAT_RATE.download, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });

    const { data, error } = await session.rpc("ch_file_for_download", { p_file: fileId.toLowerCase() });
    if (error) console.error(`[pilla-web] chat.download: ${String(error.code).slice(0, 40)}`);
    const row = (Array.isArray(data) ? data[0] : null) as { object_path?: string; file_name?: string; mime_type?: string } | null;
    if (!row?.object_path) return new Response(null, { status: 404, headers: NO_STORE });
    const upstream = await streamObjectAsServer(row.object_path, CHAT_BUCKET, request.signal);
    if (!upstream?.body) return new Response(null, { status: 404, headers: NO_STORE });
    const mime = row.mime_type ?? "application/octet-stream";
    const inline = request.nextUrl.searchParams.get("download") !== "1" && /^(image\/(png|jpeg)|application\/pdf)$/.test(mime);
    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": mime,
        ...(upstream.headers.get("content-length") ? { "Content-Length": upstream.headers.get("content-length")! } : {}),
        "Content-Disposition": disposition(row.file_name ?? "file", inline),
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
