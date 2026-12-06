import { Link } from "@/i18n/navigation";

export type SubNavItem = { key: string; href: string; label: string };

/**
 * Modul ichidagi ikkinchi daraja navigatsiya (masalan, L-2: Mening loyihalarim, Katalog, Tanlovlar...).
 * Asosiy (to'q shisha) sarlavhadan ataylab farqli: sahifa fonidagi yengil «relsli» guruh, faol bo'lim — oq yuza,
 * nozik soya va pastidagi oltin chiziq. Telefonda ikki ustunli to'r, kengroq ekranda bir qator (gorizontal aylantirish yo'q);
 * har bir havola ≥ 44 px balandlikda. Qaysi bo'limlar ko'rinishi (rol bo'yicha) chaqiruvchi tomonda hal qilinadi.
 */
export function SubNav({ label, items, current, className = "mb-8" }: { label: string; items: SubNavItem[]; current: string | null; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface-2/60 p-1 sm:inline-flex sm:max-w-full sm:flex-wrap">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={current === item.key ? "page" : undefined}
              className="group relative flex min-h-11 items-center rounded-xl px-3.5 text-[0.9375rem] text-muted transition-[color,background-color,box-shadow] duration-200 ease-(--ease-silk) hover:bg-surface hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:font-medium aria-[current=page]:text-ink aria-[current=page]:shadow-[0_1px_2px_rgb(var(--shadow)/0.08),0_4px_12px_-6px_rgb(var(--shadow)/0.18)] sm:px-4"
            >
              {item.label}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3.5 bottom-1 h-0.5 scale-x-0 rounded-full bg-thread transition-transform duration-300 ease-(--ease-silk) group-aria-[current=page]:scale-x-100 sm:inset-x-4"
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
