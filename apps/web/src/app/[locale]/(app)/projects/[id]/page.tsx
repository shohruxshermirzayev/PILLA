import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ActionForm, Checkbox, FileUploader, ProjectForm, TextArea, TextInput } from "@/components/projects/forms";
import { EvaluationList } from "@/components/projects/competitions";
import { FileList, HistoryList, VersionList } from "@/components/projects/sections";
import { KindChip, Notice, pageClass, Panel, Paragraphs, ProjectsNav, ProjectStatusBadge, titleClass, Warning } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { getPathname, Link } from "@/i18n/navigation";
import { loadEvaluations, loadWorkspace, requireProjectsUser } from "@/lib/projects/server";
import { formatBytes, isUuid, LIMITS, PLACEHOLDER_ID } from "@/lib/projects/shared";
import {
  consentAction,
  contributionAction,
  deleteProjectAction,
  inviteMemberAction,
  leaveProjectAction,
  removeMemberAction,
  respondInvitationAction,
  setListingAction,
  submitProjectAction,
  withdrawSubmissionAction,
} from "../actions";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.meta.title")} — ${t("Common.brand")}` };
}

/** Loyiha ish maydoni (mualliflar uchun): ma'lumotlar, fayllar, mualliflar, rozilik, topshirish, versiyalar, tarix. */
export default async function ProjectPage({ params, searchParams }: PageProps<"/[locale]/projects/[id]">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("title")} />}>
        <Workspace params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Workspace({ params, searchParams }: { params: PageProps<"/[locale]/projects/[id]">["params"]; searchParams: PageProps<"/[locale]/projects/[id]">["searchParams"] }) {
  const { locale: requested, id } = await params;
  if (!isUuid(id)) notFound();
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const [loaded, evaluationsLoaded] = await Promise.all([loadWorkspace(access.session, id), loadEvaluations(access.session, id)]);
  if (!loaded.ok || !evaluationsLoaded.ok) return <ProjectsUnavailable />;
  if (!loaded.value) notFound();
  const { project, people, files, versions, history, settings } = loaded.value;
  const evaluations = evaluationsLoaded.value;
  const me = people.find((person) => person.userId === access.userId);
  // Admin yoki biriktirilgan Expert (muallif emas) — ko'rib chiqish sahifasiga.
  if (!me || me.status === "declined" || me.status === "left" || me.status === "removed") {
    if (access.canModerate || access.isExpert) redirect(getPathname({ href: `/projects/manage/${id}`, locale: access.locale }));
    notFound();
  }
  const t = await getTranslations("Projects");
  const search = await searchParams;
  const locale = access.locale;

  if (me.status === "invited") {
    return (
      <>
        <ProjectsNav current="mine" canModerate={access.canModerate} />
        <h1 className={`${titleClass} break-words`}>{project.title}</h1>
        <div className="mt-6 grid max-w-2xl gap-4 rounded-2xl border border-line bg-surface p-5">
          <p>{t("home.invitationText", { title: project.title })}</p>
          <div className="flex flex-wrap gap-3">
            <ActionForm action={respondInvitationAction} hidden={{ projectId: project.id, accept: "yes" }} label={t("home.accept")} />
            <ActionForm action={respondInvitationAction} hidden={{ projectId: project.id, accept: "no" }} label={t("home.decline")} tone="quiet" />
          </div>
        </div>
      </>
    );
  }

  const isOwner = project.ownerId === access.userId;
  const editable = project.status === "draft" || project.status === "changes_requested" || project.status === "approved";
  const latest = versions[0];
  const active = people.filter((person) => person.status === "active");
  const checks = {
    summary: project.summary.trim().length > 0,
    files: files.length > 0,
    consent: active.every((person) => person.consented),
  };

  return (
    <>
      <ProjectsNav current="mine" canModerate={access.canModerate} />
      <Link href="/projects" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {t("form.back")}
      </Link>
      <header className="mt-2 flex flex-col gap-3">
        <h1 className={`${titleClass} break-words`}>{project.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <ProjectStatusBadge status={project.status} />
          <KindChip kind={project.kind} />
        </div>
      </header>

      <div className="mt-6 grid gap-3">
        {search.created === "1" && <Notice>{t("form.created")}</Notice>}
        {project.status === "submitted" && <Notice tone="info">{t("submit.waiting")}</Notice>}
        {project.status === "approved" && <Notice>{t("submit.approved")}</Notice>}
        {project.status === "rejected" && <Warning>{t("submit.rejected")}</Warning>}
        {project.status === "changes_requested" && <Warning>{t("submit.changesRequested")}</Warning>}
        {latest?.decisionNote && (latest.decision === "changes_requested" || latest.decision === "rejected") && (
          <section aria-labelledby="pj-admin-note" className="rounded-2xl border-l-4 border-[var(--warning)] bg-surface p-5">
            <h2 id="pj-admin-note" className="font-medium">
              {t("versions.adminNote")} · {t("versions.version", { number: latest.versionNo })}
            </h2>
            <Paragraphs text={latest.decisionNote} className="mt-2" />
          </section>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid min-w-0 content-start gap-6">
          <Panel id="pj-details" title={t("form.detailsTitle")}>
            {editable ? (
              <div className="grid gap-4">
                {project.status === "approved" && <Notice tone="info">{t("form.approvedEditNotice")}</Notice>}
                <ProjectForm
                  locale={locale}
                  isOwner={isOwner}
                  values={{
                    id: project.id,
                    revision: project.revision,
                    kind: project.kind,
                    title: project.title,
                    summary: project.summary,
                    body: project.body,
                    allowDownload: project.allowDownload,
                  }}
                />
              </div>
            ) : (
              <div className="grid gap-4">
                <p className="text-sm text-muted">{t("form.locked")}</p>
                {project.summary && <Paragraphs text={project.summary} className="font-medium" />}
                {project.body && <Paragraphs text={project.body} />}
              </div>
            )}
          </Panel>

          <Panel id="pj-files" title={t("files.title")}>
            <div className="grid gap-4">
              <FileList files={files} locale={locale} removable={editable} />
              {editable &&
                (settings.uploadsEnabled ? (
                  <FileUploader
                    projectId={project.id}
                    maxBytes={settings.maxFileBytes}
                    hint={t("files.hint", { size: formatBytes(settings.maxFileBytes, locale), max: settings.maxFiles })}
                  />
                ) : (
                  <p className="text-muted">{t("files.uploadsOff")}</p>
                ))}
            </div>
          </Panel>

          {evaluations.length > 0 && (
            <Panel id="pj-evaluations" title={t("evaluation.historyTitle")}>
              <div className="grid gap-3">
                <p className="text-sm text-muted">{t("evaluation.humanNotice")}</p>
                <EvaluationList evaluations={evaluations} versions={versions} userId={access.userId} />
              </div>
            </Panel>
          )}
          <VersionList versions={versions} locale={locale} />
          <HistoryList history={history} />
        </div>

        <div className="grid min-w-0 content-start gap-6">
          <Panel id="pj-people" title={t("people.title")}>
            <ul className="grid gap-3">
              {people
                .filter((person) => person.status === "active" || person.status === "invited")
                .map((person) => (
                  <li key={person.userId} className="rounded-xl border border-line px-4 py-3">
                    <p className="font-medium break-words">{person.name}</p>
                    <p className="text-sm text-muted">
                      {person.role === "owner" ? t("people.owner") : t("people.coauthor")} · {t(`people.statuses.${person.status}`)}
                      {person.status === "active" && ` · ${person.consented ? t("people.consented") : t("people.notConsented")}`}
                    </p>
                    {person.contribution && <p className="mt-1 text-sm break-words">{t("people.contributionOf", { text: person.contribution })}</p>}
                    {isOwner && person.role === "coauthor" && project.status !== "rejected" && (
                      <ActionForm
                        className="mt-2"
                        action={removeMemberAction}
                        hidden={{ projectId: project.id, userId: person.userId }}
                        label={t("people.remove")}
                        ariaLabel={t("people.removeLabel", { name: person.name })}
                        confirm={t("people.removeConfirm")}
                        tone="danger"
                      />
                    )}
                  </li>
                ))}
            </ul>
            {isOwner && project.status !== "rejected" && (
              <ActionForm className="mt-5" action={inviteMemberAction} hidden={{ projectId: project.id }} label={t("people.invite")} success={t("people.invited")} tone="quiet">
                <TextInput name="username" label={t("people.inviteLabel")} hint={t("people.inviteHint")} maxLength={30} />
              </ActionForm>
            )}
            <ActionForm className="mt-5" action={contributionAction} hidden={{ projectId: project.id }} label={t("people.saveContribution")} success={t("people.contributionSaved")} tone="quiet">
              <TextArea name="contribution" label={t("people.contribution")} hint={t("people.contributionHint")} maxLength={LIMITS.contribution} rows={3} defaultValue={me.contribution} />
            </ActionForm>
            {!isOwner && (
              <ActionForm className="mt-5" action={leaveProjectAction} hidden={{ projectId: project.id, locale }} label={t("people.leave")} confirm={t("people.leaveConfirm")} tone="danger" />
            )}
          </Panel>

          <Panel id="pj-consent" title={t("consent.title")}>
            <div className="grid gap-3">
              <p className="text-sm text-muted">{t("consent.draftNotice", { version: settings.termsVersion })}</p>
              <p>{t("consent.text")}</p>
              {me.consented ? (
                <p className="font-medium">{t("consent.given")}</p>
              ) : (
                <ActionForm action={consentAction} hidden={{ projectId: project.id }} label={t("consent.give")} tone="quiet">
                  <Checkbox name="agree" label={t("consent.agree")} />
                </ActionForm>
              )}
            </div>
          </Panel>

          {(project.status === "draft" || project.status === "changes_requested") && (
            <Panel id="pj-submit" title={t("submit.title")}>
              <div className="grid gap-3">
                <p className="text-sm text-muted">{t("submit.intro")}</p>
                <ul className="grid gap-1">
                  {(["summary", "files", "consent"] as const).map((key) => (
                    <li key={key} className="flex items-start gap-2">
                      <span aria-hidden="true" className={checks[key] ? "text-success" : "text-muted"}>
                        {checks[key] ? "✓" : "○"}
                      </span>
                      <span className={checks[key] ? "" : "text-muted"}>{t(`submit.check${key[0]!.toUpperCase()}${key.slice(1)}` as "submit.checkSummary")}</span>
                    </li>
                  ))}
                </ul>
                {isOwner ? (
                  <ActionForm action={submitProjectAction} hidden={{ projectId: project.id, revision: String(project.revision) }} label={t("submit.submit")} pendingLabel={t("submit.submitting")} success={t("submit.submitted")}>
                    {versions.length > 0 && <TextArea name="changeNote" label={t("submit.changeNote")} hint={t("submit.changeNoteHint")} maxLength={LIMITS.changeNote} rows={3} />}
                  </ActionForm>
                ) : (
                  <p className="text-muted">{t("submit.ownerOnly")}</p>
                )}
              </div>
            </Panel>
          )}

          {project.status === "submitted" && isOwner && (
            <Panel id="pj-withdraw" title={t("submit.title")}>
              <ActionForm action={withdrawSubmissionAction} hidden={{ projectId: project.id }} label={t("submit.withdraw")} confirm={t("submit.withdrawConfirm")} tone="quiet" />
            </Panel>
          )}

          {isOwner && project.listed && (
            <Panel id="pj-listing" title={t("manage.listing")}>
              <ActionForm action={setListingAction} hidden={{ projectId: project.id, listed: "false" }} label={t("manage.unlistOwner")} confirm={t("manage.unlistConfirm")} tone="quiet" />
            </Panel>
          )}

          {isOwner && !project.firstSubmittedAt && (
            <Panel id="pj-delete" title={t("form.delete")}>
              <p className="mb-3 text-sm text-muted">{t("form.deleteHint")}</p>
              <ActionForm action={deleteProjectAction} hidden={{ id: project.id, locale }} label={t("form.delete")} pendingLabel={t("form.deleting")} confirm={t("form.deleteConfirm")} tone="danger" />
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
