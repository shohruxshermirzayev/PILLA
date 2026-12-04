import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { IntegrationNav, Notice, pageClass, primaryButton, StatusBadge, SubjectChips, titleClass } from "@/components/integration/ui";
import { IntegrationUnavailable } from "@/components/integration/unavailable";
import { Link } from "@/i18n/navigation";
import { loadMyLessons, requireIntegrationUser } from "@/lib/integration/server";
import { totalMinutes } from "@/lib/integration/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Integration.meta.title")} — ${t("Common.brand")}` };
}

/** I moduli bosh sahifasi: talabaning integratsiyalashgan dars rejalari va yangi reja. */
export default async function IntegrationHomePage({ params, searchParams }: PageProps<"/[locale]/integration">) {
  const t = await getTranslations("Integration");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("title")} />}>
        <Home params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Home({ params, searchParams }: { params: PageProps<"/[locale]/integration">["params"]; searchParams: PageProps<"/[locale]/integration">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireIntegrationUser(requested);
  if ("unavailable" in access) return <IntegrationUnavailable />;
  const loaded = await loadMyLessons(access.session, access.userId);
  if (!loaded.ok) return <IntegrationUnavailable />;
  const t = await getTranslations("Integration");
  const format = await getFormatter();
  const search = await searchParams;
  const lessons = loaded.value;

  return (
    <>
      <IntegrationNav current="mine" canReview={access.canReview} />
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted">{t("subtitle")}</p>
          <h1 className={`mt-1 ${titleClass}`}>{t("title")}</h1>
          <p className="mt-3 max-w-[64ch] text-[1.05rem] leading-relaxed text-muted">{t("intro")}</p>
        </div>
        <Link href="/integration/new" className={`${primaryButton} shrink-0`}>
          {t("home.create")}
        </Link>
      </header>
      {search.deleted === "1" && (
        <div className="mt-6">
          <Notice>{t("form.deleted")}</Notice>
        </div>
      )}
      {lessons.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("home.empty")}</p>
      ) : (
        <ul className="mt-10 grid gap-4">
          {lessons.map((lesson) => (
            <li key={lesson.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  <Link href={`/integration/${lesson.id}`} className="underline-offset-4 hover:underline">
                    {lesson.title}
                  </Link>
                </h2>
                <StatusBadge status={lesson.status} />
              </div>
              <p className="mt-1 text-sm text-muted">
                {t("home.grade", { grade: lesson.grade })} · {t("home.stages", { count: lesson.stages.length, minutes: totalMinutes(lesson.stages) })} ·{" "}
                {t("home.updated", { date: format.dateTime(new Date(lesson.updatedAt), { dateStyle: "medium" }) })}
              </p>
              <div className="mt-3">
                <SubjectChips subjects={lesson.subjects} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
