import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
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
  return applySession(handleLocale(request));
}

export const config = {
  // API, Next.js ichki fayllari va nuqtali manzillar (rasm, shrift, favicon) bundan mustasno.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
