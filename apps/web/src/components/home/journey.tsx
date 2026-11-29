import { STAGES } from "@pilla/shared";
import { useTranslations } from "next-intl";

/** Besh bosqich ketma-ketlikda: raqamlar haqiqiy tartibni bildiradi. */
export function Journey() {
  const t = useTranslations("Home.journey");

  return (
    <section id="journey" className="scroll-mt-16 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.7fr] lg:gap-16 lg:py-28">
        <div>
          <h2 className="font-serif text-3xl leading-tight font-medium tracking-[-0.01em]">{t("title")}</h2>
          <p className="mt-3 max-w-[40ch] text-muted">{t("subtitle")}</p>
        </div>

        <ol className="divide-y divide-line border-y border-line">
          {STAGES.map((stage) => (
            <li
              key={stage.code}
              className="grid grid-cols-[2.25rem_1fr] gap-x-4 gap-y-1.5 py-5 sm:grid-cols-[2.25rem_13rem_1fr] sm:gap-x-6"
            >
              <span className="font-serif text-2xl leading-7 tabular-nums" aria-hidden="true">
                {stage.number}
              </span>
              <div>
                <h3 className="leading-7 font-semibold">
                  <span className="sr-only">{t("stage", { number: stage.number })}: </span>
                  {t(`${stage.code}.name`)}
                </h3>
                <p className="font-serif text-sm text-muted italic">{t(`${stage.code}.symbol`)}</p>
              </div>
              <p className="col-start-2 leading-7 text-muted sm:col-start-3">{t(`${stage.code}.description`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
