import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { EssayStatusBadge } from "@/components/linguistics/essays";
import { LinguisticsNav, Notice, OpenLink, pageClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadEssayQueue } from "@/lib/linguistics/essays";
import { ESSAY_STATUSES, type EssayStatus, isEssayDecision, isEssayStatus } from "@/lib/linguistics/essays-shared";
import { requireLinguisticsUser } from "@/lib/linguistics/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.essays.queue.title")} — ${t("Common.brand")}` };
}

/** Yozma ishlarni ko'rib chiqish navbati: biriktirilgan Expert (o'z talabalari) va Admin. Qarorni inson qiladi. */
export default async function LinguisticsReviewPage({ params, searchParams }: PageProps<"/[locale]/linguistics/review">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("essays.queue.title")} />}>
        <Queue params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Queue({ params, searchParams }: { params: PageProps<"/[locale]/linguistics/review">["params"]; searchParams: PageProps<"/[locale]/linguistics/review">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const search = await searchParams;
  const status: EssayStatus = isEssayStatus(search.status) ? search.status : "submitted";
  const loaded = await loadEssayQueue(access.session, status);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const format = await getFormatter();
  const items = loaded.value;
  const reviewed = isEssayDecision(search.reviewed) ? search.reviewed : null;

  return (
    <>
      <LinguisticsNav current="review" canEdit />
      <h1 className={titleClass}>{t("essays.queue.title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("essays.queue.intro")}</p>
      {reviewed && (
        <div className="mt-6">
          <Notice>{t(`essays.queue.done.${reviewed}`)}</Notice>
        </div>
      )}
      <nav aria-label={t("essays.queue.filter")} className="mt-8">
        <ul className="flex flex-wrap gap-2">
          {ESSAY_STATUSES.map((item) => (
            <li key={item}>
              <Link
                href={item === "submitted" ? "/linguistics/review" : `/linguistics/review?status=${item}`}
                aria-current={item === status ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-[0.95rem] ${item === status ? "border-primary font-medium text-ink" : "border-line text-muted hover:text-ink"}`}
              >
                {t(`essays.queue.tabs.${item}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {items.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{t(`essays.queue.empty.${status}`)}</p>
      ) : (
        <ul className="mt-6 grid gap-3">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="font-medium break-words">{item.studentName || t("essays.queue.unnamed")}</span>
                {item.groupName && <span className="text-sm text-muted"> · {item.groupName}</span>}
                <span className="mt-0.5 block text-sm break-words text-muted">
                  {item.taskTitle} · {t("essays.attempt", { attempt: item.attempt })} · {t("essays.wordCount", { count: item.wordCount })}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
                {format.dateTime(new Date(item.reviewedAt ?? item.submittedAt), { dateStyle: "medium", timeStyle: "short" })}
                <EssayStatusBadge status={item.status} />
                <OpenLink
                  href={`/linguistics/review/${item.id}`}
                  label={t("open.review")}
                  name={t("open.reviewNamed", { title: `${item.studentName || t("essays.queue.unnamed")} — ${item.taskTitle}` })}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
