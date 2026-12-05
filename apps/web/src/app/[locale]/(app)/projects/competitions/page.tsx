import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { CompetitionFields, CompetitionMeta } from "@/components/projects/competitions";
import { ActionForm } from "@/components/projects/forms";
import { CompetitionStatusBadge, pageClass, Panel, ProjectsNav, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { loadCompetitions, requireProjectsUser } from "@/lib/projects/server";
import { saveCompetitionAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.competitions.title")} — ${t("Common.brand")}` };
}

/**
 * Tanlovlar: foydalanuvchilarga e'lon qilinganlari (ochiq, yopilgan, natijasi e'lon qilingan); Admin'ga qoralamalar ham va
 * yangi tanlov formasi. Tanlov sahifasida qatnashish va natijalar.
 */
export default async function CompetitionsPage({ params }: PageProps<"/[locale]/projects/competitions">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("competitions.title")} />}>
        <Competitions params={params} />
      </Suspense>
    </div>
  );
}

async function Competitions({ params }: { params: PageProps<"/[locale]/projects/competitions">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const loaded = await loadCompetitions(access.session);
  if (!loaded.ok) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  const competitions = loaded.value;

  return (
    <>
      <ProjectsNav current="competitions" canModerate={access.canModerate} />
      <h1 className={titleClass}>{t("competitions.title")}</h1>
      <p className="mt-3 max-w-[64ch] text-[1.05rem] leading-relaxed text-muted">{t("competitions.intro")}</p>

      <div className={`mt-8 grid gap-6 ${access.canModerate ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]" : ""}`}>
        <div className="min-w-0">
          {competitions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("competitions.empty")}</p>
          ) : (
            <ul className="grid gap-4">
              {competitions.map((competition) => (
                <li key={competition.id} className="rounded-2xl border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="min-w-0 text-lg font-semibold break-words">
                      <Link href={`/projects/competitions/${competition.id}`} className="underline-offset-4 hover:underline">
                        {competition.title}
                      </Link>
                    </h2>
                    <CompetitionStatusBadge status={competition.status} />
                  </div>
                  <div className="mt-3">
                    <CompetitionMeta competition={competition} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {access.canModerate && (
          <div className="min-w-0">
            <Panel id="pj-competition-new" title={t("competitions.create")}>
              <p className="mb-4 text-sm text-muted">{t("competitions.createHint")}</p>
              <ActionForm action={saveCompetitionAction} hidden={{ locale: access.locale }} label={t("competitions.form.create")} pendingLabel={t("competitions.form.saving")}>
                <CompetitionFields />
              </ActionForm>
            </Panel>
          </div>
        )}
      </div>
    </>
  );
}
