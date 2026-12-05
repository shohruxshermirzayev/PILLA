import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { EnrollmentBadge, Notice, PeriodBadge, PracticeNav, pageClass, titleClass, Warning } from "@/components/practice/ui";
import { PracticeUnavailable } from "@/components/practice/unavailable";
import { SectionFor, type WorkspaceView, workspaceTabs } from "@/components/practice/workspace";
import { Link } from "@/i18n/navigation";
import { loadWorkspace, requirePracticeUser } from "@/lib/practice/server";
import { isTab, isUuid, PLACEHOLDER_ID } from "@/lib/practice/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Practice.meta.title")} — ${t("Common.brand")}` };
}

/** Amaliyot ish maydoni: talaba — o'z ishlari; rahbar va Admin — ko'rib chiqish va baho. Bo'lim `?tab=` bilan. */
export default async function PracticeWorkspacePage({ params, searchParams }: PageProps<"/[locale]/practice/[id]">) {
  const t = await getTranslations("Practice");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("title")} />}>
        <WorkspacePage params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WorkspacePage({ params, searchParams }: { params: PageProps<"/[locale]/practice/[id]">["params"]; searchParams: PageProps<"/[locale]/practice/[id]">["searchParams"] }) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requirePracticeUser(requested);
  if ("unavailable" in access) return <PracticeUnavailable />;
  const loaded = await loadWorkspace(access.session, id);
  if (!loaded.ok) return <PracticeUnavailable />;
  if (!loaded.value) notFound();
  const ws = loaded.value;
  const t = await getTranslations("Practice");
  const search = await searchParams;
  const tab = isTab(search.tab) ? search.tab : "overview";
  const isOwner = ws.card.viewer === "student";
  const view: WorkspaceView = {
    ws,
    locale: access.locale,
    userId: access.userId,
    isOwner,
    isReviewer: !isOwner,
    isAdmin: ws.card.viewer === "admin",
    canWrite: isOwner && ws.card.status === "active" && ws.card.period.status === "open",
    today: new Date().toISOString().slice(0, 10),
  };
  const tabs = workspaceTabs(view);

  return (
    <>
      <PracticeNav current={isOwner ? "home" : "review"} canReview={access.isSupervisor} canManage={access.canManage} />
      <Link href={isOwner ? "/practice" : "/practice/review"} className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {isOwner ? t("workspace.backHome") : t("workspace.backQueue")}
      </Link>
      <header className="mt-2 flex flex-col gap-3">
        {!isOwner && <p className="text-muted">{ws.card.period.title}</p>}
        <h1 className={`${titleClass} break-words`}>{isOwner ? ws.card.period.title : ws.card.studentName}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodBadge status={ws.card.period.status} />
          <EnrollmentBadge status={ws.card.status} />
          {!isOwner && ws.card.groupName && <span className="text-sm text-muted">{ws.card.groupName}</span>}
        </div>
      </header>
      <div className="mt-4 grid gap-3">
        {isOwner && ws.card.period.status === "closed" && <Warning>{t("workspace.closed")}</Warning>}
        {isOwner && ws.card.status === "withdrawn" && <Warning>{t("workspace.withdrawn")}</Warning>}
        {ws.card.status === "completed" && <Notice>{t("workspace.completed")}</Notice>}
      </div>
      <nav aria-label={t("workspace.sections")} className="mt-6 border-b border-line">
        <ul className="flex flex-wrap gap-1">
          {tabs.map((item) => (
            <li key={item.key}>
              <Link
                href={`/practice/${ws.card.id}?tab=${item.key}`}
                aria-current={tab === item.key ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-[0.95rem] ${tab === item.key ? "border-thread font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}
              >
                {t(`tabs.${item.key}`)}
                {item.count ? (
                  <span className="rounded-full bg-surface-2 px-2 text-sm text-ink tabular-nums" aria-label={t("workspace.waitingCount", { count: item.count })}>
                    {item.count}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section aria-labelledby="pp-section-title" className="mt-8">
        <h2 id="pp-section-title" className="mb-5 font-serif text-xl font-medium sm:text-2xl">
          {t(`tabs.${tab}`)}
        </h2>
        <SectionFor tab={tab} view={view} />
      </section>
    </>
  );
}
