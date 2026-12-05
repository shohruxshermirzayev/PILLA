import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { AssessmentStatus, EnrollmentStatus, PeriodStatus, WorkStatus } from "@/lib/practice/shared";

export { Notice, pageClass, primaryButton, quietButton, sectionTitleClass, smallButton, titleClass } from "@/components/integration/ui";
export { Panel, Paragraphs, Warning } from "@/components/projects/ui";

/** A sahifalarining umumiy ko'rinish qismlari (server va brauzer komponentlarida birdek ishlaydi). */
const DOT = {
  draft: "bg-muted",
  submitted: "bg-thread",
  returned: "bg-warning",
  accepted: "bg-success",
  confirmed: "bg-success",
  open: "bg-success",
  closed: "bg-thread",
  archived: "bg-muted",
  active: "bg-success",
  completed: "bg-thread",
  withdrawn: "bg-muted",
} as const;

function Badge({ dot, children }: { dot: string; children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm whitespace-nowrap text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
      {children}
    </span>
  );
}

/** Ish holati: qoralama, yuborilgan (tekshirilmoqda), qaytarilgan, tasdiqlangan. Matn asosiy rangda, rang faqat nuqtada. */
export function WorkBadge({ status }: { status: WorkStatus }) {
  const t = useTranslations("Practice.status");
  return <Badge dot={DOT[status]}>{t(status)}</Badge>;
}

export function AssessmentBadge({ status }: { status: AssessmentStatus }) {
  const t = useTranslations("Practice.assessmentStatus");
  return <Badge dot={DOT[status]}>{t(status)}</Badge>;
}

export function PeriodBadge({ status }: { status: PeriodStatus }) {
  const t = useTranslations("Practice.periodStatus");
  return <Badge dot={DOT[status]}>{t(status)}</Badge>;
}

export function EnrollmentBadge({ status }: { status: EnrollmentStatus }) {
  const t = useTranslations("Practice.enrollmentStatus");
  return <Badge dot={DOT[status]}>{t(status)}</Badge>;
}

export type PracticeNavKey = "home" | "review" | "manage" | "stats";

/** Bo'lim navigatsiyasi: amaliyotlarim; rahbar va Admin uchun ko'rib chiqish va statistika; Admin uchun boshqaruv. */
export function PracticeNav({ current, canReview, canManage }: { current: PracticeNavKey; canReview: boolean; canManage: boolean }) {
  const t = useTranslations("Practice.nav");
  const items: { key: PracticeNavKey; href: string }[] = [
    { key: "home", href: "/practice" },
    ...(canReview || canManage ? [{ key: "review" as const, href: "/practice/review" }] : []),
    ...(canManage ? [{ key: "manage" as const, href: "/practice/manage" }] : []),
    ...(canReview || canManage ? [{ key: "stats" as const, href: "/practice/stats" }] : []),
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

/** Ta'rif ro'yxati (davr, joy, mentor...). Bo'sh qiymatlar ko'rsatilmaydi. */
export function Facts({ items }: { items: [string, ReactNode | null | undefined][] }) {
  const shown = items.filter(([, value]) => value !== null && value !== undefined && value !== "");
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {shown.map(([term, value]) => (
        <div key={term} className="min-w-0">
          <dt className="text-sm text-muted">{term}</dt>
          <dd className="mt-0.5 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Talab bo'yicha bajarilish: «3 / 10» va chiziq (rang emas, son asosiy ma'lumot). */
export function Meter({ label, value, target }: { label: string; value: number; target?: number | null }) {
  const percent = target && target > 0 ? Math.min(100, Math.round((value / target) * 100)) : null;
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums">
        {value}
        {target ? <span className="text-base font-normal text-muted"> / {target}</span> : null}
      </p>
      {percent !== null && (
        <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-thread" style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{children}</p>;
}

/** Ish elementi kartochkasi: sarlavha qatori (sarlavha + holat), meta, ichki qism. */
export function ItemCard({ id, title, badge, meta, children }: { id?: string; title: ReactNode; badge?: ReactNode; meta?: ReactNode; children?: ReactNode }) {
  return (
    <li id={id} className="scroll-mt-24 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="min-w-0 text-lg font-semibold break-words">{title}</h3>
        {badge}
      </div>
      {meta && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">{meta}</div>}
      {children && <div className="mt-4 grid gap-4">{children}</div>}
    </li>
  );
}

/** Ochiladigan qism (tahrirlash formasi, ko'rib chiqish): klaviatura bilan ishlaydi, JS talab qilmaydi. */
export function Disclosure({ summary, children, open = false }: { summary: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-xl border border-line">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 font-medium marker:text-muted">{summary}</summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}
