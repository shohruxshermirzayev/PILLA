import "server-only";
import { getTranslations } from "next-intl/server";
import type { Version } from "@/lib/observation/server";
import { pickText } from "@/lib/observation/shared";

/** Xarita yoki rubrika versiyalari ro'yxati — tanlash maydoni uchun (iste'moldan chiqarilganlar tashlanadi). */
export async function versionOptions<T>(versions: Version<T>[], locale: string) {
  const t = await getTranslations("Observation");
  return versions
    .filter((item) => item.status !== "retired")
    .map((item) => ({ id: item.id, label: `${pickText(item.title, locale)} — v${item.version} (${t(`versionStatus.${item.status}`)})` }));
}
