import { hasLocale, type Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { StatusPanel } from "@/components/account/account-sections";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { type AdminAccess, checkAdminAccess } from "@/lib/admin";

/**
 * Admin sahifalarining kirish tekshiruvi. Kirilmagan — kirish sahifasiga; Admin emas — "topilmadi"
 * (bo'lim mavjudligi oshkor qilinmaydi); ikki bosqichli kirishdan o'tmagan — hisob sahifasiga (u yerda
 * kod so'raladi). Asosiy himoya bazada: Admin ma'lumoti faqat shu shartlar bajarilganda qaytadi.
 */
export async function requireAdmin(requested: string): Promise<{ locale: Locale; access: Extract<AdminAccess, { kind: "ok" }> } | { unavailable: true; locale: Locale }> {
  const locale: Locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const access = await checkAdminAccess();
  if (access.kind === "signed_out") redirect(getPathname({ href: "/login", locale }));
  if (access.kind === "needs_mfa") redirect(getPathname({ href: "/app", locale }));
  if (access.kind === "forbidden") notFound();
  if (access.kind === "unavailable") return { unavailable: true, locale };
  return { locale, access };
}

export async function AdminUnavailable() {
  const t = await getTranslations("Account");
  return <StatusPanel tone="stopped" title={t("metaTitle")} body={t("unavailable")} />;
}
