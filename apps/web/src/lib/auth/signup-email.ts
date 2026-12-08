import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mailer, MailMessage } from "@/lib/email/mailer";
import { ipRule, RATE_LIMITS, type RateLimiter, type RateLimitRule, RateLimitUnavailableError, secondsUntilWindowEnds } from "./rate-limit";
import { emailAddress } from "./registration-schema";
import { type AuthFailure, type AuthResult, fail, logAuthError, succeed } from "./result";

/**
 * Ro'yxatdan o'tishda emailni bir martalik kod bilan tasdiqlash (supabase/migrations/20261208100000_signup_email_codes.sql).
 *
 * 1. `requestSignupCode` — 6 raqamli kod bazada yaratiladi (faqat xeshi saqlanadi, 10 daqiqa) va emailga yuboriladi.
 *    Email allaqachon hisobga biriktirilgan bo'lsa kod o'rniga «hisobingiz bor» xati ketadi, javob esa bir xil:
 *    sahifadan qaysi email ro'yxatda borligini bilib bo'lmaydi.
 * 2. `verifySignupCode` — to'g'ri kod bir martalik chiptaga (30 daqiqa) almashadi; 5 noto'g'ri urinishdan keyin kod yopiladi.
 * 3. Ariza (`create_registration`) chiptani shu tranzaksiyada iste'mol qiladi va emailni tasdiqlangan holda yozadi.
 *
 * Chegaralar: bitta email — 60 soniyada bitta, soatiga 5 ta kod (bazada); bitta IP — soatiga 20 ta so'rov va 15 daqiqada
 * 30 ta tekshiruv (bu yerda).
 */
export type SignupEmailField = "email" | "code";

export interface SignupEmailDeps {
  /** Maxfiy kalitli mijoz: kod funksiyalari faqat `service_role` ga ochiq. */
  admin: SupabaseClient;
  limiter: RateLimiter;
  clientIp: string | null;
  /** IP chegarasi ko'paytuvchisi (`clientNetworkFromHeaders`): umumiy tarmoq uchun. Berilmasa 1. */
  ipLimitScale?: number;
  mailer: Mailer;
  /** Xat matnlari foydalanuvchi tilida (amal tayyorlaydi). */
  compose: (kind: "code" | "taken", data: { code?: string }) => MailMessage | Promise<MailMessage>;
}

const CODE_PATTERN = /^[0-9]{6}$/;

/** Bo'sh joy va chiziqchalarsiz raqamlar: «123 456» va «123-456» ham qabul qilinadi. */
export function normalizeSignupCode(raw: string): string {
  return raw.replace(/[\s-]/g, "");
}

export function parseSignupEmail(raw: string): AuthResult<string, SignupEmailField> {
  if (raw.trim() === "") return fail("INVALID_INPUT", { fields: { email: "required" } });
  const parsed = emailAddress.safeParse(raw);
  if (!parsed.success) return fail("INVALID_INPUT", { fields: { email: parsed.error.issues[0]?.message === "too_long" ? "too_long" : "invalid" } });
  return succeed(parsed.data);
}

/** IP bo'yicha chegara; hisoblagich ishlamasa amal bajarilmaydi. `null` — davom etish mumkin. */
async function limitByIp(
  deps: Pick<SignupEmailDeps, "limiter" | "clientIp" | "ipLimitScale">,
  baseRule: RateLimitRule,
): Promise<AuthFailure<SignupEmailField> | null> {
  if (!deps.clientIp) return null;
  const rule = ipRule(baseRule, deps.ipLimitScale);
  try {
    const attempts = await deps.limiter.record(rule, deps.clientIp);
    if (attempts > rule.limit) return fail("RATE_LIMITED", { retryAfterSeconds: secondsUntilWindowEnds(rule) });
    return null;
  } catch (error) {
    if (!(error instanceof RateLimitUnavailableError)) throw error;
    return fail("UNAVAILABLE");
  }
}

