import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

/**
 * P moduli interfeysining umumiy qismlari (server va brauzer komponentlari uchun; hook — faqat next-intl).
 * Ranglar tokenlar orqali (globals.css); tugmalar kamida 44 px balandlikda.
 */

const buttonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[0.95rem] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60";
export const primaryButton = `${buttonBase} bg-primary text-primary-fg hover:bg-primary-hover`;
export const quietButton = `${buttonBase} border border-line bg-surface hover:border-muted/60`;
export const dangerButton = `${buttonBase} border border-[color-mix(in_srgb,var(--danger)_55%,transparent)] text-danger hover:bg-[color-mix(in_srgb,var(--danger)_8%,transparent)]`;
export const textareaClass =
  "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base leading-relaxed text-ink transition-colors duration-150 " +
  "placeholder:text-muted/70 hover:border-muted/60 aria-[invalid=true]:border-danger disabled:opacity-60";
export const selectClass =
  "block h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-[0.95rem] text-ink hover:border-muted/60 disabled:opacity-60";
export const pageClass = "mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-12";
export const titleClass = "font-serif text-[clamp(1.75rem,4vw,2.375rem)] leading-tight font-medium";

type Tone = "neutral" | "primary" | "success" | "warning" | "danger";
// Matn doim asosiy rangda (yorug' mavzuda yashil va to'q sariq matn och fonda 4,5:1 ga yetmaydi); holat rangi —
// fon va nuqtada. Holat matnning o'zida aytiladi, rang qo'shimcha belgi.
const TONES: Record<Tone, { box: string; dot: string }> = {
  neutral: { box: "border border-line", dot: "bg-muted" },
  primary: { box: "bg-[color-mix(in_srgb,var(--primary)_12%,transparent)]", dot: "bg-primary" },
  success: { box: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)]", dot: "bg-success" },
  warning: { box: "bg-[color-mix(in_srgb,var(--warning)_16%,transparent)]", dot: "bg-warning" },
  danger: { box: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)]", dot: "bg-danger" },
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm whitespace-nowrap text-ink ${TONES[tone].box}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONES[tone].dot}`} />
      {children}
    </span>
  );
}

export const OBSERVATION_TONE = { in_progress: "primary", submitted: "warning", returned: "danger", graded: "success" } as const;
export const LESSON_TONE = { draft: "neutral", published: "success", archived: "warning" } as const;
export const VERSION_TONE = { draft: "neutral", approved: "success", retired: "warning" } as const;

export type NavKey = "home" | "review" | "manage" | "versions";

/** Modul bo'limlari orasida o'tish: talaba — faqat bosh sahifa; baholovchi va kontent tayyorlovchi — o'z bo'limlari. */
export function ObservationNav({ current, canReview, canEdit }: { current: NavKey | null; canReview: boolean; canEdit: boolean }) {
  const t = useTranslations("Observation.nav");
  const items: { key: NavKey; href: string }[] = [{ key: "home", href: "/observation" }];
  if (canReview) items.push({ key: "review", href: "/observation/review" });
  if (canEdit) items.push({ key: "manage", href: "/observation/manage" }, { key: "versions", href: "/observation/manage/versions" });
  if (items.length === 1) return null;
  return (
    <nav aria-label={t("label")} className="mb-8 border-b border-line">
      <ul className="flex flex-wrap gap-x-1">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              aria-current={current === item.key ? "page" : undefined}
              className={`inline-flex min-h-11 items-center border-b-2 px-3 text-[0.95rem] transition-colors duration-150 sm:px-4 ${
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

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
        <path d="M12.5 4.5 7 10l5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {children}
    </Link>
  );
}

export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">
      <p className="mx-auto max-w-[56ch]">{children}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/** Qoralama mazmun ogohlantirishi (pedagogik mazmun egasi yoki Expert tasdiqlamaguncha). */
export function DraftNotice({ children }: { children: ReactNode }) {
  return (
    <div role="note" className="rounded-xl border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-4 py-3 text-[0.95rem] leading-snug">
      {children}
    </div>
  );
}

/** <details> ochilish belgisi (ota elementda `group` bo'lishi kerak). */
export function Chevron() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
      <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Muvaffaqiyat xabari (P sahifalari). Matn asosiy rangda: yashil fon ustidagi yashil matn sahifa fonida WCAG 1.4.3
 * (4,5:1) dan past chiqadi — 4,25:1 (axe, 2026-12-03). Rang ma'nosi chegara va fon bilan saqlanadi.
 */
export function SuccessNotice({ children }: { children: ReactNode }) {
  return (
    <div role="status" tabIndex={-1} className="rounded-xl border border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-4 py-3 text-[0.95rem] leading-snug text-ink">
      {children}
    </div>
  );
}
