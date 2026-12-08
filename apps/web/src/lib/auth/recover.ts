import { normalizeUsername, PASSWORD_MAX_BYTES, utf8ByteLength, validatePassword, validateUsername } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ipRule, RATE_LIMITS, type RateLimiter, RateLimitUnavailableError, secondsUntilWindowEnds } from "./rate-limit";
import { type AuthResult, fail, logAuthError, succeed } from "./result";

/**
 * Parolni tiklash kodi bilan yangilash (AUTH-07, BR-06; D-56).
 *
 * Admin foydalanuvchi uchun bir martalik kod yaratadi (`create_recovery_code`); foydalanuvchi username, kod va
 * yangi parol bilan parolni o'zi o'rnatadi. Kod bazada faqat xesh: to'g'ri, eskirmagan va ishlatilmagan bo'lsagina
 * `consume_recovery_code` foydalanuvchi kalitini qaytaradi. Parol o'zgargach barcha seanslar tugatiladi.
 *
 * Noto'g'ri kod, mavjud bo'lmagan username, eskirgan yoki ishlatilgan kod uchun javob bir xil (`INVALID_RECOVERY`).
 * Parol kod ishlatilishidan OLDIN tekshiriladi: zaif parol kodni yoqib yubormaydi.
 */
export interface RecoverDeps {
  /** Maxfiy kalitli mijoz: kodni ishlatish, parolni o'zgartirish va seanslarni tugatish faqat serverga ochilgan. */
  admin: SupabaseClient;
  limiter: RateLimiter;
  clientIp: string | null;
  /** IP chegarasi ko'paytuvchisi (`clientNetworkFromHeaders`): umumiy tarmoq uchun. Berilmasa 1. */
  ipLimitScale?: number;
}

export type RecoverField = "username" | "code" | "password" | "passwordConfirm";
export const RECOVER_FIELDS = ["username", "code", "password", "passwordConfirm"] as const satisfies readonly RecoverField[];

/** Kod 12 belgi (harf va raqam); ajratuvchilar va registr e'tiborga olinmaydi. */
const CODE_LENGTH = 12;

export async function recoverPassword(
  deps: RecoverDeps,
  raw: Partial<Record<RecoverField, unknown>>,
): Promise<AuthResult<{ userId: string }, RecoverField>> {
  const str = (value: unknown) => (typeof value === "string" ? value : "");
  const usernameInput = str(raw.username);
  const code = str(raw.code);
  const password = str(raw.password);
  const confirm = str(raw.passwordConfirm);

  const fields: Partial<Record<RecoverField, string>> = {};
  if (usernameInput.trim() === "") fields.username = "required";
  if (code.trim() === "") fields.code = "required";
  if (password === "") fields.password = "required";
  if (confirm === "") fields.passwordConfirm = "required";
  const username = normalizeUsername(usernameInput);
  if (!fields.password) {
    const error = validatePassword(password, { username });
    if (error) fields.password = error;
  }
  if (!fields.password && !fields.passwordConfirm && confirm !== password) fields.passwordConfirm = "mismatch";
  if (Object.keys(fields).length > 0) return fail("INVALID_INPUT", { fields });

  // Qoidaga mos kelmaydigan username yoki shaklan noto'g'ri kod bilan hisob/kod bo'lishi mumkin emas:
  // bazaga murojaat qilinmaydi, javob esa odatdagidek (urinish baribir hisoblanadi).
  const impossible =
    validateUsername(username) !== null ||
    code.replace(/[^A-Za-z0-9]/g, "").length !== CODE_LENGTH ||
    utf8ByteLength(password) > PASSWORD_MAX_BYTES;

  try {
    if (deps.clientIp) {
      const byIp = ipRule(RATE_LIMITS.recoverIp, deps.ipLimitScale);
      const attempts = await deps.limiter.record(byIp, deps.clientIp);
      if (attempts > byIp.limit) {
        return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(byIp) });
      }
    }
    // Noto'g'ri urinishlar chegarasiga yetilgan bo'lsa, kod tekshirilmaydi ham — to'g'ri kod bilan ham.
    if ((await deps.limiter.count(RATE_LIMITS.recoverAccount, username)) >= RATE_LIMITS.recoverAccount.limit) {
      return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(RATE_LIMITS.recoverAccount) });
    }

    let userId: string | null = null;
    if (!impossible) {
      const { data, error, status } = await deps.admin.rpc("consume_recovery_code", { p_username: username, p_code: code });
      if (error) {
        logAuthError("recover.consume", { code: error.code, status });
        return fail("UNAVAILABLE");
      }
      userId = typeof data === "string" ? data : null;
    }
    if (!userId) {
      await deps.limiter.record(RATE_LIMITS.recoverAccount, username);
      return fail("INVALID_RECOVERY");
    }

    const { error: updateError } = await deps.admin.auth.admin.updateUserById(userId, { password });
    if (updateError) {
      // Kod allaqachon ishlatilgan: foydalanuvchi Admindan yangi kod so'raydi.
      logAuthError("recover.update_password", updateError);
      return fail("UNAVAILABLE");
    }

    // Eski seanslar tugatiladi (hisob xavf ostida bo'lgan bo'lishi mumkin). Yangi parol o'rnatilgan, shuning
    // uchun muvaffaqiyatsizlik foydalanuvchiga xato qilib ko'rsatilmaydi, lekin jurnalga yoziladi.
    let revoked = await deps.admin.rpc("revoke_user_sessions", { p_user_id: userId });
    if (revoked.error) revoked = await deps.admin.rpc("revoke_user_sessions", { p_user_id: userId });
    if (revoked.error) logAuthError("recover.revoke_sessions", { code: revoked.error.code, status: revoked.status });

    return succeed({ userId });
  } catch (error) {
    if (!(error instanceof RateLimitUnavailableError)) throw error;
    return fail("UNAVAILABLE");
  }
}
