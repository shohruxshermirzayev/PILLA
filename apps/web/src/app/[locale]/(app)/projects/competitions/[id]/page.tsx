import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { CompetitionFields, CompetitionMeta } from "@/components/projects/competitions";
import { ActionForm, SelectField, TextInput } from "@/components/projects/forms";
import { CompetitionStatusBadge, KindChip, Notice, pageClass, Panel, Paragraphs, ProjectsNav, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { type EnterableProject, loadCompetition, loadCompetitionEntries, loadEnterableProjects, requireProjectsUser } from "@/lib/projects/server";
import { competitionTransitions, isCompetitionStatus, isUuid, LIMITS, PLACEHOLDER_ID, todayIso } from "@/lib/projects/shared";
import { enterCompetitionAction, saveCompetitionAction, setCompetitionStatusAction, setEntryResultAction, withdrawEntryAction } from "../../actions";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.competitions.title")} — ${t("Common.brand")}` };
}

/**
 * Bitta tanlov. Foydalanuvchi: shartlar, qatnashchilar, o'z katalogdagi loyihasini qatnashtirish va voz kechish (qabul
 * ochiq paytda), natijalar (e'lon qilingach). Admin: tahrirlash, holat o'tishlari, o'rin va mukofot (tanlov yopilganda).
 */
export default async function CompetitionPage({ params, searchParams }: PageProps<"/[locale]/projects/competitions/[id]">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={5} label={t("competitions.title")} />}>
        <CompetitionView params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const linkClass = "underline-offset-4 hover:underline";

