import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasLocale, type Locale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { loadMfaState, mfaSatisfied } from "@/lib/auth/mfa";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { type Capabilities, loadCapabilities } from "./server";

/**
 * P moduli sahifalarining kirish tekshiruvi. Kirmagan — kirish sahifasiga; hisob faol emas yoki TOTP yoqilgan, lekin
 * kod kiritilmagan — hisob sahifasiga (u yerda holat yoki kod ko'rsatiladi). Vakolat yo'q — "topilmadi".
 * Asosiy himoya bazada (RLS va funksiyalar); bu yerdagi tekshiruv foydalanuvchini to'g'ri sahifaga olib boradi.
 */
export interface ObservationAccess {
  locale: Locale;
  session: SupabaseClient;
  caps: Capabilities;
}

export type GuardResult = ObservationAccess | { unavailable: true; locale: Locale };

export async function requireObservationUser(requested: string, need: "student" | "editor" | "reviewer" = "student"): Promise<GuardResult> {
  await connection();
  const locale: Locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (error instanceof EnvironmentError) return { unavailable: true, locale };
    throw error;
  }
  const { data, error } = await session.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    if (error?.name === "AuthRetryableFetchError") return { unavailable: true, locale };
    redirect(getPathname({ href: "/login", locale }));
  }

  const { data: profile, error: profileError } = await session.from("profiles").select("status").eq("id", userId).maybeSingle();
  if (profileError) return { unavailable: true, locale };
  if (profile?.status !== "active") redirect(getPathname({ href: "/app", locale }));

  const caps = await loadCapabilities(session, String(userId));
  if (!caps) return { unavailable: true, locale };
  if (need !== "student") {
    const allowed = need === "editor" ? caps.canEdit : caps.canReview;
    if (!allowed) notFound();
    const roles = [caps.canManage ? "admin" : null, caps.canReview && !caps.canManage ? "expert" : null].filter((role): role is string => role !== null);
    const mfa = await loadMfaState(session, roles, typeof data?.claims?.aal === "string" ? data.claims.aal : null);
    if (!mfaSatisfied(mfa)) redirect(getPathname({ href: "/app", locale }));
  }
  return { locale, session, caps };
}
