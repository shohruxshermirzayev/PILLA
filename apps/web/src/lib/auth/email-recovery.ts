import { PASSWORD_MAX_BYTES, utf8ByteLength, validatePassword } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mailer, MailMessage } from "@/lib/email/mailer";
import { ipRule, RATE_LIMITS, type RateLimiter, type RateLimitRule, RateLimitUnavailableError, secondsUntilWindowEnds } from "./rate-limit";
import { type AuthFailure, type AuthResult, fail, logAuthError, succeed } from "./result";

/**
 * Parolni email orqali o'zi tiklash (AUTH-07; baza: supabase/migrations/20261130190000_email_tokens.sql,
 * 20261212100000_email_recovery_lookup.sql).
 *
 * 1. `requestEmailRecovery` — foydalanuvchi username yoki emailini kiritadi. Tasdiqlangan emailli faol hisob bo'lsa,
 *    baza bir martalik token beradi (1 soat, faqat xeshi saqlanadi) va unga havola yuboriladi. Javob hisob bor-yo'qligidan
 *    qat'i nazar bir xil: sahifadan kimning ro'yxatda borligini bilib bo'lmaydi.
 * 2. Havola: `{SITE_URL}/{til}/recover/email#token=…`. Token URL'ning `#` qismida: brauzer uni serverga, proksi
 *    jurnallariga va `Referer` sarlavhasiga yubormaydi; sahifa uni o'qib, URL'dan darhol olib tashlaydi.
 * 3. `completeEmailRecovery` — yangi parol tokenni ishlatishdan OLDIN tekshiriladi (zaif parol tokenni yoqmaydi), so'ng
 *    `consume_email_recovery` → parol yangilanadi → barcha seanslar tugatiladi.
 *
 * Havola faqat `SITE_URL` dan yasaladi (so'rovning `Host` sarlavhasidan emas): aks holda begona domenga havolali
 * «haqiqiy» xat yuborish mumkin bo'lardi. Pochta yoki `SITE_URL` sozlanmagan bo'lsa bu yo'l o'chiq va foydalanuvchiga
 * ochiq aytiladi (`EMAIL_UNAVAILABLE`) — «xat yuborildi» degan yolg'on xabar ko'rsatilmaydi.
 */
export type EmailRecoveryRequestField = "identifier";
export type EmailRecoveryCompleteField = "token" | "password" | "passwordConfirm";
export const EMAIL_RECOVERY_COMPLETE_FIELDS = ["token", "password", "passwordConfirm"] as const satisfies readonly EmailRecoveryCompleteField[];

const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
const IDENTIFIER_MAX = 254;

export interface EmailRecoveryRequestDeps {
  /** Maxfiy kalitli mijoz: token funksiyalari faqat `service_role` ga ochiq. */
  admin: SupabaseClient;
  limiter: RateLimiter;
  clientIp: string | null;
  /** IP chegarasi ko'paytuvchisi (`clientNetworkFromHeaders`): umumiy tarmoq uchun. Berilmasa 1. */
  ipLimitScale?: number;
  /** `null` — pochta sozlanmagan. */
  mailer: Mailer | null;
  /** Saytning ommaviy manzili (`SITE_URL`), oxirida `/` siz; `null` — sozlanmagan. */
  siteUrl: string | null;
  locale: string;
  compose: (data: { link: string; username: string }) => MailMessage | Promise<MailMessage>;
  /**
   * Xatni javobdan KEYIN yuborish (serverda Next.js `after()`). Javob mazmuni ham, vaqti ham hisob bor-yo'qligiga
   * va SMTP holatiga bog'liq bo'lmasligi uchun: aks holda «xat yuborilmadi» xatosi yoki sekin javob faqat mavjud
   * hisoblarda chiqib, kim ro'yxatda borligini oshkor qilardi.
   */
  defer: (task: () => Promise<void>) => void;
}

/** Hisoblagich: chegaraga yetilgan bo'lsa xato, ishlamasa — amal bajarilmaydi. `null` — davom etish mumkin. */
async function limit<Field extends string>(
  limiter: RateLimiter,
  rule: RateLimitRule,
  subject: string | null,
): Promise<AuthFailure<Field> | null> {
  if (!subject) return null;
  try {
    const attempts = await limiter.record(rule, subject);
    return attempts > rule.limit ? fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(rule) }) : null;
  } catch (error) {
    if (!(error instanceof RateLimitUnavailableError)) throw error;
    return fail("UNAVAILABLE");
  }
}

export function emailRecoveryLink(siteUrl: string, locale: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/${locale}/recover/email#token=${token}`;
}

