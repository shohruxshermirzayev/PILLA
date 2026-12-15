import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LessonEditor } from "@/components/integration/lesson-editor";
import { LessonFiles } from "@/components/integration/lesson-files";
import { DeleteLessonForm } from "@/components/integration/lesson-forms";
import { LessonView, ReviewComment, VersionHistory } from "@/components/integration/lesson-view";
import { IntegrationNav, Notice, pageClass, StatusBadge, titleClass } from "@/components/integration/ui";
import { IntegrationUnavailable } from "@/components/integration/unavailable";
import { Link } from "@/i18n/navigation";
import { loadLesson, loadLessonFiles, loadVersions, requireIntegrationUser } from "@/lib/integration/server";
import { isEditable, isUuid, PLACEHOLDER_ID } from "@/lib/integration/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Integration.meta.title")} — ${t("Common.brand")}` };
}

/** Bitta reja: muallif uchun — tahrirlash (qoralama yoki qaytarilgan) yoki ko'rish; ko'rib chiquvchi uchun — ko'rish. */
export default async function IntegrationLessonPage({ params, searchParams }: PageProps<"/[locale]/integration/[id]">) {
  const t = await getTranslations("Integration");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("title")} />}>
        <Lesson params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Lesson({ params, searchParams }: { params: PageProps<"/[locale]/integration/[id]">["params"]; searchParams: PageProps<"/[locale]/integration/[id]">["searchParams"] }) {
  const { locale: requested, id } = await params;
  const access = await requireIntegrationUser(requested);
  if ("unavailable" in access) return <IntegrationUnavailable />;
  if (!isUuid(id)) notFound();
  const loaded = await loadLesson(access.session, id);
  if (!loaded.ok) return <IntegrationUnavailable />;
  const lesson = loaded.value;
  if (!lesson) notFound();
  const versions = await loadVersions(access.session, lesson.id);
  if (!versions.ok) return <IntegrationUnavailable />;
  const files = await loadLessonFiles(access.session, lesson.id);
  if (!files.ok) return <IntegrationUnavailable />;
  const t = await getTranslations("Integration");
  const search = await searchParams;
  const mine = lesson.authorId === access.userId;
  const editable = mine && isEditable(lesson.status);

  return (
    <>
      <IntegrationNav current="mine" canReview={access.canReview} />
      <Link href={mine ? "/integration" : "/integration/review"} className="text-sm text-muted underline-offset-4 hover:underline">
        ← {mine ? t("form.back") : t("review.back")}
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{lesson.title}</h1>
        <StatusBadge status={lesson.status} />
      </div>
      <p className="mt-2 text-muted">{t("home.grade", { grade: lesson.grade })}</p>

      <div className="mt-6 grid gap-4">
        {search.created === "1" && <Notice>{t("form.created")}</Notice>}
        {search.submitted === "1" && <Notice>{t("form.submitted")}</Notice>}
        {mine && lesson.status === "returned" && <Notice tone="info">{t("form.returnedNotice")}</Notice>}
        <ReviewComment lesson={lesson} />
        {!editable && mine && <p className="text-muted">{t("view.readonly")}</p>}
      </div>

      <div className="mt-8">
        {editable ? (
          <>
            <h2 className="sr-only">{t("form.editTitle")}</h2>
            <LessonEditor locale={access.locale} lesson={{ id: lesson.id, revision: lesson.revision, fields: lesson }} />
            {lesson.status === "draft" && (
              <div className="mt-10 border-t border-line pt-6">
                <DeleteLessonForm id={lesson.id} locale={access.locale} />
              </div>
            )}
          </>
        ) : (
          <LessonView lesson={lesson} />
        )}
      </div>
      <div className="mt-10 border-t border-line pt-6">
        <LessonFiles lessonId={lesson.id} files={files.value} editable={editable} />
      </div>
      <div className="mt-10">
        <VersionHistory lesson={lesson} versions={versions.value} />
      </div>
    </>
  );
}
