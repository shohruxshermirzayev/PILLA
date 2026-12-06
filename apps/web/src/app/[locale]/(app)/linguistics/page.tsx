import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LinguisticsNav, OpenLink, pageClass, primaryButton, titleClass } from "@/components/linguistics/ui";
import { ScriptSwitcher } from "@/components/linguistics/script";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadOverview, loadSectionCatalog, requireLinguisticsUser } from "@/lib/linguistics/server";
import { sectionTitle } from "@/lib/linguistics/sections";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.meta.title")} — ${t("Common.brand")}` };
}

/** L moduli bosh sahifasi: «davom ettirish», bo'limlar (mavzular holati va mashqlar bo'yicha o'zlashtirish). */
export default async function LinguisticsHomePage({ params }: PageProps<"/[locale]/linguistics">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("title")} />}>
        <Home params={params} />
      </Suspense>
    </div>
  );
}

async function Home({ params }: { params: PageProps<"/[locale]/linguistics">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const [loaded, catalog] = await Promise.all([loadOverview(access.session, access.script), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const sections = catalog.value;
  const t = await getTranslations("Linguistics");
  const { progress, topics } = loaded.value;
  const doneCount = topics.filter((topic) => topic.done).length;
  // Keyingi mavzu: o'quv tartibidagi birinchi o'rganilmagan mavzu.
  const next = topics.find((topic) => !topic.done) ?? null;

  return (
    <>
      <LinguisticsNav current="home" canEdit={access.canEdit} />
      <ScriptSwitcher current={access.script} />
      <h1 className={titleClass}>{t("title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("intro")}</p>
      {topics.length > 0 && (
        <section aria-labelledby="lg-continue" className="mt-8 rounded-2xl border border-line bg-surface-2 p-5 sm:p-6">
          <h2 id="lg-continue" className="text-sm font-medium text-muted">
            {t("home.topicsDone", { done: doneCount, total: topics.length })}
          </h2>
          {next ? (
            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm text-muted">{sectionTitle(sections, next.section)}</p>
                <p className="mt-1 text-lg font-semibold break-words">{next.title}</p>
              </div>
              <Link href={`/linguistics/lectures/${next.lectureId}`} className={`${primaryButton} shrink-0`} aria-label={t(doneCount > 0 ? "home.continueTopic" : "home.startTopic", { title: next.title })}>
                {doneCount > 0 ? t("home.continue") : t("home.start")}
              </Link>
            </div>
          ) : (
            <p className="mt-3 text-[0.95rem]">{t("home.allDone")}</p>
          )}
        </section>
      )}
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {progress.map((item) => {
          const name = sectionTitle(sections, item.section);
          const sectionTopics = topics.filter((topic) => topic.section === item.section);
          const sectionDone = sectionTopics.filter((topic) => topic.done).length;
          const empty = item.published === 0 && sectionTopics.length === 0;
          const share = item.published > 0 ? Math.round((item.mastered / item.published) * 100) : 0;
          return (
            <li key={item.section} className="card flex flex-col p-5">
              <h2 className="text-lg font-semibold">{name}</h2>
              {empty ? (
                <p className="mt-2 text-sm text-muted">{access.script === "latn" ? t("home.empty") : t("script.notReady")}</p>
              ) : (
                <>
                  <p className="mt-2 text-sm text-muted">
                    {sectionTopics.length > 0 ? t("home.topics", { done: sectionDone, total: sectionTopics.length }) : t("home.lecturesNone")}
                  </p>
                  <p className="mt-1 text-sm text-ink">{t("home.progress", { mastered: item.mastered, published: item.published })}</p>
                  <div className="mt-3 h-2 rounded-full bg-surface-2" role="presentation">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${share}%` }} />
                  </div>
                </>
              )}
              <div className="mt-auto pt-4">
                <OpenLink href={`/linguistics/${item.section}`} label={t("open.section")} name={t("home.open", { section: name })} />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
