import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { allowChatRequest, CHAT_RATE } from "@/lib/chat/server";
import { isChatId } from "@/lib/chat/shared";
import { EnvironmentError } from "@/lib/env";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

/**
 * GET /api/chat/{threadId}/state — ochiq suhbat sahifasi yangi xabar bor-yo'qligini shu bilan tekshiradi (oxirgi xabar
 * vaqti va holat). Matn qaytarilmaydi: o'zgarish bo'lsa sahifa server'dan yangilanadi. Ko'ra olmaydiganga — 404 (RLS).
 * POST — suhbatni o'qilgan deb belgilash (`ch_mark_read`).
 */
export async function GET(_request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  const { id } = await params;
  if (!isChatId(id)) return new Response(null, { status: 404, headers: NO_STORE });
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    if (!allowChatRequest(CHAT_RATE.poll, `t:${String(userId)}`).ok) return json({ error: "rateLimited" }, 429);
    const { data, error } = await session.from("ch_threads").select("status, last_message_at").eq("id", id.toLowerCase()).maybeSingle();
    if (error) return json({ error: "failed" }, 503);
    if (!data) return new Response(null, { status: 404, headers: NO_STORE });
    return json({ status: data.status, lastMessageAt: data.last_message_at });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return json({ error: "failed" }, 503);
  }
}

export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  if (!isChatId(id)) return new Response(null, { status: 404, headers: NO_STORE });
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    if (!allowChatRequest(CHAT_RATE.poll, `r:${String(userId)}`).ok) return json({ error: "rateLimited" }, 429);
    const { error } = await session.rpc("ch_mark_read", { p_thread: id.toLowerCase() });
    if (error) return error.code === "PL001" ? new Response(null, { status: 404, headers: NO_STORE }) : json({ error: "failed" }, 503);
    return json({ ok: true });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return json({ error: "failed" }, 503);
  }
}
