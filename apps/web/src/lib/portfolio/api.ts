import "server-only";
import { DATABASE_ERRORS } from "@pilla/shared";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { checkAdminAccess } from "@/lib/admin";

/** Admin portfoliosi manzillari (route handler) uchun umumiy tekshiruvlar. */

/** Boshqa saytdan yuborilgan so'rov rad etiladi (`/api/auth/logout` dagi kabi Origin tekshiruvi). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function redirect(location: string): Response {
  // Nisbiy manzil: server proksi ortida bo'lsa ham brauzer to'g'ri domenda qoladi.
  return new Response(null, { status: 303, headers: { Location: location, ...NO_STORE } });
}

export function formLocale(formData: FormData | null): string {
  const value = formData?.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}

/**
 * Admin seansi: faqat faol Admin, ikki bosqichli kirishdan o'tgan. Boshqa holatlarda `null` — javob "topilmadi"
 * (bo'lim mavjudligi oshkor qilinmaydi). Asosiy himoya baribir bazada.
 */
export async function adminSession() {
  const access = await checkAdminAccess();
  return access.kind === "ok" ? access : null;
}

export type PortfolioApiError = "notFound" | "invalidState" | "invalid" | "failed";

export function mapDatabaseError(code: string | undefined): PortfolioApiError {
  switch (code) {
    case DATABASE_ERRORS.notFound:
      return "notFound";
    case DATABASE_ERRORS.invalidState:
      return "invalidState";
    case "22023":
    case "23514":
      return "invalid";
    default:
      return "failed";
  }
}
