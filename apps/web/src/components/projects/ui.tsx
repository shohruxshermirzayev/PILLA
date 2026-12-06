import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { CompetitionStatus, ProjectKind, ProjectStatus } from "@/lib/projects/shared";

export { Notice, pageClass, primaryButton, quietButton, sectionTitleClass, smallButton, titleClass } from "@/components/integration/ui";

/** L-2 sahifalarining umumiy ko'rinish qismlari (server va brauzer komponentlarida birdek ishlaydi). */
const STATUS_DOT: Record<ProjectStatus, string> = {
  draft: "bg-muted",
  submitted: "bg-thread",
  changes_requested: "bg-warning",
  approved: "bg-success",
  rejected: "bg-danger",
};

/** Holat belgisi: matn asosiy rangda (kontrast), holat rangi faqat nuqtada. */
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const t = useTranslations("Projects.status");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {t(status)}
    </span>
  );
}

const COMPETITION_DOT: Record<CompetitionStatus, string> = {
  draft: "bg-muted",
  open: "bg-success",
  closed: "bg-warning",
  finished: "bg-thread",
};

/** Tanlov holati: matn asosiy rangda, holat rangi faqat nuqtada. */
export function CompetitionStatusBadge({ status }: { status: CompetitionStatus }) {
  const t = useTranslations("Projects.competitions.statuses");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${COMPETITION_DOT[status]}`} />
      {t(status)}
    </span>
  );
}

export function KindChip({ kind }: { kind: ProjectKind }) {
  const t = useTranslations("Projects.kinds");
  return <span className="inline-flex rounded-full bg-surface-2 px-3 py-1 text-sm text-ink">{t(kind)}</span>;
}

export type ProjectsNavKey = "mine" | "catalog" | "competitions" | "payments" | "manage" | "stats";

/** Bo'lim navigatsiyasi: o'z loyihalari, katalog, tanlovlar, to'lovlar; Admin uchun moderatsiya va statistika. */
export function ProjectsNav({ current, canModerate }: { current: ProjectsNavKey; canModerate: boolean }) {
  const t = useTranslations("Projects.nav");
  const items: { key: ProjectsNavKey; href: string }[] = [
    { key: "mine", href: "/projects" },
    { key: "catalog", href: "/projects/catalog" },
    { key: "competitions", href: "/projects/competitions" },
    { key: "payments", href: "/projects/payments" },
    ...(canModerate
      ? [
          { key: "manage" as const, href: "/projects/manage" },
          { key: "stats" as const, href: "/projects/stats" },
        ]
      : []),
  ];
  return (
    <nav aria-label={t("label")} className="mb-8 border-b border-line">
      <ul className="flex flex-wrap gap-1">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={current === item.key ? "page" : undefined}
              className={`inline-flex min-h-11 items-center border-b-2 px-3 text-[0.95rem] sm:px-4 ${current === item.key ? "border-thread font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {t(item.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Kartochka-bo'lim: sarlavha va ichki qism. */
export function Panel({ title, id, children, tone }: { title: string; id: string; children: ReactNode; tone?: "warning" }) {
  return (
    <section
      aria-labelledby={id}
      className={`rounded-2xl border bg-surface p-5 sm:p-6 ${tone === "warning" ? "border-[color-mix(in_srgb,var(--warning)_60%,transparent)]" : "border-line"}`}
    >
      <h2 id={id} className="font-serif text-xl font-medium sm:text-2xl">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Ogohlantirish (sinov rejimi, to'lov ulanmagan): matn asosiy rangda, chegara ogohlantirish rangida. */
export function Warning({ children }: { children: ReactNode }) {
  return (
    <div role="note" className="rounded-xl border-2 border-[color-mix(in_srgb,var(--warning)_70%,transparent)] bg-surface px-4 py-3 text-[0.95rem] leading-snug text-ink">
      {children}
    </div>
  );
}

/** Ko'p qatorli matn (foydalanuvchi kiritgan): bo'sh qatorlar saqlanadi, HTML sifatida talqin qilinmaydi. */
export function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  const parts = text.split(/\n{2,}/).filter((part) => part.trim());
  return (
    <div className={`grid gap-3 leading-relaxed ${className}`}>
      {parts.map((part, index) => (
        <p key={index} className="whitespace-pre-line break-words">
          {part}
        </p>
      ))}
    </div>
  );
}