interface IssueRow {
  status: "sent" | "throttled" | "taken" | "invalid";
  code: string | null;
  retry_after: number | null;
}

export async function requestSignupCode(deps: SignupEmailDeps, raw: { email: string }): Promise<AuthResult<{ email: string }, SignupEmailField>> {
  const parsed = parseSignupEmail(raw.email);
  if (!parsed.ok) return parsed;
  const email = parsed.value;

  const limited = await limitByIp(deps, RATE_LIMITS.signupEmailIp);
  if (limited) return limited;

  const { data, error, status } = await deps.admin.rpc("signup_email_issue", { p_email: email });
  const row = (Array.isArray(data) ? data[0] : null) as IssueRow | null;
  if (error || !row) {
    logAuthError("signup.issue", { code: error?.code, status });
    return fail("UNAVAILABLE");
  }

  switch (row.status) {
    case "invalid":
      return fail("INVALID_INPUT", { fields: { email: "invalid" } });
    case "throttled":
      return fail("RATE_LIMITED", { retryAfterSeconds: row.retry_after ?? 60 });
    case "sent":
    case "taken": {
      // «Band» email egasiga kod emas, «hisobingiz bor» xati ketadi; sahifadagi javob ikkala holatda bir xil.
      const message = await deps.compose(row.status === "sent" ? "code" : "taken", { code: row.code ?? undefined });
      try {
        await deps.mailer.send({ ...message, to: email });
      } catch (mailError) {
        logAuthError("signup.mail_failed", { code: (mailError as { code?: string }).code ?? "send" });
        return fail("UNAVAILABLE");
      }
      return succeed({ email });
    }
  }
}

interface VerifyRow {
  status: "ok" | "wrong" | "expired" | "locked";
  ticket: string | null;
  attempts_left: number | null;
}

export async function verifySignupCode(
  deps: Omit<SignupEmailDeps, "mailer" | "compose">,
  raw: { email: string; code: string },
): Promise<AuthResult<{ ticket: string }, SignupEmailField>> {
  const parsed = parseSignupEmail(raw.email);
  if (!parsed.ok) return parsed;
  const code = normalizeSignupCode(raw.code);
  // Shakli noto'g'ri kod bazaga bormaydi va urinish hisoblanmaydi.
  if (code === "") return fail("INVALID_INPUT", { fields: { code: "required" } });
  if (!CODE_PATTERN.test(code)) return fail("INVALID_INPUT", { fields: { code: "invalid" } });

  const limited = await limitByIp(deps, RATE_LIMITS.signupVerifyIp);
  if (limited) return limited;

  const { data, error, status } = await deps.admin.rpc("signup_email_verify", { p_email: parsed.value, p_code: code });
  const row = (Array.isArray(data) ? data[0] : null) as VerifyRow | null;
  if (error || !row) {
    logAuthError("signup.verify", { code: error?.code, status });
    return fail("UNAVAILABLE");
  }
  switch (row.status) {
    case "ok":
      return row.ticket ? succeed({ ticket: row.ticket }) : fail("INTERNAL");
    case "wrong":
      return fail("INVALID_INPUT", { fields: { code: "wrong" }, attemptsLeft: row.attempts_left ?? 0 });
    case "expired":
      return fail("INVALID_INPUT", { fields: { code: "expired" } });
    case "locked":
      return fail("INVALID_INPUT", { fields: { code: "locked" } });
  }
}

/** Chipta hali amal qiladimi: tasdiqlangan email yoki `null` (yo'q, eskirgan, ishlatilgan). */
export async function signupTicketEmail(admin: SupabaseClient, ticket: string): Promise<string | null> {
  if (!/^[0-9a-f]{64}$/.test(ticket)) return null;
  const { data, error } = await admin.rpc("signup_ticket_email", { p_ticket: ticket });
  if (error) {
    logAuthError("signup.ticket", { code: error.code });
    return null;
  }
  return typeof data === "string" ? data : null;
}
