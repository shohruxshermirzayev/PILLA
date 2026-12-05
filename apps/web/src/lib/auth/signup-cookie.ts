import { sessionCookieScope } from "@/lib/env";

/** Email tasdiqlangandan keyingi chipta amal qiladigan vaqt (bazadagi `ticket_expires_at` bilan bir xil). */
export const SIGNUP_TICKET_MAX_AGE_SECONDS = 30 * 60;

/**
 * Email chiptasi cookie'si: httpOnly (skript o'qiy olmaydi), ishchi rejimda faqat HTTPS, boshqa saytdan POST bilan
 * yuborilmaydi. Nomi seans cookie'si kabi doiraga bog'liq: lokal asosiy va sinov steklari bir-birining chiptasini olmaydi.
 */
export function signupTicketCookie() {
  const scope = sessionCookieScope();
  return {
    name: scope ? `pilla-${scope}-signup` : "pilla-signup",
    httpOnly: true as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
}
