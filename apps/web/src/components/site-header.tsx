import { useLocale, useTranslations } from "next-intl";
import { LOCALE_SHORT_NAMES } from "@/i18n/locale-names";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

const SECTIONS = ["modules", "journey", "research"] as const;

export function SiteHeader() {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2"
      >
        {t("Common.skipToContent")}
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" aria-label={t("Common.home")} className="inline-flex h-11 items-center rounded-md">
          <Logo name={t("Common.brand")} />
        </Link>

        <nav aria-label={t("Nav.label")} className="hidden md:block">
          <ul className="flex items-center gap-8 text-[0.95rem]">
            {SECTIONS.map((section) => (
              <li key={section}>
                <a href={`#${section}`} className="text-muted transition-colors duration-150 hover:text-ink">
                  {t(`Nav.${section}`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Kompyuter va planshet: til va mavzu sarlavhaning o'zida. */}
        <div className="hidden items-center gap-2 md:flex">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>

        {/* Telefon: ikkalasi bitta panelda, bosiladigan maydonlar 44 px dan kichik emas. */}
        <details className="group relative md:hidden">
          <summary
            aria-label={t("Common.settings")}
            className="flex h-11 cursor-pointer list-none items-center gap-1.5 rounded-full border border-line pr-3 pl-4 text-sm [&::-webkit-details-marker]:hidden"
          >
            <span lang={locale}>{LOCALE_SHORT_NAMES[locale]}</span>
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 text-muted transition-transform duration-150 group-open:rotate-180"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <div className="absolute top-[calc(100%+0.625rem)] right-0 w-64 rounded-2xl border border-line bg-surface p-3 shadow-[0_12px_32px_-12px_rgb(42_27_46/0.35)]">
            <p className="px-3 pb-1 text-sm text-muted">{t("Locale.label")}</p>
            <LocaleSwitcher variant="list" />
            <p className="mt-3 border-t border-line px-3 pt-3 pb-1 text-sm text-muted">{t("Theme.label")}</p>
            <ThemeToggle variant="list" />
          </div>
        </details>
      </div>
    </header>
  );
}
