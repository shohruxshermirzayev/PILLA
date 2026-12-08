import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LessonEditor } from "@/components/integration/lesson-editor";
import { IntegrationNav, pageClass, titleClass } from "@/components/integration/ui";
import { IntegrationUnavailable } from "@/components/integration/unavailable";
import { Link } from "@/i18n/navigation";
import { requireIntegrationUser } from "@/lib/integration/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Integration.form.newTitle")} — ${t("Common.brand")}` };
}

/** Yangi integratsiyalashgan dars rejasi. */
export default async function NewIntegrationLessonPage({ params }: PageProps<"/[locale]/integration/new">) {
  const t = await getTranslations("Integration.form");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("newTitle")} />}>
        <NewLesson params={params} />
      </Suspense>
    </div>
  );
}

async function NewLesson({ params }: { params: PageProps<"/[locale]/integration/new">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireIntegrationUser(requested);
  if ("unavailable" in access) return <IntegrationUnavailable />;
  const t = await getTranslations("Integration.form");
  return (
    <>
      <IntegrationNav current="mine" canReview={access.canReview} />
      <Link href="/integration" className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:underline">
        ← {t("back")}
      </Link>
      <h1 className={`mt-3 mb-8 ${titleClass}`}>{t("newTitle")}</h1>
      <LessonEditor locale={access.locale} />
    </>
  );
}
