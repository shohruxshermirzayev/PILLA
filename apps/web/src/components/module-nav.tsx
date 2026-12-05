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
 * Ilova navigatsiyasi: besh modul (P · I · L · L · A).
 * - Planshet va kompyuter (≥ 768 px): sarlavha ostidagi qator, faol modul ipak tolasi chizig'i bilan belgilanadi.
 * - Telefon: ekran pastidagi panel (bosh barmoq yetadigan joy), har bir tugma kamida 44 × 44 px.
 * Faol sahifa `aria-current="page"` bilan; harf bezak (ekran o'quvchi modul nomini o'qiydi).
 */
export function ModuleNav({ placement }: { placement: "top" | "bottom" }) {
  const t = useTranslations("Nav");
  const pathname = usePathname();

  if (placement === "top") {
    return (
      <nav aria-label={t("modulesLabel")} className="hidden border-t border-line md:block">
        <ul className="mx-auto flex max-w-6xl items-stretch gap-1 overflow-x-auto px-4 sm:px-8">
          <li>
            <Link
              href="/app"
              aria-current={pathname === "/app" ? "page" : undefined}
              className="group relative flex h-12 items-center gap-2 px-3 text-[0.95rem] text-muted transition-colors duration-150 hover:text-ink aria-[current=page]:text-ink"
            >
              {t("home")}
              <ActiveThread />
            </Link>
          </li>
          {MODULES.map((module) => {
            const href = ROUTES[module.code];
            const active = isActive(pathname, href);
            return (
              <li key={module.code}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className="group relative flex h-12 items-center gap-2 px-3 text-[0.95rem] whitespace-nowrap text-muted transition-colors duration-150 hover:text-ink aria-[current=page]:text-ink"
                >
                  <span aria-hidden="true" className="font-serif text-lg leading-none font-semibold text-gold-ink">
                    {module.letter}
                  </span>
                  {t(`short.${module.code}`)}
                  <ActiveThread />
                </Link>
              </li>
            );
          })}
          <li className="ml-auto">
            <Link
              href="/mentor"
              aria-current={isActive(pathname, "/mentor") ? "page" : undefined}
              className="group relative flex h-12 items-center gap-2 px-3 text-[0.95rem] whitespace-nowrap text-muted transition-colors duration-150 hover:text-ink aria-[current=page]:text-ink"
            >
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-firuza" />
              {t("mentor")}
              <ActiveThread />
            </Link>
          </li>
        </ul>
      </nav>
    );
  }

  return (
    <nav
      aria-label={t("modulesLabel")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <span aria-hidden="true" className="silk-rule absolute inset-x-0 top-0" />
      <ul className="grid grid-cols-5">
        {MODULES.map((module) => {
          const href = ROUTES[module.code];
          const active = isActive(pathname, href);
          return (
            <li key={module.code}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-muted aria-[current=page]:text-ink"
              >
                <span
                  aria-hidden="true"
                  className={`grid h-7 w-7 place-items-center rounded-full font-serif text-[1.05rem] leading-none font-semibold transition-colors duration-150 ${
                    active ? "bg-primary text-primary-fg" : "text-gold-ink"
                  }`}
                >
                  {module.letter}
                </span>
                <span className="max-w-full truncate text-[0.6875rem] leading-tight">{t(`short.${module.code}`)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Faol bo'lim ostidagi ipak tolasi (oltin → firuza). Faqat ko'rinish uchun: holatni `aria-current` aytadi. */
function ActiveThread() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-2 bottom-0 h-0.5 scale-x-0 rounded-full bg-[linear-gradient(90deg,var(--accent),var(--firuza))] transition-transform duration-200 group-aria-[current=page]:scale-x-100"
    />
  );
}
