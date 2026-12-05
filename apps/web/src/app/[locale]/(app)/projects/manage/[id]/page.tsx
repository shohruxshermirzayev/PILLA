import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { EvaluationList } from "@/components/projects/competitions";
import { ActionForm, ChoiceGroup, DecisionForm, SelectField, TextArea, TextInput } from "@/components/projects/forms";
import { FileList, HistoryList, VersionList } from "@/components/projects/sections";
import { KindChip, Notice, pageClass, Panel, Paragraphs, ProjectsNav, ProjectStatusBadge, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { getPathname, Link } from "@/i18n/navigation";
import { loadEvaluations, loadWorkspace, requireProjectsUser } from "@/lib/projects/server";
import { EVALUATION_OUTCOMES, isUuid, LIMITS, PLACEHOLDER_ID, todayIso } from "@/lib/projects/shared";
import { decideVersionAction, evaluateAction, setListingAction } from "../../actions";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.manage.title")} — ${t("Common.brand")}` };
}

/**
 * Bitta loyihani ko'rib chiqish. Admin: topshirilgan versiya, fayllar, mualliflar, qaror, katalog, tarix, baholash.
 * Biriktirilgan Expert (D-64): versiya, fayllar, tarix va baholash (himoya) — moderatsiya qarori va katalog Admin'da.
 */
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
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  if (!access.canModerate && !access.isExpert) notFound();
  const [loaded, evaluationsLoaded] = await Promise.all([loadWorkspace(access.session, id), loadEvaluations(access.session, id)]);
  if (!loaded.ok || !evaluationsLoaded.ok) return <ProjectsUnavailable />;
  // Hech qachon topshirilmagan loyiha moderatorga ko'rinmaydi (baza ham qaytarmaydi). Expert — faqat biriktirilgan
  // talabaning loyihasi (RLS); boshqasi «topilmadi».
  if (!loaded.value || !loaded.value.project.firstSubmittedAt) notFound();
  const { project, people, versions, history } = loaded.value;
  const evaluations = evaluationsLoaded.value;
  // Expert o'zi muallif bo'lgan loyihani shu yerda emas, ish maydonida ochadi.
  if (!access.canModerate && people.some((person) => person.userId === access.userId && (person.status === "active" || person.status === "invited"))) {
    redirect(getPathname({ href: `/projects/${id}`, locale: access.locale }));
  }
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const locale = access.locale;
  const pending = versions.find((version) => version.decision === "pending") ?? null;
  const shown = pending ?? versions[0] ?? null;
  // O'z loyihasini (muallif bo'lsa) ko'rib chiqa olmaydi — baza ham rad etadi (PL003).
  const own = people.some((person) => person.userId === access.userId && (person.status === "active" || person.status === "invited"));
  // Baholash: har qanday aloqa (chiqib ketgan, chiqarilgan a'zo ham) — o'z loyihasi (bazada pj_is_involved, PL003).
  const involved = people.some((person) => person.userId === access.userId);
  const evaluable = versions.filter(
    (version) =>
      version.decision !== "withdrawn" &&
      version.decision !== "rejected" &&
      !evaluations.some((evaluation) => evaluation.versionId === version.id && evaluation.reviewerId === access.userId),
  );
  const today = todayIso();
  const search = await searchParams;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <ProjectsNav current={access.canModerate ? "manage" : "mine"} canModerate={access.canModerate} />
      <Link
        href={access.canModerate ? "/projects/manage" : "/projects"}
        className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        ← {access.canModerate ? t("manage.back") : t("form.back")}
      </Link>
      <header className="mt-2 flex flex-col gap-3">
        <h1 className={`${titleClass} break-words`}>{shown?.title ?? project.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <ProjectStatusBadge status={project.status} />
          <KindChip kind={shown?.kind ?? project.kind} />
          <span className="text-sm text-muted">{project.listed ? t("manage.listed") : t("manage.notListed")}</span>
        </div>
      </header>
      {(own || search.decided === "1" || search.evaluated === "1") && (
        <div className="mt-6 grid gap-3">
          {search.decided === "1" && <Notice>{t("manage.decided")}</Notice>}
          {search.evaluated === "1" && <Notice>{t("evaluation.saved")}</Notice>}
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
          <Panel id="pj-review-evaluations" title={t("evaluation.historyTitle")}>
            <EvaluationList evaluations={evaluations} versions={versions} userId={access.userId} />
          </Panel>
          <VersionList versions={versions} locale={locale} />
          <HistoryList history={history} />
        </div>

        <div className="grid min-w-0 content-start gap-6">
          {access.canModerate && (
            <Panel id="pj-review-decision" title={t("manage.reviewTitle")}>
              {!pending ? <p className="text-muted">{t("manage.noPending")}</p> : own ? <p className="text-muted">{t("manage.own")}</p> : <DecisionForm versionId={pending.id} projectId={project.id} locale={locale} action={decideVersionAction} />}
            </Panel>
          )}

          <Panel id="pj-review-evaluate" title={t("evaluation.title")}>
            <div className="grid gap-4">
              <p className="text-sm text-muted">{t("evaluation.humanNotice")}</p>
              {involved ? (
                <p className="text-muted">{t("errors.ownEvaluation")}</p>
              ) : evaluable.length === 0 ? (
                <p className="text-muted">{t("evaluation.nothing")}</p>
              ) : (
                <ActionForm action={evaluateAction} hidden={{ projectId: project.id, locale }} label={t("evaluation.submit")} pendingLabel={t("evaluation.submitting")}>
                  <SelectField
                    name="versionId"
                    label={t("evaluation.version")}
                    options={evaluable.map((version) => ({
                      value: version.id,
                      label: `${t("versions.version", { number: version.versionNo })} · ${t(`decisions.${version.decision}`)}`,
                    }))}
                  />
                  <ChoiceGroup name="outcome" legend={t("evaluation.outcome")} options={EVALUATION_OUTCOMES.map((outcome) => ({ value: outcome, label: t(`evaluation.outcomes.${outcome}`) }))} />
                  <TextArea name="comment" label={t("evaluation.comment")} hint={t("evaluation.commentHint")} maxLength={LIMITS.evaluationComment} rows={5} required />
                  <TextInput type="date" name="defendedOn" label={t("evaluation.defendedOn")} hint={t("evaluation.defendedOnHint")} max={today} />
                </ActionForm>
              )}
            </div>
          </Panel>

          {access.canModerate && project.publishedVersion !== null && (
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
