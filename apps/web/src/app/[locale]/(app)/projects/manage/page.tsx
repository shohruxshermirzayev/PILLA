import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { inputClass } from "@/components/forms/fields";
import { KindChip, pageClass, ProjectsNav, ProjectStatusBadge, quietButton, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { getPathname, Link } from "@/i18n/navigation";
import { loadAdminQueue, requireProjectsUser } from "@/lib/projects/server";
import { ADMIN_SORTS, isStatus, LIMITS, PROJECT_STATUSES, type AdminSort } from "@/lib/projects/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.manage.title")} — ${t("Common.brand")}` };
}

/** Admin: topshirilgan loyihalar navbati (qidiruv, holat, saralash). */
export default async function ManagePage({ params, searchParams }: PageProps<"/[locale]/projects/manage">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("manage.title")} />}>
        <Manage params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Manage({ params, searchParams }: { params: PageProps<"/[locale]/projects/manage">["params"]; searchParams: PageProps<"/[locale]/projects/manage">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested, "moderator");
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const search = await searchParams;
  const query = typeof search.q === "string" ? search.q.normalize("NFC").trim().slice(0, LIMITS.query) : "";
  const status = isStatus(search.status) ? search.status : null;
  const sort: AdminSort = (ADMIN_SORTS as readonly string[]).includes(String(search.sort)) ? (search.sort as AdminSort) : "queue";
  const loaded = await loadAdminQueue(access.session, { query: query || null, status, sort });
  if (!loaded.ok) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const locale = access.locale;

  return (
    <>
      <ProjectsNav current="manage" canModerate />
      <header>
        <h1 className={titleClass}>{t("manage.title")}</h1>
        <p className="mt-3 max-w-[64ch] text-[1.05rem] leading-relaxed text-muted">{t("manage.intro")}</p>
      </header>

      <form method="get" action={getPathname({ href: "/projects/manage", locale })} role="search" className="mt-8 grid gap-4 rounded-2xl border border-line bg-surface p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_minmax(0,12rem)_auto] md:items-end">
        <div className="min-w-0">
          <label htmlFor="pj-manage-q" className="mb-2 block font-medium">
            {t("manage.search")}
          </label>
          <input id="pj-manage-q" name="q" type="search" defaultValue={query} maxLength={LIMITS.query} className={inputClass} />
        </div>
        <div className="min-w-0">
          <label htmlFor="pj-manage-status" className="mb-2 block font-medium">
            {t("manage.status")}
          </label>
          <select id="pj-manage-status" name="status" defaultValue={status ?? ""} className={inputClass}>
            <option value="">{t("manage.allStatuses")}</option>
            {PROJECT_STATUSES.filter((value) => value !== "draft").map((value) => (
              <option key={value} value={value}>
                {t(`status.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="pj-manage-sort" className="mb-2 block font-medium">
            {t("manage.sort")}
          </label>
          <select id="pj-manage-sort" name="sort" defaultValue={sort} className={inputClass}>
            {ADMIN_SORTS.map((value) => (
              <option key={value} value={value}>
                {t(`manage.sorts.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className={quietButton}>
          {t("manage.apply")}
        </button>
      </form>

      {loaded.value.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("manage.empty")}</p>
      ) : (
        <ul className="mt-8 grid gap-3">
          {loaded.value.map((item) => (
            <li key={item.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="min-w-0 text-lg font-semibold break-words">
                  <Link href={`/projects/manage/${item.id}`} className="underline-offset-4 hover:underline">
                    {item.title}
                  </Link>
                </h2>
                <ProjectStatusBadge status={item.status} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
                <KindChip kind={item.kind} />
                <span className="break-words">{t("manage.owner", { name: item.ownerName })}</span>
                {item.submittedAt && <span>{t("manage.submitted", { date: format.dateTime(new Date(item.submittedAt), { dateStyle: "medium" }) })}</span>}
                {item.pendingVersionNo !== null && <span className="font-medium text-ink">{t("manage.pending", { number: item.pendingVersionNo })}</span>}
                <span>{item.listed ? t("manage.listed") : t("manage.notListed")}</span>
                <span>{t("manage.downloads", { count: item.downloads })}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
