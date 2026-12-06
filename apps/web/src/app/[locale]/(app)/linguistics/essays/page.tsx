import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { EssayStatusBadge } from "@/components/linguistics/essays";
import { LinguisticsNav, linkClass, pageClass, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadEssayTasks } from "@/lib/linguistics/essays";
import { loadSectionCatalog, requireLinguisticsUser } from "@/lib/linguistics/server";
import { groupBySection } from "@/lib/linguistics/sections";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.essays.title")} — ${t("Common.brand")}` };
}

/** Yozma ishlar: nashr qilingan topshiriqlar (bo'limlar bo'yicha) va talabaning har biri bo'yicha holati. */
export default async function LinguisticsEssaysPage({ params }: PageProps<"/[locale]/linguistics/essays">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("essays.title")} />}>
        <Essays params={params} />
      </Suspense>
    </div>
  );
}

async function Essays({ params }: { params: PageProps<"/[locale]/linguistics/essays">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const [loaded, catalog] = await Promise.all([loadEssayTasks(access.session, access.userId), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const tasks = loaded.value;

  return (
    <>
      <LinguisticsNav current="essays" canEdit={access.canEdit} />
      <h1 className={titleClass}>{t("essays.title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("essays.intro")}</p>
      {access.canEdit && (
        <p className="mt-3 max-w-[64ch] text-muted">
          <Link href="/linguistics/review" className={linkClass}>
            {t("essays.reviewLink")}
          </Link>
        </p>
      )}

      {tasks.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{t("essays.empty")}</p>
      ) : (
        groupBySection(catalog.value, tasks, (task) => task.section).map(({ section, items }) => {
          return (
            <section key={section.code} aria-labelledby={`lg-essays-${section.code}`} className="mt-10">
              <h2 id={`lg-essays-${section.code}`} className={sectionTitleClass}>
                {section.title}
              </h2>
              <ul className="mt-4 grid gap-3">
                {items.map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                    <span className="min-w-0">
                      <Link href={`/linguistics/essays/${task.id}`} className={`break-words ${linkClass}`}>
                        {task.title}
                      </Link>
                      <span className="mt-0.5 block text-sm text-muted">{t("essays.words", { min: task.minWords, max: task.maxWords })}</span>
                    </span>
                    {task.latest ? <EssayStatusBadge status={task.latest.status} /> : <span className="text-sm text-muted">{t("essays.notStarted")}</span>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
