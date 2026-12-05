import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Empty, EnrollmentBadge, PeriodBadge, PracticeNav, pageClass, smallButton, titleClass } from "@/components/practice/ui";
import { PracticeUnavailable } from "@/components/practice/unavailable";
import { Link } from "@/i18n/navigation";
import { loadMyEnrollments, loadReviewQueue, requirePracticeUser } from "@/lib/practice/server";
import { EXPORT_URL } from "@/lib/practice/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Practice.meta.title")} — ${t("Common.brand")}` };
}

/** A bosh sahifasi: talaba — o'z amaliyotlari; rahbar va Admin — ko'rib chiqish navbati, statistika, boshqaruv. */
export default async function PracticeHomePage({ params }: PageProps<"/[locale]/practice">) {
  const t = await getTranslations("Practice");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("title")} />}>
        <Home params={params} />
      </Suspense>
    </div>
  );
}

async function Home({ params }: { params: PageProps<"/[locale]/practice">["params"] }) {
  const { locale: requested } = await params;
  const access = await requirePracticeUser(requested);
  if ("unavailable" in access) return <PracticeUnavailable />;
  const t = await getTranslations("Practice");
  const format = await getFormatter();
  const reviewer = access.isSupervisor || access.canManage;
  const [mine, queue] = await Promise.all([
    access.isStudent ? loadMyEnrollments(access.session, access.userId) : Promise.resolve({ ok: true as const, value: [] }),
    reviewer ? loadReviewQueue(access.session, null) : Promise.resolve({ ok: true as const, value: [] }),
  ]);
  if (!mine.ok || !queue.ok) return <PracticeUnavailable />;
  const day = (value: string) => format.dateTime(new Date(`${value}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });

  return (
    <>
      <PracticeNav current="home" canReview={access.isSupervisor} canManage={access.canManage} />
      <header>
        <p className="text-muted">{t("subtitle")}</p>
        <h1 className={`mt-1 ${titleClass}`}>{t("title")}</h1>
        <p className="mt-3 max-w-[64ch] text-[1.05rem] leading-relaxed text-muted">{t("intro")}</p>
      </header>

      {reviewer && (
        <section aria-labelledby="pp-reviewer" className="mt-10 grid gap-4 sm:grid-cols-2">
          <h2 id="pp-reviewer" className="sr-only">
            {t("home.reviewerTitle")}
          </h2>
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-sm text-muted">{t("home.queue")}</p>
            <p className="mt-1 text-3xl font-medium tabular-nums">{queue.value.length}</p>
            <Link href="/practice/review" className={`mt-4 ${smallButton}`}>
              {t("home.openQueue")}
            </Link>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-sm text-muted">{access.canManage ? t("home.manageText") : t("home.statsText")}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              {access.canManage && (
                <Link href="/practice/manage" className={smallButton}>
                  {t("nav.manage")}
                </Link>
              )}
              <Link href="/practice/stats" className={smallButton}>
                {t("nav.stats")}
              </Link>
            </div>
          </div>
        </section>
      )}

      {access.isStudent && (
        <section aria-labelledby="pp-mine" className="mt-10">
          <h2 id="pp-mine" className="font-serif text-xl font-medium sm:text-2xl">
            {t("home.mine")}
          </h2>
          {mine.value.length === 0 ? (
            <div className="mt-4">
              <Empty>{t("home.empty")}</Empty>
            </div>
          ) : (
            <ul className="mt-4 grid gap-4">
              {mine.value.map((item) => (
                <li key={item.id} className="rounded-2xl border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="min-w-0 text-lg font-semibold break-words">
                      <Link href={`/practice/${item.id}`} aria-label={t("home.open", { title: item.period.title })} className="underline-offset-4 hover:underline">
                        {item.period.title}
                      </Link>
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <PeriodBadge status={item.period.status} />
                      <EnrollmentBadge status={item.status} />
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-muted">
                    {item.period.academicYear} · {day(item.period.startsOn)} — {day(item.period.endsOn)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {mine.value.length > 0 && (
            <p className="mt-6">
              <a href={EXPORT_URL} className={smallButton} download>
                {t("overview.export")}
              </a>
            </p>
          )}
        </section>
      )}

      {!access.isStudent && !reviewer && (
        <div className="mt-10">
          <Empty>{t("home.noRole")}</Empty>
        </div>
      )}
    </>
  );
}
