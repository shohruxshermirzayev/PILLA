import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Link } from "@/i18n/navigation";
import { loadOverview, total } from "@/lib/admin-console";
import { aiHealth } from "@/lib/ai/mentor";
import { AdminUnavailable, requireAdmin } from "../guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.overview.title")} — ${t("Common.brand")}` };
}

/** Admin umumiy ko'rinishi: foydalanuvchilar, modullar faolligi, xabarlar va so'nggi 14 kun — bitta sahifada. */
export default async function OverviewPage({ params }: PageProps<"/[locale]/admin/overview">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="overview" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("overview.title")} /></div>}>
        <Overview params={params} />
      </Suspense>
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4">
      <dt className="text-[0.95rem] text-muted">{label}</dt>
      <dd className="mt-1 font-serif text-3xl leading-tight font-medium tabular-nums">{value}</dd>
      {hint && <dd className="mt-1 text-sm text-muted">{hint}</dd>}
    </div>
  );
}

async function Overview({ params }: { params: PageProps<"/[locale]/admin/overview">["params"] }) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const [result, ai] = await Promise.all([loadOverview(guard.access.session, guard.locale), aiHealth()]);
  if (!result.ok) return <AdminUnavailable />;
  const t = await getTranslations("Admin.overview");
  const format = await getFormatter();
  const n = (value: number) => format.number(value);
  const o = result.value;
  const users = o.users.byStatus;
  const m = o.modules;
  const maxEvents = Math.max(1, ...o.activity.map((day) => day.events));
  const dayLabel = (day: string) => format.dateTime(new Date(`${day}T00:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
  const correctShare = m.linguistics.attempts > 0 ? Math.round((m.linguistics.correct / m.linguistics.attempts) * 100) : null;

  const modules = [
    {
      key: "observation",
      href: "/observation",
      rows: [
        [t("rows.observationsSubmitted"), n((m.observation.observations.submitted ?? 0) + (m.observation.observations.graded ?? 0))],
        [t("rows.observationsInProgress"), n((m.observation.observations.in_progress ?? 0) + (m.observation.observations.returned ?? 0))],
        [t("rows.submissions"), n(m.observation.submissions)],
      ],
    },
    {
      key: "integration",
      href: "/integration",
      rows: [
        [t("rows.lessonsTotal"), n(total(m.integration.lessons))],
        [t("rows.lessonsSubmitted"), n(m.integration.lessons.submitted ?? 0)],
        [t("rows.lessonsApproved"), n(m.integration.lessons.approved ?? 0)],
      ],
    },
    {
      key: "linguistics",
      href: "/linguistics",
      rows: [
        [t("rows.learners"), n(m.linguistics.students)],
        [t("rows.attempts"), correctShare === null ? n(m.linguistics.attempts) : t("rows.attemptsCorrect", { count: n(m.linguistics.attempts), share: correctShare })],
        [t("rows.lectures"), n(m.linguistics.lecturesCompleted)],
        [t("rows.tests"), n(m.linguistics.tests.submitted ?? 0)],
      ],
    },
    {
      key: "projects",
      href: "/projects",
      rows: [
        [t("rows.projectsPublished"), n(m.projects.projects.approved ?? 0)],
        [t("rows.projectsReview"), n(m.projects.projects.submitted ?? 0)],
        [t("rows.ordersPaid"), n(m.projects.orders.paid ?? 0)],
        [t("rows.ordersTest"), n(m.projects.testOrders)],
        [t("rows.competition"), n(m.projects.competitionEntries)],
      ],
    },
    {
      key: "practice",
      href: "/practice/stats",
      rows: [
        [t("rows.enrollmentsActive"), n(m.practice.enrollments.active ?? 0)],
        [t("rows.enrollmentsCompleted"), n(m.practice.enrollments.completed ?? 0)],
        [t("rows.submissionsWaiting"), n(m.practice.submissions.submitted ?? 0)],
        [t("rows.submissionsAccepted"), n(m.practice.submissions.accepted ?? 0)],
      ],
    },
  ] as const;

  return (
    <section aria-labelledby="overview-title" className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 id="overview-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
          {t("title")}
        </h1>
        <p className="text-sm text-muted">{t("generated", { time: format.dateTime(new Date(o.generatedAt), { dateStyle: "medium", timeStyle: "short" }) })}</p>
      </div>

      <h2 className="sr-only">{t("usersTitle")}</h2>
      <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={t("activeUsers")} value={n(users.active ?? 0)} hint={t("testAccounts", { count: o.users.testAccounts })} />
        <Tile label={t("pending")} value={n((users.pending ?? 0) + (users.info_requested ?? 0))} hint={t("pendingHint")} />
        <Tile label={t("new7d")} value={n(o.users.new7d)} />
        <Tile label={t("active7d")} value={n(o.users.active7d)} hint={t("active7dHint")} />
      </dl>
      <p className="mt-3 text-sm text-muted">
        {t("roles", {
          students: n(o.users.byRole.student ?? 0),
          experts: n(o.users.byRole.expert ?? 0),
          admins: n(o.users.byRole.admin ?? 0),
          blocked: n(users.blocked ?? 0),
        })}
      </p>

      <section aria-labelledby="activity-title" className="mt-10">
        <h2 id="activity-title" className="font-serif text-xl font-medium sm:text-2xl">
          {t("activityTitle")}
        </h2>
        <p className="mt-1 text-sm text-muted">{t("activityHint")}</p>
        {/* Bitta qator: kunlik amallar soni (audit jurnalidan). Ustun ustiga olib borilsa — aniq son; aniq qiymatlar jadvalda. */}
        <div aria-hidden="true" className="mt-4 flex h-36 items-end gap-[2px] rounded-2xl border border-line bg-surface px-3 pt-3 pb-2">
          {o.activity.map((day) => (
            <div key={day.day} className="group relative flex h-full flex-1 flex-col justify-end" title={`${dayLabel(day.day)}: ${n(day.events)}`}>
              <div className="rounded-t-[4px] bg-primary transition-opacity duration-150 group-hover:opacity-80" style={{ height: `${day.events === 0 ? 0 : Math.max(3, (day.events / maxEvents) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div aria-hidden="true" className="mt-1 flex justify-between px-3 text-sm text-muted">
          <span>{o.activity[0] ? dayLabel(o.activity[0].day) : ""}</span>
          <span>{o.activity.at(-1) ? dayLabel(o.activity.at(-1)!.day) : ""}</span>
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-[0.95rem] text-muted">{t("activityTable")}</summary>
          <table className="mt-3 w-full max-w-md text-left text-[0.95rem]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-2 font-medium">{t("day")}</th>
                <th scope="col" className="py-2 text-right font-medium">{t("events")}</th>
                <th scope="col" className="py-2 text-right font-medium">{t("actors")}</th>
              </tr>
            </thead>
            <tbody>
              {o.activity.map((day) => (
                <tr key={day.day} className="border-b border-line/60">
                  <th scope="row" className="py-1.5 font-normal">{dayLabel(day.day)}</th>
                  <td className="py-1.5 text-right tabular-nums">{n(day.events)}</td>
                  <td className="py-1.5 text-right tabular-nums">{n(day.actors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section aria-labelledby="modules-title" className="mt-10">
        <h2 id="modules-title" className="font-serif text-xl font-medium sm:text-2xl">
          {t("modulesTitle")}
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((module) => (
            <article key={module.key} aria-labelledby={`module-${module.key}`} className="rounded-2xl border border-line bg-surface px-5 py-4">
              <h3 id={`module-${module.key}`} className="font-semibold">
                {t(`modules.${module.key}`)}
              </h3>
              <dl className="mt-3 grid gap-1.5">
                {module.rows.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-3 text-[0.95rem]">
                    <dt className="text-muted">{label}</dt>
                    <dd className="font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <Link href={module.href} className="mt-3 inline-flex min-h-11 items-center text-[0.95rem] font-medium text-primary underline-offset-4 hover:underline">
                {t("openModule")}
              </Link>
            </article>
          ))}
          <article aria-labelledby="module-chat" className="rounded-2xl border border-line bg-surface px-5 py-4">
            <h3 id="module-chat" className="font-semibold">
              {t("modules.chat")}
            </h3>
            <dl className="mt-3 grid gap-1.5">
              {[
                [t("rows.threadsOpen"), n(o.chat.threads.open ?? 0)],
                [t("rows.threadsClosed"), n(o.chat.threads.closed ?? 0)],
                [t("rows.messages7d"), n(o.chat.messages7d)],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 text-[0.95rem]">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <Link href="/messages" className="mt-3 inline-flex min-h-11 items-center text-[0.95rem] font-medium text-primary underline-offset-4 hover:underline">
              {t("openModule")}
            </Link>
          </article>
        </div>
        <p className="mt-3 text-sm text-muted">{t("paymentsNote")}</p>
      </section>

      <section aria-labelledby="ai-title" className="mt-10">
        <h2 id="ai-title" className="font-serif text-xl font-medium sm:text-2xl">
          {t("ai.title")}
        </h2>
        <div className="mt-4 rounded-2xl border border-line bg-surface px-5 py-4 text-[0.95rem]">
          <p className="font-medium">{t(`ai.states.${ai.state}`)}</p>
          {(ai.state === "ready" || ai.state === "not_ready") && (
            <ul className="mt-2 grid gap-1 text-muted">
              <li>{t("ai.provider", { primary: ai.primary ?? "—", fallback: ai.fallback ?? "—" })}</li>
              <li>{ai.draftPrompts ? t("ai.draftOn") : t("ai.draftOff")}</li>
              {!ai.internalAuth && <li>{t("ai.authMissing")}</li>}
            </ul>
          )}
          <p className="mt-2 text-sm text-muted">{t("ai.note")}</p>
        </div>
      </section>

      <section aria-labelledby="institutions-title" className="mt-10">
        <h2 id="institutions-title" className="font-serif text-xl font-medium sm:text-2xl">
          {t("institutionsTitle")}
        </h2>
        {o.institutions.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-line px-6 py-8 text-center text-muted">{t("institutionsEmpty")}</p>
        ) : (
          <table className="mt-4 w-full max-w-2xl text-left text-[0.95rem]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-2 font-medium">{t("institution")}</th>
                <th scope="col" className="py-2 text-right font-medium">{t("students")}</th>
              </tr>
            </thead>
            <tbody>
              {o.institutions.map((row) => (
                <tr key={row.id} className="border-b border-line/60">
                  <th scope="row" className="py-2 pr-3 font-normal">{row.name}</th>
                  <td className="py-2 text-right tabular-nums">{n(row.students)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
