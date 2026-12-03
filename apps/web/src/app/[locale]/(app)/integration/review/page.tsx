import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { IntegrationNav, Notice, pageClass, sectionTitleClass, StatusBadge, SubjectChips, titleClass } from "@/components/integration/ui";
import { IntegrationUnavailable } from "@/components/integration/unavailable";
import { Link } from "@/i18n/navigation";
import { loadReviewQueue, type QueueItem, requireIntegrationUser } from "@/lib/integration/server";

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
  const loaded = await loadReviewQueue(access.session, access.userId);
  if (!loaded.ok) return <IntegrationUnavailable />;
  const t = await getTranslations("Integration");
  const format = await getFormatter();
  const search = await searchParams;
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
        {list(loaded.value.done, t("review.emptyDone"), "done")}
      </section>
    </>
  );
}
