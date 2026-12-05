import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { inputClass } from "@/components/forms/fields";
import { Link } from "@/i18n/navigation";
import { loadAuditPage, parseActionFilter, parseBefore } from "@/lib/admin-console";
import { AdminUnavailable, requireAdmin } from "../guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.audit.title")} — ${t("Common.brand")}` };
}

/** Audit jurnali (faqat o'qish): kim, qachon, qaysi amal. Niqoblangan ko'rinish — metadata, IP va brauzer chiqmaydi. */
export default async function AuditPage({ params, searchParams }: PageProps<"/[locale]/admin/audit">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="audit" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("audit.title")} /></div>}>
        <Audit params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const PRESETS = ["registrations.", "roles.", "institutions.", "chat.", "practice.", "projects.", "linguistics."] as const;

async function Audit({ params, searchParams }: { params: PageProps<"/[locale]/admin/audit">["params"]; searchParams: PageProps<"/[locale]/admin/audit">["searchParams"] }) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const search = await searchParams;
  const action = parseActionFilter(search.action);
  const before = parseBefore(search.before);
  const result = await loadAuditPage(guard.access.session, { action, before });
  if (!result.ok) return <AdminUnavailable />;
  const t = await getTranslations("Admin.audit");
  const format = await getFormatter();
  const { items, next } = result.value;

  return (
    <section aria-labelledby="audit-title" className="mt-8">
      <h1 id="audit-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
        {t("title")}
      </h1>
      <p className="mt-2 max-w-2xl text-muted">{t("intro")}</p>

      <form method="get" role="search" className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1">
          <label htmlFor="audit-action" className="text-[0.95rem] font-medium">
            {t("filter")}
          </label>
          <input id="audit-action" name="action" defaultValue={action} placeholder="registrations." pattern="[a-z0-9_.]{1,60}" maxLength={60} className={`${inputClass} mt-2`} aria-describedby="audit-action-hint" />
          <p id="audit-action-hint" className="mt-1.5 text-sm text-muted">{t("filterHint")}</p>
        </div>
        <button type="submit" className="inline-flex h-12 items-center rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60">
          {t("apply")}
        </button>
      </form>
      <nav aria-label={t("presets")} className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <Link
            key={preset}
            href={{ pathname: "/admin/audit", query: { action: preset } }}
            aria-current={action === preset ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[0.95rem] transition-colors duration-150 hover:border-muted/60 aria-[current=page]:border-ink aria-[current=page]:font-semibold"
          >
            {preset.slice(0, -1)}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{t("empty")}</p>
      ) : (
        <ol className="mt-6 divide-y divide-line rounded-2xl border border-line bg-surface">
          {items.map((entry) => (
            <li key={entry.seq} className="grid gap-1 px-5 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4 sm:px-6">
              <time dateTime={entry.createdAt} className="text-sm text-muted tabular-nums">
                {format.dateTime(new Date(entry.createdAt), { dateStyle: "short", timeStyle: "medium" })}
              </time>
              <div className="min-w-0">
                <p className="font-medium break-words">
                  <code className="text-[0.95rem]">{entry.action}</code>
                </p>
                <p className="text-sm break-words text-muted">
                  {entry.actorName ?? (entry.actorId ? t("unknownActor") : t("system"))}
                  {entry.entityType && (
                    <>
                      {" · "}
                      {entry.entityType}
                      {entry.entityId ? ` ${entry.entityId.slice(0, 8)}` : ""}
                    </>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}

      <nav aria-label={t("pages")} className="mt-5 flex flex-wrap gap-3">
        {before && (
          <Link href={{ pathname: "/admin/audit", query: action ? { action } : {} }} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[0.95rem] hover:border-muted/60">
            {t("newest")}
          </Link>
        )}
        {next && (
          <Link
            href={{ pathname: "/admin/audit", query: { ...(action ? { action } : {}), before: String(next) } }}
            rel="next"
            className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[0.95rem] hover:border-muted/60"
          >
            {t("older")}
          </Link>
        )}
      </nav>
    </section>
  );
}
