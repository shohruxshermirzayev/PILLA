import { getTranslations } from "next-intl/server";
import { StatusPanel } from "@/components/account/account-sections";

/** Baza yoki Auth xizmati javob bermadi (sabab foydalanuvchiga chiqmaydi). */
export async function ObservationUnavailable() {
  const t = await getTranslations("Observation");
  return <StatusPanel tone="stopped" title={t("home.title")} body={t("errors.unavailable")} />;
}
