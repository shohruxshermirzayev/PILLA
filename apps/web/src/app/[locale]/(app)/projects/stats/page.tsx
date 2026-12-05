import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { pageClass, Panel, ProjectsNav, titleClass, Warning } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { loadAdminOverview, loadPaymentOrders, loadPaymentOverview, requireProjectsUser, type JsonObject } from "@/lib/projects/server";
import { DECISIONS, formatUzs, KINDS, ORDER_STATUSES, PROJECT_STATUSES } from "@/lib/projects/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.stats.title")} — ${t("Common.brand")}` };
}

/** Admin: loyihalar, foydalanuvchilar va to'lovlar statistikasi (haqiqiy va sinov to'lovlari alohida). */
export default async function StatsPage({ params }: PageProps<"/[locale]/projects/stats">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("stats.title")} />}>
        <Stats params={params} />
      </Suspense>
    </div>
  );
}

const count = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0) || 0);
const object = (value: unknown): JsonObject => (value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {});

function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-line px-4 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold break-words">{value}</dd>
    </div>
  );
}

function Breakdown({ rows }: { rows: { label: string; value: number }[] }) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="break-words">{row.label}</dt>
          <dd className="text-right font-medium tabular-nums">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

async function Stats({ params }: { params: PageProps<"/[locale]/projects/stats">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested, "moderator");
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const [overview, payments, orders] = await Promise.all([
    loadAdminOverview(access.session),
    access.canSeePayments ? loadPaymentOverview(access.session) : Promise.resolve({ ok: true as const, value: null }),
    access.canSeePayments ? loadPaymentOrders(access.session) : Promise.resolve({ ok: true as const, value: [] }),
  ]);
  if (!overview.ok || !overview.value) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const locale = access.locale;
  const o = overview.value;
  const byStatus = object(o.by_status);
  const byKind = object(o.by_kind);
  const decisions = object(o.decisions);
  const pay = payments.ok ? payments.value : null;
  const real = object(pay?.real);
  const test = object(pay?.test);
  const uzs = (value: unknown) => t("checkout.amountValue", { amount: formatUzs(count(value), locale) });

  return (
    <>
      <ProjectsNav current="stats" canModerate />
      <h1 className={titleClass}>{t("stats.title")}</h1>

      <div className="mt-8 grid gap-6">
        <Panel id="pj-stats-projects" title={t("stats.projects")}>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Figure label={t("stats.total")} value={count(o.projects)} />
            <Figure label={t("stats.pending")} value={count(o.pending)} />
            <Figure label={t("stats.listed")} value={count(o.listed)} />
            <Figure label={t("stats.authors")} value={count(o.authors)} />
            <Figure label={t("stats.publishedAuthors")} value={count(o.published_authors)} />
            <Figure label={t("stats.downloads")} value={count(o.downloads)} />
          </dl>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            <section aria-labelledby="pj-stats-status">
              <h3 id="pj-stats-status" className="mb-3 font-medium">
                {t("stats.byStatus")}
              </h3>
              <Breakdown rows={PROJECT_STATUSES.map((status) => ({ label: t(`status.${status}`), value: count(byStatus[status]) }))} />
            </section>
            <section aria-labelledby="pj-stats-kind">
              <h3 id="pj-stats-kind" className="mb-3 font-medium">
                {t("stats.byKind")}
              </h3>
              <Breakdown rows={KINDS.map((kind) => ({ label: t(`kinds.${kind}`), value: count(byKind[kind]) }))} />
            </section>
            <section aria-labelledby="pj-stats-decisions">
              <h3 id="pj-stats-decisions" className="mb-3 font-medium">
                {t("stats.decisions")}
              </h3>
              <Breakdown rows={DECISIONS.map((decision) => ({ label: t(`decisions.${decision}`), value: count(decisions[decision]) }))} />
            </section>
          </div>
        </Panel>

        {pay && (
          <Panel id="pj-stats-payments" title={t("stats.payments")}>
            <div className="grid gap-4">
              <p>{t("stats.price", { amount: formatUzs(count(pay.price_uzs), locale) })}</p>
              <Warning>{t("stats.noRealProvider")}</Warning>
              <p className="text-sm text-muted">{pay.test_mode === true ? t("stats.testModeOn") : t("stats.testModeOff")}</p>

              <section aria-labelledby="pj-stats-real">
                <h3 id="pj-stats-real" className="mb-3 font-medium">
                  {t("stats.real")}
                </h3>
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Figure label={t("stats.revenue")} value={uzs(real.revenue_uzs)} />
                  <Figure label={t("stats.refunded")} value={uzs(real.refunded_uzs)} />
                  <Figure label={t("stats.buyers")} value={count(real.buyers)} />
                  <Figure label={t("stats.entitlements")} value={count(real.entitlements)} />
                </dl>
                <div className="mt-4 max-w-sm">
                  <Breakdown rows={ORDER_STATUSES.map((status) => ({ label: t(`payments.statuses.${status}`), value: count(object(real.by_status)[status]) }))} />
                </div>
              </section>

              <section aria-labelledby="pj-stats-test" className="rounded-xl border border-dashed border-line p-4">
                <h3 id="pj-stats-test" className="mb-3 font-medium">
                  {t("stats.test")}
                </h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <Figure label={t("stats.testAmount")} value={uzs(test.amount_uzs)} />
                  <Figure label={t("stats.entitlements")} value={count(test.entitlements)} />
                </dl>
                <div className="mt-4 max-w-sm">
                  <Breakdown rows={ORDER_STATUSES.map((status) => ({ label: t(`payments.statuses.${status}`), value: count(object(test.by_status)[status]) }))} />
                </div>
              </section>

              <dl className="grid gap-3 sm:grid-cols-2">
                <Figure label={t("stats.rejectedAttempts")} value={count(pay.rejected_attempts)} />
                <Figure label={t("stats.purchaseDownloads")} value={count(pay.purchase_downloads)} />
              </dl>
            </div>
          </Panel>
        )}

        {pay && orders.ok && (
          <Panel id="pj-stats-orders" title={t("stats.recentOrders")}>
            {orders.value.length === 0 ? (
              <p className="text-muted">{t("stats.none")}</p>
            ) : (
              <ul className="grid gap-2">
                {orders.value.slice(0, 50).map((order) => (
                  <li key={order.id} className="grid gap-1 rounded-xl border border-line px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                    <div className="min-w-0">
                      <p className="font-medium break-words">{order.projectTitle}</p>
                      <p className="text-sm break-words text-muted">
                        {t("stats.buyer")}: {order.userName} · {format.dateTime(new Date(order.createdAt), { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    <p className="text-sm sm:text-right">
                      {uzs(order.amountUzs)} · {t(`payments.statuses.${order.status}`)}
                      {order.isTest && ` · ${t("payments.test")}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
