import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LessonForm } from "@/components/observation/manage-forms";
import { BackLink, pageClass, titleClass } from "@/components/observation/ui";
import { ObservationUnavailable } from "@/components/observation/unavailable";
import { requireObservationUser } from "@/lib/observation/guard";
import { loadMaps, loadRubrics, unavailableReason } from "@/lib/observation/server";
import { versionOptions } from "../../version-options";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Observation.manage.newLesson")} — ${t("Common.brand")}` };
}

/** Yangi dars (qoralama). Video va rozilik saqlangandan keyin dars sahifasida qo'shiladi. */
export default async function NewLessonPage({ params }: PageProps<"/[locale]/observation/manage/lessons/new">) {
  const t = await getTranslations("Observation.home");
  return (
    <div className={`${pageClass} max-w-3xl`}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("loading")} />}>
        <NewLesson params={params} />
      </Suspense>
    </div>
  );
}

async function NewLesson({ params }: { params: PageProps<"/[locale]/observation/manage/lessons/new">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireObservationUser(requested, "editor");
  if ("unavailable" in access) return <ObservationUnavailable />;
  const t = await getTranslations("Observation");
  const [maps, rubrics] = await Promise.all([loadMaps(access.session), loadRubrics(access.session)]);
  if (!maps.ok || !rubrics.ok) return <ObservationUnavailable reason={unavailableReason(maps, rubrics)} />;
  const mapOptions = await versionOptions(maps.value, access.locale);
  const rubricOptions = await versionOptions(rubrics.value, access.locale);
  return (
    <>
      <BackLink href="/observation/manage">{t("manage.title")}</BackLink>
      <h1 className={`mt-3 ${titleClass}`}>{t("manage.newLesson")}</h1>
      <p className="mt-2 text-muted">{t("manage.newIntro")}</p>
      <div className="mt-8">
        <LessonForm
          values={{
            title: "",
            subject: "Ona tili",
            grade: 1,
            topic: "",
            lessonType: "new_knowledge",
            objective: "",
            description: "",
            instructions: "",
            expectedMinutes: "",
            mapId: maps.value.find((item) => item.status === "approved")?.id ?? maps.value[0]?.id ?? "",
            rubricId: rubrics.value.find((item) => item.status === "approved")?.id ?? rubrics.value[0]?.id ?? "",
          }}
          maps={mapOptions}
          rubrics={rubricOptions}
          locked={false}
        />
      </div>
    </>
  );
}
