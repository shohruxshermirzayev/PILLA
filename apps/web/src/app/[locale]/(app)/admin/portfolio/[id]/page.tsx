import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { DeleteAchievementForm, EditAchievementForm, RestartPreviewsForm, RotationForm, StatusForm } from "@/components/portfolio/admin-portfolio-forms";
import { quietButton } from "@/components/portfolio/buttons";
import { PageGallery } from "@/components/portfolio/page-gallery";
import { PreviewGenerator } from "@/components/portfolio/preview-generator";
import { Link } from "@/i18n/navigation";
import { loadAdminAchievement } from "@/lib/portfolio/server";
import { imageVersion, PLACEHOLDER_ID, isUuid, MAX_PAGES, MAX_PDF_BYTES, pageImageUrl } from "@/lib/portfolio/shared";
import { AdminUnavailable, requireAdmin } from "../../guard";
import { portfolioErrorKey } from "../errors";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Portfolio.admin.title")} — ${t("Common.brand")}` };
}

/** Admin: bitta yutuq — ma'lumot, sahifa rasmlari, e'lon qilish, asl PDF (yuklab olish, almashtirish), o'chirish. */
export default async function AdminAchievementPage({ params, searchParams }: PageProps<"/[locale]/admin/portfolio/[id]">) {
  const t = await getTranslations("Portfolio.admin");
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="portfolio" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("title")} /></div>}>
        <Achievement params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Achievement({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/admin/portfolio/[id]">["params"];
  searchParams: PageProps<"/[locale]/admin/portfolio/[id]">["searchParams"];
}) {
  const { locale: requested, id } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  if (!isUuid(id)) notFound();
  const loaded = await loadAdminAchievement(guard.access.session, id);
  if (!loaded.ok) return <AdminUnavailable />;
  const item = loaded.item;
  if (!item) notFound();
  const t = await getTranslations("Portfolio");
  const search = await searchParams;
  const errorKey = portfolioErrorKey(search.error);
  const section = "rounded-2xl border border-line bg-surface px-5 py-6 sm:px-7";

  const pages = Array.from({ length: item.pageCount ?? 0 }, (_, index) => ({
    src: pageImageUrl(item.id, item.revision, index + 1, imageVersion(item.updatedAt)),
    alt: t("gallery.pageAlt", { title: item.title, page: index + 1 }),
  }));

  return (
    <div className="mt-8 grid gap-8">
      <div>
        <Link href="/admin/portfolio" className="text-[0.95rem] text-primary underline-offset-4 hover:underline">
          ← {t("admin.back")}
        </Link>
        {/* Holat atributlari: yuklash skripti va brauzer testlari uchun (matn tiliga bog'liq emas). */}
        <div
          className="mt-4 flex flex-wrap items-baseline gap-3"
          data-portfolio-status={item.status}
          data-preview-status={item.previewStatus}
          data-rotation={item.rotation}
        >
          <h1 className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">{item.title}</h1>
          <span className="rounded-full border border-line px-2.5 py-0.5 text-sm">{t(`admin.status.${item.status}`)}</span>
          <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-sm">{t(`admin.previewStatus.${item.previewStatus}`)}</span>
        </div>
      </div>

      {errorKey && <FormMessage tone="error">{t(`errors.${errorKey}`, { max: MAX_PAGES, size: MAX_PDF_BYTES / 1024 / 1024 })}</FormMessage>}
      {search.replaced === "1" && !errorKey && <FormMessage tone="success">{t("admin.replaced")}</FormMessage>}

      <section aria-labelledby="pages-title" className={section}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pages-title" className="text-xl font-semibold">
            {t("admin.pagesTitle")}
          </h2>
          <div className="flex flex-wrap gap-3">
            {item.previewStatus !== "pending" && <RestartPreviewsForm id={item.id} />}
            <StatusForm id={item.id} published={item.status === "published"} canPublish={item.previewStatus === "ready"} />
          </div>
        </div>
        {item.previewStatus === "failed" && item.previewError && (
          <div className="mt-4">
            <FormMessage tone="error">{t("admin.previewFailed", { error: item.previewError })}</FormMessage>
          </div>
        )}
        <div className="mt-4">
          <PreviewGenerator id={item.id} revision={item.revision} status={item.previewStatus} rotation={item.rotation} />
        </div>
        <div className="mt-4">
          <RotationForm id={item.id} rotation={item.rotation} />
        </div>
        {pages.length > 0 && (
          <div className="mt-6">
            <PageGallery pages={pages} title={item.title} />
          </div>
        )}
      </section>

      <section aria-labelledby="details-title" className={section}>
        <h2 id="details-title" className="text-xl font-semibold">
          {t("admin.detailsTitle")}
        </h2>
        <div className="mt-6">
          <EditAchievementForm
            id={item.id}
            values={{
              category: item.category,
              section: item.section,
              title: item.title,
              issuer: item.issuer,
              issuedOn: item.issuedOn,
              description: item.description,
              sortOrder: item.sortOrder,
            }}
          />
        </div>
      </section>

      <section aria-labelledby="original-title" className={section}>
        <h2 id="original-title" className="text-xl font-semibold">
          {t("admin.originalTitle")}
        </h2>
        <p className="mt-2 text-sm text-muted">{t("admin.originalSize", { size: (item.sizeBytes / 1024 / 1024).toFixed(1) })}</p>
        <div className="mt-4">
          <a href={`/api/admin/portfolio/${item.id}/original`} className={quietButton} download>
            {t("admin.download")}
          </a>
        </div>
        <form action={`/api/admin/portfolio/${item.id}/original`} method="post" encType="multipart/form-data" className="mt-6 grid gap-3">
          <input type="hidden" name="locale" value={guard.locale} />
          <label htmlFor="replace-file" className="text-[0.95rem] font-medium">
            {t("admin.replaceLabel")}
          </label>
          <input id="replace-file" name="file" type="file" required accept="application/pdf,.pdf" aria-describedby="replace-hint" className={`${inputClass} h-auto py-2.5`} />
          <p id="replace-hint" className="text-sm text-muted">
            {t("admin.replaceHint")}
          </p>
          <div>
            <button type="submit" className={quietButton}>
              {t("admin.replace")}
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="delete-title" className={section}>
        <h2 id="delete-title" className="text-xl font-semibold">
          {t("admin.deleteTitle")}
        </h2>
        <p className="mt-2 text-sm text-muted">{t("admin.deleteHint")}</p>
        <div className="mt-4">
          <DeleteAchievementForm id={item.id} title={item.title} />
        </div>
      </section>
    </div>
  );
}
