import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { EssayStatusBadge, EssayWriteForm } from "@/components/linguistics/essays";
import { LinguisticsNav, Notice, pageClass, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { type EssayAttempt, loadEssayTask } from "@/lib/linguistics/essays";
import { canWriteEssay } from "@/lib/linguistics/essays-shared";
import { loadSectionCatalog, requireLinguisticsUser } from "@/lib/linguistics/server";
import { sectionTitle } from "@/lib/linguistics/sections";
import { isUuid, paragraphs, PLACEHOLDER_ID } from "@/lib/linguistics/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.essays.title")} — ${t("Common.brand")}` };
}

/** Yozma topshiriq: shart, talablar, talabaning urinishlari (Expert izohi bilan) va yangi javob shakli. */
export default async function LinguisticsEssayPage({ params }: PageProps<"/[locale]/linguistics/essays/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("essays.title")} />}>
        <Essay params={params} />
      </Suspense>
    </div>
  );
}

async function Essay({ params }: { params: PageProps<"/[locale]/linguistics/essays/[id]">["params"] }) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  if (!isUuid(id)) notFound();
  const [loaded, catalog] = await Promise.all([loadEssayTask(access.session, access.userId, id), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  if (!loaded.value) notFound();
  const { task, attempts } = loaded.value;
  const t = await getTranslations("Linguistics");
  const latest = attempts.at(-1) ?? null;
  const open = task.status === "published" && canWriteEssay(latest?.status ?? null);

  return (
    <>
      <LinguisticsNav current="essays" canEdit={access.canEdit} />
      <Link href="/linguistics/essays" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("essays.back")}
      </Link>
      <p className="mt-4 text-sm text-muted">{sectionTitle(catalog.value, task.section)}</p>
      <h1 className={`mt-1 ${titleClass}`}>{task.title}</h1>
      {task.status !== "published" && (
        <div className="mt-4">
          <Notice tone="info">{t("essays.draftPreview")}</Notice>
        </div>
      )}
      <div className="mt-6 grid max-w-[68ch] gap-3 leading-relaxed">
        {paragraphs(task.prompt).map((paragraph, index) => (
          <p key={index} className="break-words whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </div>
      {task.criteria && (
        <section aria-labelledby="lg-essay-criteria" className="mt-6 max-w-[68ch] rounded-xl border border-line bg-surface px-4 py-3">
          <h2 id="lg-essay-criteria" className="font-medium">
            {t("essays.criteria")}
          </h2>
          <p className="mt-1 text-[0.95rem] leading-relaxed break-words whitespace-pre-line text-muted">{task.criteria}</p>
        </section>
      )}
      <p className="mt-4 text-sm text-muted">{t("essays.words", { min: task.minWords, max: task.maxWords })}</p>

      {attempts.length > 0 && (
        <section aria-labelledby="lg-essay-attempts" className="mt-10">
          <h2 id="lg-essay-attempts" className={sectionTitleClass}>
            {t("essays.attempts")}
          </h2>
          <ol className="mt-4 grid gap-4">
            {[...attempts].reverse().map((attempt) => (
              <AttemptCard key={attempt.id} attempt={attempt} />
            ))}
          </ol>
        </section>
      )}

      {latest?.status === "submitted" && (
        <div className="mt-8">
          <Notice tone="info">{t("essays.pending")}</Notice>
        </div>
      )}
      {latest?.status === "accepted" && (
        <div className="mt-8">
          <Notice>{t("essays.acceptedFinal")}</Notice>
        </div>
      )}
      {open && (
        <section aria-labelledby="lg-essay-write" className="mt-10">
          <h2 id="lg-essay-write" className={sectionTitleClass}>
            {latest ? t("essays.rewrite") : t("essays.write")}
          </h2>
          <div className="mt-4 max-w-[68ch]">
            <EssayWriteForm key={attempts.length} taskId={task.id} minWords={task.minWords} maxWords={task.maxWords} attempt={attempts.length + 1} />
          </div>
        </section>
      )}
    </>
  );
}

async function AttemptCard({ attempt }: { attempt: EssayAttempt }) {
  const t = await getTranslations("Linguistics.essays");
  const format = await getFormatter();
  return (
    <li className="rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <span className="font-medium">{t("attempt", { attempt: attempt.attempt })}</span>
        <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
          {format.dateTime(new Date(attempt.submittedAt), { dateStyle: "medium", timeStyle: "short" })}
          {" · "}
          {t("wordCount", { count: attempt.wordCount })}
          <EssayStatusBadge status={attempt.status} />
        </span>
      </div>
      <details className="px-4 py-3">
        <summary className="min-h-11 cursor-pointer content-center text-[0.95rem] text-primary">{t("showText")}</summary>
        <p className="mt-2 leading-relaxed break-words whitespace-pre-line">{attempt.body}</p>
      </details>
      {attempt.feedback && (
        <div className="border-t border-line px-4 py-3">
          <p className="text-sm font-medium">{t("feedback")}</p>
          <p className="mt-1 leading-relaxed break-words whitespace-pre-line">{attempt.feedback}</p>
        </div>
      )}
    </li>
  );
}
