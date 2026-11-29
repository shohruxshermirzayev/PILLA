import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Til prefiksi yo'q manzilni foydalanuvchi tiliga yo'naltiradi:
// / → /uz (yoki brauzer tiliga qarab /ru, /en).
export default createMiddleware(routing);

export const config = {
  // API, Next.js ichki fayllari va nuqtali manzillar (rasm, shrift, favicon) bundan mustasno.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
