import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { SubNav } from "@/components/sub-nav";
import { Link } from "@/i18n/navigation";
import type { ContentStatus, SourceType } from "@/lib/linguistics/shared";

/** L moduli sahifalarining umumiy ko'rinish qismlari (server va brauzer komponentlarida birdek ishlaydi). */
export const pageClass = "mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14";
export const titleClass = "font-serif text-[clamp(1.9rem,4.5vw,2.6rem)] leading-[1.1] font-medium";
export const sectionTitleClass = "font-serif text-xl font-medium sm:text-2xl";
export const primaryButton = "btn btn-lg btn-primary disabled:cursor-wait";
export const quietButton = "btn btn-lg btn-secondary";
export const smallButton = "btn btn-quiet";
export const linkClass = "font-medium text-primary underline-offset-4 hover:underline";

/**
 * L modulidagi navigatsiya qoidasi: bo'lim, mavzu, topshiriq yoki natija NOMI oddiy matn — uni bosish hech qayerga olib
 * bormaydi. O'tish faqat chegarasi ko'rinadigan tugma (`OpenLink`, `BackLink`) orqali; tugmaning bosiladigan maydoni —
 * uning o'z chegarasi (kamida 44 px balandlik), kursor ko'rsatkichi, hover va fokus holati aniq.
 */
export const openButtonClass =
  "btn btn-quiet group/open shrink-0 cursor-pointer bg-surface hover:border-primary hover:bg-surface-2 active:scale-[0.98] motion-reduce:active:scale-100";

type Href = ComponentProps<typeof Link>["href"];

/** Aniq «ochish» tugmasi: ko'rinadigan matn (`label`) + ekran o'quvchisi uchun qaysi narsa ochilishi (`name`). */
export function OpenLink({ href, label, name, className = "" }: { href: Href; label: string; name?: string; className?: string }) {
  return (
    <Link href={href} aria-label={name} className={`${openButtonClass} ${className}`}>
      {label}
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover/open:translate-x-0.5 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </Link>
  );
}

/** Orqaga qaytish tugmasi (chegarali, ixcham). */
export function BackLink({ href, children }: { href: Href; children: ReactNode }) {
  return (
    <Link href={href} className={`${openButtonClass} gap-1.5 px-3.5 text-sm text-muted hover:text-ink`}>
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="m15 6-6 6 6 6" />
      </svg>
      {children}
    </Link>
  );
}

const STATUS_DOT: Record<ContentStatus, string> = { draft: "bg-muted", review: "bg-firuza", published: "bg-success", archived: "bg-warning" };

/** Kontent holati: matn asosiy rangda (kontrast), holat rangi faqat nuqtada. «Ekspert ko'rigida» — ekspert tasdig'i emas. */
export function StatusBadge({ status }: { status: ContentStatus }) {
  const t = useTranslations("Linguistics.manage.status");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm whitespace-nowrap text-ink">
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
  return <SubNav label={t("label")} items={items.map((item) => ({ ...item, label: t(item.key) }))} current={current} />;
}
