import type { SupabaseClient } from "@supabase/supabase-js";
import type { CookieStore } from "@/lib/supabase/server";
import { isSessionCookie, sessionCookieOptions } from "@/lib/supabase/session-cookie";
import { logAuthError } from "./result";

/**
 * Chiqish: joriy seans Auth'da tugatiladi (yangilash tokeni bekor bo'ladi) va cookie'lar o'chiriladi.
 *
 * Auth'ga yetib bo'lmasa ham foydalanuvchi shu brauzerda tizimdan chiqadi: cookie'lar baribir o'chiriladi.
 * "Chiqish" bosilgandan keyin seans ochiq qolishi mumkin emas.
 */
export async function signOut(session: SupabaseClient, cookieStore: CookieStore): Promise<void> {
  // "local" — faqat shu seans; foydalanuvchining boshqa qurilmalardagi seanslari ochiq qoladi.
  const { error } = await session.auth.signOut({ scope: "local" });
  if (error) logAuthError("sign_out.remote_failed", error);
  clearSessionCookies(cookieStore);
}

/** Seansga tegishli barcha cookie'larni (bo'laklari bilan) o'chiradi. */
export function clearSessionCookies(cookieStore: CookieStore): void {
  // Cookie yozilgandagi sozlamalar bilan o'chiriladi: aks holda brauzer uni boshqa cookie deb hisoblaydi.
  const { httpOnly, secure, sameSite, path } = sessionCookieOptions();
  for (const { name } of cookieStore.getAll()) {
    if (isSessionCookie(name)) cookieStore.set(name, "", { httpOnly, secure, sameSite, path, maxAge: 0 });
  }
}
