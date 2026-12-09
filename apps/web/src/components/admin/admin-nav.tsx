import { useTranslations } from "next-intl";
import { SubNav } from "@/components/sub-nav";

export type AdminSection = "overview" | "registrations" | "users" | "institutions" | "portfolio" | "payments" | "audit";

/** Admin bo'limlari orasida o'tish. Joriy bo'lim `aria-current` bilan belgilanadi; «Xabarlar» — umumiy chat sahifasi. */
export function AdminNav({ current }: { current: AdminSection }) {
  const t = useTranslations("Admin.nav");
  const items = [
    { key: "overview", href: "/admin/overview" },
    { key: "registrations", href: "/admin" },
    { key: "users", href: "/admin/users" },
    { key: "institutions", href: "/admin/institutions" },
    { key: "portfolio", href: "/admin/portfolio" },
    // Karta to'lovi cheklari (Admin «To'lovlar»): sahifa L-2 bo'limida, ruxsat — `payments.read` / `payments.manage`.
    { key: "payments", href: "/projects/payments/receipts" },
    { key: "audit", href: "/admin/audit" },
    { key: "messages", href: "/messages" },
  ] as const;
  return <SubNav label={t("label")} items={items.map((item) => ({ ...item, label: t(item.key) }))} current={current} className="" />;
}
