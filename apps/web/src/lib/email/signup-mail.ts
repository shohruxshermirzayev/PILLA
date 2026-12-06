import "server-only";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { serverEnv } from "@/lib/env";
import type { MailMessage } from "./mailer";

/**
 * Ro'yxatdan o'tish xatlari foydalanuvchi tilida. Faqat matn (HTML yo'q): pochta dasturlarida bir xil ko'rinadi va
 * xatga begona belgilash kirib qolmaydi. Havola faqat `SITE_URL` dan — so'rov sarlavhalaridan emas.
 */
export async function composeSignupMail(locale: Locale, kind: "code" | "taken", data: { code?: string }): Promise<MailMessage> {
  const t = await getTranslations({ locale, namespace: "Email.signup" });
  const site = serverEnv().SITE_URL?.replace(/\/+$/, "");
  if (kind === "code") {
    return { to: "", subject: t("code.subject"), text: t("code.body", { code: data.code ?? "" }) };
  }
  const link = site ? `\n\n${t("taken.link", { url: `${site}/${locale}/login` })}` : "";
  return { to: "", subject: t("taken.subject"), text: `${t("taken.body")}${link}` };
}
