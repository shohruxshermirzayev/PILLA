import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ReviewForm } from "@/components/admin/admin-forms";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { formatUzPhone } from "@pilla/shared";
import { loadApplications } from "@/lib/admin";
import { AdminUnavailable, requireAdmin } from "./guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.registrations.title")} — ${t("Common.brand")}` };
}

/** Admin: ro'yxat arizalari navbati (AUTH-04). */
export default async function RegistrationsPage({ params }: PageProps<"/[locale]/admin">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="registrations" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("registrations.pending")} /></div>}>
        <Registrations params={params} />
      </Suspense>
    </div>
  );
}

async function Registrations({ params }: { params: PageProps<"/[locale]/admin">["params"] }) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const t = await getTranslations("Admin.registrations");
  const ts = await getTranslations("Account.summary");
  const tc = await getTranslations("Auth.fields");
  const format = await getFormatter();
  const result = await loadApplications(guard.access.session, guard.locale);
  if (!result.ok) return <AdminUnavailable />;

  return (
    <section aria-labelledby="registrations-title" className="mt-8">
      <h1 id="registrations-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
        {t("title")}
      </h1>
      <p className="mt-2 text-muted" role="status">
        {t("count", { count: result.items.length })} · {t("waitingForUser", { count: result.waitingForUser })}
      </p>

      {result.items.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-8 grid gap-6">
          {result.items.map((application) => {
            const rows: [string, string | null][] = [
              [ts("username"), application.username],
              [ts("phone"), application.phone ? formatUzPhone(application.phone) : null],
              [tc("email.label"), application.email],
              [ts("institution"), application.institution],
              [ts("faculty"), application.facultyName],
              [ts("specialization"), application.specializationName],
              [ts("studyForm"), application.studyForm ? tc(`studyForm.options.${application.studyForm}`) : null],
              [ts("course"), application.courseYear ? tc("courseYear.option", { year: application.courseYear }) : null],
              [ts("group"), application.groupName],
              [tc("birthDate.label"), application.birthDate ? format.dateTime(new Date(application.birthDate), { dateStyle: "long", timeZone: "UTC" }) : null],
              [tc("birthPlace.label"), application.birthPlace],
            ];
            return (
              <li key={application.id} className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
                <article aria-labelledby={`application-${application.id}`}>
                  <header className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 id={`application-${application.id}`} className="text-lg font-semibold">
                      {application.fullName}
                    </h2>
                    <p className="text-sm text-muted">
                      {t("submitted")}:{" "}
                      <time dateTime={application.submittedAt}>
                        {format.dateTime(new Date(application.submittedAt), { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    </p>
                  </header>
                  <dl className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-2 text-[0.95rem] sm:grid-cols-2">
                    {rows
                      .filter((row): row is [string, string] => Boolean(row[1]))
                      .map(([label, value]) => (
                        <div key={label} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                          <dt className="text-muted">{label}</dt>
                          <dd className="[overflow-wrap:anywhere]">{value}</dd>
                        </div>
                      ))}
                  </dl>
                  <div className="mt-6 border-t border-line pt-5">
                    <ReviewForm profileId={application.id} applicantName={application.fullName} />
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
