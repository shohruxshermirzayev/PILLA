import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Empty, PracticeNav, pageClass, titleClass } from "@/components/practice/ui";
import { PracticeUnavailable } from "@/components/practice/unavailable";
import { Link } from "@/i18n/navigation";
import { loadReviewQueue, requirePracticeUser } from "@/lib/practice/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Practice.review.title")} — ${t("Common.brand")}` };
}

const TAB = { entry: "diary", lesson: "lessons", submission: "tasks", portfolio: "portfolio", report: "report", assessment: "assessment" } as const;

/** Ko'rib chiqish navbati: rahbar — o'z talabalarining yuborilgan ishlari; Admin — hammasi va tasdiq kutayotgan baholar. */
export default async function PracticeReviewPage({ params }: PageProps<"/[locale]/practice/review">) {
  const t = await getTranslations("Practice");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={5} label={t("review.title")} />}>
        <Queue params={params} />
      </Suspense>
    </div>
  );
}

async function Queue({ params }: { params: PageProps<"/[locale]/practice/review">["params"] }) {
  const { locale: requested } = await params;
  const access = await requirePracticeUser(requested, "reviewer");
  if ("unavailable" in access) return <PracticeUnavailable />;
  const queue = await loadReviewQueue(access.session, null);
  if (!queue.ok) return <PracticeUnavailable />;
  const t = await getTranslations("Practice");
  const format = await getFormatter();
  return (
    <>
      <PracticeNav current="review" canReview={access.isSupervisor} canManage={access.canManage} />
      <h1 className={titleClass}>{t("review.title")}</h1>
      <p className="mt-3 max-w-[64ch] text-muted">{access.canManage ? t("review.introAdmin") : t("review.intro")}</p>
      {queue.value.length === 0 ? (
        <div className="mt-8">
          <Empty>{t("review.empty")}</Empty>
        </div>
      ) : (
        <ul className="mt-8 grid gap-3">
          {queue.value.map((item) => {
            const anchor = item.targetType === "entry" || item.targetType === "lesson" || item.targetType === "portfolio" ? `#${item.targetType}-${item.targetId}` : "";
            const href = `/practice/${item.enrollmentId}?tab=${TAB[item.targetType]}${anchor}`;
            return (
              <li key={`${item.targetType}-${item.targetId}`} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={href} className="min-w-0 font-semibold break-words underline-offset-4 hover:underline">
                    {item.studentName}
                    {item.groupName ? ` · ${item.groupName}` : ""}
                  </Link>
                  {item.submittedAt && <span className="text-sm text-muted">{format.dateTime(new Date(item.submittedAt), { dateStyle: "medium", timeStyle: "short" })}</span>}
                </div>
                <p className="mt-1 text-[0.95rem]">
                  {t(`targets.${item.targetType}`)}
                  {item.title ? `: ${item.title}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
