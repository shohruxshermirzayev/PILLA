import { getTranslations } from "next-intl/server";
import { StatusPanel } from "@/components/account/account-sections";

/** Baza yoki Auth javob bermadi (sabab foydalanuvchiga chiqmaydi). */
export async function PracticeUnavailable() {
  const t = await getTranslations("Practice");
  return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
}
