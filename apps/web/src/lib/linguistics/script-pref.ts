import "server-only";
import { cookies } from "next/headers";
import { defaultScriptFor, isScript, type Script } from "./scripts";

/**
 * L moduli: talaba tanlagan o'quv yozuvi (amaldagi lotin, kirill yoki yangi lotin). Qurilma bo'yicha cookie'da
 * saqlanadi; tanlanmagan bo'lsa — interfeys tilidan (kirill interfeysi — kirill, qolganlari — amaldagi lotin).
 * Bu faqat ko'rsatiladigan kontentni tanlaydi: ruxsat va natijalar bazada, yozuvlar bo'yicha alohida.
 */
export const SCRIPT_COOKIE = "pilla_lg_script";

export async function resolveScript(locale: string): Promise<Script> {
  const value = (await cookies()).get(SCRIPT_COOKIE)?.value;
  return isScript(value) ? value : defaultScriptFor(locale);
}
