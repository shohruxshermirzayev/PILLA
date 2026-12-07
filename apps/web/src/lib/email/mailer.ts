import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { EnvironmentError, serverEnv } from "@/lib/env";
import { mailConfigProblems, normalizeSmtpPassword } from "./mail-config";

/**
 * Xat yuborish (SMTP). Faqat serverda: pochta paroli brauzerga chiqmaydi.
 *
 * Xatning matni chaqiruvchida tayyorlanadi; bu modul faqat yetkazadi. Kim va nima uchun yuborgani jurnalga
 * yozilmaydi (manzil — shaxsiy ma'lumot, docs/SECURITY_AND_PRIVACY.md §1).
 */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/**
 * Pochta serveri to'liq va to'g'ri sozlanganmi. Sozlanmagan bo'lsa email tasdiqlash va email orqali tiklash o'chiq —
 * foydalanuvchiga «xat yuborildi» deyilmaydi. Chala sozlama (masalan Gmail'da App Password o'rniga oddiy parol) ham
 * «sozlanmagan» hisoblanadi; nomlari server jurnaliga bir marta yoziladi.
 */
export function mailConfigured(): boolean {
  const env = serverEnv();
  if (!env.SMTP_HOST) return false;
  const problems = mailConfigProblems(env);
  if (problems.length > 0) {
    warnOnce(problems.join(", "));
    return false;
  }
  return true;
}

let warned = false;
function warnOnce(problems: string): void {
  if (warned) return;
  warned = true;
  console.error(`[pilla-web] Pochta sozlamasi to'liq emas (${problems}): email yuborish o'chirilgan. Namuna: .env.example`);
}

let transporter: Transporter | undefined;

export function createMailer(): Mailer {
  const env = serverEnv();
  if (!env.SMTP_HOST) throw new EnvironmentError(["SMTP_HOST"]);
  const problems = mailConfigProblems(env);
  if (problems.length > 0) throw new EnvironmentError(problems);
  if (!env.SMTP_FROM) throw new EnvironmentError(["SMTP_FROM"]);
  const mode = env.SMTP_SECURE ?? "starttls";
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? (mode === "tls" ? 465 : 587),
    secure: mode === "tls",
    // STARTTLS bo'lmasa ulanish uziladi: kod shifrsiz kanaldan ketmaydi. `off` — faqat lokal Mailpit uchun.
    requireTLS: mode === "starttls",
    ignoreTLS: mode === "off",
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: normalizeSmtpPassword(env.SMTP_HOST, env.SMTP_PASSWORD) ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  const from = env.SMTP_FROM;
  const active = transporter;
  return {
    async send(message) {
      await active.sendMail({ from, to: message.to, subject: message.subject, text: message.text, html: message.html });
    },
  };
}
