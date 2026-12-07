import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { json, NO_STORE } from "@/lib/observation/http";
import { allowPracticeRequest, PRACTICE_LIMITS } from "@/lib/practice/rate-limit";
import { isCrossSiteRequest } from "@/lib/practice/shared";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * GET /api/practice/export — talabaning o'z amaliyot ma'lumotlari (JSON): kundaliklar, darslar, javoblar, portfolio,
 * hisobot versiyalari, izohlar, fayllar ro'yxati, tasdiqlangan baho. Faqat o'ziniki (`pp_my_export`); audit yoziladi.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  if (isCrossSiteRequest(request.headers)) return json({ error: "forbidden" }, 403);
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowPracticeRequest(PRACTICE_LIMITS.export, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });
    const { data, error } = await session.rpc("pp_my_export");
    if (error) {
      if (error.code === "PL001") return new Response(null, { status: 404, headers: NO_STORE });
      console.error(`[pilla-web] practice.export: ${String(error.code).slice(0, 40)}`);
      return json({ error: "failed" }, 503);
    }
    return new Response(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="pilla-practice-${new Date().toISOString().slice(0, 10)}.json"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
