import { normalizeUsername, validateUsername } from "@pilla/shared";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { createRateLimiter, ipRule, RATE_LIMITS, RateLimitUnavailableError, secondsUntilWindowEnds } from "@/lib/auth/rate-limit";
import { clientNetworkFromHeaders } from "@/lib/auth/request";
import { logAuthError } from "@/lib/auth/result";
import { EnvironmentError } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

const unavailable = () => json({ error: { code: "UNAVAILABLE" } }, 503);

/**
 * GET /api/auth/username-available?username=... — username band emasligi (ro'yxatdan o'tish formasi uchun).
 *
 * Javob: `{ available: true }` yoki `{ available: false, reason }`, bu yerda `reason` — qoida buzilishi
 * kodi (`too_short`, `invalid_chars`, ...) yoki `taken`. Boshqa hech narsa qaytarilmaydi.
 * Bu manzil username bor-yo'qligini bildiradi (ro'yxatdan o'tishda bundan qochib bo'lmaydi), shuning uchun
 * bitta manzildan so'rovlar soni cheklangan (AUTH-11).
 */
export async function GET(request: NextRequest): Promise<Response> {
  await connection();

  const username = request.nextUrl.searchParams.get("username") ?? "";
  const formatError = validateUsername(username);
  if (formatError) return json({ available: false, reason: formatError });

  try {
    const admin = createSupabaseAdminClient();
    const { clientIp, ipLimitScale } = clientNetworkFromHeaders(request.headers);
    if (clientIp) {
      const byIp = ipRule(RATE_LIMITS.usernameCheckIp, ipLimitScale);
      const attempts = await createRateLimiter(admin).record(byIp, clientIp);
      if (attempts > byIp.limit) {
        const retryAfter = secondsUntilWindowEnds(byIp);
        return json({ error: { code: "RATE_LIMITED" } }, 429, { "Retry-After": String(retryAfter) });
      }
    }

    const { data, error, status } = await admin.rpc("username_available", { p_username: normalizeUsername(username) });
    if (error || typeof data !== "boolean") {
      logAuthError("username_available", { code: error?.code, status });
      return unavailable();
    }
    return json(data ? { available: true } : { available: false, reason: "taken" });
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) return unavailable();
    if (error instanceof EnvironmentError) {
      // Sozlama xatosi: nomi jurnalga yoziladi, javobda sabab yo'q.
      console.error(`[pilla-web] ${error.message}`);
      return unavailable();
    }
    throw error;
  }
}
