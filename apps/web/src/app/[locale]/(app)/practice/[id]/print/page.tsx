import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { PrintButton } from "@/components/practice/print-button";
import { Facts, pageClass, Paragraphs } from "@/components/practice/ui";
import { PracticeUnavailable } from "@/components/practice/unavailable";
import { Link } from "@/i18n/navigation";
import { loadWorkspace, requirePracticeUser } from "@/lib/practice/server";
import { isUuid, pickText, PLACEHOLDER_ID, REPORT_SECTIONS } from "@/lib/practice/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Practice.print.title")} — ${t("Common.brand")}` };
}

/**
 * Yakuniy hisobot (chop etish yoki PDF): amaliyot ma'lumotlari, natijalar, hisobot matni va (tasdiqlangan bo'lsa) baho.
 * Talaba — o'z ishchi nusxasi; rahbar va Admin — oxirgi topshirilgan versiya.
 */
export default async function PracticePrintPage({ params }: PageProps<"/[locale]/practice/[id]/print">) {
  const t = await getTranslations("Practice");
  return (
    <div className={`${pageClass} print:max-w-none print:p-0`}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("print.title")} />}>
        <PrintView params={params} />
      </Suspense>
    </div>
  );
}

async function PrintView({ params }: { params: PageProps<"/[locale]/practice/[id]/print">["params"] }) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requirePracticeUser(requested);
  if ("unavailable" in access) return <PracticeUnavailable />;
  const loaded = await loadWorkspace(access.session, id);
  if (!loaded.ok) return <PracticeUnavailable />;
  if (!loaded.value) notFound();
  const ws = loaded.value;
  const t = await getTranslations("Practice");
  const format = await getFormatter();
  const day = (value: string) => format.dateTime(new Date(`${value.slice(0, 10)}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" });
  const isOwner = ws.card.viewer === "student";
  const sections = isOwner ? (ws.report?.sections ?? {}) : (ws.versions[0]?.sections ?? {});
  const a = ws.assessment?.status === "confirmed" ? ws.assessment : null;
  const rubric = a ? ws.rubrics.find((item) => item.id === a.rubricId) : undefined;
  const p = ws.progress;

  return (
    <article className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/practice/${ws.card.id}?tab=report`} className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
          ← {t("print.back")}
        </Link>
        <PrintButton />
      </div>
      <header>
        <p className="text-muted">{t("print.kicker")}</p>
        <h1 className="mt-1 font-serif text-3xl font-medium">{ws.card.studentName}</h1>
        <p className="mt-2">{ws.card.period.title}</p>
      </header>
      <Facts
        items={[
          [t("overview.dates"), `${day(ws.card.period.startsOn)} — ${day(ws.card.period.endsOn)}`],
          [t("overview.group"), ws.card.groupName],
          [t("overview.studyForm"), ws.card.studyForm ? t(`studyForms.${ws.card.studyForm}`) : null],
          [t("overview.institution"), ws.card.institution ? pickText(ws.card.institution, access.locale) : null],
          [t("overview.place"), ws.card.place ?? ws.card.placeOther],
          [t("overview.class"), ws.card.classLabel],
          [t("overview.mentor"), [ws.card.mentorName, ws.card.mentorPosition].filter(Boolean).join(", ")],
          [t("overview.supervisor"), ws.card.supervisorName],
        ]}
      />
      <section>
        <h2 className="font-serif text-xl font-medium">{t("print.results")}</h2>
        <ul className="mt-3 grid gap-1">
          <li>{t("print.diary", { count: p.entries.accepted ?? 0 })}</li>
          <li>{t("print.observed", { count: p.observed.accepted ?? 0 })}</li>
          <li>{t("print.taught", { count: p.taught.accepted ?? 0 })}</li>
          <li>{t("print.tasks", { done: p.tasksAccepted, total: p.tasksRequired })}</li>
          <li>{t("print.portfolio", { count: p.portfolio })}</li>
        </ul>
      </section>
      <section className="grid gap-5">
        <h2 className="font-serif text-xl font-medium">{t("print.report")}</h2>
        {REPORT_SECTIONS.filter((section) => sections[section]?.trim()).map((section) => (
          <div key={section} className="break-inside-avoid">
            <h3 className="font-medium">{t(`reportSections.${section}`)}</h3>
            <Paragraphs text={sections[section] ?? ""} className="mt-1" />
          </div>
        ))}
        {REPORT_SECTIONS.every((section) => !sections[section]?.trim()) && <p className="text-muted">{t("print.noReport")}</p>}
      </section>
      <section>
        <h2 className="font-serif text-xl font-medium">{t("print.assessment")}</h2>
        {a ? (
          <div className="mt-3 grid gap-3">
            <p className="text-2xl font-medium">{a.percent !== null ? t("assessment.percent", { value: a.percent }) : t("assessment.noPercent")}</p>
            {rubric && (
              <table className="w-full border-collapse text-left text-[0.95rem]">
                <thead>
                  <tr className="border-b border-line">
                    <th className="py-2 pr-3 font-medium">{t("print.criterion")}</th>
                    <th className="py-2 pr-3 font-medium">{t("print.weight")}</th>
                    <th className="py-2 font-medium">{t("print.score")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rubric.criteria.map((criterion) => (
                    <tr key={criterion.code} className="border-b border-line">
                      <td className="py-2 pr-3">{pickText(criterion.title, access.locale)}</td>
                      <td className="py-2 pr-3 tabular-nums">{criterion.weight}</td>
                      <td className="py-2 tabular-nums">{a.scores[criterion.code] ?? "—"} / 4</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {a.summary && <Paragraphs text={a.summary} />}
            {a.confirmedAt && <p className="text-sm text-muted">{t("assessment.confirmedAt", { date: day(a.confirmedAt) })}</p>}
          </div>
        ) : (
          <p className="mt-3 text-muted">{t("print.noAssessment")}</p>
        )}
      </section>
    </article>
  );
}
