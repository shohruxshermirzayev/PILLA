"use server";

import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { EnvironmentError } from "@/lib/env";
import { allowNotificationsRequest, NOTIFICATIONS_RATE } from "@/lib/notifications/server";
import { isNotificationId, isSafeNotificationLink } from "@/lib/notifications/shared";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Bildirishnoma amallari (server actions — Next.js manba tekshiruvi bilan, CSRF'dan himoyalangan POST). Har biri
 * foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: faqat o'z bildirishnomasi belgilanadi.
 * JavaScript'siz ham ishlaydi (oddiy forma); natija manzil orqali ko'rsatiladi (`?read=1`, `?error=1`).
 */
const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};

async function session() {
  try {
    const client = await getSupabaseServerClient();
    const { data } = await client.auth.getClaims();
    const subject = data?.claims?.sub ? String(data.claims.sub) : null;
    if (!subject) return null;
    if (!(await allowNotificationsRequest(NOTIFICATIONS_RATE.write, subject)).ok) return null;
    return client;
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return null;
  }
}

/** Bildirishnomani ochish: o'qildi deb belgilanadi va u ko'rsatgan sahifaga o'tiladi (manzil bazadan, formadan emas). */
export async function openNotification(formData: FormData): Promise<void> {
  const locale = localeOf(formData);
  const id = formData.get("id");
  const back = getPathname({ href: "/notifications?error=1", locale });
  if (!isNotificationId(id)) redirect(back);
  const client = await session();
  if (!client) redirect(back);
  const marked = await client.rpc("notifications_mark_read", { p_id: id.toLowerCase() });
  if (marked.error) {
    if (marked.error.code !== "PL001") console.error(`[pilla-web] notifications.mark_read: ${String(marked.error.code).slice(0, 40)}`);
    redirect(back);
  }
  const { data } = await client.from("notifications").select("link").eq("id", id.toLowerCase()).maybeSingle();
  const link = data?.link;
  redirect(isSafeNotificationLink(link) ? getPathname({ href: link, locale }) : getPathname({ href: "/notifications", locale }));
}

/** Hammasini o'qilgan deb belgilash. */
export async function markAllNotificationsRead(formData: FormData): Promise<void> {
  const locale = localeOf(formData);
  const client = await session();
  if (!client) redirect(getPathname({ href: "/notifications?error=1", locale }));
  const { error } = await client.rpc("notifications_mark_read", { p_id: null });
  if (error) {
    console.error(`[pilla-web] notifications.mark_all: ${String(error.code).slice(0, 40)}`);
    redirect(getPathname({ href: "/notifications?error=1", locale }));
  }
  redirect(getPathname({ href: "/notifications?read=1", locale }));
}
