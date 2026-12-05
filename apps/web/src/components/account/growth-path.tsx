import { useTranslations } from "next-intl";
import { GROWTH_STAGES, type GrowthStage } from "@/lib/progress-shared";

/**
 * Rivojlanish yo'li: qurt → pilla → kapalak (o'quvchidan pedagogga). Lojuvard girih yuzasida turadi, shuning uchun
 * ranglar hero tokenlaridan. Tartib — haqiqiy ketma-ketlik (`<ol>`), joriy bosqich `aria-current="step"`.
 * Bosqich qoidasi matnda ochiq aytiladi (baho emas).
 */
export function GrowthPath({ stage, active }: { stage: GrowthStage; active: number }) {
  const t = useTranslations("Account.home.growth");
  const current = GROWTH_STAGES.indexOf(stage);
  return (
    <section aria-labelledby="growth-title" className="min-w-0">
      <h2 id="growth-title" className="text-sm font-medium tracking-[0.02em] text-hero-gold">
        {t("title")}
      </h2>
      <ol className="relative mt-4 grid grid-cols-3 gap-2">
        {/* Bosqichlarni bog'lovchi ipak tolasi. */}
        <span aria-hidden="true" className="absolute top-7 right-[16.66%] left-[16.66%] border-t border-dashed border-hero-gold/50" />
        {GROWTH_STAGES.map((item, index) => {
          const isCurrent = index === current;
          const passed = index < current;
          return (
            <li key={item} aria-current={isCurrent ? "step" : undefined} className="relative flex flex-col items-center text-center">
              <span
                aria-hidden="true"
                className={`grid h-14 w-14 place-items-center rounded-full border transition-colors ${
                  isCurrent
                    ? "stage-reveal border-hero-firuza bg-[#0a1230] text-hero-firuza shadow-[0_0_0_4px_rgb(94_208_201/0.18)]"
                    : passed
                      ? "border-hero-gold/70 bg-[#0a1230] text-hero-gold"
                      : "border-white/20 bg-[#0a1230] text-white/45"
                }`}
              >
                <StageIcon stage={item} />
              </span>
              <span className={`mt-2 text-[0.95rem] font-semibold ${isCurrent ? "text-hero-ink" : "on-girih-muted"}`}>{t(`stages.${item}.name`)}</span>
              {isCurrent && <span className="sr-only">{t("current")}</span>}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-[0.95rem] leading-relaxed text-hero-ink">
        <span className="font-semibold">{t(`stages.${stage}.name`)}.</span> {t(`stages.${stage}.body`)}
      </p>
      <p className="on-girih-muted mt-1.5 text-sm leading-relaxed">{t("rule", { active })}</p>
    </section>
  );
}

function StageIcon({ stage }: { stage: GrowthStage }) {
  if (stage === "qurt") {
    // Ipak qurti: bo'g'imli tana.
    return (
      <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.5" focusable="false">
        <circle cx="7" cy="21" r="2.6" />
        <circle cx="11.8" cy="18.6" r="3" />
        <circle cx="17" cy="17.6" r="3.2" />
        <circle cx="22.4" cy="16.4" r="3.4" />
        <path d="M24.6 11.4c.8-1.6 2.2-2.6 3.6-2.6M26.2 13.2c1.4-.8 2.8-.8 3.8 0" strokeLinecap="round" />
      </svg>
    );
  }
  if (stage === "pilla") {
    // Pilla: tola o'ralgan qobiq.
    return (
      <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none" stroke="currentColor" strokeLinecap="round" focusable="false">
        <ellipse cx="16" cy="16" rx="7" ry="11" strokeWidth="1.6" />
        <path d="M9.6 11.6c4 2 8.8 2 12.8 0M9 16c4.2 2.2 9.8 2.2 14 0M9.6 20.4c4 2 8.8 2 12.8 0" strokeWidth="1.1" />
      </svg>
    );
  }
  // Kapalak: qanotlar va pilla-tana.
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <path
        d="M14 13.6C11 6.6 4.6 4.4 3.4 8.2 2.4 11.8 6.6 15.6 13.6 16.4M18 13.6C21 6.6 27.4 4.4 28.6 8.2 29.6 11.8 25.4 15.6 18.4 16.4M13.6 18.6C9.4 18.8 6 21.6 7.2 24.6 8.6 27.2 12.2 25 14 21.4M18.4 18.6C22.6 18.8 26 21.6 24.8 24.6 23.4 27.2 19.8 25 18 21.4"
        strokeWidth="1.5"
      />
      <ellipse cx="16" cy="17.2" rx="2.6" ry="7.6" strokeWidth="1.5" />
    </svg>
  );
}
