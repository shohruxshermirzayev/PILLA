import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { EnvironmentError, serverEnv } from "@/lib/env";
import { fetchWithTimeout } from "./fetch-timeout";
import { isSessionCookie, sessionCookieOptions } from "./session-cookie";

/**
 * Seansni sahifa chizilishidan oldin yangilaydi (`src/proxy.ts` chaqiradi).
 *
 * Kirish tokeni qisqa muddatli; muddati o'tganda u yangilash tokeni bilan almashtiriladi va yangi
 * juftlik cookie'ga yozilishi kerak. Server komponenti cookie yoza olmaydi, yangilash tokeni esa bir
 * martalik — shuning uchun yangilash shu yerda, bir marta bajariladi:
 *   1. yangi qiymatlar so'rovning o'ziga yoziladi — shu so'rovdagi sahifa yangilangan seansni ko'radi;
 *   2. qaytarilgan funksiya ularni javobga yozadi — brauzer eski tokenni yangisiga almashtiradi.
 *
 * Seans cookie'si bo'lmagan so'rovda (ochiq sahifalar) hech narsa qilinmaydi: Supabase'ga murojaat yo'q.
 *
 * Bu yerda ruxsat tekshirilmaydi: kirishni har bir sahifa va amal o'zi, ma'lumot yonida tekshiradi,
 * ma'lumotni esa baza (RLS) himoya qiladi.
 */
export async function refreshSession(request: NextRequest): Promise<(response: NextResponse) => NextResponse> {
  const unchanged = (response: NextResponse) => response;
  if (!request.cookies.getAll().some((cookie) => isSessionCookie(cookie.name))) return unchanged;

  let env;
  try {
    env = serverEnv();
  } catch (error) {
    // Ishlab chiqish rejimida Supabase sozlanmagan bo'lishi mumkin: ochiq sahifalar baribir ishlaydi.
    if (error instanceof EnvironmentError) return unchanged;
    throw error;
  }

  const cookiesToWrite: { name: string; value: string; options: Record<string, unknown> }[] = [];
  const headersToWrite: Record<string, string> = {};
  const supabase = createServerClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: sessionCookieOptions(),
    global: { fetch: fetchWithTimeout() },
    // Serverda qayta urinish (1+2+4 s) baza to'xtaganda sahifani faqat cho'zadi (audit M1): xato darhol qaytsin.
    db: { retry: false },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies, headers) => {
        for (const { name, value, options } of cookies) {
          request.cookies.set(name, value);
          cookiesToWrite.push({ name, value, options });
        }
        // Cookie yozilgan javobni oraliq serverlar keshlamasligi kerak: aks holda bir foydalanuvchining
        // seansi boshqasiga berilishi mumkin.
        Object.assign(headersToWrite, headers);
      },
    },
  });

  // Tokenni tekshiradi; muddati o'tgan bo'lsa yangilaydi (yuqoridagi `setAll` chaqiriladi).
  // Auth'ga yetib bo'lmasa xato qaytadi, cookie'lar o'zgarmaydi: sahifa bu so'rovni kirilmagan deb ko'radi.
  await supabase.auth.getClaims();

  if (cookiesToWrite.length === 0) return unchanged;
  return (response) => {
    for (const { name, value, options } of cookiesToWrite) response.cookies.set(name, value, options);
    for (const [name, value] of Object.entries(headersToWrite)) response.headers.set(name, value);
    return response;
  };
}