async function CompetitionView({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/projects/competitions/[id]">["params"];
  searchParams: PageProps<"/[locale]/projects/competitions/[id]">["searchParams"];
}) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const [loaded, entriesLoaded] = await Promise.all([loadCompetition(access.session, id), loadCompetitionEntries(access.session, id)]);
  if (!loaded.ok || !entriesLoaded.ok) return <ProjectsUnavailable />;
  // Qoralama tanlov Admin'dan boshqaga ko'rinmaydi (RLS).
  if (!loaded.value) notFound();
  const competition = loaded.value;
  const entries = entriesLoaded.value;
  let enterable: EnterableProject[] = [];
  if (competition.status === "open" && access.canAuthor) {
    const result = await loadEnterableProjects(access.session, access.userId);
    if (!result.ok) return <ProjectsUnavailable />;
    enterable = result.value;
  }
  const t = await getTranslations("Projects");
  const search = await searchParams;
  const locale = access.locale;

  const today = todayIso();
  const accepting =
    competition.status === "open" && (!competition.startsOn || today >= competition.startsOn) && (!competition.endsOn || today <= competition.endsOn);
  const entered = new Set(entries.map((entry) => entry.projectId));
  const owned = new Set(enterable.map((project) => project.id));
  const candidates = enterable.filter((project) => !entered.has(project.id) && (competition.kinds.length === 0 || competition.kinds.includes(project.kind)));
  const transitions = access.canModerate ? competitionTransitions(competition.status, entries.length > 0) : [];
  const statusNotice = isCompetitionStatus(search.status) ? search.status : null;
  const finished = competition.status === "finished";

  return (
    <>
      <ProjectsNav current="competitions" canModerate={access.canModerate} />
      <Link href="/projects/competitions" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {t("competitions.back")}
      </Link>
      <header className="mt-2 flex flex-col gap-3">
        <h1 className={`${titleClass} break-words`}>{competition.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <CompetitionStatusBadge status={competition.status} />
        </div>
        <CompetitionMeta competition={competition} />
      </header>

      <div className="mt-6 grid gap-3">
        {search.created === "1" && <Notice>{t("competitions.created")}</Notice>}
        {statusNotice && <Notice>{t("competitions.statusChanged", { status: t(`competitions.statuses.${statusNotice}`) })}</Notice>}
        {search.entered === "1" && <Notice>{t("competitions.enteredNotice")}</Notice>}
        {search.withdrawn === "1" && <Notice>{t("competitions.withdrawnNotice")}</Notice>}
        {competition.status === "draft" && <Notice tone="info">{t("competitions.draftNotice")}</Notice>}
        {competition.status === "closed" && !access.canModerate && <Notice tone="info">{t("competitions.closedNotice")}</Notice>}
        {finished && <Notice tone="info">{t("competitions.finishedNotice")}</Notice>}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="grid min-w-0 content-start gap-6">
          {competition.description && (
            <section aria-label={t("competitions.form.description")}>
              <Paragraphs text={competition.description} />
            </section>
          )}

          <Panel id="pj-competition-entries" title={finished ? t("competitions.results") : t("competitions.entries")}>
            {entries.length === 0 ? (
              <p className="text-muted">{t("competitions.noEntries")}</p>
            ) : (
              <ol className="grid gap-3">
                {entries.map((entry) => (
                  <li key={entry.entryId} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 font-semibold break-words">
                        <Link href={`/projects/catalog/${entry.projectId}`} className={linkClass}>
                          {entry.title}
                        </Link>
                      </p>
                      {(entry.place !== null || entry.award) && (
                        <p className="font-medium">
                          {[entry.place !== null ? t("project.place", { place: entry.place }) : null, entry.award].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
                      <KindChip kind={entry.kind} />
                      <span className="break-words">{t("catalog.authors", { names: entry.authors })}</span>
                      <span>{t("project.version", { number: entry.versionNo })}</span>
                      {entry.mine && <span className="font-medium text-ink">{t("competitions.mine")}</span>}
                    </div>
                    {access.canModerate && competition.status === "closed" && (
                      <ActionForm
                        className="mt-4"
                        action={setEntryResultAction}
                        hidden={{ entryId: entry.entryId }}
                        label={t("competitions.saveResult")}
                        ariaLabel={t("competitions.saveResultLabel", { title: entry.title })}
                        success={t("competitions.resultSaved")}
                        tone="quiet"
                      >
                        <div className="grid gap-4 sm:grid-cols-2">
                          <SelectField
                            name="place"
                            label={t("competitions.place")}
                            defaultValue={entry.place === null ? "" : String(entry.place)}
                            options={[
                              { value: "", label: t("competitions.noPlace") },
                              ...[1, 2, 3].map((place) => ({ value: String(place), label: t("project.place", { place }) })),
                            ]}
                          />
                          <TextInput name="award" label={t("competitions.award")} hint={t("competitions.awardHint")} maxLength={LIMITS.award} defaultValue={entry.award ?? undefined} />
                        </div>
                      </ActionForm>
                    )}
                    {competition.status === "open" && owned.has(entry.projectId) && (
                      <ActionForm
                        className="mt-3"
                        action={withdrawEntryAction}
                        hidden={{ entryId: entry.entryId, competitionId: competition.id, locale }}
                        label={t("competitions.withdraw")}
                        ariaLabel={t("competitions.withdrawLabel", { title: entry.title })}
                        confirm={t("competitions.withdrawConfirm")}
                        tone="danger"
                      />
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          {competition.status === "open" && access.canAuthor && (
            <Panel id="pj-competition-enter" title={t("competitions.enterTitle")}>
              {!accepting ? (
                <p className="text-muted">{t("competitions.outsidePeriod")}</p>
              ) : candidates.length === 0 ? (
                <div className="grid gap-2">
                  <p className="text-muted">{t("competitions.noProjects")}</p>
                  <Link href="/projects" className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
                    {t("nav.mine")}
                  </Link>
                </div>
              ) : (
                <ActionForm action={enterCompetitionAction} hidden={{ competitionId: competition.id, locale }} label={t("competitions.enter")} pendingLabel={t("competitions.entering")}>
                  <SelectField
                    name="projectId"
                    label={t("competitions.project")}
                    hint={t("competitions.projectHint")}
                    options={candidates.map((project) => ({ value: project.id, label: project.title }))}
                  />
                </ActionForm>
              )}
            </Panel>
          )}

          {access.canModerate && (
            <Panel id="pj-competition-status" title={t("competitions.manageTitle")}>
              <div className="grid gap-3">
                {competition.status === "open" && entries.length > 0 && <p className="text-sm text-muted">{t("competitions.draftLocked")}</p>}
                {competition.status === "closed" && <p className="text-sm text-muted">{t("competitions.closedHint")}</p>}
                {transitions.length === 0 ? (
                  <p className="text-muted">{t("competitions.noTransitions")}</p>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {transitions.map((status) => (
                      <ActionForm
                        key={status}
                        action={setCompetitionStatusAction}
                        hidden={{ id: competition.id, status, locale }}
                        label={t(`competitions.transitions.${status}`)}
                        confirm={status === "finished" ? t("competitions.finishConfirm") : status === "closed" ? t("competitions.closeConfirm") : undefined}
                        tone={status === "open" || status === "finished" ? "primary" : "quiet"}
                      />
                    ))}
                  </div>
                )}
              </div>
            </Panel>
          )}

          {access.canModerate && !finished && (
            <Panel id="pj-competition-edit" title={t("competitions.edit")}>
              <ActionForm
                action={saveCompetitionAction}
                hidden={{ id: competition.id, revision: String(competition.revision), locale }}
                label={t("competitions.form.save")}
                pendingLabel={t("competitions.form.saving")}
                success={t("competitions.form.saved")}
                tone="quiet"
              >
                <CompetitionFields values={competition} />
              </ActionForm>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
