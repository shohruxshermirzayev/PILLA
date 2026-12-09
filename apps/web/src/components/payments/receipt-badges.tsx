import { useTranslations } from "next-intl";
import type { AiVerdict } from "@/lib/payments/card-shared";

const DOT: Record<AiVerdict, string> = { ok: "bg-success", suspicious: "bg-warning", unreadable: "bg-danger", unavailable: "bg-muted" };

/** AI dastlabki xulosasi: matn asosiy rangda, holat rangi faqat nuqtada (kontrast). */
export function VerdictBadge({ verdict, flags }: { verdict: AiVerdict | null; flags: number }) {
  const t = useTranslations("Payments");
  const value = verdict ?? "unavailable";
  return (
    <span className="inline-flex w-fit flex-wrap items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm text-ink">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[value]}`} />
      {verdict === null ? t("verdicts.pending") : t(`verdicts.${value}`)}
      {flags > 0 && <span className="text-muted">· {t("admin.flagsCount", { count: flags })}</span>}
    </span>
  );
}
