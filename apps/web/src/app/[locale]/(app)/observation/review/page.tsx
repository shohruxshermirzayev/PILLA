import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { FormMessage } from "@/components/forms/fields";
import { Badge, EmptyState, OBSERVATION_TONE, ObservationNav, pageClass, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { Link } from "@/i18n/navigation";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadReviewQueue } from "@/lib/observation/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.review.title")} — ${t("Common.brand")}` };
}

/** Baholovchi navbati: kutilayotgan topshirishlar birinchi, keyin baholangan va qaytarilganlar. */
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
  const format = await getFormatter();
  const search = await searchParams;
  const queue = await loadReviewQueue(access.session);
  if (!queue.ok) return <ObservationUnavailable />;
  const waiting = queue.value.filter((item) => item.status === "submitted");
  const done = queue.value.filter((item) => item.status !== "submitted");

  const list = (items: typeof queue.value) => (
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
          <FormMessage tone="success">{t(search.reviewed === "graded" ? "review.gradedMessage" : "review.returnedMessage")}</FormMessage>
        </div>
      )}
      <section aria-labelledby="po-waiting" className="mt-8">
        <h2 id="po-waiting" className="font-serif text-xl font-medium">
          {t("review.waiting", { count: waiting.length })}
        </h2>
        {waiting.length === 0 ? <div className="mt-3"><EmptyState>{t("review.waitingEmpty")}</EmptyState></div> : list(waiting)}
      </section>
      {done.length > 0 && (
        <section aria-labelledby="po-done" className="mt-10">
          <h2 id="po-done" className="font-serif text-xl font-medium">
            {t("review.done")}
          </h2>
          {list(done)}
        </section>
      )}
    </>
  );
}
