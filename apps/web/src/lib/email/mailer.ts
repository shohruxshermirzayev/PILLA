import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { EnvironmentError, serverEnv } from "@/lib/env";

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

/** Pochta serveri sozlanganmi: sozlanmagan bo'lsa email tasdiqlash o'chiq (ro'yxatdan o'tish avvalgidek). */
export function mailConfigured(): boolean {
  return Boolean(serverEnv().SMTP_HOST);
}

let transporter: Transporter | undefined;

export function createMailer(): Mailer {
  const env = serverEnv();
  if (!env.SMTP_HOST) throw new EnvironmentError(["SMTP_HOST"]);
  if (!env.SMTP_FROM) throw new EnvironmentError(["SMTP_FROM"]);
  const mode = env.SMTP_SECURE ?? "starttls";
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT ?? (mode === "tls" ? 465 : 587),
    secure: mode === "tls",
    // STARTTLS bo'lmasa ulanish uziladi: kod shifrsiz kanaldan ketmaydi. `off` — faqat lokal Mailpit uchun.
    requireTLS: mode === "starttls",
    ignoreTLS: mode === "off",
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" } : undefined,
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
