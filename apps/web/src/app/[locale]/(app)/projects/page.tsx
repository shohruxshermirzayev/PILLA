import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ActionForm } from "@/components/projects/forms";
import { KindChip, Notice, pageClass, primaryButton, ProjectsNav, ProjectStatusBadge, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { loadMyProjects, loadReviewProjects, requireProjectsUser } from "@/lib/projects/server";
import { respondInvitationAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.meta.title")} — ${t("Common.brand")}` };
}

/** L-2 bosh sahifasi: o'z loyihalari (holati bilan) va hammualliflik takliflari. */
export default async function ProjectsHomePage({ params, searchParams }: PageProps<"/[locale]/projects">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("title")} />}>
        <Home params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Home({ params, searchParams }: { params: PageProps<"/[locale]/projects">["params"]; searchParams: PageProps<"/[locale]/projects">["searchParams"] }) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested);
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const [loaded, review] = await Promise.all([
    loadMyProjects(access.session, access.userId),
    // Expert: biriktirilgan talabalarning topshirilgan loyihalari (Admin moderatsiya navbatidan foydalanadi).
    access.isExpert && !access.canModerate ? loadReviewProjects(access.session, access.userId) : Promise.resolve({ ok: true as const, value: [] }),
  ]);
  if (!loaded.ok || !review.ok) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  const search = await searchParams;
  const { projects, invitations } = loaded.value;

  return (
    <>
      <ProjectsNav current="mine" canModerate={access.canModerate} />
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-muted">{t("subtitle")}</p>
          <h1 className={`mt-1 ${titleClass}`}>{t("title")}</h1>
          <p className="mt-3 max-w-[64ch] text-[1.05rem] leading-relaxed text-muted">{t("intro")}</p>
        </div>
        {access.canAuthor && (
          <Link href="/projects/new" className={`${primaryButton} shrink-0`}>
            {t("home.create")}
          </Link>
        )}
      </header>
      {search.deleted === "1" && (
        <div className="mt-6">
          <Notice>{t("home.deleted")}</Notice>
        </div>
      )}
      {invitations.length > 0 && (
        <section aria-labelledby="pj-invitations" className="mt-10">
          <h2 id="pj-invitations" className="font-serif text-xl font-medium sm:text-2xl">
            {t("home.invitations")}
          </h2>
          <ul className="mt-4 grid gap-4">
            {invitations.map((project) => (
              <li key={project.id} className="rounded-2xl border border-line bg-surface p-5">
                <p className="break-words">{t("home.invitationText", { title: project.title })}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <ActionForm action={respondInvitationAction} hidden={{ projectId: project.id, accept: "yes" }} label={t("home.accept")} />
                  <ActionForm action={respondInvitationAction} hidden={{ projectId: project.id, accept: "no" }} label={t("home.decline")} tone="quiet" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {projects.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">{t("home.empty")}</p>
      ) : (
        <ul className="mt-10 grid gap-4">
          {projects.map((project) => (
            <li key={project.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="min-w-0 text-lg font-semibold break-words">
                  <Link href={`/projects/${project.id}`} aria-label={t("home.open", { title: project.title })} className="underline-offset-4 hover:underline">
                    {project.title}
                  </Link>
                </h2>
                <ProjectStatusBadge status={project.status} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
                <KindChip kind={project.kind} />
                <span>{t("home.updated", { date: format.dateTime(new Date(project.updatedAt), { dateStyle: "medium" }) })}</span>
                {project.publishedVersion !== null && project.listed && <span>{t("home.published", { version: project.publishedVersion })}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {review.value.length > 0 && (
        <section aria-labelledby="pj-review" className="mt-10">
          <h2 id="pj-review" className="font-serif text-xl font-medium sm:text-2xl">
            {t("home.review")}
          </h2>
          <p className="mt-2 text-sm text-muted">{t("home.reviewHint")}</p>
          <ul className="mt-4 grid gap-4">
            {review.value.map((project) => (
              <li key={project.id} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="min-w-0 text-lg font-semibold break-words">
                    <Link href={`/projects/manage/${project.id}`} className="underline-offset-4 hover:underline">
                      {project.title}
                    </Link>
                  </h3>
                  <ProjectStatusBadge status={project.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
                  <KindChip kind={project.kind} />
                  {project.submittedAt && <span>{t("manage.submitted", { date: format.dateTime(new Date(project.submittedAt), { dateStyle: "medium" }) })}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
