import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ActionForm, DecisionForm } from "@/components/projects/forms";
import { FileList, HistoryList, VersionList } from "@/components/projects/sections";
import { KindChip, Notice, pageClass, Panel, Paragraphs, ProjectsNav, ProjectStatusBadge, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { loadWorkspace, requireProjectsUser } from "@/lib/projects/server";
import { isUuid, PLACEHOLDER_ID } from "@/lib/projects/shared";
import { decideVersionAction, setListingAction } from "../../actions";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.manage.title")} — ${t("Common.brand")}` };
}

/** Admin: bitta loyihani ko'rib chiqish — topshirilgan versiya, fayllar, mualliflar, qaror, katalog, tarix. */
export default async function ManageProjectPage({ params, searchParams }: PageProps<"/[locale]/projects/manage/[id]">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <Review params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Review({ params, searchParams }: { params: PageProps<"/[locale]/projects/manage/[id]">["params"]; searchParams: PageProps<"/[locale]/projects/manage/[id]">["searchParams"] }) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requireProjectsUser(requested, "moderator");
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const loaded = await loadWorkspace(access.session, id);
  if (!loaded.ok) return <ProjectsUnavailable />;
  // Hech qachon topshirilmagan loyiha moderatorga ko'rinmaydi (baza ham qaytarmaydi).
  if (!loaded.value || !loaded.value.project.firstSubmittedAt) notFound();
  const { project, people, versions, history } = loaded.value;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const locale = access.locale;
  const pending = versions.find((version) => version.decision === "pending") ?? null;
  const shown = pending ?? versions[0] ?? null;
  // O'z loyihasini (muallif bo'lsa) ko'rib chiqa olmaydi — baza ham rad etadi (PL003).
  const own = people.some((person) => person.userId === access.userId && (person.status === "active" || person.status === "invited"));
  const search = await searchParams;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <ProjectsNav current="manage" canModerate />
      <Link href="/projects/manage" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {t("manage.back")}
      </Link>
      <header className="mt-2 flex flex-col gap-3">
        <h1 className={`${titleClass} break-words`}>{shown?.title ?? project.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <ProjectStatusBadge status={project.status} />
          <KindChip kind={shown?.kind ?? project.kind} />
          <span className="text-sm text-muted">{project.listed ? t("manage.listed") : t("manage.notListed")}</span>
        </div>
      </header>
      {(own || search.decided === "1") && (
        <div className="mt-6 grid gap-3">
          {search.decided === "1" && <Notice>{t("manage.decided")}</Notice>}
          {own && <Notice tone="info">{t("manage.own")}</Notice>}
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="grid min-w-0 content-start gap-6">
          {shown ? (
            <Panel id="pj-review-version" title={t("versions.version", { number: shown.versionNo })}>
              <div className="grid gap-4">
                <p className="text-sm text-muted">
                  {t("versions.submittedAt", { date: date(shown.submittedAt) })} · {t(`decisions.${shown.decision}`)}
                </p>
                {shown.summary && <Paragraphs text={shown.summary} className="font-medium" />}
                {shown.body && <Paragraphs text={shown.body} />}
                {shown.changeNote && (
                  <div className="rounded-xl bg-surface-2 p-4">
                    <p className="text-sm font-medium">{t("versions.changeNote")}</p>
                    <Paragraphs text={shown.changeNote} className="mt-1" />
                  </div>
                )}
                <div>
                  <h3 className="mb-2 font-medium">{t("versions.files")}</h3>
                  <FileList files={shown.files} locale={locale} removable={false} />
                </div>
                <div>
                  <h3 className="mb-2 font-medium">{t("versions.authors")}</h3>
                  <ul className="grid gap-2">
                    {shown.authors.map((author, index) => (
                      <li key={index} className="break-words">
                        <span className="font-medium">{author.name}</span>
                        <span className="text-muted"> · {author.role === "owner" ? t("people.owner") : t("people.coauthor")}</span>
                        {author.contribution && <span className="block text-sm">{t("people.contributionOf", { text: author.contribution })}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Panel>
          ) : (
            <p className="text-muted">{t("versions.empty")}</p>
          )}
          <VersionList versions={versions} locale={locale} />
          <HistoryList history={history} />
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <Panel id="pj-review-decision" title={t("manage.reviewTitle")}>
            {!pending ? <p className="text-muted">{t("manage.noPending")}</p> : own ? <p className="text-muted">{t("manage.own")}</p> : <DecisionForm versionId={pending.id} projectId={project.id} locale={locale} action={decideVersionAction} />}
          </Panel>

          {project.publishedVersion !== null && (
            <Panel id="pj-review-listing" title={t("manage.listing")}>
              {project.listed ? (
                <ActionForm action={setListingAction} hidden={{ projectId: project.id, listed: "false" }} label={t("manage.unlist")} confirm={t("manage.unlistConfirm")} tone="quiet" />
              ) : (
                <ActionForm action={setListingAction} hidden={{ projectId: project.id, listed: "true" }} label={t("manage.list")} tone="quiet" />
              )}
            </Panel>
          )}

          <Panel id="pj-review-people" title={t("people.title")}>
            <ul className="grid gap-2">
              {people
                .filter((person) => person.status === "active" || person.status === "invited")
                .map((person) => (
                  <li key={person.userId} className="break-words">
                    <span className="font-medium">{person.name}</span>
                    <span className="text-sm text-muted">
                      {" "}
                      · {person.role === "owner" ? t("people.owner") : t("people.coauthor")} · {t(`people.statuses.${person.status}`)}
                    </span>
                  </li>
                ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
