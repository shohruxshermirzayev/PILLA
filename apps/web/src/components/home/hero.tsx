import { useTranslations } from "next-intl";
import { LearningPath } from "@/components/home/journey";
import { Link } from "@/i18n/navigation";
import { THREAD_HEIGHT, THREAD_WIDTH, buildThreadPath } from "@/lib/thread-path";

// Sof hisob: modul yuklanganda bir marta bajariladi.
const threadPath = buildThreadPath();

export function Hero() {
  const t = useTranslations("Home");

  return (
    <section className="mx-auto max-w-6xl px-5 pt-14 pb-16 sm:px-8 sm:pt-24 sm:pb-24">
      <h1 className="max-w-[16ch] font-serif text-[clamp(2.5rem,7vw,4.5rem)] leading-[1.04] font-medium tracking-[-0.015em] text-balance">
        {t("hero.title")}
      </h1>
      <p className="mt-6 max-w-[56ch] text-lg leading-relaxed text-muted">{t("hero.subtitle")}</p>

      <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
        <Link
          href="/register"
          className="inline-flex h-12 items-center rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover"
        >
          {t("hero.primary")}
        </Link>
        <a
          href="#modules"
          className="inline-flex h-11 items-center font-medium underline decoration-thread decoration-2 underline-offset-[6px] transition-colors duration-150 hover:text-primary"
        >
          {t("hero.secondary")}
        </a>
      </div>

      <figure className="mt-14 sm:mt-20">
        <svg
          viewBox={`0 0 ${THREAD_WIDTH} ${THREAD_HEIGHT}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={t("hero.threadAlt")}
        >
          <path className="thread-path" d={threadPath} pathLength={1} />
        </svg>
        {/* Yozuvlar chizmadagi besh ustunga mos tushadi. Kichik ekranda modullar pastdagi ro'yxatda. */}
        <figcaption className="mt-3 hidden sm:block">
          <LearningPath />
        </figcaption>
      </figure>
    </section>
  );
}
