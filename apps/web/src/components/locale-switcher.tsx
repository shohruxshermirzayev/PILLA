"use client";

import { useLocale, useTranslations } from "next-intl";
import { LOCALE_SHORT_NAMES } from "@/i18n/locale-names";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/**
 * Til almashtirgich: foydalanuvchi o'sha sahifada qoladi (docs/12-lokalizatsiya.md §5).
 * `compact` — sarlavhadagi ixcham ko'rinish; `list` — telefon panelidagi to'liq nomli ro'yxat
 * (bosiladigan maydon 44 px dan kichik emas).
 */
export function LocaleSwitcher({ variant = "compact" }: { variant?: "compact" | "list" }) {
  const t = useTranslations("Locale");
  const current = useLocale();
  const pathname = usePathname();

  if (variant === "list") {
    return (
      <nav aria-label={t("label")}>
        <ul className="grid gap-1">
          {routing.locales.map((locale) => {
            const selected = locale === current;
            return (
              <li key={locale}>
                <Link
                  href={pathname}
                  locale={locale}
                  lang={locale}
                  aria-current={selected ? "true" : undefined}
                  className={`flex h-11 items-center justify-between rounded-lg px-3 transition-colors duration-150 ${
                    selected ? "bg-surface-2 font-medium" : "text-muted hover:text-ink"
                  }`}
                >
                  {t(locale)}
                  {selected && (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={t("label")}>
      <ul className="flex items-center rounded-full border border-line p-0.5 text-sm">
        {routing.locales.map((locale) => {
          const selected = locale === current;
          return (
            <li key={locale}>
              <Link
                href={pathname}
                locale={locale}
                lang={locale}
                title={t(locale)}
                aria-current={selected ? "true" : undefined}
                className={`grid h-9 min-w-11 place-items-center rounded-full px-2.5 transition-colors duration-150 ${
                  selected ? "bg-ink text-bg" : "text-muted hover:text-ink"
                }`}
              >
                {/* Ko'rinadigan qisqa nom havola nomining boshida turadi (WCAG 2.5.3), to'liq nom — ekran o'quvchi uchun. */}
                <span>
                  {LOCALE_SHORT_NAMES[locale]}
                  <span className="sr-only"> — {t(locale)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
