import type { ServerEnv } from "@/lib/env";

/**
 * Pochta (SMTP) sozlamasining to'liqligi va Gmail uchun maxsus qoidalar.
 *
 * Gmail SMTP (bepul variant): `smtp.gmail.com`, 465-port (`SMTP_SECURE=tls`) yoki 587-port (`starttls`), login — to'liq
 * Gmail manzili, parol — **App Password** (Google hisobida ikki bosqichli tasdiq yoqilgandan keyin yaratiladigan
 * 16 belgili parol). Oddiy Gmail paroli SMTP'da ishlamaydi va bu yerda ataylab rad etiladi: u server sirlariga tushib
 * qolsa butun Google hisobini ochadi. Gmail yuboruvchini login manziliga almashtiradi, shuning uchun `SMTP_FROM` shu
 * manzilni o'z ichiga olishi shart (masalan `PILLA <pilla.platforma@gmail.com>`).
 *
 * Xabarlarda faqat o'zgaruvchi nomi bo'ladi — qiymat (parol, manzil) hech qachon.
 */
export type MailProblem =
  | "SMTP_FROM"
  | "SMTP_USER"
  | "SMTP_PASSWORD"
  | "SMTP_PASSWORD_NOT_APP_PASSWORD"
  | "SMTP_FROM_NOT_GMAIL_USER"
  | "SMTP_SECURE_OFF_REMOTE";

const GMAIL_HOSTS = new Set(["smtp.gmail.com", "smtp.googlemail.com"]);
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "mailpit", "inbucket"]);

export function isGmailHost(host: string | undefined): boolean {
  return Boolean(host && GMAIL_HOSTS.has(host.trim().toLowerCase()));
}

/** App Password bo'sh joylar bilan ko'rsatiladi («abcd efgh ijkl mnop»); SMTP'ga bo'sh joysiz yuboriladi. */
export function normalizeSmtpPassword(host: string | undefined, password: string | undefined): string | undefined {
  if (password === undefined) return undefined;
  return isGmailHost(host) ? password.replace(/\s+/g, "") : password;
}

type MailEnv = Pick<ServerEnv, "SMTP_HOST" | "SMTP_PORT" | "SMTP_SECURE" | "SMTP_USER" | "SMTP_PASSWORD" | "SMTP_FROM">;

/** SMTP_HOST berilgan bo'lsa — qolgan sozlamalardagi muammolar ro'yxati (bo'sh ro'yxat — hammasi joyida). */
export function mailConfigProblems(env: MailEnv): MailProblem[] {
  if (!env.SMTP_HOST) return [];
  const problems: MailProblem[] = [];
  if (!env.SMTP_FROM) problems.push("SMTP_FROM");
  const host = env.SMTP_HOST.trim().toLowerCase();
  if (env.SMTP_SECURE === "off" && !LOCAL_HOSTS.has(host)) problems.push("SMTP_SECURE_OFF_REMOTE");
  if (isGmailHost(host)) {
    if (!env.SMTP_USER) problems.push("SMTP_USER");
    const password = normalizeSmtpPassword(host, env.SMTP_PASSWORD);
    if (!password) problems.push("SMTP_PASSWORD");
    else if (!/^[a-z]{16}$/i.test(password)) problems.push("SMTP_PASSWORD_NOT_APP_PASSWORD");
    if (env.SMTP_USER && env.SMTP_FROM && !env.SMTP_FROM.toLowerCase().includes(env.SMTP_USER.trim().toLowerCase())) {
      problems.push("SMTP_FROM_NOT_GMAIL_USER");
    }
  } else if (env.SMTP_USER && !env.SMTP_PASSWORD) {
    problems.push("SMTP_PASSWORD");
  }
  return problems;
}
