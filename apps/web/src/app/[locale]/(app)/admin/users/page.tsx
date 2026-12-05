import { accessV2 } from "@pilla/shared";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BlockForm, ExpertAssignments, RecoveryCodeForm, RoleForms } from "@/components/admin/admin-forms";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { inputClass } from "@/components/forms/fields";
import { Link } from "@/i18n/navigation";
import { loadExpertAssignments, loadInstitutionOptions, loadUsers, parsePage, USER_STATUSES, type UserStatus } from "@/lib/admin";
import { AdminUnavailable, requireAdmin } from "../guard";

/** Baza modul kodi → interfeys kodi (`Home.modules` matnlari): kodlar ikki joyda belgilangan va o'zgarmaydi. */
const MODULE_UI_CODE = {
  pedagogical_observation: "pedagogy",
  innovative_lessons: "integration",
  linguistic_knowledge: "linguistics",
  project_learning: "projects",
  practice_portfolio: "practice",
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.users.title")} — ${t("Common.brand")}` };
}

/** Admin: foydalanuvchilar, rollar va bloklash. */
export default async function UsersPage({ params, searchParams }: PageProps<"/[locale]/admin/users">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="users" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("registrations.pending")} /></div>}>
        <Users params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Users({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/admin/users">["params"];
  searchParams: PageProps<"/[locale]/admin/users">["searchParams"];
}) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const t = await getTranslations("Admin");
  const tr = await getTranslations("Account.home.roles");
  const roleLabels: Record<string, string> = Object.fromEntries(accessV2.ROLES.map((role) => [role, tr(role)]));
  const search = await searchParams;
  const query = typeof search.q === "string" ? search.q : "";
  const status = typeof search.status === "string" && (USER_STATUSES as readonly string[]).includes(search.status) ? (search.status as UserStatus) : null;
  const page = parsePage(search.page);
  const result = await loadUsers(guard.access.session, { query, status, page });
  if (!result.ok) return <AdminUnavailable />;
  // Expert'larning modul biriktirishlari (D-64) va biriktirish formasi uchun muassasalar.
  const experts = result.items.filter((user) => user.status === "active" && user.roles.includes("expert")).map((user) => user.id);
  const [assignments, institutions] = await Promise.all([
    loadExpertAssignments(guard.access.session, experts, guard.locale),
    experts.length > 0 ? loadInstitutionOptions(guard.access.session, guard.locale) : Promise.resolve({ ok: true as const, items: [] }),
  ]);
  if (!assignments.ok || !institutions.ok) return <AdminUnavailable />;
  const tm = await getTranslations("Home.modules");
  const moduleLabel = (code: string) => tm(`${MODULE_UI_CODE[code as keyof typeof MODULE_UI_CODE] ?? "pedagogy"}.name`);
  const modules = accessV2.MODULES.map((code) => ({ code, label: moduleLabel(code) }));

  return (
    <section aria-labelledby="users-title" className="mt-8">
      <h1 id="users-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
        {t("users.title")}
      </h1>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3" role="search">
        <div className="min-w-60 flex-1">
          <label htmlFor="users-q" className="text-[0.95rem] font-medium">
            {t("users.search")}
          </label>
          <input id="users-q" name="q" type="search" defaultValue={query} placeholder={t("users.searchPlaceholder")} className={`${inputClass} mt-2`} maxLength={60} />
        </div>
        <div>
          <label htmlFor="users-status" className="text-[0.95rem] font-medium">
            {t("users.status")}
          </label>
          <select id="users-status" name="status" defaultValue={status ?? ""} className={`${inputClass} mt-2 w-auto pr-8`}>
            <option value="">{t("users.allStatuses")}</option>
            {USER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`statuses.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="inline-flex h-12 items-center rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60">
          {t("users.apply")}
        </button>
      </form>

      <p className="mt-4 text-sm text-muted" role="status">
        {result.items.length > 0
          ? t("users.range", { from: (page - 1) * result.pageSize + 1, to: (page - 1) * result.pageSize + result.items.length, total: result.total })
          : t("users.shown", { count: 0 })}
      </p>

      {result.items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{t("users.empty")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
          {result.items.map((user) => {
            const self = user.id === guard.access.userId;
            const label = `${user.fullName} (${user.username})`;
            return (
              <li key={user.id} className="grid gap-4 px-5 py-5 sm:grid-cols-[1fr_auto] sm:items-start sm:px-7">
                <div className="grid gap-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-semibold">{user.fullName}</h2>
                    <span className="text-sm text-muted">{user.username}</span>
                    {self && <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-sm">{t("users.you")}</span>}
                    <span className="rounded-full border border-line px-2.5 py-0.5 text-sm">{t(`statuses.${user.status as UserStatus}`)}</span>
                  </div>
                  {user.status === "active" && (
                    <RoleForms userId={user.id} roles={user.roles} assignable={[...accessV2.ROLES]} roleLabels={roleLabels} label={label} />
                  )}
                  {user.status === "active" && user.roles.includes("expert") && (
                    <ExpertAssignments
                      expertId={user.id}
                      label={label}
                      modules={modules}
                      institutions={institutions.items}
                      assignments={assignments.items
                        .filter((item) => item.expertId === user.id)
                        .map((item) => ({ id: item.id, moduleLabel: moduleLabel(item.moduleCode), institutionLabel: item.institutionLabel, groupName: item.groupName }))}
                    />
                  )}
                </div>
                {!self && (
                  <div className="grid gap-3">
                    {user.status === "active" && (
                      <Link
                        href={{ pathname: "/messages", query: { to: user.id } }}
                        aria-label={t("users.message", { name: label })}
                        className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-[0.95rem] transition-colors duration-150 hover:border-muted/60"
                      >
                        {t("users.messageShort")}
                      </Link>
                    )}
                    {(user.status === "active" || user.status === "blocked") && (
                      <BlockForm profileId={user.id} blocked={user.status === "blocked"} label={label} />
                    )}
                    {(user.status === "active" || user.status === "pending" || user.status === "info_requested") && (
                      <RecoveryCodeForm userId={user.id} label={label} />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <UsersPager page={page} pages={Math.ceil(result.total / result.pageSize)} query={query} status={status} labels={{ nav: t("users.pages"), previous: t("users.previous"), next: t("users.next"), first: t("users.first") }} />
    </section>
  );
}

/** Sahifalar orasida o'tish: qidiruv va holat filtri saqlanadi. */
function UsersPager({
  page,
  pages,
  query,
  status,
  labels,
}: {
  page: number;
  pages: number;
  query: string;
  status: UserStatus | null;
  labels: { nav: string; previous: string; next: string; first: string };
}) {
  if (pages <= 1 && page <= 1) return null;
  const href = (target: number) => ({
    pathname: "/admin/users" as const,
    query: { ...(query ? { q: query } : {}), ...(status ? { status } : {}), ...(target > 1 ? { page: String(target) } : {}) },
  });
  const button = "inline-flex h-11 items-center rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60";
  return (
    <nav aria-label={labels.nav} className="mt-6 flex flex-wrap items-center gap-3">
      {page > pages ? (
        <Link href={href(1)} className={button}>
          {labels.first}
        </Link>
      ) : (
        <>
          {page > 1 && (
            <Link href={href(page - 1)} className={button} rel="prev">
              {labels.previous}
            </Link>
          )}
          <span className="text-sm text-muted" aria-current="page">
            {page} / {pages}
          </span>
          {page < pages && (
            <Link href={href(page + 1)} className={button} rel="next">
              {labels.next}
            </Link>
          )}
        </>
      )}
    </nav>
  );
}
