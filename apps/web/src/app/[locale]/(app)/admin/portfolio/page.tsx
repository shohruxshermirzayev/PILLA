import type { Metadata } from "next";
import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { AchievementFieldset } from "@/components/portfolio/achievement-fieldset";
import { primaryButton, quietButton } from "@/components/portfolio/buttons";
import { Link } from "@/i18n/navigation";
import { loadAdminAchievements, loadOwnerPhoto } from "@/lib/portfolio/server";
import { groupBySection, imageVersion, isUuid, MAX_PAGES, MAX_PDF_BYTES, MAX_PHOTO_BYTES, pageImageUrl } from "@/lib/portfolio/shared";
import { AdminUnavailable, requireAdmin } from "../guard";
import { portfolioErrorKey } from "./errors";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Portfolio.admin.title")} — ${t("Common.brand")}` };
}

/** Admin: portfolio yutuqlari ro'yxati va yangi hujjat yuklash. */
export default async function AdminPortfolioPage({ params, searchParams }: PageProps<"/[locale]/admin/portfolio">) {
  const t = await getTranslations("Portfolio.admin");
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="portfolio" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("title")} /></div>}>
        <Portfolio params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Portfolio({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/admin/portfolio">["params"];
  searchParams: PageProps<"/[locale]/admin/portfolio">["searchParams"];
}) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const t = await getTranslations("Portfolio");
  const format = await getFormatter();
  const search = await searchParams;
  const errorKey = portfolioErrorKey(search.error);
  const [result, photo] = await Promise.all([loadAdminAchievements(guard.access.session), loadOwnerPhoto(guard.access.session)]);
  if (!result.ok) return <AdminUnavailable />;
  const photoError = typeof search.photoError === "string" && ["fileMissing", "photoTooLarge", "photoType", "failed"].includes(search.photoError) ? search.photoError : null;

  return (
    <div className="mt-8 grid gap-12">
      <section aria-labelledby="portfolio-title">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 id="portfolio-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
            {t("admin.title")}
          </h1>
          <Link href="/portfolio" className="text-[0.95rem] text-primary underline-offset-4 hover:underline">
            {t("admin.viewPublic")}
          </Link>
        </div>
        <p className="mt-2 text-muted">{t("admin.intro")}</p>
        {search.deleted === "1" && (
          <div className="mt-4">
            <FormMessage tone="success">{t("admin.deleted")}</FormMessage>
          </div>
        )}

        {result.items.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{t("admin.empty")}</p>
        ) : (
          <div className="mt-6 grid gap-8">
            {groupBySection(result.items).map((group) => (
              <section key={group.section} aria-labelledby={`admin-section-${group.section}`}>
                <h2 id={`admin-section-${group.section}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-serif text-lg font-medium">
                  {t(`fields.sections.${group.section}`)}
                  <span className="font-sans text-sm font-normal text-muted">{t("public.count", { count: group.items.length })}</span>
                </h2>
                <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
                  {group.items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-4 px-4 py-3 sm:px-5">
                      <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-2" aria-hidden="true">
                        {item.previewStatus === "ready" && item.pageCount !== null && (
                          <Image
                            src={pageImageUrl(item.id, item.revision, 1, imageVersion(item.updatedAt))}
                            alt=""
                            fill
                            sizes="5rem"
                            unoptimized
                            className="object-contain p-1.5"
                          />
                        )}
                      </div>
                      <div className="grid min-w-0 flex-1 gap-1">
                        <Link href={`/admin/portfolio/${item.id}`} className="font-semibold underline-offset-4 hover:underline">
                          {item.title}
                        </Link>
                        <p className="text-sm text-muted">
                          {t(`fields.categories.${item.category}`)}
                          {item.issuedOn && ` · ${format.dateTime(new Date(`${item.issuedOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })}`}
                          {item.pageCount !== null && ` · ${t("admin.pages", { count: item.pageCount })}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-sm">
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${item.status === "published" ? "bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-primary" : "border border-line"}`}
                        >
                          {t(`admin.status.${item.status}`)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 ${item.previewStatus === "failed" ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-danger" : "bg-surface-2"}`}
                        >
                          {t(`admin.previewStatus.${item.previewStatus}`)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>

      <section id="owner-photo" aria-labelledby="owner-photo-title" className="rounded-2xl border border-line bg-surface px-5 py-6 sm:px-7">
        <h2 id="owner-photo-title" className="text-xl font-semibold">
          {t("admin.photoTitle")}
        </h2>
        <p className="mt-2 text-sm text-muted">{t("admin.photoHint", { size: MAX_PHOTO_BYTES / 1024 / 1024 })}</p>
        {photoError && (
          <div className="mt-4">
            <FormMessage tone="error">{t(`errors.${photoError as "fileMissing" | "photoTooLarge" | "photoType" | "failed"}`, { size: MAX_PHOTO_BYTES / 1024 / 1024 })}</FormMessage>
          </div>
        )}
        {(search.photo === "saved" || search.photo === "deleted") && !photoError && (
          <div className="mt-4">
            <FormMessage tone="success">{t(search.photo === "saved" ? "admin.photoSaved" : "admin.photoDeleted")}</FormMessage>
          </div>
        )}
        <div className="mt-6 grid gap-6 sm:grid-cols-[10rem_1fr] sm:items-start">
          <div className="aspect-[4/5] w-40 overflow-hidden rounded-2xl border border-line bg-surface-2">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- surat o'z server manzilimizdan
              <img src={`/api/portfolio/photo?v=${photo.version}`} alt={t("owner.photoAlt")} className="h-full w-full object-cover object-top" />
            ) : (
              <p className="flex h-full items-center justify-center px-3 text-center text-sm text-muted">{t("admin.photoNone")}</p>
            )}
          </div>
          <div className="grid gap-4">
            <form action="/api/admin/portfolio/photo" method="post" encType="multipart/form-data" className="grid gap-3">
              <input type="hidden" name="locale" value={guard.locale} />
              <label htmlFor="owner-photo-file" className="text-[0.95rem] font-medium">
                {photo ? t("admin.photoReplace") : t("admin.photoUpload")}
              </label>
              <input id="owner-photo-file" name="file" type="file" required accept="image/jpeg,image/png,image/webp" className={`${inputClass} h-auto py-2.5`} />
              <div>
                <button type="submit" className={primaryButton}>
                  {t("admin.photoSave")}
                </button>
              </div>
            </form>
            {photo && (
              <form action="/api/admin/portfolio/photo" method="post">
                <input type="hidden" name="locale" value={guard.locale} />
                <input type="hidden" name="action" value="delete" />
                <button type="submit" className={quietButton}>
                  {t("admin.photoDelete")}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="portfolio-new" className="rounded-2xl border border-line bg-surface px-5 py-6 sm:px-7">
        <h2 id="portfolio-new" className="text-xl font-semibold">
          {t("admin.newTitle")}
        </h2>
        <p className="mt-2 text-sm text-muted">{t("admin.privacyNote")}</p>
        {errorKey && (
          <div className="mt-4 grid gap-2">
            <FormMessage tone="error">{t(`errors.${errorKey}`, { max: MAX_PAGES, size: MAX_PDF_BYTES / 1024 / 1024 })}</FormMessage>
            {errorKey === "duplicate" && isUuid(search.existing) && (
              <Link href={`/admin/portfolio/${search.existing}`} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
                {t("admin.openExisting")}
              </Link>
            )}
          </div>
        )}
        <form action="/api/admin/portfolio" method="post" encType="multipart/form-data" className="mt-6 grid gap-5">
          <input type="hidden" name="locale" value={guard.locale} />
          <AchievementFieldset idPrefix="new" invalid={errorKey ?? undefined} />
          <div>
            <label htmlFor="new-file" className="text-[0.95rem] font-medium">
              {t("fields.file")}
            </label>
            <input
              id="new-file"
              name="file"
              type="file"
              required
              accept="application/pdf,.pdf"
              aria-describedby="new-file-hint"
              className={`${inputClass} mt-2 h-auto py-2.5`}
            />
            <p id="new-file-hint" className="mt-1.5 text-sm text-muted">
              {t("fields.fileHint", { size: MAX_PDF_BYTES / 1024 / 1024, max: MAX_PAGES })}
            </p>
          </div>
          <div>
            <button type="submit" className={primaryButton}>
              {t("admin.upload")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
