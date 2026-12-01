import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/** Admin bo'limlari orasida o'tish. Joriy bo'lim `aria-current` bilan belgilanadi. */
export function AdminNav({ current }: { current: "registrations" | "users" | "portfolio" }) {
  const t = useTranslations("Admin.nav");
  const items = [
    { key: "registrations", href: "/admin" },
    { key: "users", href: "/admin/users" },
    { key: "portfolio", href: "/admin/portfolio" },
  ] as const;
  return (
    <nav aria-label={t("label")} className="border-b border-line">
      {/* Tor ekranda bo'limlar keyingi qatorga o'tadi (gorizontal aylantirish bo'lmaydi). */}
      <ul className="flex flex-wrap gap-x-1">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={current === item.key ? "page" : undefined}
              className={`inline-flex min-h-11 items-center border-b-2 px-3 text-[0.95rem] sm:px-4 transition-colors duration-150 ${
                current === item.key ? "border-thread font-medium text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t(item.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
