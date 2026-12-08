import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ActionForm } from "@/components/projects/forms";
import { Notice, pageClass, Panel, ProjectsNav, quietButton, titleClass, Warning } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { testPaymentsAllowed } from "@/lib/projects/payments";
import { loadMyOrders, loadPaymentOrders, requireProjectsUser } from "@/lib/projects/server";
import { formatUzs } from "@/lib/projects/shared";
import { refundTestOrderAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.payments.title")} — ${t("Common.brand")}` };
}

/**
 * Foydalanuvchining to'lov tarixi (faqat o'z buyurtmalari). Sinov to'lovlari alohida belgilanadi; qaytarilgan buyurtma
 * yuklab olish huquqini bekor qiladi. Admin (`payments.read`): barcha buyurtmalar va sinov buyurtmasini qaytarish —
 * haqiqiy to'lov faqat provayder orqali qaytariladi (provayder ulanmagan, soxta amal yo'q).
 */
export default async function PaymentsPage({ params, searchParams }: PageProps<"/[locale]/projects/payments">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={3} label={t("payments.title")} />}>
        <Payments params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Payments({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/projects/payments">["params"];
  searchParams: PageProps<"/[locale]/projects/payments">["searchParams"];
}) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const [loaded, all] = await Promise.all([
    loadMyOrders(access.session),
    access.canSeePayments ? loadPaymentOrders(access.session) : Promise.resolve({ ok: true as const, value: [] }),
  ]);
  if (!loaded.ok || !all.ok) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const search = await searchParams;
  const locale = access.locale;
  const testAllowed = testPaymentsAllowed();
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <ProjectsNav current="payments" canModerate={access.canModerate} />
      <h1 className={titleClass}>{t("payments.title")}</h1>
      {search.refunded === "1" && (
        <div className="mt-6">
          <Notice>{t("refund.done")}</Notice>
        </div>
      )}
      {loaded.value.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("payments.empty")}</p>
      ) : (
        <ul className="mt-8 grid gap-3">
          {loaded.value.map((order) => (
            <li key={order.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="min-w-0 font-semibold break-words">
                  <Link href={order.status === "pending" && order.provider !== "card" ? `/projects/checkout/${order.id}` : `/projects/catalog/${order.projectId}`} className="underline-offset-4 hover:underline">
                    {order.projectTitle}
                  </Link>
                </p>
                <span className="rounded-full border border-line px-3 py-1 text-sm">{t(`payments.statuses.${order.status}`)}</span>
              </div>
              <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">{t("payments.amount")}</dt>
                <dd>{t("checkout.amountValue", { amount: formatUzs(order.amountUzs, locale) })}</dd>
                <dt className="text-muted">{t("payments.provider")}</dt>
                <dd>{(["test", "click", "payme", "card"] as const).includes(order.provider as "test") ? t(`payments.providers.${order.provider as "test"}`) : order.provider}</dd>
                <dt className="text-muted">{t("payments.date")}</dt>
                <dd>{format.dateTime(new Date(order.paidAt ?? order.createdAt), { dateStyle: "medium", timeStyle: "short" })}</dd>
              </dl>
              {order.entitled && <p className="mt-3 text-sm font-medium">{t("payments.entitled")}</p>}
              {order.status === "refunded" && <p className="mt-3 text-sm">{t("payments.refundedNote")}</p>}
            </li>
          ))}
        </ul>
      )}

      {access.canSeePayments && (
        <div className="mt-10">
          <Panel id="pj-payments-admin" title={t("refund.adminTitle")}>
            <div className="grid gap-4">
              <p>
                <Link href="/projects/payments/receipts" className={quietButton}>
                  {t("payments.receiptsLink")}
                </Link>
              </p>
              <Warning>{t("refund.realBlocked")}</Warning>
              {all.value.length === 0 ? (
                <p className="text-muted">{t("stats.none")}</p>
              ) : (
                <ul className="grid gap-3">
                  {all.value.map((order) => {
                    const hintId = `pj-refund-real-${order.id}`;
                    return (
                      <li key={order.id} className="rounded-xl border border-line px-4 py-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium break-words">{order.projectTitle}</p>
                            <p className="text-sm break-words text-muted">
                              {t("stats.buyer")}: {order.userName} · {date(order.paidAt ?? order.createdAt)}
                            </p>
                          </div>
                          <p className="text-sm">
                            {t("checkout.amountValue", { amount: formatUzs(order.amountUzs, locale) })} · {t(`payments.statuses.${order.status}`)}
                            {order.isTest && ` · ${t("payments.test")}`}
                          </p>
                        </div>
                        {order.status === "paid" &&
                          (order.isTest ? (
                            testAllowed ? (
                              <ActionForm
                                className="mt-3"
                                action={refundTestOrderAction}
                                hidden={{ orderId: order.id, locale }}
                                label={t("refund.button")}
                                ariaLabel={t("refund.buttonLabel", { title: order.projectTitle, name: order.userName ?? "" })}
                                pendingLabel={t("refund.pending")}
                                confirm={t("refund.confirm")}
                                tone="danger"
                              />
                            ) : (
                              <p className="mt-3 text-sm text-muted">{t("refund.testModeOff")}</p>
                            )
                          ) : (
                            <div className="mt-3 grid gap-2">
                              <div>
                                <button type="button" disabled aria-describedby={hintId} className={`${quietButton} cursor-not-allowed`}>
                                  {t("refund.realButton")}
                                </button>
                              </div>
                              <p id={hintId} className="text-sm text-muted">
                                {t("refund.realHint")}
                              </p>
                            </div>
                          ))}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}
