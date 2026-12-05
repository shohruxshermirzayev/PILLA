import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ActionForm } from "@/components/projects/forms";
import { pageClass, ProjectsNav, titleClass, Warning } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { testPaymentsAllowed } from "@/lib/projects/payments";
import { loadCatalogProject, loadOrder, requireProjectsUser } from "@/lib/projects/server";
import { formatUzs, isUuid, PLACEHOLDER_ID } from "@/lib/projects/shared";
import { cancelOrderAction, testPaymentAction } from "../../actions";

export function generateStaticParams() {
  return [{ orderId: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.checkout.title")} — ${t("Common.brand")}` };
}

/**
 * To'lov sahifasi. Haqiqiy provayder (Click, Payme) ulanmagan: hozir faqat lokal sinov rejimi, u ham aniq "SINOV
 * REJIMI" deb belgilanadi. To'lov natijasini server (service_role) yozadi, brauzer emas.
 */
export default async function CheckoutPage({ params }: PageProps<"/[locale]/projects/checkout/[orderId]">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={3} label={t("checkout.title")} />}>
        <Checkout params={params} />
      </Suspense>
    </div>
  );
}

async function Checkout({ params }: { params: PageProps<"/[locale]/projects/checkout/[orderId]">["params"] }) {
  const { locale: requested, orderId } = await params;
  if (!isUuid(orderId)) notFound();
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const loaded = await loadOrder(access.session, orderId, access.userId);
  if (!loaded.ok) return <ProjectsUnavailable />;
  if (!loaded.value) notFound();
  const order = loaded.value;
  const project = await loadCatalogProject(access.session, order.projectId);
  const t = await getTranslations("Projects");
  const locale = access.locale;
  const title = project.ok && project.value ? project.value.title : "";
  const allowed = order.isTest && testPaymentsAllowed();

  return (
    <>
      <ProjectsNav current="payments" canModerate={access.canModerate} />
      <h1 className={titleClass}>{t("checkout.title")}</h1>
      <div className="mt-6 grid max-w-2xl gap-5">
        {order.isTest && (
          <div role="note" className="rounded-2xl border-2 border-[var(--warning)] bg-surface px-5 py-4">
            <p className="text-lg font-semibold">{t("checkout.testBanner")}</p>
            <p className="mt-2 text-[0.95rem] text-muted">{t("checkout.testIntro")}</p>
          </div>
        )}
        <dl className="grid gap-3 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-6">
          <dt className="text-muted">{t("checkout.project")}</dt>
          <dd className="font-medium break-words">
            <Link href={`/projects/catalog/${order.projectId}`} className="underline-offset-4 hover:underline">
              {title || t("checkout.project")}
            </Link>
          </dd>
          <dt className="text-muted">{t("checkout.amount")}</dt>
          <dd className="font-medium">{t("checkout.amountValue", { amount: formatUzs(order.amountUzs, locale) })}</dd>
        </dl>

        {order.status !== "pending" ? (
          <p className="rounded-xl border border-line bg-surface px-4 py-3">{t("checkout.closed", { status: t(`payments.statuses.${order.status}`) })}</p>
        ) : !allowed ? (
          <Warning>{t("checkout.unavailable")}</Warning>
        ) : (
          <div className="flex flex-wrap gap-3">
            <ActionForm action={testPaymentAction} hidden={{ orderId: order.id, projectId: order.projectId, outcome: "paid", locale }} label={t("checkout.payTest")} />
            <ActionForm action={testPaymentAction} hidden={{ orderId: order.id, projectId: order.projectId, outcome: "failed", locale }} label={t("checkout.failTest")} tone="quiet" />
          </div>
        )}
        {order.status === "pending" && (
          <ActionForm action={cancelOrderAction} hidden={{ orderId: order.id, projectId: order.projectId, locale }} label={t("checkout.cancel")} tone="danger" />
        )}
      </div>
    </>
  );
}
