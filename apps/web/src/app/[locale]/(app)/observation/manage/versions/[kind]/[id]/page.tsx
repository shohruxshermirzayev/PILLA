import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { CloneVersionButton, VersionApproveForm, VersionJsonForm, VersionStatusButton } from "@/components/observation/manage-forms";
import { BackLink, Badge, DraftNotice, pageClass, SuccessNotice, titleClass, VERSION_TONE } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadMap, loadRubric, unavailableReason } from "@/lib/observation/server";
import { isUuid, type MapStructure, pickText, type RubricStructure, PLACEHOLDER_ID } from "@/lib/observation/shared";

export function generateStaticParams() {
  return [{ kind: "map", id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.manage.versions.detailTitle")} — ${t("Common.brand")}` };
}

/** Bitta versiya: mazmunni o'qish, qoralamani tahrirlash, tasdiqlash (Admin), nusxa olish, iste'moldan chiqarish. */
export default async function VersionPage({ params, searchParams }: PageProps<"/[locale]/observation/manage/versions/[kind]/[id]">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("loading")} />}>
        <VersionDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function VersionDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/observation/manage/versions/[kind]/[id]">["params"];
  searchParams: PageProps<"/[locale]/observation/manage/versions/[kind]/[id]">["searchParams"];
}) {
  const { locale: requested, kind, id } = await params;
  if ((kind !== "map" && kind !== "rubric") || !isUuid(id)) notFound();
  const access = await requireObservationUser(requested, "editor");
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const search = await searchParams;
  const loaded = kind === "map" ? await loadMap(access.session, id) : await loadRubric(access.session, id);
  if (!loaded.ok) return <ObservationUnavailable reason={unavailableReason(loaded)} />;
  if (!loaded.value) notFound();
  const version = loaded.value;
  const locale = access.locale;

  return (
    <>
      <BackLink href="/observation/manage/versions">{t("manage.versions.title")}</BackLink>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">
            {t(kind === "map" ? "manage.versions.mapLabel" : "manage.versions.rubricLabel")} · <code>{version.code}</code> · v{version.version}
          </p>
          <h1 className={`mt-1 ${titleClass}`}>{pickText(version.title, locale)}</h1>
        </div>
        <Badge tone={VERSION_TONE[version.status]}>{t(`versionStatus.${version.status}`)}</Badge>
      </div>
      {search.created === "1" && (
        <div className="mt-4">
          <SuccessNotice>{t("manage.versions.created")}</SuccessNotice>
        </div>
      )}
      {version.status === "draft" && (
        <div className="mt-4">
          <DraftNotice>{t("manage.versions.draftNotice")}</DraftNotice>
        </div>
      )}
      {version.expertReview && (
        <section aria-labelledby="po-expert-review" className="mt-4 rounded-2xl border border-line bg-surface-2 p-4 sm:p-5">
          <h2 id="po-expert-review" className="text-[0.95rem] font-medium">
            {t("manage.versions.expertReview")}
          </h2>
          <p className="mt-1.5 text-[0.95rem] leading-relaxed whitespace-pre-line">{version.expertReview}</p>
        </section>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        {access.caps.canManage && version.status === "draft" && <VersionApproveForm kind={kind} id={version.id} />}
        {access.caps.canManage && version.status === "approved" && (
          <VersionStatusButton kind={kind} id={version.id} status="retired" label={t("manage.versions.retire")} pendingLabel={t("manage.saving")} confirmText={t("manage.versions.retireConfirm")} />
        )}
        <CloneVersionButton kind={kind} sourceId={version.id} label={t("manage.versions.clone")} pendingLabel={t("manage.saving")} />
      </div>

      <div className="mt-8 grid gap-10 xl:grid-cols-2">
        <section aria-labelledby="po-version-content">
          <h2 id="po-version-content" className="font-serif text-xl font-medium">
            {t("manage.versions.content")}
          </h2>
          <div className="mt-3">
            {kind === "map" ? <MapPreview map={version.structure as MapStructure} locale={locale} /> : <RubricPreview rubric={version.structure as RubricStructure} locale={locale} />}
          </div>
        </section>
        {version.status === "draft" && (
          <section aria-labelledby="po-version-edit">
            <h2 id="po-version-edit" className="font-serif text-xl font-medium">
              {t("manage.versions.edit")}
            </h2>
            <p className="mt-1 text-sm text-muted">{t("manage.versions.editHint")}</p>
            <div className="mt-3">
              <VersionJsonForm kind={kind} id={version.id} title={JSON.stringify(version.title, null, 2)} structure={JSON.stringify(version.structure, null, 2)} mode="edit" />
            </div>
          </section>
        )}
      </div>
    </>
  );
}

async function MapPreview({ map, locale }: { map: MapStructure; locale: string }) {
  const t = await getTranslations("Observation");
  return (
    <ol className="grid gap-3">
      {map.sections.map((section, index) => (
        <li key={section.code} className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-medium">
            {index + 1}. {pickText(section.title, locale)} <code className="text-sm font-normal text-muted">{section.code}</code>
          </p>
          {section.indicators.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-[0.95rem] leading-relaxed">
              {section.indicators.map((indicator) => (
                <li key={indicator.code}>{pickText(indicator.text, locale)}</li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-sm text-muted">
            {pickText(section.analysis.prompt, locale)} ({section.analysis.required ? t("manage.versions.minChars", { count: section.analysis.minChars }) : t("map.optional")}
            {section.evidence.required ? `; ${t("manage.versions.minEvidence", { count: Math.max(1, section.evidence.min) })}` : ""})
          </p>
        </li>
      ))}
    </ol>
  );
}

async function RubricPreview({ rubric, locale }: { rubric: RubricStructure; locale: string }) {
  const t = await getTranslations("Observation");
  return (
    <div className="grid gap-4">
      {rubric.criteria.map((criterion) => (
        <div key={criterion.code} className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-medium">
            {pickText(criterion.title, locale)} <span className="font-normal text-muted">— {t("review.weight", { weight: criterion.weight })}</span>
          </p>
          {criterion.descriptors && (
            <dl className="mt-2 grid gap-1.5 text-[0.95rem]">
              {[4, 3, 2, 1].map((value) => {
                const text = criterion.descriptors?.[String(value)];
                const level = rubric.levels.find((item) => item.value === value);
                return text ? (
                  <div key={value} className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-3">
                    <dt className="text-muted">
                      {value} — {level ? pickText(level.label, locale) : ""}
                    </dt>
                    <dd className="leading-relaxed">{pickText(text, locale)}</dd>
                  </div>
                ) : null;
              })}
            </dl>
          )}
        </div>
      ))}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <p className="font-medium">{t("manage.versions.bands")}</p>
        <ul className="mt-2 grid gap-1 text-[0.95rem]">
          {rubric.bands.map((band) => (
            <li key={band.min}>
              {band.min}%+ — {pickText(band.label, locale)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
