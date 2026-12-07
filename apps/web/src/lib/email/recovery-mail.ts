import "server-only";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { MailMessage } from "./mailer";

/**
 * Parolni tiklash xati foydalanuvchi tilida. Faqat matn (HTML yo'q). Havola `SITE_URL` dan yasaladi
 * (`lib/auth/email-recovery.ts`); xatda parol ham, kod ham yo'q — faqat bir martalik havola va foydalanuvchi nomi.
 */
export async function composeRecoveryMail(locale: Locale, data: { link: string; username: string }): Promise<MailMessage> {
  const t = await getTranslations({ locale, namespace: "Email.recovery" });
  return { to: "", subject: t("subject"), text: t("body", { link: data.link, username: data.username }) };
}
