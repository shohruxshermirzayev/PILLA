import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ManageScriptTabs } from "@/components/linguistics/script";
import { BackLink, LinguisticsNav, Notice, openButtonClass, pageClass, sectionTitleClass, StatusBadge, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { VARIANT_SCRIPTS, type VariantScript } from "@/lib/linguistics/scripts";
import { type CoverageKind, type CoverageRow, type CoverageVariant, loadScriptCoverage, loadSectionCatalog, requireLinguisticsUser, sectionOptions } from "@/lib/linguistics/server";
import { compareBySection, sectionTitle } from "@/lib/linguistics/sections";
import { createVariantAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.script.coverage.title")} — ${t("Common.brand")}` };
}

/** Yozuvlar qamrovi: lotin asl nusxalar va ularning kirill / yangi lotin variantlari (muharrir). */
export default async function LinguisticsScriptsPage({ params, searchParams }: PageProps<"/[locale]/linguistics/manage/scripts">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("script.coverage.title")} />}>
        <Coverage params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const KINDS: CoverageKind[] = ["lecture", "exercise", "test", "essay_task"];

async function Coverage({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/linguistics/manage/scripts">["params"];
  searchParams: PageProps<"/[locale]/linguistics/manage/scripts">["searchParams"];
}) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const [loaded, catalog] = await Promise.all([loadScriptCoverage(access.session), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const sections = sectionOptions(catalog.value);
  const bySection = compareBySection(sections);
  const t = await getTranslations("Linguistics");
  const search = await searchParams;
  const rows = loaded.value;
  const lectures = rows.filter((row) => row.kind === "lecture").sort((a, b) => bySection(a.section, b.section) || (a.code ?? "").localeCompare(b.code ?? ""));
  const count = (kind: CoverageKind, pick: (row: CoverageRow) => CoverageVariant | null, published = false) =>
    rows.filter((row) => row.kind === kind && pick(row) && (!published || pick(row)?.status === "published")).length;

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <BackLink href="/linguistics/manage">{t("form.back")}</BackLink>
      <h1 className={`${titleClass} mt-3`}>{t("script.coverage.title")}</h1>
      <p className="mt-3 max-w-[70ch] leading-relaxed text-muted">{t("script.coverage.intro")}</p>
      <ManageScriptTabs current="latn" href="/linguistics/manage" />
      {search.failed === "1" && (
        <div className="mt-6">
          <Notice tone="info">{t("errors.failed")}</Notice>
        </div>
      )}
      <ul className="mt-6 grid gap-1 text-sm">
        {KINDS.map((kind) => (
          <li key={kind}>
            {t("script.coverage.summary", {
              kind: t(`script.kind.${kind}`),
              total: rows.filter((row) => row.kind === kind).length,
              cyrl: count(kind, (row) => row.cyrl),
              latn2027: count(kind, (row) => row.latn2027),
              cyrlPublished: count(kind, (row) => row.cyrl, true),
              latn2027Published: count(kind, (row) => row.latn2027, true),
            })}
          </li>
        ))}
      </ul>
      <section aria-labelledby="lg-coverage" className="mt-10">
        <h2 id="lg-coverage" className={sectionTitleClass}>
          {t("script.kind.lecture")}
        </h2>
        {lectures.length === 0 ? (
          <p className="mt-4 text-muted">{t("script.coverage.empty")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("script.coverage.topic")}
                  </th>
                  {VARIANT_SCRIPTS.map((script) => (
                    <th key={script} scope="col" className="px-4 py-3 font-medium">
                      {t(`script.name.${script}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lectures.map((row) => (
                  <tr key={row.baseId} className="border-t border-line align-top">
                    <th scope="row" className="px-4 py-3 font-normal">
                      <span className="block text-xs text-muted">
                        {sectionTitle(sections, row.section)}
                        {row.code ? ` · ${row.code}` : ""}
                      </span>
                      <span className="mt-1 block font-medium break-words">{row.title}</span>
                      <span className="mt-2 inline-block">
                        <StatusBadge status={row.baseStatus} />
                      </span>
                    </th>
                    {VARIANT_SCRIPTS.map((script) => (
                      <td key={script} className="px-4 py-3">
                        <VariantCell row={row} script={script} locale={access.locale} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

async function VariantCell({ row, script, locale }: { row: CoverageRow; script: VariantScript; locale: string }) {
  const t = await getTranslations("Linguistics");
  const variant = row[script];
  const name = t(`script.name.${script}`);
  if (!variant) {
    return (
      <form action={createVariantAction} className="flex flex-col items-start gap-2">
        <span className="text-muted">{t("script.coverage.missing")}</span>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={row.baseId} />
        <input type="hidden" name="script" value={script} />
        <button type="submit" className={`${openButtonClass} text-sm`} aria-label={t("script.coverage.createNamed", { title: row.title, script: name })}>
          {t("script.coverage.create")}
        </button>
      </form>
    );
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="flex flex-wrap items-center gap-2">
        <StatusBadge status={variant.status} />
        <span className="text-xs text-muted">{t(variant.origin === "auto" ? "script.coverage.auto" : "script.coverage.manual")}</span>
      </span>
      <Link href={`/linguistics/manage/lectures/${variant.id}`} className={`${openButtonClass} text-sm`} aria-label={t("script.coverage.editNamed", { title: row.title, script: name })}>
        {t("script.coverage.edit")}
      </Link>
    </div>
  );
}
