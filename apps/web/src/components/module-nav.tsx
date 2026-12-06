"use client";

import { MODULES } from "@pilla/shared";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

/** Modul → sahifa. Harflar ketma-ket PILLA so'zini tashkil qiladi — navigatsiya brendning o'zi. */
const ROUTES = {
  pedagogy: "/observation",
  integration: "/integration",
  linguistics: "/linguistics",
  projects: "/projects",
  practice: "/practice",
} as const;

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/**
 * Ilova navigatsiyasi: bosh sahifa va besh modul (P · I · L · L · A).
 * - `header` — kompyuter (≥ 1024 px): shisha sarlavhaning o'zida, logotipdan keyin chapga tekislangan; faol bo'lim
 *   sarlavha pastki chetidagi oltin chiziq bilan belgilanadi.
 * - `menu` — tor ekrandagi «Menyu» panelida: katta qatorlar, harf belgisi bilan.
 * - `bottom` — telefon va planshet (< 1024 px): ekran pastidagi panel (bosh barmoq yetadigan joy), har tugma ≥ 44 × 44 px.
 * Faol sahifa `aria-current="page"` bilan; harf bezak (ekran o'quvchi modul nomini o'qiydi).
 */
export function ModuleNav({ placement }: { placement: "header" | "menu" | "bottom" }) {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  const items = [
    { key: "home", href: "/app", letter: null, label: t("home"), active: pathname === "/app" },
    ...MODULES.map((module) => {
      const href = ROUTES[module.code];
      return { key: module.code, href, letter: module.letter, label: t(`short.${module.code}`), active: isActive(pathname, href) };
    }),
  ];

  if (placement === "header") {
    return (
      <nav aria-label={t("modulesLabel")} className="hidden h-full min-w-0 lg:block">
        <ul className="flex h-full items-stretch gap-0.5 xl:gap-1">
          {items.map((item) => (
            <li key={item.key} className="flex items-center">
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className="group relative flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-muted transition-[color,background-color,box-shadow] duration-200 ease-(--ease-silk) hover:bg-white/[0.07] hover:text-ink hover:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06),0_0_18px_-8px_rgb(217_181_98/0.5)] aria-[current=page]:bg-white/[0.08] aria-[current=page]:text-ink xl:px-3 xl:text-[0.9375rem]"
              >
                {item.letter ? (
                  <span aria-hidden="true" className="font-serif text-[1.0625rem] leading-none font-semibold text-gold-ink">
                    {item.letter}
                  </span>
                ) : (
                  // 1024–1279 px: bosh sahifa — belgi (nom ekran o'quvchi uchun), modullar nomlari to'liq sig'ishi uchun.
                  <span aria-hidden="true" className="xl:hidden">
                    <HomeIcon />
                  </span>
                )}
                <span className={item.letter ? undefined : "sr-only xl:not-sr-only"}>{item.label}</span>
                <span
                  aria-hidden="true"
                  className="nav-indicator pointer-events-none absolute inset-x-2 -bottom-[0.8125rem] h-[3px] scale-x-0 rounded-t-full opacity-0 transition-[transform,opacity] duration-300 ease-(--ease-silk) group-aria-[current=page]:scale-x-100 group-aria-[current=page]:opacity-100 xl:inset-x-3"
                />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  if (placement === "menu") {
    return (
      <nav aria-label={t("label")}>
        <ul className="grid gap-1 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className="relative flex min-h-12 items-center gap-3 rounded-xl px-3 text-[0.9375rem] font-medium text-muted transition-colors duration-150 hover:bg-white/[0.06] hover:text-ink aria-[current=page]:bg-white/[0.09] aria-[current=page]:text-ink"
              >
                <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] font-serif text-base leading-none font-semibold text-gold-ink">
                  {item.letter ?? <HomeIcon />}
                </span>
                {item.label}
                {item.active && <span aria-hidden="true" className="nav-indicator absolute inset-y-2.5 left-0 w-[3px] rounded-r-full" />}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav
      aria-label={t("modulesLabel")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <span aria-hidden="true" className="silk-rule absolute inset-x-0 top-0" />
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {items
          .filter((item) => item.letter)
          .map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-muted aria-[current=page]:text-ink"
              >
                <span
                  aria-hidden="true"
                  className={`grid h-7 w-7 place-items-center rounded-full font-serif text-[1.05rem] leading-none font-semibold transition-colors duration-150 ${
                    item.active ? "bg-primary text-primary-fg" : "text-gold-ink"
                  }`}
                >
                  {item.letter}
                </span>
                <span className="max-w-full truncate text-[0.6875rem] leading-tight">{item.label}</span>
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}

/** AI mentor: sarlavhaning o'ng tomonida doim qo'l ostida. Keng ekranda (≥ 1440 px) nomi bilan, torroqda — belgi (nom ekran o'quvchi uchun). */
export function MentorLink() {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  return (
    <Link
      href="/mentor"
      aria-current={isActive(pathname, "/mentor") ? "page" : undefined}
      className="relative inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-firuza/35 bg-firuza/10 px-2.5 text-[0.9375rem] font-medium text-ink transition-[background-color,border-color,box-shadow] duration-200 hover:border-firuza/60 hover:bg-firuza/15 hover:shadow-[0_0_18px_-6px_var(--firuza)] aria-[current=page]:border-firuza/70 aria-[current=page]:bg-firuza/20 min-[90rem]:h-10 min-[90rem]:pr-4 min-[90rem]:pl-3"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-firuza" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M12 3.5 13.8 9a1.5 1.5 0 0 0 1 1l5.7 1.9-5.7 1.9a1.5 1.5 0 0 0-1 1L12 20.5l-1.8-5.7a1.5 1.5 0 0 0-1-1L3.5 12l5.7-1.9a1.5 1.5 0 0 0 1-1z" />
        <path d="M19 3v3M17.5 4.5h3" />
      </svg>
      <span className="sr-only min-[90rem]:not-sr-only">{t("mentor")}</span>
      <span aria-hidden="true" className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-success ring-2 ring-[#0d163c] min-[90rem]:static min-[90rem]:ring-0" />
    </Link>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z" />
    </svg>
  );
}
