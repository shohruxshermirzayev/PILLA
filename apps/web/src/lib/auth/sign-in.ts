import { authIdentifier, normalizeUsername, PASSWORD_MAX_BYTES, utf8ByteLength, validateUsername } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ipRule, RATE_LIMITS, type RateLimiter, RateLimitUnavailableError, secondsUntilWindowEnds } from "./rate-limit";
import { type AuthResult, fail, logAuthError, succeed } from "./result";

/**
 * Username va parol bilan kirish (AUTH-06, AUTH-11; D-45).
 *
 * Username Supabase Auth identifikatoriga aylantiriladi — bazadan qidirilmaydi. Noto'g'ri parol va
 * mavjud bo'lmagan username uchun javob bir xil (`INVALID_CREDENTIALS`): bunday username bor-yo'qligini
 * javobdan aniqlab bo'lmaydi.
 *
 * Hisob holati (tasdiqlanmagan, bloklangan) bu yerda tekshirilmaydi: kirish muvaffaqiyatli bo'lgach
 * sahifa profilni o'qiydi va holatga mos ko'rinishni beradi. Ma'lumotni baza himoya qiladi (RLS).
 */
export interface SignInDeps {
  /** Foydalanuvchi seansi bilan ishlaydigan mijoz: muvaffaqiyatli kirishda seans cookie'ga yoziladi. */
  session: SupabaseClient;
  limiter: RateLimiter;
  clientIp: string | null;
  /** IP chegarasi ko'paytuvchisi (`clientNetworkFromHeaders`): umumiy tarmoq uchun. Berilmasa 1. */
  ipLimitScale?: number;
}

export interface SignedIn {
  userId: string;
}

export type SignInField = "username" | "password";

export async function signInWithUsername(
  deps: SignInDeps,
  raw: { username?: unknown; password?: unknown },
): Promise<AuthResult<SignedIn, SignInField>> {
  const usernameInput = typeof raw.username === "string" ? raw.username : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  const fields: Partial<Record<SignInField, string>> = {};
  if (usernameInput.trim() === "") fields.username = "required";
  if (password === "") fields.password = "required";
  if (Object.keys(fields).length > 0) return fail("INVALID_INPUT", { fields });

  const username = normalizeUsername(usernameInput);
  // Qoidaga mos kelmaydigan username yoki haddan uzun parol bilan hisob bo'lishi mumkin emas:
  // Auth'ga so'rov yuborilmaydi (keraksiz yuklama), javob esa odatdagidek.
  const impossible = validateUsername(username) !== null || utf8ByteLength(password) > PASSWORD_MAX_BYTES;

  const pair = deps.clientIp ? `${username}|${deps.clientIp}` : username;
  try {
    if (deps.clientIp) {
      const byIp = ipRule(RATE_LIMITS.signInIp, deps.ipLimitScale);
      const attempts = await deps.limiter.record(byIp, deps.clientIp);
      if (attempts > byIp.limit) {
        return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(byIp) });
      }
    }
    // Noto'g'ri urinishlar chegarasiga yetilgan bo'lsa, parol tekshirilmaydi ham — to'g'ri parol bilan ham.
    const [byAccount, byPair] = await Promise.all([
      deps.limiter.count(RATE_LIMITS.signInAccount, username),
      deps.limiter.count(RATE_LIMITS.signInPair, pair),
    ]);
    if (byPair >= RATE_LIMITS.signInPair.limit) {
      return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(RATE_LIMITS.signInPair) });
    }
    if (byAccount >= RATE_LIMITS.signInAccount.limit) {
      return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(RATE_LIMITS.signInAccount) });
    }

    if (!impossible) {
      const { data, error } = await deps.session.auth.signInWithPassword({ email: authIdentifier(username), password });
      if (!error && data.user) return succeed({ userId: data.user.id });

      if (error && error.code !== "invalid_credentials") {
        if (error.status === 429) return fail("RATE_LIMITED");
        const unavailable =
          error.name === "AuthRetryableFetchError" || error.status === undefined || error.status === 0 || error.status >= 500;
        if (unavailable) {
          logAuthError("sign_in.unavailable", error);
          return fail("UNAVAILABLE");
        }
        // Boshqa rad javoblari (masalan, hisob Auth darajasida to'xtatilgan) ham odatdagi javobni oladi:
        // sababi oshkor qilinmaydi.
        logAuthError("sign_in.rejected", error);
      }
    }

    await Promise.all([
      deps.limiter.record(RATE_LIMITS.signInAccount, username),
      deps.limiter.record(RATE_LIMITS.signInPair, pair),
    ]);
    return fail("INVALID_CREDENTIALS");
  } catch (error) {
    if (!(error instanceof RateLimitUnavailableError)) throw error;
    return fail("UNAVAILABLE");
  }
}
