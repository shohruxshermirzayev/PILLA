import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ReviewLessonForm } from "@/components/integration/lesson-forms";
import { LessonView, ReviewComment, VersionHistory } from "@/components/integration/lesson-view";
import { IntegrationNav, pageClass, sectionTitleClass, StatusBadge, titleClass } from "@/components/integration/ui";
import { IntegrationUnavailable } from "@/components/integration/unavailable";
import { Link } from "@/i18n/navigation";
import { loadAuthorName, loadLesson, loadVersions, requireIntegrationUser } from "@/lib/integration/server";
import { isUuid, PLACEHOLDER_ID } from "@/lib/integration/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Integration.review.title")} — ${t("Common.brand")}` };
}

/** Ko'rib chiquvchi uchun reja: to'liq ko'rinish va (topshirilgan bo'lsa) qaror formasi. */
export default async function IntegrationReviewLessonPage({ params }: PageProps<"/[locale]/integration/review/[id]">) {
  const t = await getTranslations("Integration.review");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("title")} />}>
        <ReviewLesson params={params} />
      </Suspense>
    </div>
  );
}

async function ReviewLesson({ params }: { params: PageProps<"/[locale]/integration/review/[id]">["params"] }) {
  const { locale: requested, id } = await params;
  const access = await requireIntegrationUser(requested, "reviewer");
  if ("unavailable" in access) return <IntegrationUnavailable />;
  if (!isUuid(id)) notFound();
  const loaded = await loadLesson(access.session, id);
  if (!loaded.ok) return <IntegrationUnavailable />;
  const lesson = loaded.value;
  // Ko'rib chiquvchi o'z rejasini va (RLS bo'yicha) ko'rinmaydigan rejani ko'rmaydi.
  if (!lesson || lesson.authorId === access.userId || lesson.status === "draft") notFound();
  const t = await getTranslations("Integration");
  const [author, versions] = await Promise.all([loadAuthorName(access.session, lesson.authorId), loadVersions(access.session, lesson.id)]);
  if (!versions.ok) return <IntegrationUnavailable />;

  return (
    <>
      <IntegrationNav current="review" canReview />
      <Link href="/integration/review" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("review.back")}
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{lesson.title}</h1>
        <StatusBadge status={lesson.status} />
      </div>
      <p className="mt-2 text-muted">
        {author && (
          <>
            {t("view.author")}: {author} ·{" "}
          </>
        )}
        {t("home.grade", { grade: lesson.grade })}
      </p>
      <div className="mt-6">
        <ReviewComment lesson={lesson} />
      </div>
      <div className="mt-8">
        <LessonView lesson={lesson} />
      </div>
      <div className="mt-10">
        <VersionHistory lesson={lesson} versions={versions.value} />
      </div>
      {lesson.status === "submitted" && (
        <section aria-labelledby="il-decision" className="mt-10">
          <h2 id="il-decision" className={`mb-4 ${sectionTitleClass}`}>
            {t("review.decision")}
          </h2>
          <ReviewLessonForm id={lesson.id} locale={access.locale} />
        </section>
      )}
    </>
  );
}
