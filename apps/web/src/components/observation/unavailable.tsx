import { getTranslations } from "next-intl/server";
import { StatusPanel } from "@/components/account/account-sections";
import type { LoadFailure } from "@/lib/observation/server";

/**
 * Baza yoki Auth xizmati javob bermadi (sabab foydalanuvchiga chiqmaydi). `notInstalled` — P jadvallari shu bazada
 * yo'q (migratsiyalar qo'llanmagan): «birozdan keyin yangilang» o'rniga administratorga murojaat qilish taklif qilinadi.
 */
export async function ObservationUnavailable({ reason }: { reason?: LoadFailure["reason"] } = {}) {
  const t = await getTranslations("Observation");
  return <StatusPanel tone="stopped" title={t("home.title")} body={t(reason === "notInstalled" ? "errors.notInstalled" : "errors.unavailable")} />;
}
