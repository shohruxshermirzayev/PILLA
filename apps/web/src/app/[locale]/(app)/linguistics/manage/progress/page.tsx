import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LinguisticsNav, pageClass, sectionTitleClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadAdminOverview, loadSectionCatalog, requireLinguisticsUser } from "@/lib/linguistics/server";
import { sectionTitle } from "@/lib/linguistics/sections";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.monitor.title")} — ${t("Common.brand")}` };
}

/** O'zlashtirish monitoringi (faqat Admin): bo'limlar kesimida kontent va natijalar, talabalar ro'yxati. */
export default async function LinguisticsMonitorPage({ params }: PageProps<"/[locale]/linguistics/manage/progress">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("monitor.title")} />}>
        <Monitor params={params} />
      </Suspense>
    </div>
  );
}

const cell = "px-3 py-2 text-right tabular-nums";
const headCell = "px-3 py-2 text-right font-medium";

async function Monitor({ params }: { params: PageProps<"/[locale]/linguistics/manage/progress">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  // Talabalar natijalari — shaxsiy ma'lumot: faqat Admin (bazada ham tekshiriladi).
  if (!access.canManage) notFound();
  const [loaded, catalog] = await Promise.all([loadAdminOverview(access.session), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const t = await getTranslations("Linguistics");
  const format = await getFormatter();
  const { sections, totals, students } = loaded.value;
  const percent = (value: number | null) => (value === null ? "—" : `${Math.round(value)}%`);

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <Link href="/linguistics/manage" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("form.back")}
      </Link>
      <h1 className={`mt-3 ${titleClass}`}>{t("monitor.title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("monitor.intro")}</p>

      <dl className="mt-8 grid gap-3 sm:grid-cols-4">
        {[
          { label: t("monitor.learners"), value: String(totals.learners) },
          { label: t("monitor.active7d"), value: String(totals.active7d) },
          { label: t("monitor.testsSubmitted"), value: String(totals.testsSubmitted) },
          { label: t("monitor.averageTest"), value: percent(totals.averageTestPercent) },
        ].map((item) => (
          <div key={item.label} className="card p-4">
            <dt className="text-sm text-muted">{item.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="lg-monitor-sections" className="mt-12">
        <h2 id="lg-monitor-sections" className={sectionTitleClass}>
          {t("monitor.sectionsTitle")}
        </h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line" tabIndex={0} role="region" aria-labelledby="lg-monitor-sections">
          <table className="w-full min-w-[44rem] text-[0.95rem]">
            <thead className="bg-surface-2 text-sm text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  {t("monitor.section")}
                </th>
                <th scope="col" className={headCell}>
                  {t("monitor.topics")}
                </th>
                <th scope="col" className={headCell}>
                  {t("monitor.exercises")}
                </th>
                <th scope="col" className={headCell}>
                  {t("monitor.tests")}
                </th>
                <th scope="col" className={headCell}>
                  {t("monitor.answers")}
                </th>
                <th scope="col" className={headCell}>
                  {t("monitor.accuracy")}
                </th>
                <th scope="col" className={headCell}>
                  {t("monitor.learnersShort")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sections.map((row) => (
                <tr key={row.section} className="border-t border-line">
                  <th scope="row" className="px-3 py-2 text-left font-medium">
                    {sectionTitle(catalog.value, row.section)}
                  </th>
                  <td className={cell}>{t("monitor.publishedDraft", { published: row.lecturesPublished, draft: row.lecturesDraft })}</td>
                  <td className={cell}>{t("monitor.publishedDraft", { published: row.exercisesPublished, draft: row.exercisesDraft })}</td>
                  <td className={cell}>{row.testsPublished}</td>
                  <td className={cell}>{row.answers}</td>
                  <td className={cell}>{row.answers > 0 ? percent((row.correct / row.answers) * 100) : "—"}</td>
                  <td className={cell}>{row.learners}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="lg-monitor-students" className="mt-12">
        <h2 id="lg-monitor-students" className={sectionTitleClass}>
          {t("monitor.studentsTitle")}
        </h2>
        {students.length === 0 ? (
          <p className="mt-4 text-muted">{t("monitor.studentsEmpty")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line" tabIndex={0} role="region" aria-labelledby="lg-monitor-students">
            <table className="w-full min-w-[48rem] text-[0.95rem]">
              <thead className="bg-surface-2 text-sm text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    {t("monitor.student")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("monitor.topicsDone")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("monitor.answered")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("monitor.mastered")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("monitor.accuracy")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("monitor.testsSubmittedShort")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("monitor.testAverage")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("monitor.lastActive")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {students.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <th scope="row" className="px-3 py-2 text-left font-medium break-all">
                      {row.username}
                      {row.isTestAccount && <span className="ml-2 text-sm font-normal text-muted">({t("monitor.testAccount")})</span>}
                    </th>
                    <td className={cell}>{row.topicsDone}</td>
                    <td className={cell}>{row.answered}</td>
                    <td className={cell}>{row.mastered}</td>
                    <td className={cell}>{percent(row.accuracy)}</td>
                    <td className={cell}>{row.testsSubmitted}</td>
                    <td className={cell}>{percent(row.testPercent)}</td>
                    <td className={cell}>{row.lastActive ? format.dateTime(new Date(row.lastActive), { dateStyle: "medium" }) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
