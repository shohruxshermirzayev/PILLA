import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { isSessionCookie } from "./lib/supabase/session-cookie";
import { refreshSession } from "./lib/supabase/session-refresh";

// Til prefiksi yo'q manzilni foydalanuvchi tiliga yo'naltiradi:
// / → /uz (yoki brauzer tiliga qarab /ru, /en).
const handleLocale = createMiddleware(routing);

/**
 * Har bir sahifa so'rovidan oldin: (1) seans yangilanadi, (2) til aniqlanadi.
 * Tartib muhim: seans avval yangilanadi va so'rovga yoziladi, shunda til vositasi sahifaga
 * yangilangan cookie'lar bilan uzatadi (`src/lib/supabase/session-refresh.ts`).
 */
export default async function proxy(request: NextRequest) {
  const applySession = await refreshSession(request);

  // Hisob sahifalari: seans umuman yo'q bo'lsa darhol kirish sahifasiga (tezkor tekshiruv). Asosiy
  // tekshiruv sahifaning o'zida va bazada: cookie bo'lishi seans haqiqiyligini anglatmaydi.
  const account = ACCOUNT_PATH.exec(request.nextUrl.pathname);
  if (account && !request.cookies.getAll().some((cookie) => isSessionCookie(cookie.name) && cookie.value !== "")) {
    const locale = routing.locales.find((candidate) => candidate.toLowerCase() === account[1]!.toLowerCase()) ?? routing.defaultLocale;
    return applySession(NextResponse.redirect(new URL(`/${locale}/login`, request.url)));
  }

  return applySession(handleLocale(request));
}

/** Hisob va Admin sahifalari: `/{til}/app`, `/{til}/admin` va ularning ichidagilar. */
const ACCOUNT_PATH = new RegExp(`^/(${routing.locales.join("|")})/(?:app|admin)(?:/|$)`, "i");

export const config = {
  // API, Next.js ichki fayllari va nuqtali manzillar (rasm, shrift, favicon) bundan mustasno.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
