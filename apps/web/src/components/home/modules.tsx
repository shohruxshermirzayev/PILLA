import { MODULES } from "@pilla/shared";
import { useTranslations } from "next-intl";

/** Besh modulning bosh harflari yonma-yon turib PILLA so'zini tashkil qiladi. */
export function Modules() {
  const t = useTranslations("Home.modules");

  return (
    <section id="modules" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
        <h2 className="font-serif text-3xl leading-tight font-medium tracking-[-0.01em]">{t("title")}</h2>
        <p className="mt-3 max-w-[60ch] text-muted">{t("subtitle")}</p>

        <ul className="mt-12 grid gap-y-9 lg:mt-16 lg:grid-cols-5 lg:gap-x-8">
          {MODULES.map((module) => (
            <li key={module.code} className="grid grid-cols-[3.75rem_1fr] items-start gap-x-5 lg:block">
              <span
                aria-hidden="true"
                className="font-serif text-[4rem] leading-[0.85] font-medium lg:text-[7.5rem] lg:leading-[0.8]"
              >
                {module.letter}
              </span>
              <div className="lg:mt-7">
                <h3 className="text-lg leading-snug font-semibold">{t(`${module.code}.name`)}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-muted">{t(`${module.code}.description`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
