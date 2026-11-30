import { useTranslations } from "next-intl";

const POINTS = ["evidence", "privacy", "oversight"] as const;

export function Research() {
  const t = useTranslations("Home.research");

  return (
    <section id="research" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.7fr] lg:gap-16 lg:py-28">
        <div>
          <h2 className="font-serif text-3xl leading-tight font-medium tracking-[-0.01em]">{t("title")}</h2>
          <p className="mt-3 max-w-[44ch] text-muted">{t("body")}</p>
        </div>

        <dl className="grid gap-x-8 gap-y-8 sm:grid-cols-3">
          {POINTS.map((point) => (
            <div key={point} className="border-t-2 border-thread pt-4">
              <dt className="leading-snug font-semibold">{t(`points.${point}.title`)}</dt>
              <dd className="mt-2 text-[0.95rem] leading-relaxed text-muted">{t(`points.${point}.description`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
