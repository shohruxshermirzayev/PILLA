/**
 * Seans cookie'sining nomi va sozlamasi. Bu faylda Next.js'ga bog'liqlik yo'q: uni proxy, server
 * mijozlari va chiqish amali birdek ishlatadi.
 */
import { sessionCookieScope } from "@/lib/env";

/**
 * Seans cookie'sining nomi. Belgilangan nom: standart nom Supabase manzilidan yasaladi va ichki server
 * nomini brauzerga oshkor qiladi. Katta seans bir nechta bo'lakka bo'linadi: `pilla-session.0`, `.1`, ...
 */
export const SESSION_COOKIE_NAME = "pilla-session";

/**
 * Joriy muhitdagi seans cookie'sining nomi: odatda `pilla-session`; `SESSION_COOKIE_SCOPE` berilsa (faqat lokal va
 * sinov muhitlari) — `pilla-<doira>-session`. Nom `pilla-session` bilan boshlanmaydi: aks holda asosiy muhit uni
 * o'z cookie'si (`pilla-session-code-verifier` kabi) deb hisoblardi.
 */
export function sessionCookieName(): string {
  const scope = sessionCookieScope();
  return scope ? `pilla-${scope}-session` : SESSION_COOKIE_NAME;
}

/**
 * Seans cookie'larining sozlamasi (docs/API_SPECIFICATION.md §2: HttpOnly cookie).
 *
 * - `httpOnly`: brauzerdagi skript seans tokenini o'qiy olmaydi. Brauzerda Supabase mijozi yo'q —
 *   barcha so'rovlar server orqali, shuning uchun tokenga u yerda ehtiyoj ham yo'q.
 * - `secure`: ishchi rejimda cookie faqat HTTPS orqali yuboriladi.
 * - `sameSite: "lax"`: boshqa saytdan yuborilgan POST so'roviga cookie qo'shilmaydi.
 */
export function sessionCookieOptions(): { name: string; httpOnly: true; secure: boolean; sameSite: "lax"; path: "/" } {
  return {
    name: sessionCookieName(),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}

/** `<nom>`, `<nom>.0`, `<nom>.1`, ... va `<nom>-code-verifier` — hammasi seansga tegishli. */
export function isSessionCookie(name: string): boolean {
  const own = sessionCookieName();
  return name === own || name.startsWith(`${own}.`) || name.startsWith(`${own}-`);
}
