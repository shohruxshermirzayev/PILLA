import { useLocale, useTranslations } from "next-intl";
import { ChatNavLink } from "./chat/chat";
import { LOCALE_SHORT_NAMES } from "@/i18n/locale-names";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { NotificationsNavLink } from "./notifications/notifications";
import { ThemeToggle } from "./theme-toggle";

const SECTIONS = ["modules", "research"] as const;

/**
 * Sarlavha uch ko'rinishda:
 * - `site` — ochiq sayt: bo'limlar, kirish va ro'yxatdan o'tish;
 * - `auth` — kirish va ro'yxatdan o'tish sahifalari: faqat brend, til va mavzu;
 * - `app` — hisob sahifalari: brend, bildirishnomalar va xabarlar (o'qilmaganlar soni mijozda so'raladi), til, mavzu va chiqish.
 * Sarlavha seansni o'qimaydi (sahifa oldindan tayyorlanadi): kim kirganini sahifaning o'zi biladi.
 */
export function SiteHeader({ variant = "site" }: { variant?: "site" | "auth" | "app" }) {
  const t = useTranslations();
  const locale = useLocale();

  // Chiqish oddiy forma bilan (`/api/auth/logout`): javobdan keyin sahifa to'liq qayta yuklanadi.
  const signOut = (
    <form action="/api/auth/logout" method="post">
      <input type="hidden" name="locale" value={locale} />
      <button
        type="submit"
        className="btn btn-quiet"
      >
        {t("Account.signOut")}
      </button>
    </form>
  );

  return (
    // Sarlavha yopishqoq emas: kattalashtirilgan ekranda (200–400 %) yopishqoq blok ko'rinadigan joyning katta qismini
    // egallaydi va aylantirilgan maydonlarni yopadi (WCAG 1.4.10, 2.4.11). Telefonda modullar pastki panelda doim qo'l ostida.
    <header className={`relative z-40 bg-bg ${variant === "app" ? "app-header" : ""}`}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2"
      >
        {t("Common.skipToContent")}
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-8">
        <Link href={variant === "app" ? "/app" : "/"} className="inline-flex h-11 items-center rounded-md">
          <Logo name={t("Common.brand")} />
          <span className="sr-only">{t("Common.home")}</span>
        </Link>

        {variant === "site" && (
          <nav aria-label={t("Nav.label")} className="hidden lg:block">
            <ul className="flex items-center gap-8 text-[0.95rem]">
              {SECTIONS.map((section) => (
                <li key={section}>
                  <a href={`#${section}`} className="text-muted transition-colors duration-150 hover:text-ink">
                    {t(`Nav.${section}`)}
                  </a>
                </li>
              ))}
              <li>
                <Link href="/portfolio" className="text-muted transition-colors duration-150 hover:text-ink">
                  {t("Nav.portfolio")}
                </Link>
              </li>
            </ul>
          </nav>
        )}

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Kompyuter va planshet: til va mavzu sarlavhaning o'zida. */}
          <div className="hidden items-center gap-2 md:flex">
            <LocaleSwitcher />
            <ThemeToggle />
          </div>

          {variant === "site" && (
            <>
              <Link
                href="/login"
                className="inline-flex h-11 items-center rounded-full px-3 text-[0.95rem] font-medium transition-colors duration-150 hover:text-primary sm:px-4"
              >
                {t("Nav.signIn")}
              </Link>
              <Link
                href="/register"
                className="btn btn-primary hidden text-[0.95rem] sm:inline-flex"
              >
                {t("Nav.register")}
              </Link>
            </>
          )}
          {variant === "app" && <NotificationsNavLink />}
          {variant === "app" && <ChatNavLink />}
          {variant === "app" && <div className="hidden md:block">{signOut}</div>}

          {/* Telefon: til, mavzu (va hisob sahifasida chiqish) bitta panelda; bosiladigan maydonlar 44 px dan kichik emas. */}
          <details className="group relative md:hidden">
            <summary
              // Ko'rinadigan matn (til belgisi) nomning boshida bo'lishi kerak (WCAG 2.5.3).
              aria-label={`${LOCALE_SHORT_NAMES[locale]}: ${t("Common.settings")}`}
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
            <div className="absolute top-[calc(100%+0.625rem)] right-0 w-64 card p-3 shadow-[0_12px_32px_-12px_rgb(42_27_46/0.35)]">
              {variant === "site" && (
                <Link href="/portfolio" className="mb-3 flex min-h-11 items-center rounded-xl border-b border-line px-3 pb-3 font-medium lg:hidden">
                  {t("Nav.portfolio")}
                </Link>
              )}
              <p className="px-3 pb-1 text-sm text-muted">{t("Locale.label")}</p>
              <LocaleSwitcher variant="list" />
              <p className="mt-3 border-t border-line px-3 pt-3 pb-1 text-sm text-muted">{t("Theme.label")}</p>
              <ThemeToggle variant="list" />
              {variant === "app" && <div className="mt-3 border-t border-line px-1 pt-3">{signOut}</div>}
            </div>
          </details>
        </div>
      </div>
      <span aria-hidden="true" className="silk-rule block" />
    </header>
  );
}
