import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSecretKey, serverEnv } from "@/lib/env";
import { fetchWithTimeout } from "./fetch-timeout";

/**
 * Maxfiy kalitli Supabase mijozi (D-30). Bazada `service_role` nomidan ishlaydi va RLS'ni chetlab o'tadi.
 *
 * Faqat quyidagilar uchun:
 *   - Supabase Auth'da hisob yaratish va o'chirish (ochiq ro'yxatdan o'tish o'chiq, D-31);
 *   - faqat serverga ochilgan baza funksiyalari: `create_registration`, `username_available`,
 *     `orphan_auth_user_id`, `rate_limit_hit`.
 * Jadvallarga bu mijoz ham to'g'ridan-to'g'ri kira olmaydi: `service_role` ga jadval huquqi berilmagan.
 *
 * Bu fayl brauzer kodiga import qilinsa yig'ish xato bilan to'xtaydi (`server-only`). Mijoz hech qachon
 * foydalanuvchi kiritgan so'rovni "o'zicha" bajarish uchun ishlatilmaydi va so'rovlar orasida saqlanmaydi.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  return createClient(serverEnv().SUPABASE_URL, requireSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchWithTimeout() },
    // Serverda qayta urinish (1+2+4 s) baza to'xtaganda sahifani faqat cho'zadi (audit M1): xato darhol qaytsin.
    db: { retry: false },
  });
}
