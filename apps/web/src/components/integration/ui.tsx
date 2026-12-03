import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { LessonStatus, Subject } from "@/lib/integration/shared";

/** I moduli sahifalarining umumiy ko'rinish qismlari (server va brauzer komponentlarida birdek ishlaydi). */
export const pageClass = "mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14";
export const titleClass = "font-serif text-[clamp(1.9rem,4.5vw,2.6rem)] leading-[1.1] font-medium";
export const sectionTitleClass = "font-serif text-xl font-medium sm:text-2xl";
export const primaryButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75";
export const quietButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";
export const smallButton = "inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-[0.95rem] transition-colors duration-150 hover:border-muted/60";

const STATUS_DOT: Record<LessonStatus, string> = {
  draft: "bg-muted",
  submitted: "bg-thread",
  returned: "bg-warning",
  approved: "bg-success",
};

/** Holat belgisi: matn asosiy rangda (kontrast), holat rangi faqat nuqtada. */
export function StatusBadge({ status }: { status: LessonStatus }) {
  const t = useTranslations("Integration.status");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {t(status)}
    </span>
  );
}

export function SubjectChips({ subjects }: { subjects: Subject[] }) {
  const t = useTranslations("Integration.subjects");
  return (
    <ul className="flex flex-wrap gap-2">
      {subjects.map((subject) => (
        <li key={subject} className="rounded-full bg-surface-2 px-3 py-1 text-sm text-ink">
          {t(subject)}
        </li>
      ))}
    </ul>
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

/** Bo'lim navigatsiyasi: o'z rejalari va (ruxsat bo'lsa) ko'rib chiqish. */
export function IntegrationNav({ current, canReview }: { current: "mine" | "review"; canReview: boolean }) {
  const t = useTranslations("Integration.nav");
  const items = [{ key: "mine" as const, href: "/integration" }, ...(canReview ? [{ key: "review" as const, href: "/integration/review" }] : [])];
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
