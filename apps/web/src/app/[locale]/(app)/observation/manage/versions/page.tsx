import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Badge, DraftNotice, ObservationNav, pageClass, titleClass, VERSION_TONE } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { Link } from "@/i18n/navigation";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadMaps, loadRubrics, type Version, unavailableReason } from "@/lib/observation/server";
import { pickText } from "@/lib/observation/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.manage.versions.title")} — ${t("Common.brand")}` };
}

/** Kuzatuv xaritalari va baholash rubrikalari versiyalari (qoralama → tasdiqlangan → iste'moldan chiqarilgan). */
export default async function VersionsPage({ params }: PageProps<"/[locale]/observation/manage/versions">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("loading")} />}>
        <Versions params={params} />
      </Suspense>
    </div>
  );
}

async function Versions({ params }: { params: PageProps<"/[locale]/observation/manage/versions">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireObservationUser(requested, "editor");
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const format = await getFormatter();
  const [maps, rubrics] = await Promise.all([loadMaps(access.session), loadRubrics(access.session)]);
  if (!maps.ok || !rubrics.ok) return <ObservationUnavailable reason={unavailableReason(maps, rubrics)} />;

  const list = <T,>(kind: "map" | "rubric", items: Version<T>[], size: (item: Version<T>) => string) => (
    <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <Link href={`/observation/manage/versions/${kind}/${item.id}`} className="font-medium underline-offset-4 hover:underline">
              {pickText(item.title, access.locale)} — v{item.version}
            </Link>
            <p className="text-sm text-muted">
              <code>{item.code}</code> · {size(item)} · {format.dateTime(new Date(item.createdAt), { dateStyle: "medium" })}
            </p>
          </div>
          <Badge tone={VERSION_TONE[item.status]}>{t(`versionStatus.${item.status}`)}</Badge>
        </li>
      ))}
    </ul>
  );

  const hasDraftOnly = (items: { status: string }[]) => items.length > 0 && !items.some((item) => item.status === "approved");

  return (
    <>
      <ObservationNav current="versions" canReview={access.caps.canReview} canEdit={access.caps.canEdit} />
      <h1 className={titleClass}>{t("manage.versions.title")}</h1>
      <p className="mt-2 max-w-[68ch] text-muted">{t("manage.versions.intro")}</p>
      {(hasDraftOnly(maps.value) || hasDraftOnly(rubrics.value)) && (
        <div className="mt-4">
          <DraftNotice>{t("manage.versions.approvalNeeded")}</DraftNotice>
        </div>
      )}
      <section aria-labelledby="po-maps" className="mt-8">
        <h2 id="po-maps" className="font-serif text-xl font-medium">
          {t("manage.versions.maps")}
        </h2>
        {list("map", maps.value, (item) => t("manage.versions.sections", { count: item.structure.sections.length }))}
      </section>
      <section aria-labelledby="po-rubrics" className="mt-10">
        <h2 id="po-rubrics" className="font-serif text-xl font-medium">
          {t("manage.versions.rubrics")}
        </h2>
        {list("rubric", rubrics.value, (item) => t("manage.versions.criteria", { count: item.structure.criteria.length }))}
      </section>
    </>
  );
}
