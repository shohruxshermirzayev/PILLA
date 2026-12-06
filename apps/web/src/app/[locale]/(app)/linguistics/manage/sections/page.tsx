import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ReorderButtons } from "@/components/linguistics/editors";
import { SectionRowActions, SectionStatusBadge } from "@/components/linguistics/sections-admin";
import { LinguisticsNav, Notice, pageClass, primaryButton, smallButton, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadSectionsManage, requireLinguisticsUser } from "@/lib/linguistics/server";
import { localizedText } from "@/lib/linguistics/sections";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.sectionsAdmin.title")} — ${t("Common.brand")}` };
}

/** L-1 bo'limlari (faqat Admin): ro'yxat, kontent soni, holat, tartib, arxiv va bo'sh bo'limni o'chirish (D-76). */
export default async function LinguisticsSectionsPage({ params, searchParams }: PageProps<"/[locale]/linguistics/manage/sections">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("sectionsAdmin.title")} />}>
        <Sections params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Sections({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/linguistics/manage/sections">["params"];
  searchParams: PageProps<"/[locale]/linguistics/manage/sections">["searchParams"];
}) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  // Bo'limlarni faqat Admin boshqaradi (bazada ham tekshiriladi); Expert va talaba uchun sahifa yo'q.
  if (!access.canManage) notFound();
  const loaded = await loadSectionsManage(access.session);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const search = await searchParams;
  const sections = loaded.value;
  const codes = sections.map((section) => section.code);

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <Link href="/linguistics/manage" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("form.back")}
      </Link>
      <header className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className={titleClass}>{t("sectionsAdmin.title")}</h1>
          <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("sectionsAdmin.intro")}</p>
        </div>
        <Link href="/linguistics/manage/sections/new" className={`${primaryButton} shrink-0`}>
          {t("sectionsAdmin.new")}
        </Link>
      </header>
      {typeof search.saved === "string" && (
        <div className="mt-6">
          <Notice>{t("sectionsAdmin.saved")}</Notice>
        </div>
      )}
      {sections.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{t("sectionsAdmin.empty")}</p>
      ) : (
        <ol className="mt-8 grid gap-3">
          {sections.map((section, index) => {
            const title = localizedText(section.title, access.locale) || section.code;
            const total = section.lectures + section.exercises + section.tests + section.essayTasks;
            return (
              <li key={section.code} className="rounded-xl border border-line bg-surface px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold break-words">
                      {section.status === "active" ? (
                        <Link href={`/linguistics/${section.code}`} className="underline-offset-4 hover:underline">
                          {title}
                        </Link>
                      ) : (
                        title
                      )}
                    </h2>
                    <p className="mt-0.5 font-mono text-sm text-muted">{section.code}</p>
                    <p className="mt-1 text-sm text-muted">
                      {t("sectionsAdmin.counts", { lectures: section.lectures, exercises: section.exercises, tests: section.tests, essays: section.essayTasks })}
                      {section.published > 0 && <> · {t("sectionsAdmin.publishedCount", { count: section.published })}</>}
                    </p>
                  </div>
                  <SectionStatusBadge status={section.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-start gap-2">
                  <Link href={`/linguistics/manage/sections/${section.code}`} aria-label={t("sectionsAdmin.editNamed", { title })} className={smallButton}>
                    {t("sectionsAdmin.edit")}
                  </Link>
                  <ReorderButtons kind="section" ids={codes} index={index} label={title} />
                  <SectionRowActions code={section.code} title={title} status={section.status} published={section.published} total={total} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
