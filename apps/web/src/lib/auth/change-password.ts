import { PASSWORD_MAX_BYTES, utf8ByteLength, validatePassword } from "@pilla/shared";
import { RATE_LIMITS, type RateLimiter, RateLimitUnavailableError, secondsUntilWindowEnds } from "./rate-limit";
import { type AuthResult, fail, logAuthError, succeed } from "./result";

/**
 * Kirgan foydalanuvchi parolini o'zi almashtiradi (hisob sahifasi).
 *
 * - Joriy parol qayta tekshiriladi: ochiq qolgan yoki o'g'irlangan seans bilan parolni almashtirib bo'lmasin.
 *   Noto'g'ri joriy parol urinishlari hisob bo'yicha cheklanadi (15 daqiqada 5 ta).
 * - Yangi parol loyiha qoidasi bilan tekshiriladi, ikki marta kiritiladi va joriy paroldan farq qiladi.
 * - Ikki bosqichli kirish talab qilinadigan hisobda (Admin, Expert) faqat shu bosqichdan o'tgan seans parolni
 *   almashtira oladi — bu shart chaqiruvchi tomonda (server amali) tekshiriladi va `assuranceOk` bilan beriladi.
 * - Muvaffaqiyatdan keyin hisobning boshqa seanslari tugatiladi (joriy seans qoladi). Ularning qisqa muddatli tokeni
 *   o'z muddatigacha imzo bo'yicha qabul qilinadi, lekin yangilanmaydi va rolga bog'liq ruxsatlar darhol yo'qoladi.
 *
 * Parolni Supabase Auth xeshlab saqlaydi; bu kod parolni hech qayerga yozmaydi.
 */
export type ChangePasswordField = "currentPassword" | "password" | "passwordConfirm";
export const CHANGE_PASSWORD_FIELDS = ["currentPassword", "password", "passwordConfirm"] as const satisfies readonly ChangePasswordField[];

export interface ChangePasswordDeps {
  limiter: RateLimiter;
  /** Joriy parol to'g'rimi (alohida, vaqtinchalik seans bilan; tekshiruv seansi darhol yopiladi). */
  verifyPassword(password: string): Promise<"ok" | "invalid" | "unavailable">;
  /** Yangi parolni o'rnatish. */
  updatePassword(password: string): Promise<boolean>;
  /** Shu hisobning boshqa seanslarini tugatish (joriy seans qoladi). */
  endOtherSessions(): Promise<boolean>;
}

export async function changePassword(
  deps: ChangePasswordDeps,
  user: { id: string; username: string },
  raw: Partial<Record<ChangePasswordField, unknown>>,
): Promise<AuthResult<{ otherSessionsEnded: boolean }, ChangePasswordField>> {
  const str = (value: unknown) => (typeof value === "string" ? value : "");
  const current = str(raw.currentPassword);
  const password = str(raw.password);
  const confirm = str(raw.passwordConfirm);

  const fields: Partial<Record<ChangePasswordField, string>> = {};
  if (current === "") fields.currentPassword = "required";
  if (password === "") fields.password = "required";
  if (confirm === "") fields.passwordConfirm = "required";
  if (!fields.password) {
    const error = validatePassword(password, { username: user.username });
    if (error) fields.password = error;
    else if (password === current) fields.password = "same_as_current";
  }
  if (!fields.password && !fields.passwordConfirm && confirm !== password) fields.passwordConfirm = "mismatch";
  if (Object.keys(fields).length > 0) return fail("INVALID_INPUT", { fields });

  try {
    // Chegaraga yetilgan bo'lsa joriy parol tekshirilmaydi ham — to'g'ri parol bilan ham.
    if ((await deps.limiter.count(RATE_LIMITS.changePasswordAccount, user.id)) >= RATE_LIMITS.changePasswordAccount.limit) {
      return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(RATE_LIMITS.changePasswordAccount) });
    }
    // Haddan uzun joriy parol bilan hisob bo'lishi mumkin emas: Auth'ga yuborilmaydi, urinish baribir hisoblanadi.
    const verdict = utf8ByteLength(current) > PASSWORD_MAX_BYTES ? "invalid" : await deps.verifyPassword(current);
    if (verdict === "unavailable") return fail("UNAVAILABLE");
    if (verdict === "invalid") {
      await deps.limiter.record(RATE_LIMITS.changePasswordAccount, user.id);
      return fail("INVALID_INPUT", { fields: { currentPassword: "invalid_current" } });
    }

    if (!(await deps.updatePassword(password))) return fail("UNAVAILABLE");
    // Parol allaqachon o'zgargan: boshqa seanslarni tugatib bo'lmasa, foydalanuvchiga xato ko'rsatilmaydi (jurnalga yoziladi).
    const otherSessionsEnded = await deps.endOtherSessions();
    if (!otherSessionsEnded) logAuthError("change_password.end_other_sessions");
    return succeed({ otherSessionsEnded });
  } catch (error) {
    if (!(error instanceof RateLimitUnavailableError)) throw error;
    return fail("UNAVAILABLE");
  }
}
