import { serverEnv } from "@/lib/env";
import { clientIpFromForwardedFor } from "./client-ip";

/**
 * So'rov egasining manzili, so'rov sarlavhalaridan (`TRUSTED_PROXY_COUNT` ga ko'ra). Aniqlanmasa `null`.
 * Faqat urinishlar chegarasi uchun; jurnalga yozilmaydi va saqlanmaydi (bazaga faqat xeshi tushadi).
 */
export function clientIpFromHeaders(headers: Pick<Headers, "get">): string | null {
  return clientIpFromForwardedFor(headers.get("x-forwarded-for"), serverEnv().TRUSTED_PROXY_COUNT ?? 1);
}
