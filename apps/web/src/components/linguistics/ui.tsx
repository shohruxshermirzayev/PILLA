import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { ContentStatus, SourceType } from "@/lib/linguistics/shared";

/** L moduli sahifalarining umumiy ko'rinish qismlari (server va brauzer komponentlarida birdek ishlaydi). */
export const pageClass = "mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14";
export const titleClass = "font-serif text-[clamp(1.9rem,4.5vw,2.6rem)] leading-[1.1] font-medium";
export const sectionTitleClass = "font-serif text-xl font-medium sm:text-2xl";
export const primaryButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75";
export const quietButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";
export const smallButton = "inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-[0.95rem] transition-colors duration-150 hover:border-muted/60";
export const linkClass = "font-medium text-primary underline-offset-4 hover:underline";

const STATUS_DOT: Record<ContentStatus, string> = { draft: "bg-muted", published: "bg-success", archived: "bg-warning" };

/** Kontent holati: matn asosiy rangda (kontrast), holat rangi faqat nuqtada. */
export function StatusBadge({ status }: { status: ContentStatus }) {
  const t = useTranslations("Linguistics.manage.status");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {t(status)}
    </span>
  );
}

/** Mashq manbai: har doim ko'rsatiladi (AI yoki ekspert savoli «rasmiy» deb ko'rsatilmaydi). */
export function SourceNote({ type, reference }: { type: SourceType; reference: string }) {
  const t = useTranslations("Linguistics.exercise");
  const isLink = /^https?:\/\//i.test(reference);
  return (
    <p className="text-sm text-muted">
      {t("sourceLabel", { source: t(`sources.${type}`) })}
      {reference && (
        <>
          {" · "}
          {isLink ? (
            <a href={reference} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-primary underline underline-offset-4">
              {reference}
            </a>
          ) : (
            <span className="break-words">{reference}</span>
          )}
        </>
      )}
    </p>
  );
}

/** Muvaffaqiyat yoki eslatma: matn asosiy rangda (WCAG 1.4.3), chegara holat rangida. */
export function Notice({ tone = "success", children }: { tone?: "success" | "info"; children: ReactNode }) {
  const border = tone === "success" ? "border-[color-mix(in_srgb,var(--success)_55%,transparent)]" : "border-line";
  return (
    <div role="status" className={`rounded-xl border bg-surface px-4 py-3 text-[0.95rem] leading-snug text-ink ${border}`}>
      {children}
    </div>
  );
}

export type LinguisticsNavKey = "home" | "tests" | "essays" | "mistakes" | "review" | "manage";

/** Bo'lim navigatsiyasi: bo'limlar, sinovlar, yozma ishlar, xatolar daftari va (tahrirlovchiga) ko'rib chiqish va kontent boshqaruvi. */
export function LinguisticsNav({ current, canEdit }: { current: LinguisticsNavKey | null; canEdit: boolean }) {
  const t = useTranslations("Linguistics.nav");
  const items: { key: LinguisticsNavKey; href: string }[] = [
    { key: "home", href: "/linguistics" },
    { key: "tests", href: "/linguistics/tests" },
    { key: "essays", href: "/linguistics/essays" },
    { key: "mistakes", href: "/linguistics/mistakes" },
    ...(canEdit
      ? [
          { key: "review" as const, href: "/linguistics/review" },
          { key: "manage" as const, href: "/linguistics/manage" },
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
              className={`inline-flex min-h-11 items-center border-b-2 px-4 text-[0.95rem] ${current === item.key ? "border-thread font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {t(item.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