export async function requestEmailRecovery(
  deps: EmailRecoveryRequestDeps,
  raw: { identifier: string },
): Promise<AuthResult<{ sent: true }, EmailRecoveryRequestField>> {
  if (!deps.mailer || !deps.siteUrl) return fail("EMAIL_UNAVAILABLE");

  const identifier = raw.identifier.trim().toLowerCase();
  if (identifier === "") return fail("INVALID_INPUT", { fields: { identifier: "required" } });
  if (identifier.length > IDENTIFIER_MAX) return fail("INVALID_INPUT", { fields: { identifier: "invalid" } });

  // Bitta manzildan va bitta hisobga (username/email) — mavjud-mavjud emasligidan qat'i nazar bir xil hisob:
  // chegara javobidan hisob borligini bilib bo'lmaydi; bir odamning pochtasiga xat yog'dirish ham cheklanadi.
  const byIp = await limit<EmailRecoveryRequestField>(deps.limiter, ipRule(RATE_LIMITS.emailRecoveryIp, deps.ipLimitScale), deps.clientIp);
  if (byIp) return byIp;
  const byAccount = await limit<EmailRecoveryRequestField>(deps.limiter, RATE_LIMITS.emailRecoveryAccount, identifier);
  if (byAccount) return byAccount;

  const { data, error, status } = await deps.admin.rpc("issue_email_recovery", { p_identifier: identifier });
  if (error) {
    logAuthError("email_recovery.issue", { code: error.code, status });
    return fail("UNAVAILABLE");
  }
  const row = (Array.isArray(data) ? data[0] : null) as { token: string; email: string } | null;
  if (row) {
    const { mailer, siteUrl } = deps;
    deps.defer(() => deliverRecoveryMail(deps.admin, mailer, deps.compose, emailRecoveryLink(siteUrl, deps.locale, row.token), row));
  }
  // Hisob bor-yo'qligidan va xat taqdiridan qat'i nazar bir xil javob.
  return succeed({ sent: true });
}

/** Fon vazifasi: xatoni faqat texnik kod bilan jurnalga yozadi (manzil, token va xat matni tushmaydi), tashlamaydi. */
async function deliverRecoveryMail(
  admin: SupabaseClient,
  mailer: Mailer,
  compose: EmailRecoveryRequestDeps["compose"],
  link: string,
  row: { token: string; email: string },
): Promise<void> {
  try {
    const { data: username, error } = await admin.rpc("email_recovery_username", { p_token: row.token });
    if (error || typeof username !== "string") {
      logAuthError("email_recovery.lookup", { code: error?.code ?? "missing" });
      return;
    }
    const message = await compose({ link, username });
    await mailer.send({ ...message, to: row.email });
  } catch (mailError) {
    logAuthError("email_recovery.mail_failed", { code: (mailError as { code?: string }).code ?? "send" });
  }
}

export interface EmailRecoveryCompleteDeps {
  admin: SupabaseClient;
  limiter: RateLimiter;
  clientIp: string | null;
  /** IP chegarasi ko'paytuvchisi (`clientNetworkFromHeaders`): umumiy tarmoq uchun. Berilmasa 1. */
  ipLimitScale?: number;
}

export async function completeEmailRecovery(
  deps: EmailRecoveryCompleteDeps,
  raw: Partial<Record<EmailRecoveryCompleteField, unknown>>,
): Promise<AuthResult<{ userId: string }, EmailRecoveryCompleteField>> {
  const str = (value: unknown) => (typeof value === "string" ? value : "");
  const token = str(raw.token).trim().toLowerCase();
  const password = str(raw.password);
  const confirm = str(raw.passwordConfirm);

  const fields: Partial<Record<EmailRecoveryCompleteField, string>> = {};
  if (password === "") fields.password = "required";
  if (confirm === "") fields.passwordConfirm = "required";
  if (!fields.password && utf8ByteLength(password) > PASSWORD_MAX_BYTES) fields.password = "too_long";
  // Username'siz qoidalar (uzunlik, keng tarqalgan parollar) — bazaga murojaatsiz, darhol.
  if (!fields.password) {
    const basic = validatePassword(password);
    if (basic) fields.password = basic;
  }
  if (!fields.password && !fields.passwordConfirm && confirm !== password) fields.passwordConfirm = "mismatch";
  if (Object.keys(fields).length > 0) return fail("INVALID_INPUT", { fields });

  const byIp = await limit<EmailRecoveryCompleteField>(deps.limiter, ipRule(RATE_LIMITS.emailRecoveryCompleteIp, deps.ipLimitScale), deps.clientIp);
  if (byIp) return byIp;
  // Shakli noto'g'ri token bazaga bormaydi; javob «havola yaroqsiz» bilan bir xil.
  if (!TOKEN_PATTERN.test(token)) return fail("RECOVERY_LINK_INVALID");

  const lookup = await deps.admin.rpc("email_recovery_username", { p_token: token });
  if (lookup.error) {
    logAuthError("email_recovery.lookup", { code: lookup.error.code, status: lookup.status });
    return fail("UNAVAILABLE");
  }
  if (typeof lookup.data !== "string") return fail("RECOVERY_LINK_INVALID");

  const weak = validatePassword(password, { username: lookup.data });
  if (weak) return fail("INVALID_INPUT", { fields: { password: weak } });

  const consumed = await deps.admin.rpc("consume_email_recovery", { p_token: token });
  if (consumed.error) {
    logAuthError("email_recovery.consume", { code: consumed.error.code, status: consumed.status });
    return fail("UNAVAILABLE");
  }
  const userId = typeof consumed.data === "string" ? consumed.data : null;
  if (!userId) return fail("RECOVERY_LINK_INVALID");

  const { error: updateError } = await deps.admin.auth.admin.updateUserById(userId, { password });
  if (updateError) {
    logAuthError("email_recovery.update_password", updateError);
    return fail("UNAVAILABLE");
  }
  let revoked = await deps.admin.rpc("revoke_user_sessions", { p_user_id: userId });
  if (revoked.error) revoked = await deps.admin.rpc("revoke_user_sessions", { p_user_id: userId });
  if (revoked.error) logAuthError("email_recovery.revoke_sessions", { code: revoked.error.code, status: revoked.status });

  return succeed({ userId });
}
