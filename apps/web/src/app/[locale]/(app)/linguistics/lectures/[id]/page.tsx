import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LectureBody } from "@/components/linguistics/lecture-body";
import { LectureMedia } from "@/components/linguistics/lecture-media";
import { ExerciseCard } from "@/components/linguistics/practice";
import { TestCardView } from "@/components/linguistics/test-card";
import { MarkTopicButton } from "@/components/linguistics/topic-status";
import { BackLink, OpenLink, LinguisticsNav, pageClass, sectionTitleClass, SourceNote, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadSectionCatalog, loadTopicPage, requireLinguisticsUser } from "@/lib/linguistics/server";
import { loadLectureMedia } from "@/lib/linguistics/media";
import { sectionTitle } from "@/lib/linguistics/sections";
import { isUuid, PLACEHOLDER_ID } from "@/lib/linguistics/shared";
import { OriginNote } from "@/components/linguistics/script";
import { transliterate } from "@/lib/linguistics/scripts";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.meta.title")} — ${t("Common.brand")}` };
}

/** Mavzu: maqsad, ma'ruza matni, manba, mavzu mashqlari va testlari, «o'rganildi» belgisi, oldingi/keyingi mavzu. Matn (sarlavha, ro'yxat, jadval, ishlangan misol; HTML emas). Qoralamani faqat tahrirlovchi ko'radi (RLS). */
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
  const [loaded, catalog, media] = await Promise.all([loadTopicPage(access.session, id), loadSectionCatalog(access.session, access.locale), loadLectureMedia(access.session, id)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  if (!loaded.value) notFound();
  // Talabaga ko'rinmaydigan (arxivdagi) bo'lim mavzusi ham «topilmadi»; muharrir ko'rib chiqishi mumkin.
  if (!access.canEdit && !catalog.value.some((section) => section.code === loaded.value?.lecture.section && section.status === "active")) notFound();
  const { lecture, exercises, tests, topics, counterparts } = loaded.value;
  // O'zbekcha interfeysda ma'ruza ichidagi yorliq — kontent yozuvida (asos — lotin matn, kerak bo'lsa o'giriladi).
  const exampleLabel =
    access.locale === "uz" || access.locale === "uz-Cyrl"
      ? transliterate((await getTranslations({ locale: "uz", namespace: "Linguistics.lecture" }))("example"), lecture.script)
      : undefined;
  // Tanlangan yozuvdagi nusxa (boshqa yozuvdagi mavzu ochilsa — havola yoki «hali tayyor emas»).
  const chosen = lecture.script === access.script ? null : (counterparts.find((item) => item.script === access.script) ?? null);
  const t = await getTranslations("Linguistics");
  // Ketma-ketlik: barcha nashr qilingan mavzular o'quv tartibida (qoralama ko'rib chiqilayotganda — ro'yxatda yo'q).
  const index = topics.findIndex((topic) => topic.lectureId === lecture.id);
  const topic = index >= 0 ? topics[index] : null;
  const previous = index > 0 ? topics[index - 1] : null;
  const next = index >= 0 && index < topics.length - 1 ? topics[index + 1] : null;

  return (
    <>
      <LinguisticsNav current={null} canEdit={access.canEdit} />
      <BackLink href={`/linguistics/${lecture.section}`}>{sectionTitle(catalog.value, lecture.section)}</BackLink>
      {lecture.script !== access.script && (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-line bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="topic-script">
          <p className="text-sm text-muted">
            {t("script.topicIn", { script: t(`script.name.${lecture.script}`) })}{" "}
            {!chosen && t("script.missingIn", { script: t(`script.name.${access.script}`) })}
          </p>
          {chosen && <OpenLink href={`/linguistics/lectures/${chosen.id}`} label={t("script.openIn", { script: t(`script.name.${chosen.script}`) })} />}
        </div>
      )}
      <article className="mt-3 max-w-[70ch]" lang={lecture.script === "cyrl" ? "uz-Cyrl" : "uz-Latn"}>
        <h1 className={titleClass}>{lecture.title}</h1>
        <OriginNote origin={lecture.origin} />
        {topic && <p className="mt-3 text-sm text-muted">{topic.done ? t("topic.statusDone") : t("topic.statusTodo")}</p>}
        {lecture.objective && (
          <section aria-labelledby="lg-objective" className="mt-6 rounded-2xl border border-line bg-surface-2 p-5">
            <h2 id="lg-objective" className="text-sm font-medium text-muted">
              {t("topic.objective")}
            </h2>
            <p className="mt-2 leading-relaxed whitespace-pre-line">{lecture.objective}</p>
          </section>
        )}
        <div className="mt-8">
          <LectureBody body={lecture.body} exampleLabel={exampleLabel} />
        </div>
        <LectureMedia items={media} locale={access.locale} />
        <div className="mt-8">
          <SourceNote type={lecture.sourceType} reference={lecture.sourceRef} />
        </div>
      </article>

      {exercises.length > 0 && (
        <section aria-labelledby="lg-topic-exercises" className="mt-12">
          <h2 id="lg-topic-exercises" className={sectionTitleClass}>
            {t("topic.exercisesTitle")}
          </h2>
          <div className="mt-4 grid gap-5">
            {exercises.map((exercise, number) => (
              <ExerciseCard key={exercise.id} number={number + 1} exercise={exercise} />
            ))}
          </div>
        </section>
      )}

      {tests.length > 0 && (
        <section aria-labelledby="lg-topic-tests" className="mt-12">
          <h2 id="lg-topic-tests" className={sectionTitleClass}>
            {t("topic.testsTitle")}
          </h2>
          <ul className="mt-4 grid gap-4">
            {tests.map((test) => (
              <TestCardView key={test.id} test={test} locale={access.locale} headingLevel={3} />
            ))}
          </ul>
        </section>
      )}

      {topic && (
        <section aria-labelledby="lg-topic-mark" className="mt-12 border-t border-line pt-8">
          <h2 id="lg-topic-mark" className="sr-only">
            {t("topic.markTitle")}
          </h2>
          <MarkTopicButton key={String(topic.done)} lectureId={lecture.id} done={topic.done} />
        </section>
      )}

      {(previous || next) && (
        <nav aria-label={t("topic.sequence")} className="mt-10 grid gap-3 sm:grid-cols-2">
          {previous ? (
            <Link href={`/linguistics/lectures/${previous.lectureId}`} className="cursor-pointer rounded-2xl border border-line bg-surface p-4 transition-[border-color,background-color] duration-150 hover:border-primary hover:bg-surface-2 focus-visible:outline-offset-4">
              <span className="block text-sm text-muted">← {t("topic.previous")}</span>
              <span className="mt-1 block font-medium break-words">{previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={`/linguistics/lectures/${next.lectureId}`} className="cursor-pointer rounded-2xl border border-line bg-surface p-4 transition-[border-color,background-color] duration-150 hover:border-primary hover:bg-surface-2 focus-visible:outline-offset-4 text-right">
              <span className="block text-sm text-muted">{t("topic.next")} →</span>
              <span className="mt-1 block font-medium break-words">{next.title}</span>
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
