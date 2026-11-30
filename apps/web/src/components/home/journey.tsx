import { MODULES } from "@pilla/shared";
import { useTranslations } from "next-intl";

/**
 * Tavsiya etilgan o'quv yo'li: P → I → L → L → A. Besh ustun ipak tolasi chizmasidagi besh nuqtaga mos tushadi.
 * Tartib haqiqiy ketma-ketlikni bildiradi, shuning uchun tartiblangan ro'yxat.
 */
export function LearningPath() {
  const t = useTranslations("Home");

  return (
    <ol aria-label={t("hero.pathLabel")} className="grid grid-cols-5 text-center">
      {MODULES.map((module) => (
        <li key={module.code}>
          <span aria-hidden="true" className="block font-serif text-2xl leading-none font-medium text-thread">
            {module.letter}
          </span>
          <span className="mt-1.5 block text-sm text-muted">{t(`modules.${module.code}.name`)}</span>
        </li>
      ))}
    </ol>
  );
}
