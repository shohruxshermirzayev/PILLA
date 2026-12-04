import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LinguisticsNav, pageClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadLecture, requireLinguisticsUser } from "@/lib/linguistics/server";
import { isUuid, paragraphs, PLACEHOLDER_ID } from "@/lib/linguistics/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.meta.title")} — ${t("Common.brand")}` };
}

/** Ma'ruza: nashr qilingan matn (xatboshilar; HTML emas). Qoralamani faqat tahrirlovchi ko'radi (RLS). */
export default async function LinguisticsLecturePage({ params }: PageProps<"/[locale]/linguistics/lectures/[id]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("title")} />}>
        <LectureView params={params} />
      </Suspense>
    </div>
  );
}

async function LectureView({ params }: { params: PageProps<"/[locale]/linguistics/lectures/[id]">["params"] }) {
  const { locale: requested, id } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  if (!isUuid(id)) notFound();
  const loaded = await loadLecture(access.session, id);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const lecture = loaded.value;
  if (!lecture) notFound();
  const t = await getTranslations("Linguistics");

  return (
    <>
      <LinguisticsNav current={null} canEdit={access.canEdit} />
      <Link href={`/linguistics/${lecture.section}`} className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t(`sections.${lecture.section}`)}
      </Link>
      <article className="mt-3 max-w-[70ch]">
        <h1 className={titleClass}>{lecture.title}</h1>
        <div className="mt-8 grid gap-5 text-[1.05rem] leading-relaxed">
          {paragraphs(lecture.body).map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">
              {paragraph}
            </p>
          ))}
        </div>
      </article>
    </>
  );
}
