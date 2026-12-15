import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { rangeHeaders } from "@/lib/files/range";
import { allowMediaRequest, MEDIA_RATE } from "@/lib/linguistics/media";
import { cleanAlt, isAudioMime, isVideoMime, MEDIA_BUCKET, mapMediaError, mediaStatus } from "@/lib/linguistics/media-shared";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { cleanFileName, isUuid } from "@/lib/practice/shared";
import { removeUnattached, streamObjectAsServer } from "@/lib/practice/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ mediaId: string }> };

function disposition(name: string, inline: boolean): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_") || "file";
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** Seans va foydalanuvchi; kirmagan bo'lsa — 401 javobi. */
async function signedIn(): Promise<{ session: Awaited<ReturnType<typeof getSupabaseServerClient>>; userId: string } | Response> {
  const session = await getSupabaseServerClient();
  const { data } = await session.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return json({ error: "signedOut" }, 401);
  return { session, userId: String(userId) };
}

async function limited(rule: (typeof MEDIA_RATE)[keyof typeof MEDIA_RATE], userId: string): Promise<Response | null> {
  const allowed = await allowMediaRequest(rule, userId);
  return allowed.ok ? null : Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });
}

function unavailable(error: unknown): Response {
  if (!(error instanceof EnvironmentError)) throw error;
  console.error(`[pilla-web] ${error.message}`);
  return json({ error: "failed" }, 503);
}

/**
 * GET /api/linguistics/media/{id} — materialni ochish (rasm, PDF, audio, video) yoki yuklab olish (`?download=1`). Ruxsat foydalanuvchi
 * seansi bilan bazada: `lg_media` qatori faqat mavzuni ko'ra olganga ko'rinadi (chop etilgan mavzu — faol foydalanuvchiga,
 * qoralama — muharrirga). Shundan keyingina obyekt server kaliti bilan o'qiladi (bucketda foydalanuvchi siyosati yo'q).
 * Ko'ra olmaydiganga — 404.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  const { mediaId } = await params;
  if (!isUuid(mediaId)) return new Response(null, { status: 404, headers: NO_STORE });
  try {
    const auth = await signedIn();
    if (auth instanceof Response) return auth;
    const blocked = await limited(MEDIA_RATE.download, auth.userId);
    if (blocked) return blocked;
    const { data, error } = await auth.session.from("lg_media").select("object_path, file_name, mime_type").eq("id", mediaId.toLowerCase()).maybeSingle();
    if (error) console.error(`[pilla-web] linguistics.media.download: ${String(error.code).slice(0, 40)}`);
    const row = data as { object_path?: string; file_name?: string; mime_type?: string } | null;
    if (!row?.object_path) return new Response(null, { status: 404, headers: NO_STORE });
    const mime = row.mime_type ?? "application/octet-stream";
    const wantsInline = request.nextUrl.searchParams.get("download") !== "1";
    // Audio va video (Fonetika talaffuz namunalari, dars yozuvlari) sahifada ijro etiladi: oldinga-orqaga o'tish va
    // iPhone Safari uchun bitta oraliq (Range) uzatiladi.
    const media = wantsInline && (isAudioMime(mime) || isVideoMime(mime));
    const inline = media || (wantsInline && /^(image\/(png|jpeg)|application\/pdf)$/.test(mime));
    const upstream = await streamObjectAsServer(row.object_path, MEDIA_BUCKET, request.signal, media ? request.headers.get("range") : null);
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
        // Ruxsat o'zgarishi mumkin (mavzu nashrdan olinsa) — brauzer ham saqlamaydi, har safar bazadan tekshiriladi.
        ...NO_STORE,
        "Content-Type": mime,
        ...rangeHeaders(upstream),
        ...(media ? { "Accept-Ranges": "bytes" } : {}),
        "Content-Disposition": disposition(row.file_name ?? "file", inline),
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (error) {
    return unavailable(error);
  }
}

/** PATCH /api/linguistics/media/{id} — `{ name, alt }`: ko'rinadigan nom va rasm tavsifi (faqat qoralama mavzuda). */
export async function PATCH(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { mediaId } = await params;
  if (!isUuid(mediaId)) return json({ error: "notFound" }, 404);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const input = (body ?? {}) as { name?: unknown; alt?: unknown };
  const name = typeof input.name === "string" ? cleanFileName(input.name) : null;
  if (!name) return json({ error: "name" }, 400);
  const alt = typeof input.alt === "string" ? cleanAlt(input.alt) : "";
  try {
    const auth = await signedIn();
    if (auth instanceof Response) return auth;
    const blocked = await limited(MEDIA_RATE.write, auth.userId);
    if (blocked) return blocked;
    const { error } = await auth.session.rpc("lg_update_media", { p_id: mediaId.toLowerCase(), p_name: name, p_alt: alt });
    if (error) {
      const mapped = mapMediaError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.media.update: ${String(error.code).slice(0, 40)}`);
      return json({ error: mapped }, mediaStatus(mapped));
    }
    return json({ ok: true });
  } catch (error) {
    return unavailable(error);
  }
}

/** DELETE /api/linguistics/media/{id} — material o'chiriladi (baza qatori, so'ng Storage obyekti server nomidan). */
export async function DELETE(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { mediaId } = await params;
  if (!isUuid(mediaId)) return json({ error: "notFound" }, 404);
  try {
    const auth = await signedIn();
    if (auth instanceof Response) return auth;
    const blocked = await limited(MEDIA_RATE.write, auth.userId);
    if (blocked) return blocked;
    const { data, error } = await auth.session.rpc("lg_delete_media", { p_id: mediaId.toLowerCase() });
    if (error) {
      const mapped = mapMediaError(error.code, error.hint);
      if (mapped === "failed") console.error(`[pilla-web] linguistics.media.delete: ${String(error.code).slice(0, 40)}`);
      return json({ error: mapped }, mediaStatus(mapped));
    }
    // Qator o'chdi — obyekt endi hech kimga ko'rinmaydi; Storage'dan ham olib tashlanadi (xatosi jurnalda).
    if (typeof data === "string" && data) await removeUnattached([data], MEDIA_BUCKET);
    return json({ ok: true });
  } catch (error) {
    return unavailable(error);
  }
}
