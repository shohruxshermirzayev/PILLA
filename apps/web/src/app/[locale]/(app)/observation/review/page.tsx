import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Badge, EmptyState, OBSERVATION_TONE, ObservationNav, pageClass, SuccessNotice, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { Link } from "@/i18n/navigation";
import { requireObservationUser } from "@/lib/observation/guard";
import { formatQueueCursor, loadReviewCounts, loadReviewQueue, parseQueueCursor, unavailableReason } from "@/lib/observation/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.review.title")} — ${t("Common.brand")}` };
}

/**
 * Baholovchi navbati: kutilayotgan topshirishlar (eng eskisi birinchi), keyin baholangan va qaytarilganlar (eng yangisi
 * birinchi). Ikkala roʻyxat kursor bilan sahifalanadi (`?waitingAfter=` / `?doneBefore=`), sarlavhada toʻliq son.
 */
export default async function ReviewQueuePage({ params, searchParams }: PageProps<"/[locale]/observation/review">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("loading")} />}>
        <Queue params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Queue({ params, searchParams }: { params: PageProps<"/[locale]/observation/review">["params"]; searchParams: PageProps<"/[locale]/observation/review">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireObservationUser(requested, "reviewer");
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  // Biriktirilmagan Expert: bazada hech bir ishni ko'rmaydi — bo'sh navbat o'rniga sababi va keyingi qadam.
  if (!access.caps.assigned) {
    return (
      <>
        <ObservationNav current="review" canReview={access.caps.canReview} canEdit={access.caps.canEdit} />
        <h1 className={titleClass}>{t("review.title")}</h1>
        <section aria-labelledby="po-not-assigned" className="mt-6 max-w-[68ch] rounded-2xl border border-line bg-surface px-5 py-4">
          <h2 id="po-not-assigned" className="font-medium">
            {t("review.notAssignedTitle")}
          </h2>
          <p className="mt-2 text-muted">{t("review.notAssigned")}</p>
        </section>
      </>
    );
  }
  const format = await getFormatter();
  const search = await searchParams;
  const waitingCursor = parseQueueCursor(search.waitingAfter);
  const doneCursor = parseQueueCursor(search.doneBefore);
  const [waitingPage, donePage, counts] = await Promise.all([
    loadReviewQueue(access.session, "waiting", waitingCursor),
    loadReviewQueue(access.session, "done", doneCursor),
    loadReviewCounts(access.session),
  ]);
  if (!waitingPage.ok || !donePage.ok || !counts.ok) return <ObservationUnavailable reason={unavailableReason(waitingPage, donePage, counts)} />;
  const waiting = waitingPage.value.items;
  const done = donePage.value.items;
  const pager = (more: { href: string; label: string } | null, restart: boolean) =>
    (more || restart) && (
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
        {more && (
          <Link href={more.href} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
            {more.label}
          </Link>
        )}
        {restart && (
          <Link href="/observation/review" className="inline-flex min-h-11 items-center text-muted underline-offset-4 hover:underline">
            {t("review.backToStart")}
          </Link>
        )}
      </div>
    );

  const list = (items: typeof waiting) => (
    <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
      {items.map((item) => (
        <li key={item.submissionId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <Link href={`/observation/review/${item.submissionId}`} className="font-medium underline-offset-4 hover:underline">
              {item.studentName || t("review.unnamed")}
            </Link>
            <p className="text-sm text-muted">
              {item.studentGroup ? `${item.studentGroup} · ` : ""}
              {item.lessonTitle} · {t("results.attempt", { attempt: item.attempt })} · {format.dateTime(new Date(item.submittedAt), { dateStyle: "medium", timeStyle: "short" })}
            </p>
          </div>
          <Badge tone={OBSERVATION_TONE[item.status]}>{t(`observationStatus.${item.status}`)}</Badge>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <ObservationNav current="review" canReview={access.caps.canReview} canEdit={access.caps.canEdit} />
      <h1 className={titleClass}>{t("review.title")}</h1>
      <p className="mt-2 max-w-[68ch] text-muted">{t("review.intro")}</p>
      {(search.reviewed === "graded" || search.reviewed === "returned") && (
        <div className="mt-4">
          <SuccessNotice>{t(search.reviewed === "graded" ? "review.gradedMessage" : "review.returnedMessage")}</SuccessNotice>
        </div>
      )}
      <section aria-labelledby="po-waiting" className="mt-8">
        <h2 id="po-waiting" className="font-serif text-xl font-medium">
          {t("review.waiting", { count: counts.value.waiting })}
        </h2>
        {waiting.length === 0 ? (
          <div className="mt-3">
            <EmptyState>{waitingCursor !== null && counts.value.waiting > 0 ? t("review.pageEmpty") : t("review.waitingEmpty")}</EmptyState>
          </div>
        ) : (
          list(waiting)
        )}
        {pager(
          waitingPage.value.hasMore ? { href: `/observation/review?waitingAfter=${encodeURIComponent(formatQueueCursor(waiting.at(-1)!))}`, label: t("review.moreWaiting") } : null,
          waitingCursor !== null,
        )}
      </section>
      {(done.length > 0 || doneCursor !== null) && (
        <section aria-labelledby="po-done" className="mt-10">
          <h2 id="po-done" className="font-serif text-xl font-medium">
            {t("review.doneCount", { count: counts.value.done })}
          </h2>
          {done.length > 0 ? list(done) : <div className="mt-3"><EmptyState>{t("review.pageEmpty")}</EmptyState></div>}
          {pager(
            donePage.value.hasMore ? { href: `/observation/review?doneBefore=${encodeURIComponent(formatQueueCursor(done.at(-1)!))}`, label: t("review.olderDone") } : null,
            doneCursor !== null,
          )}
        </section>
      )}
    </>
  );
}
