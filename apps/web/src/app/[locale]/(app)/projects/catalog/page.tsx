import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { inputClass } from "@/components/forms/fields";
import { KindChip, pageClass, ProjectsNav, quietButton, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { getPathname, Link } from "@/i18n/navigation";
import { loadCatalog, loadSettings, requireProjectsUser } from "@/lib/projects/server";
import { formatUzs, isKind, KINDS, LIMITS } from "@/lib/projects/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.catalog.title")} — ${t("Common.brand")}` };
}

/** Katalog: Admin tasdiqlagan va e'lon qilingan loyihalar (qidiruv va yo'nalish bo'yicha). */
export default async function CatalogPage({ params, searchParams }: PageProps<"/[locale]/projects/catalog">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("catalog.title")} />}>
        <Catalog params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Catalog({ params, searchParams }: { params: PageProps<"/[locale]/projects/catalog">["params"]; searchParams: PageProps<"/[locale]/projects/catalog">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const search = await searchParams;
  const rawQuery = typeof search.q === "string" ? search.q.normalize("NFC").trim().slice(0, LIMITS.query) : "";
  const kind = isKind(search.kind) ? search.kind : null;
  const [loaded, settings] = await Promise.all([loadCatalog(access.session, rawQuery || null, kind), loadSettings(access.session)]);
  if (!loaded.ok) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const locale = access.locale;
  const price = settings.ok ? settings.value.priceUzs : null;

  return (
    <>
      <ProjectsNav current="catalog" canModerate={access.canModerate} />
      <header>
        <h1 className={titleClass}>{t("catalog.title")}</h1>
        {price !== null && <p className="mt-3 max-w-[64ch] text-[1.05rem] leading-relaxed text-muted">{t("catalog.intro", { price: formatUzs(price, locale) })}</p>}
      </header>

      <form method="get" action={getPathname({ href: "/projects/catalog", locale })} role="search" className="mt-8 grid gap-4 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] sm:items-end">
        <div className="min-w-0">
          <label htmlFor="pj-catalog-q" className="mb-2 block font-medium">
            {t("catalog.searchLabel")}
          </label>
          <input id="pj-catalog-q" name="q" type="search" defaultValue={rawQuery} maxLength={LIMITS.query} className={inputClass} />
        </div>
        <div className="min-w-0">
          <label htmlFor="pj-catalog-kind" className="mb-2 block font-medium">
            {t("catalog.kind")}
          </label>
          <select id="pj-catalog-kind" name="kind" defaultValue={kind ?? ""} className={inputClass}>
            <option value="">{t("catalog.allKinds")}</option>
            {KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`kinds.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={quietButton}>
          {t("catalog.apply")}
        </button>
      </form>

      {loaded.value.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("catalog.empty")}</p>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {loaded.value.map((item) => (
            <li key={item.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-lg font-semibold break-words">
                <Link href={`/projects/catalog/${item.id}`} className="underline-offset-4 hover:underline">
                  {item.title}
                </Link>
              </h2>
              {item.summary && <p className="mt-2 line-clamp-3 break-words text-muted">{item.summary}</p>}
              <p className="mt-3 text-sm break-words">{t("catalog.authors", { names: item.authors })}</p>
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-sm text-muted">
                <KindChip kind={item.kind} />
                <span>{t("catalog.files", { count: item.fileCount })}</span>
                {item.publishedAt && <span>{t("catalog.published", { date: format.dateTime(new Date(item.publishedAt), { dateStyle: "medium" }) })}</span>}
                <span>{item.allowDownload ? t("catalog.downloadable") : t("catalog.viewOnly")}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
