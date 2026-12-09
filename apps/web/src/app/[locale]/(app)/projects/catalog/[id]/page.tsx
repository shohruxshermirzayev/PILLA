import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ActionForm } from "@/components/projects/forms";
import { KindChip, Notice, pageClass, Panel, Paragraphs, primaryButton, ProjectsNav, titleClass, Warning } from "@/components/projects/ui";
import { CardPayment } from "@/components/payments/card-payment";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { cardPaymentConfig } from "@/lib/payments/card";
import { cardPaymentsEnabled, loadCardState } from "@/lib/payments/card-server";
import { activeProvider } from "@/lib/projects/payments";
import { loadCatalogProject, loadSettings, requireProjectsUser } from "@/lib/projects/server";
import { formatBytes, formatUzs, isUuid, PLACEHOLDER_ID } from "@/lib/projects/shared";
import { createOrderAction } from "../../actions";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.catalog.title")} — ${t("Common.brand")}` };
}

/** Katalogdagi loyiha: e'lon qilingan versiya, mualliflar, fayllar va yuklab olish (huquq yoki to'lov). */
export default async function CatalogProjectPage({ params, searchParams }: PageProps<"/[locale]/projects/catalog/[id]">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={5} label={t("catalog.title")} />}>
        <CatalogProjectView params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const linkClass = "inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline";

async function CatalogProjectView({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/projects/catalog/[id]">["params"];
  searchParams: PageProps<"/[locale]/projects/catalog/[id]">["searchParams"];
}) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const card = cardPaymentConfig();
  const [loaded, settings, cardEnabled, cardState] = await Promise.all([
    loadCatalogProject(access.session, id),
    loadSettings(access.session),
    card ? cardPaymentsEnabled(access.session) : Promise.resolve(false),
    card ? loadCardState(access.session, id) : Promise.resolve({ ok: true as const, value: null }),
  ]);
  if (!loaded.ok) return <ProjectsUnavailable />;
  if (!loaded.value) notFound();
  const project = loaded.value;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const search = await searchParams;
  const locale = access.locale;
  const amount = formatUzs(project.priceUzs, locale);
  const canDownload = project.access === "author" || project.access === "moderator" || project.access === "reviewer" || project.access === "purchased";
  // Buyurtma ochish uchun: server qulfi (muhit) va bazadagi sinov rejimi ikkalasi yoqilgan bo'lishi kerak.
  const provider = activeProvider();
  const canBuy = provider !== null && settings.ok && settings.value.testMode;
  // Karta orqali to'lov: server muhitida karta va bazadagi qulf. Karta raqami faqat to'lov kerak bo'lganda beriladi.
  const cardOn = card !== null && cardEnabled && cardState.ok;

  return (
    <>
      <ProjectsNav current="catalog" canModerate={access.canModerate} />
      <Link href="/projects/catalog" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {t("project.back")}
      </Link>
      <header className="mt-2 flex flex-col gap-3">
        <h1 className={`${titleClass} break-words`}>{project.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          <KindChip kind={project.kind} />
          <span>{t("project.version", { number: project.versionNo })}</span>
          {project.publishedAt && <span>{t("catalog.published", { date: format.dateTime(new Date(project.publishedAt), { dateStyle: "medium" }) })}</span>}
        </div>
      </header>

      <div className="mt-6 grid gap-3">
        {search.payment === "paid" && <Notice>{t("project.paid")}</Notice>}
        {search.payment === "failed" && <Warning>{t("project.failed")}</Warning>}
        {search.payment === "cancelled" && <Notice tone="info">{t("project.cancelled")}</Notice>}
        {project.access === "purchased" && cardState.ok && cardState.value?.receipt?.status === "approved" && <Notice>{t("project.paid")}</Notice>}
        {!project.listed && <Warning>{t("project.unlisted")}</Warning>}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid min-w-0 content-start gap-6">
          <section aria-label={project.title} className="grid gap-4">
            {project.summary && <Paragraphs text={project.summary} className="text-[1.1rem] font-medium" />}
            {project.body && <Paragraphs text={project.body} />}
          </section>

          <Panel id="pj-catalog-files" title={t("project.files")}>
            {project.files.length === 0 ? (
              <p className="text-muted">{t("files.empty")}</p>
            ) : (
              <ul className="grid gap-2">
                {project.files.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-line px-4 py-2">
                    <div className="min-w-0">
                      <p className="font-medium break-all">{file.name}</p>
                      <p className="text-sm text-muted">{formatBytes(file.size, locale)}</p>
                    </div>
                    {canDownload && (
                      <a href={`/api/projects/files/${file.id}`} aria-label={t("files.downloadLabel", { name: file.name })} className={linkClass} download>
                        {t("files.download")}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {project.awards.length > 0 && (
            <Panel id="pj-catalog-awards" title={t("project.awards")}>
              <ul className="grid gap-2">
                {project.awards.map((award, index) => (
                  <li key={index} className="break-words">
                    <span className="font-medium">{award.competition}</span>
                    {award.place !== null && ` · ${t("project.place", { place: award.place })}`}
                    {award.award && ` · ${award.award}`}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <Panel id="pj-catalog-download" title={t("files.download")}>
            <div className="grid gap-3">
              {(project.access === "author" || project.access === "moderator" || project.access === "reviewer") && <p>{t("project.freeAccess")}</p>}
              {project.access === "purchased" && <p className="font-medium">{t("project.purchased")}</p>}
              {project.access === "none" && <p className="text-muted">{t("project.notDownloadable")}</p>}
              {project.access === "payment" && (
                <>
                  <p className="font-medium">{t("project.price", { amount })}</p>
                  {cardOn && card ? (
                    <CardPayment
                      projectId={project.id}
                      amountText={t("checkout.amountValue", { amount })}
                      card={{ display: card.cardDisplay, digits: card.cardNumber, holder: card.holder, phone: card.phone, telegram: card.telegram, telegramUrl: card.telegramUrl }}
                      state={cardState.ok ? cardState.value : null}
                      // Takroriy bosishda bitta buyurtma: kalit sahifa chizilganda bir marta yaratiladi.
                      idempotencyKey={crypto.randomUUID().replaceAll("-", "")}
                    />
                  ) : project.pendingOrder ? (
                    <Link href={`/projects/checkout/${project.pendingOrder}`} className={primaryButton}>
                      {t("project.continuePayment")}
                    </Link>
                  ) : canBuy ? (
                    <>
                      {provider.test && <Warning>{t("project.testModeNotice")}</Warning>}
                      <ActionForm
                        action={createOrderAction}
                        // Takroriy bosish yoki qayta yuborishda bitta buyurtma: kalit sahifa chizilganda bir marta yaratiladi.
                        hidden={{ projectId: project.id, idempotencyKey: crypto.randomUUID().replaceAll("-", ""), locale }}
                        label={t("project.buy", { amount })}
                        pendingLabel={t("project.buying")}
                      />
                    </>
                  ) : (
                    <Warning>{t("project.providerMissing")}</Warning>
                  )}
                </>
              )}
            </div>
          </Panel>

          <Panel id="pj-catalog-authors" title={t("project.authors")}>
            <ul className="grid gap-3">
              {project.authors.map((author, index) => (
                <li key={index}>
                  <p className="font-medium break-words">{author.name}</p>
                  <p className="text-sm text-muted">{author.role === "owner" ? t("people.owner") : t("people.coauthor")}</p>
                  {author.contribution && <p className="mt-1 text-sm break-words">{t("people.contributionOf", { text: author.contribution })}</p>}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
