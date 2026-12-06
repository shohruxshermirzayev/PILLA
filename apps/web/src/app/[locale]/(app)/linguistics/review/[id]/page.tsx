import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { EssayReviewForm, EssayStatusBadge } from "@/components/linguistics/essays";
import { LinguisticsNav, pageClass, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { type EssayAttempt, loadEssayReview } from "@/lib/linguistics/essays";
import { loadSectionCatalog, requireLinguisticsUser } from "@/lib/linguistics/server";
import { sectionTitle } from "@/lib/linguistics/sections";
import { isUuid, PLACEHOLDER_ID } from "@/lib/linguistics/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.essays.queue.title")} — ${t("Common.brand")}` };
}

/** Bitta yozma ishni ko'rib chiqish: topshiriq sharti, talaba matni, oldingi urinishlar va qaror shakli. */
export default async function LinguisticsReviewEssayPage({ params }: PageProps<"/[locale]/linguistics/review/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("essays.queue.title")} />}>
        <Review params={params} />
      </Suspense>
    </div>
  );
}

async function Review({ params }: { params: PageProps<"/[locale]/linguistics/review/[id]">["params"] }) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  if (!isUuid(id)) notFound();
  const [loaded, catalog] = await Promise.all([loadEssayReview(access.session, id), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  if (!loaded.value) notFound();
  const { item, task, essay, history } = loaded.value;
  const t = await getTranslations("Linguistics");
  const format = await getFormatter();

  return (
    <>
      <LinguisticsNav current="review" canEdit />
      <Link href="/linguistics/review" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("essays.queue.back")}
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={`min-w-0 break-words ${titleClass}`}>{item.studentName || t("essays.queue.unnamed")}</h1>
        <EssayStatusBadge status={essay.status} />
      </div>
      <p className="mt-2 text-muted">
        {item.groupName ? `${item.groupName} · ` : ""}
        {sectionTitle(catalog.value, task.section)} · {t("essays.attempt", { attempt: essay.attempt })}
      </p>

      <section aria-labelledby="lg-review-task" className="mt-8 max-w-[68ch] rounded-xl border border-line bg-surface px-4 py-3">
        <h2 id="lg-review-task" className="font-medium break-words">
          {task.title}
        </h2>
        <p className="mt-1 text-[0.95rem] leading-relaxed break-words whitespace-pre-line text-muted">{task.prompt}</p>
        {task.criteria && (
          <p className="mt-3 text-[0.95rem] leading-relaxed break-words whitespace-pre-line">
            <span className="font-medium">{t("essays.criteria")}: </span>
            {task.criteria}
          </p>
        )}
      </section>

      <section aria-labelledby="lg-review-text" className="mt-8">
        <h2 id="lg-review-text" className={sectionTitleClass}>
          {t("essays.review.text")}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {format.dateTime(new Date(essay.submittedAt), { dateStyle: "medium", timeStyle: "short" })} · {t("essays.wordCount", { count: essay.wordCount })}
        </p>
        <div className="mt-4 max-w-[68ch] rounded-xl border border-line bg-surface px-5 py-4 leading-relaxed break-words whitespace-pre-line">{essay.body}</div>
      </section>

      {essay.status === "submitted" ? (
        <section aria-labelledby="lg-review-form" className="mt-10 max-w-[68ch]">
          <h2 id="lg-review-form" className={sectionTitleClass}>
            {t("essays.review.title")}
          </h2>
          <p className="mt-2 text-sm text-muted">{t("essays.review.humanOnly")}</p>
          <div className="mt-4">
            <EssayReviewForm locale={access.locale} essayId={essay.id} />
          </div>
        </section>
      ) : (
        essay.feedback && (
          <section aria-labelledby="lg-review-feedback" className="mt-10 max-w-[68ch]">
            <h2 id="lg-review-feedback" className={sectionTitleClass}>
              {t("essays.feedback")}
            </h2>
            <p className="mt-3 leading-relaxed break-words whitespace-pre-line">{essay.feedback}</p>
          </section>
        )
      )}

      {history.length > 0 && (
        <section aria-labelledby="lg-review-history" className="mt-12">
          <h2 id="lg-review-history" className={sectionTitleClass}>
            {t("essays.review.history")}
          </h2>
          <ol className="mt-4 grid gap-3">
            {[...history].reverse().map((attempt) => (
              <HistoryItem key={attempt.id} attempt={attempt} />
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

async function HistoryItem({ attempt }: { attempt: EssayAttempt }) {
  const t = await getTranslations("Linguistics.essays");
  return (
    <li className="rounded-xl border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-medium">{t("attempt", { attempt: attempt.attempt })}</span>
        <EssayStatusBadge status={attempt.status} />
      </div>
      <details className="mt-1">
        <summary className="min-h-11 cursor-pointer content-center text-[0.95rem] text-primary">{t("showText")}</summary>
        <p className="mt-2 leading-relaxed break-words whitespace-pre-line">{attempt.body}</p>
      </details>
      {attempt.feedback && (
        <p className="mt-2 text-[0.95rem] leading-relaxed break-words whitespace-pre-line text-muted">
          <span className="font-medium text-ink">{t("feedback")}: </span>
          {attempt.feedback}
        </p>
      )}
    </li>
  );
}
