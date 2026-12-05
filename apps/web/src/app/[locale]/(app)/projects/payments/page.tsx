import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { pageClass, ProjectsNav, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { loadMyOrders, requireProjectsUser } from "@/lib/projects/server";
import { formatUzs } from "@/lib/projects/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.payments.title")} — ${t("Common.brand")}` };
}

/** Foydalanuvchining to'lov tarixi (faqat o'z buyurtmalari). Sinov to'lovlari alohida belgilanadi. */
export default async function PaymentsPage({ params }: PageProps<"/[locale]/projects/payments">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={3} label={t("payments.title")} />}>
        <Payments params={params} />
      </Suspense>
    </div>
  );
}

async function Payments({ params }: { params: PageProps<"/[locale]/projects/payments">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const loaded = await loadMyOrders(access.session);
  if (!loaded.ok) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const locale = access.locale;

  return (
    <>
      <ProjectsNav current="payments" canModerate={access.canModerate} />
      <h1 className={titleClass}>{t("payments.title")}</h1>
      {loaded.value.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("payments.empty")}</p>
      ) : (
        <ul className="mt-8 grid gap-3">
          {loaded.value.map((order) => (
            <li key={order.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="min-w-0 font-semibold break-words">
                  <Link href={order.status === "pending" ? `/projects/checkout/${order.id}` : `/projects/catalog/${order.projectId}`} className="underline-offset-4 hover:underline">
                    {order.projectTitle}
                  </Link>
                </p>
                <span className="rounded-full border border-line px-3 py-1 text-sm">{t(`payments.statuses.${order.status}`)}</span>
              </div>
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">{t("payments.amount")}</dt>
                <dd>{t("checkout.amountValue", { amount: formatUzs(order.amountUzs, locale) })}</dd>
                <dt className="text-muted">{t("payments.provider")}</dt>
                <dd>{(["test", "click", "payme"] as const).includes(order.provider as "test") ? t(`payments.providers.${order.provider as "test"}`) : order.provider}</dd>
                <dt className="text-muted">{t("payments.date")}</dt>
                <dd>{format.dateTime(new Date(order.paidAt ?? order.createdAt), { dateStyle: "medium", timeStyle: "short" })}</dd>
              </dl>
              {order.entitled && <p className="mt-3 text-sm font-medium">{t("payments.entitled")}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
