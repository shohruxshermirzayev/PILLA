import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { IntegrationNav, Notice, pageClass, sectionTitleClass, StatusBadge, SubjectChips, titleClass } from "@/components/integration/ui";
import { IntegrationUnavailable } from "@/components/integration/unavailable";
import { Link } from "@/i18n/navigation";
import { DECIDED_FILTERS, DECIDED_PAGE_SIZE, type DecidedFilter, loadReviewQueue, type QueueItem, requireIntegrationUser } from "@/lib/integration/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Integration.review.title")} — ${t("Common.brand")}` };
}

/** Ko'rib chiqish navbati: Admin yoki modulga biriktirilgan Expert. */
export default async function IntegrationReviewPage({ params, searchParams }: PageProps<"/[locale]/integration/review">) {
  const t = await getTranslations("Integration.review");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("title")} />}>
        <Queue params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Queue({ params, searchParams }: { params: PageProps<"/[locale]/integration/review">["params"]; searchParams: PageProps<"/[locale]/integration/review">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireIntegrationUser(requested, "reviewer");
  if ("unavailable" in access) return <IntegrationUnavailable />;
  const search = await searchParams;
  const decided: DecidedFilter = (DECIDED_FILTERS as readonly string[]).includes(String(search.decided)) ? (search.decided as DecidedFilter) : "all";
  const requestedPage = Number.parseInt(typeof search.page === "string" ? search.page : "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 && requestedPage <= 10_000 ? requestedPage : 1;
  const loaded = await loadReviewQueue(access.session, access.userId, { decided, page });
  if (!loaded.ok) return <IntegrationUnavailable />;
  const t = await getTranslations("Integration");
  const format = await getFormatter();
  const { counts, doneTotal } = loaded.value;
  const pages = Math.max(1, Math.ceil(doneTotal / DECIDED_PAGE_SIZE));
  const filterCount = { all: counts.approved + counts.returned, approved: counts.approved, returned: counts.returned };
  const href = (filter: DecidedFilter, target: number) => {
    const query = new URLSearchParams();
    if (filter !== "all") query.set("decided", filter);
    if (target > 1) query.set("page", String(target));
    const text = query.toString();
    return `/integration/review${text ? `?${text}` : ""}`;
  };
  const linkClass = "inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm underline-offset-4 hover:underline";
  const date = (value: string | null) => (value ? format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }) : "");

  const list = (items: QueueItem[], empty: string, kind: "waiting" | "done") =>
    items.length === 0 ? (
      <p className="mt-4 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{empty}</p>
    ) : (
      <ul className="mt-4 grid gap-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="font-semibold">
                <Link href={`/integration/review/${item.id}`} className="underline-offset-4 hover:underline">
                  {item.title}
                </Link>
              </h3>
              <StatusBadge status={item.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {item.authorName && <>{item.authorName} · </>}
              {item.authorGroup && <>{item.authorGroup} · </>}
              {t("home.grade", { grade: item.grade })} · {kind === "waiting" ? t("view.submittedAt", { date: date(item.submittedAt) }) : t("view.reviewedAt", { date: date(item.reviewedAt) })}
            </p>
            <div className="mt-3">
              <SubjectChips subjects={item.subjects} />
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <IntegrationNav current="review" canReview />
      <h1 className={titleClass}>{t("review.title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("review.intro")}</p>
      {search.decided === "1" && (
        <div className="mt-6">
          <Notice>{t("review.decided")}</Notice>
        </div>
      )}
      <section aria-labelledby="il-waiting" className="mt-10">
        <h2 id="il-waiting" className={sectionTitleClass}>
          {t("review.waiting")} ({loaded.value.waiting.length})
        </h2>
        {list(loaded.value.waiting, t("review.empty"), "waiting")}
      </section>
      <section aria-labelledby="il-done" className="mt-10">
        <h2 id="il-done" className={sectionTitleClass}>
          {t("review.done")}
        </h2>
        <nav aria-label={t("review.filterLabel")} className="mt-4">
          <ul className="flex flex-wrap gap-2">
            {DECIDED_FILTERS.map((filter) => (
              <li key={filter}>
                <Link
                  href={href(filter, 1)}
                  aria-current={filter === decided ? "page" : undefined}
                  className={`${linkClass} ${filter === decided ? "border-primary font-medium text-primary" : "text-ink"}`}
                >
                  {t(`review.filter.${filter}`, { count: filterCount[filter] })}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {list(loaded.value.done, page > 1 && doneTotal > 0 ? t("review.pageEmpty") : t("review.emptyDone"), "done")}
        {pages > 1 && (
          <nav aria-label={t("review.pagerLabel")} className="mt-4 flex flex-wrap items-center gap-3">
            {page > 1 && (
              <Link href={href(decided, page - 1)} className={linkClass}>
                {t("review.prev")}
              </Link>
            )}
            <span className="text-sm text-muted">{t("review.pageInfo", { page: Math.min(page, pages), pages })}</span>
            {page < pages && (
              <Link href={href(decided, page + 1)} className={linkClass}>
                {t("review.next")}
              </Link>
            )}
          </nav>
        )}
      </section>
    </>
  );
}
