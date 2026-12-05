import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ProjectForm } from "@/components/projects/forms";
import { pageClass, ProjectsNav, titleClass } from "@/components/projects/ui";
import { ProjectsUnavailable } from "@/components/projects/unavailable";
import { Link } from "@/i18n/navigation";
import { requireProjectsUser } from "@/lib/projects/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Projects.form.newTitle")} — ${t("Common.brand")}` };
}

export default async function NewProjectPage({ params }: PageProps<"/[locale]/projects/new">) {
  const t = await getTranslations("Projects");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("form.newTitle")} />}>
        <NewProject params={params} />
      </Suspense>
    </div>
  );
}

async function NewProject({ params }: { params: PageProps<"/[locale]/projects/new">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireProjectsUser(requested, "author");
  if ("unavailable" in access) return <ProjectsUnavailable />;
  const t = await getTranslations("Projects");
  return (
    <>
      <ProjectsNav current="mine" canModerate={access.canModerate} />
      <Link href="/projects" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        ← {t("form.back")}
      </Link>
      <h1 className={`mt-2 ${titleClass}`}>{t("form.newTitle")}</h1>
      <p className="mt-3 max-w-[64ch] text-muted">{t("form.newIntro")}</p>
      <div className="mt-8 max-w-3xl rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <ProjectForm locale={access.locale} isOwner values={{ id: null, revision: 0, kind: "methodical_guide", title: "", summary: "", body: "", allowDownload: false }} />
      </div>
    </>
  );
}
