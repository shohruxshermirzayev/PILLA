import { getTranslations } from "next-intl/server";
import { StatusPanel } from "@/components/account/account-sections";

/** Baza yoki Auth javob bermadi (sabab foydalanuvchiga chiqmaydi). */
export async function IntegrationUnavailable() {
  const t = await getTranslations("Integration");
  return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
}
