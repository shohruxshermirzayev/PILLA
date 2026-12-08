import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";
import { fetchWithTimeout } from "./fetch-timeout";
import { sessionCookieOptions } from "./session-cookie";

/**
 * Server tomonidagi Supabase mijozlari (D-30).
 *
 * Bu fayl faqat server kodidan import qilinadi (route handler, server action, server component).
 * Har bir so'rov uchun yangi mijoz yaratiladi: mijozni so'rovlar orasida bo'lishish mumkin emas.
 */

/** Cookie omboridan mijozga kerakli qism (Next.js `cookies()` shu shaklga mos). */
export interface CookieStore {
  getAll(): { name: string; value: string }[];
  set(name: string, value: string, options?: Record<string, unknown>): unknown;
}

/**
 * Foydalanuvchi seansi bilan ishlaydigan mijoz: so'rovlar kirgan foydalanuvchi nomidan ketadi va
 * bazada RLS amal qiladi. Seans cookie'da saqlanadi.
 *
 * Seansni `src/proxy.ts` yangilab turadi (`src/lib/supabase/session-refresh.ts`): server komponenti
 * cookie yoza olmaydi.
 */
export function createSupabaseServerClient(cookieStore: CookieStore): SupabaseClient {
  const env = serverEnv();
  return createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: sessionCookieOptions(),
    global: { fetch: fetchWithTimeout() },
    // Serverda qayta urinish (1+2+4 s) baza to'xtaganda sahifani faqat cho'zadi (audit M1): xato darhol qaytsin.
    db: { retry: false },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server komponenti ichida cookie yozib bo'lmaydi; bunday holatda seansni proxy yangilaydi.
        }
      },
    },
  });
}

/** Joriy so'rovning cookie'lari bilan `createSupabaseServerClient`. */
export async function getSupabaseServerClient(): Promise<SupabaseClient> {
  return createSupabaseServerClient(await cookies());
}

/**
 * Seanssiz (anonim) mijoz: foydalanuvchiga bog'liq bo'lmagan ochiq so'rovlar uchun, masalan
 * salomatlik tekshiruvi. Bazada `anon` roli nomidan ishlaydi.
 */
export function createSupabaseAnonClient(): SupabaseClient {
  const env = serverEnv();
  return createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchWithTimeout() },
    // Serverda qayta urinish (1+2+4 s) baza to'xtaganda sahifani faqat cho'zadi (audit M1): xato darhol qaytsin.
    db: { retry: false },
  });
}
