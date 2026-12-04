import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LinguisticsNav, pageClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadOverview, requireLinguisticsUser } from "@/lib/linguistics/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.meta.title")} — ${t("Common.brand")}` };
}

/** L moduli bosh sahifasi: 8 bo'lim, har birida ma'ruzalar soni va mashqlar bo'yicha o'zlashtirish. */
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
  const loaded = await loadOverview(access.session);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const { progress, lectures } = loaded.value;

  return (
    <>
      <LinguisticsNav current="home" canEdit={access.canEdit} />
      <h1 className={titleClass}>{t("title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("intro")}</p>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {progress.map((item) => {
          const name = t(`sections.${item.section}`);
          const empty = item.published === 0 && lectures[item.section] === 0;
          const share = item.published > 0 ? Math.round((item.mastered / item.published) * 100) : 0;
          return (
            <li key={item.section} className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-lg font-semibold">
                <Link href={`/linguistics/${item.section}`} aria-label={t("home.open", { section: name })} className="underline-offset-4 hover:underline">
                  {name}
                </Link>
              </h2>
              {empty ? (
                <p className="mt-2 text-sm text-muted">{t("home.empty")}</p>
              ) : (
                <>
                  <p className="mt-2 text-sm text-muted">{lectures[item.section] > 0 ? t("home.lectures", { count: lectures[item.section] }) : t("home.lecturesNone")}</p>
                  <p className="mt-1 text-sm text-ink">{t("home.progress", { mastered: item.mastered, published: item.published })}</p>
                  <div className="mt-3 h-2 rounded-full bg-surface-2" role="presentation">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${share}%` }} />
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
