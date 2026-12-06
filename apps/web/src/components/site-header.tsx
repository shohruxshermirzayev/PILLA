import { useLocale, useTranslations } from "next-intl";
import { Suspense } from "react";
import { ChatNavLink } from "./chat/chat";
import { LOCALE_SHORT_NAMES } from "@/i18n/locale-names";
import { Link } from "@/i18n/navigation";
import { HeaderIdentityCard, HeaderIdentityTrigger, IdentityFallback } from "./header-identity";
import { HeaderMenu } from "./header-menu";
import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { MentorLink, ModuleNav } from "./module-nav";
import { NotificationsNavLink } from "./notifications/notifications";
import { ThemeToggle } from "./theme-toggle";

const SECTIONS = ["modules", "research"] as const;

/** Profil menyusi: hisob sahifasidagi haqiqiy bo'limlar (`/app`, `#personal`, `#security`). */
const PROFILE_LINKS = [
  { key: "my", href: "/app", icon: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c1.4-3.2 4-4.8 7-4.8s5.6 1.6 7 4.8" /></> },
  { key: "personal", href: "/app#personal", icon: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.6-1.4 1.7-2 3-2s2.4.6 3 2M14.5 10h3M14.5 13.5h3" /></> },
  { key: "settings", href: "/app#security", icon: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></> },
] as const;

/**
 * Sarlavha — to'q lojuvard shisha (`.nav-glass`, har ikki mavzuda bir xil), yopishqoq (ekran balandligi yetarli bo'lsa).
 * Uch ko'rinish:
 * - `app` — hisob sahifalari: chapda logotip va asosiy navigatsiya (Bosh sahifa, P · I · L · L · A), o'ngda AI mentor,
 *   bildirishnomalar, xabarlar va profil (avatar, ism, rol — kirgan foydalanuvchining o'zi, so'rov vaqtida serverda
 *   o'qiladi; yuklanayotganda betaraf belgi). Profil menyusi: Mening profilim, Shaxsiy ma'lumotlar, Hisob sozlamalari,
 *   til va mavzu, Tizimdan chiqish. 1024 px dan tor ekranda modullar ro'yxati ham shu panelda va ekran pastida.
 * - `site` — ochiq sayt: bo'limlar, kirish va ro'yxatdan o'tish;
 * - `auth` — kirish va ro'yxatdan o'tish sahifalari: faqat brend, til va mavzu.
 * Sarlavhaning o'zi oldindan tayyorlanadi; faqat profil qismi (`Suspense` ichida) so'rov vaqtida seansdan o'qiladi.
 */
export function SiteHeader({ variant = "site" }: { variant?: "site" | "auth" | "app" }) {
  const t = useTranslations();
  const locale = useLocale();

  const skipLink = (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2"
    >
      {t("Common.skipToContent")}
    </a>
  );
  const brand = (
    <Link href={variant === "app" ? "/app" : "/"} className="inline-flex h-11 shrink-0 items-center rounded-md">
      <Logo name={t("Common.brand")} />
      <span className="sr-only">{t("Common.home")}</span>
    </Link>
  );
  const settings = (
    <>
      <p className="px-3 pb-1 text-sm text-muted">{t("Locale.label")}</p>
      <LocaleSwitcher variant="list" />
      <p className="mt-3 border-t border-line px-3 pt-3 pb-1 text-sm text-muted">{t("Theme.label")}</p>
      <ThemeToggle variant="list" />
    </>
  );

  if (variant === "app") {
    return (
      <header className="nav-glass app-header">
        {skipLink}
        <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-2 px-4 sm:px-6 md:h-16 lg:gap-4 lg:px-6 xl:gap-6 xl:px-8">
          {brand}
          <ModuleNav placement="header" />
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <MentorLink />
            <NotificationsNavLink />
            <ChatNavLink />
            <HeaderMenu
              trigger={
                <Suspense fallback={<IdentityFallback label={t("Nav.account")} />}>
                  <HeaderIdentityTrigger />
                </Suspense>
              }
            >
              <Suspense fallback={null}>
                <HeaderIdentityCard />
              </Suspense>
              <div className="lg:hidden">
                <ModuleNav placement="menu" />
                <div className="my-3 border-t border-line" />
              </div>
              <ul className="grid gap-0.5">
                {PROFILE_LINKS.map(({ key, href, icon }) => (
                  <li key={key}>
                    <Link
                      href={href}
                      className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-ink transition-colors duration-150 hover:bg-white/[0.06]"
                    >
                      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                        {icon}
                      </svg>
                      {t(`Nav.profile.${key}`)}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-3 grid gap-3 border-t border-line pt-3">
                <p className="px-3 text-sm text-muted">{t("Common.settings")}</p>
                <div className="flex flex-wrap items-center gap-2 px-1">
                  <LocaleSwitcher />
                  <ThemeToggle />
                </div>
              </div>
              <form action="/api/auth/logout" method="post" className="mt-3 border-t border-line pt-3">
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left font-medium text-ink transition-colors duration-150 hover:bg-white/[0.06]"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10" />
                  </svg>
                  {t("Nav.profile.signOut")}
                </button>
              </form>
            </HeaderMenu>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="nav-glass">
      {skipLink}
      <div className="mx-auto flex h-14 max-w-[90rem] items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6 md:h-16 lg:px-8">
        <div className="flex items-center gap-10">
          {brand}
          {variant === "site" && (
            <nav aria-label={t("Nav.label")} className="hidden lg:block">
              <ul className="flex items-center gap-1 text-[0.9375rem] font-medium">
                {SECTIONS.map((section) => (
                  <li key={section}>
                    <a href={`#${section}`} className="flex h-10 items-center rounded-lg px-3 text-muted transition-colors duration-200 hover:bg-white/[0.07] hover:text-ink">
                      {t(`Nav.${section}`)}
                    </a>
                  </li>
                ))}
                <li>
                  <Link href="/portfolio" className="flex h-10 items-center rounded-lg px-3 text-muted transition-colors duration-200 hover:bg-white/[0.07] hover:text-ink">
                    {t("Nav.portfolio")}
                  </Link>
                </li>
              </ul>
            </nav>
          )}
        </div>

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
                className="inline-flex h-11 items-center rounded-full px-3 text-[0.9375rem] font-medium transition-colors duration-150 hover:text-hero-gold sm:px-4"
              >
                {t("Nav.signIn")}
              </Link>
              <Link
                href="/register"
                className="hidden h-11 items-center rounded-full bg-hero-gold px-5 text-[0.9375rem] font-semibold text-hero-on-gold transition-colors duration-150 hover:bg-hero-gold-hover sm:inline-flex"
              >
                {t("Nav.register")}
              </Link>
            </>
          )}

          {/* Telefon: til va mavzu bitta panelda; bosiladigan maydonlar 44 px dan kichik emas. */}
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
            <div className="nav-glass-panel absolute top-[calc(100%+0.625rem)] right-0 w-64 rounded-2xl p-3">
              {variant === "site" && (
                <Link href="/portfolio" className="mb-3 flex min-h-11 items-center rounded-xl border-b border-line px-3 pb-3 font-medium lg:hidden">
                  {t("Nav.portfolio")}
                </Link>
              )}
              {settings}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
