import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { approveRubricAction, retireRubricAction, savePlaceAction, saveRubricAction, saveSettingsAction } from "@/app/[locale]/(app)/practice/actions";
import { FormSkeleton } from "@/components/auth/auth-page";
import { AreaField, CheckField, PracticeForm, TextField } from "@/components/practice/forms";
import { PeriodForm } from "@/components/practice/manage";
import { Disclosure, Empty, Panel, PeriodBadge, PracticeNav, pageClass, titleClass, Warning } from "@/components/practice/ui";
import { PracticeUnavailable } from "@/components/practice/unavailable";
import { Link } from "@/i18n/navigation";
import { loadAllRubrics, loadInstitutions, loadPeriods, loadPlaces, loadSettings, requirePracticeUser } from "@/lib/practice/server";
import { LIMITS, pickText } from "@/lib/practice/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Practice.manage.title")} — ${t("Common.brand")}` };
}

/** Admin boshqaruvi: davrlar, amaliyot joylari, fayl sozlamalari, baholash mezonlari (AI qoralamasi → ekspert tasdig'i). */
export default async function PracticeManagePage({ params }: PageProps<"/[locale]/practice/manage">) {
  const t = await getTranslations("Practice");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("manage.title")} />}>
        <Manage params={params} />
      </Suspense>
    </div>
  );
}

async function Manage({ params }: { params: PageProps<"/[locale]/practice/manage">["params"] }) {
  const { locale: requested } = await params;
  const access = await requirePracticeUser(requested, "manager");
  if ("unavailable" in access) return <PracticeUnavailable />;
  const [periods, places, settings, rubrics, institutions] = await Promise.all([
    loadPeriods(access.session),
    loadPlaces(access.session),
    loadSettings(access.session),
    loadAllRubrics(access.session),
    loadInstitutions(access.session),
  ]);
  if (!periods.ok || !places.ok || !settings.ok || !rubrics.ok || !institutions.ok) return <PracticeUnavailable />;
  const t = await getTranslations("Practice");
  const format = await getFormatter();
  const day = (value: string) => format.dateTime(new Date(`${value}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });
  const s = settings.value;
  const MB = 1_048_576;

  return (
    <>
      <PracticeNav current="manage" canReview={access.isSupervisor} canManage />
      <h1 className={titleClass}>{t("manage.title")}</h1>
      <p className="mt-3 max-w-[64ch] text-muted">{t("manage.intro")}</p>
      <div className="mt-8 grid gap-6">
        <Panel id="pp-periods" title={t("manage.periods")}>
          <div className="grid gap-4">
            {periods.value.length === 0 ? (
              <Empty>{t("manage.noPeriods")}</Empty>
            ) : (
              <ul className="grid gap-3">
                {periods.value.map((period) => (
                  <li key={period.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
                    <div className="min-w-0">
                      <Link href={`/practice/manage/periods/${period.id}`} className="font-semibold break-words underline-offset-4 hover:underline">
                        {period.title}
                      </Link>
                      <p className="text-sm text-muted">
                        {period.academicYear} · {day(period.startsOn)} — {day(period.endsOn)}
                      </p>
                    </div>
                    <PeriodBadge status={period.status} />
                  </li>
                ))}
              </ul>
            )}
            <Disclosure summary={t("manage.newPeriod")} open={periods.value.length === 0}>
              <PeriodForm institutions={institutions.value} locale={access.locale} />
            </Disclosure>
          </div>
        </Panel>

        <Panel id="pp-places" title={t("manage.places")}>
          <div className="grid gap-4">
            <p className="text-sm text-muted">{t("manage.placesHint")}</p>
            {places.value.length > 0 && (
              <ul className="grid gap-2">
                {places.value.map((place) => (
                  <li key={place.id}>
                    <Disclosure summary={`${place.name}${place.active ? "" : ` · ${t("manage.inactive")}`}`}>
                      <PracticeForm action={savePlaceAction} hidden={{ id: place.id }} label={t("workspace.save")} success={t("workspace.saved")}>
                        <PlaceFields name={place.name} region={place.region} district={place.district} address={place.address} />
                        <CheckField name="active" label={t("manage.placeActive")} defaultChecked={place.active} />
                      </PracticeForm>
                    </Disclosure>
                  </li>
                ))}
              </ul>
            )}
            <Disclosure summary={t("manage.newPlace")}>
              <PracticeForm action={savePlaceAction} label={t("manage.addPlace")} success={t("workspace.saved")} resetOnSuccess>
                <PlaceFields />
              </PracticeForm>
            </Disclosure>
          </div>
        </Panel>

        <Panel id="pp-settings" title={t("manage.settings")}>
          <PracticeForm action={saveSettingsAction} label={t("workspace.save")} success={t("workspace.saved")}>
            <CheckField name="uploads" label={t("manage.uploads")} defaultChecked={s.uploadsEnabled} />
            <CheckField name="video" label={t("manage.video")} hint={t("manage.videoHint")} defaultChecked={s.videoEnabled} />
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField name="maxFileMb" type="number" inputMode="numeric" min={1} max={50} label={t("manage.maxFile")} defaultValue={Math.round(s.maxFileBytes / MB)} errorKeys={["maxFile", "max_file"]} />
              <TextField name="maxVideoMb" type="number" inputMode="numeric" min={1} max={50} label={t("manage.maxVideo")} defaultValue={Math.round(s.maxVideoBytes / MB)} errorKeys={["maxVideo", "max_video"]} />
              <TextField name="maxFiles" type="number" inputMode="numeric" min={1} max={500} label={t("manage.maxFiles")} defaultValue={s.maxFiles} errorKeys={["maxFiles", "max_files"]} />
            </div>
          </PracticeForm>
        </Panel>

        <Panel id="pp-rubrics" title={t("manage.rubrics")}>
          <div className="grid gap-4">
            <p className="text-sm text-muted">{t("manage.rubricsHint")}</p>
            {rubrics.value.length === 0 && <Empty>{t("manage.noRubrics")}</Empty>}
            <ul className="grid gap-3">
              {rubrics.value.map((rubric) => (
                <li key={rubric.id} className="grid gap-3 rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold">
                      {pickText(rubric.title, access.locale)} · {t("manage.rubricVersion", { code: rubric.code, version: rubric.version })}
                    </p>
                    <span className="text-sm text-muted">
                      {t(`manage.rubricStatus.${rubric.status}`)}
                      {rubric.source === "ai_draft" ? ` · ${t("manage.aiDraft")}` : ""}
                    </span>
                  </div>
                  {rubric.source === "ai_draft" && rubric.status === "draft" && <Warning>{t("manage.aiDraftWarning")}</Warning>}
                  <Disclosure summary={t("manage.criteriaCount", { count: rubric.criteria.length })}>
                    <ul className="grid gap-3">
                      {rubric.criteria.map((criterion) => (
                        <li key={criterion.code}>
                          <p className="font-medium">
                            {pickText(criterion.title, access.locale)} · {t("assessment.weight", { weight: criterion.weight })}
                          </p>
                          <ol className="mt-1 list-decimal pl-5 text-[0.95rem] text-muted">
                            {criterion.levels.map((level) => (
                              <li key={level.level}>{pickText(level.descriptor, access.locale)}</li>
                            ))}
                          </ol>
                        </li>
                      ))}
                    </ul>
                  </Disclosure>
                  {rubric.expertReview && (
                    <p className="text-sm text-muted">
                      {t("manage.expertReview")}: {rubric.expertReview}
                    </p>
                  )}
                  {rubric.status === "draft" && (
                    <Disclosure summary={t("manage.approve")}>
                      <PracticeForm action={approveRubricAction} hidden={{ id: rubric.id }} label={t("manage.approveSubmit")} success={t("manage.approved")} confirm={t("manage.approveConfirm")}>
                        <AreaField name="review" label={t("manage.expertReview")} hint={t("manage.expertReviewHint")} rows={4} maxLength={LIMITS.rubricReview.max} errorKeys={["review"]} />
                      </PracticeForm>
                    </Disclosure>
                  )}
                  {rubric.status === "approved" && <PracticeForm action={retireRubricAction} hidden={{ id: rubric.id }} label={t("manage.retire")} tone="danger" confirm={t("manage.retireConfirm")} />}
                </li>
              ))}
            </ul>
            <Disclosure summary={t("manage.newRubric")}>
              <PracticeForm action={saveRubricAction} label={t("manage.saveRubric")} success={t("manage.rubricSaved")}>
                <p className="text-sm text-muted">{t("manage.newRubricHint")}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="code" label={t("manage.rubricCode")} defaultValue="practice-core" maxLength={40} />
                  <TextField name="title" label={t("manage.rubricTitle")} maxLength={LIMITS.title.max} />
                </div>
                <AreaField name="criteria" label={t("manage.rubricCriteria")} hint={t("manage.rubricCriteriaHint")} rows={10} maxLength={60000} defaultValue={rubrics.value[0] ? JSON.stringify(rubrics.value[0].criteria, null, 2) : "[]"} />
              </PracticeForm>
            </Disclosure>
          </div>
        </Panel>
      </div>
    </>
  );
}

async function PlaceFields({ name, region, district, address }: { name?: string; region?: string; district?: string; address?: string }) {
  const t = await getTranslations("Practice.manage");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField name="name" label={t("placeName")} defaultValue={name} maxLength={LIMITS.placeName.max} />
      <TextField name="region" label={t("region")} defaultValue={region} maxLength={LIMITS.region} />
      <TextField name="district" label={t("district")} defaultValue={district} maxLength={LIMITS.region} />
      <TextField name="address" label={t("address")} defaultValue={address} maxLength={LIMITS.address} />
    </div>
  );
}
