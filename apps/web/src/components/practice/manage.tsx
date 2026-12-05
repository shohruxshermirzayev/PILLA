import { useTranslations } from "next-intl";
import { enrollGroupAction, enrollStudentAction, savePeriodAction, saveTaskAction, updateEnrollmentAction } from "@/app/[locale]/(app)/practice/actions";
import { AreaField, CheckField, ChecksField, PracticeForm, SelectField, TextField } from "@/components/practice/forms";
import type { EnrollmentRow, ExpertOption, Institution, Period, Place, Task } from "@/lib/practice/server";
import { LIMITS, pickText, STUDY_FORMS, TASK_KINDS } from "@/lib/practice/shared";

/** Admin formalari (server komponentlari ichida, maydonlar — brauzer komponentlari). */
const COURSES = ["1", "2", "3", "4", "5"];

export function PeriodForm({ period, institutions, locale }: { period?: Period; institutions: Institution[]; locale: string }) {
  const t = useTranslations("Practice.manage");
  const w = useTranslations("Practice.workspace");
  const year = new Date().getUTCFullYear();
  return (
    <PracticeForm
      action={savePeriodAction}
      hidden={{ locale, ...(period ? { id: period.id, revision: String(period.revision) } : {}) }}
      label={period ? w("save") : t("createPeriod")}
      pendingLabel={w("saving")}
      success={w("saved")}
    >
      <TextField name="title" label={t("periodTitle")} hint={t("periodTitleHint")} defaultValue={period?.title} maxLength={LIMITS.title.max} />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField name="academicYear" label={t("academicYear")} hint={t("academicYearHint")} defaultValue={period?.academicYear ?? `${year}-${year + 1}`} maxLength={9} errorKeys={["academicYear", "year"]} />
        <TextField name="startsOn" type="date" label={t("startsOn")} defaultValue={period?.startsOn} errorKeys={["startsOn", "dates"]} />
        <TextField name="endsOn" type="date" label={t("endsOn")} defaultValue={period?.endsOn} errorKeys={["endsOn", "dates"]} />
      </div>
      <ChecksField name="courseYears" legend={t("courseYears")} options={COURSES.map((value) => ({ value, label: t("course", { course: value }) }))} defaultValues={(period?.courseYears ?? [4]).map(String)} />
      <SelectField
        name="institution"
        label={t("institution")}
        hint={t("institutionHint")}
        defaultValue={period?.institutionId ?? ""}
        options={[{ value: "", label: t("allInstitutions") }, ...institutions.map((item) => ({ value: item.id, label: pickText(item.name, locale) }))]}
      />
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 font-medium">{t("requirements")}</legend>
        <TextField name="min_diary_days" type="number" inputMode="numeric" min={0} max={365} label={t("minDiary")} defaultValue={period?.requirements.min_diary_days ?? ""} errorKeys={["requirements"]} />
        <TextField name="min_observed_lessons" type="number" inputMode="numeric" min={0} max={365} label={t("minObserved")} defaultValue={period?.requirements.min_observed_lessons ?? ""} errorKeys={["requirements"]} />
        <TextField name="min_taught_lessons" type="number" inputMode="numeric" min={0} max={365} label={t("minTaught")} defaultValue={period?.requirements.min_taught_lessons ?? ""} errorKeys={["requirements"]} />
      </fieldset>
    </PracticeForm>
  );
}

function useEnrollmentOptions(places: Place[], experts: ExpertOption[]) {
  const t = useTranslations("Practice");
  return {
    places: [{ value: "", label: t("manage.noPlace") }, ...places.filter((place) => place.active).map((place) => ({ value: place.id, label: place.name }))],
    experts: [{ value: "", label: t("manage.noSupervisor") }, ...experts.map((expert) => ({ value: expert.id, label: expert.name }))],
    forms: STUDY_FORMS.map((form) => ({ value: form, label: t(`studyForms.${form}`) })),
  };
}

export function EnrollStudentForm({ period, places, experts }: { period: string; places: Place[]; experts: ExpertOption[] }) {
  const t = useTranslations("Practice.manage");
  const options = useEnrollmentOptions(places, experts);
  return (
    <PracticeForm action={enrollStudentAction} hidden={{ period }} label={t("enroll")} pendingLabel={t("enrolling")} success={t("enrolled")} resetOnSuccess>
      <TextField name="username" label={t("username")} hint={t("usernameHint")} maxLength={64} autoComplete="off" errorKeys={["username", "student"]} />
      <EnrollmentFields options={options} />
    </PracticeForm>
  );
}

function EnrollmentFields({ options, row }: { options: ReturnType<typeof useEnrollmentOptions>; row?: EnrollmentRow }) {
  const t = useTranslations("Practice.manage");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="place" label={t("place")} defaultValue={row?.placeId ?? ""} options={options.places} />
        <TextField name="placeOther" label={t("placeOther")} hint={t("placeOtherHint")} defaultValue={row?.placeOther} maxLength={LIMITS.placeName.max} errorKeys={["placeOther", "place"]} />
        <TextField name="classLabel" label={t("classLabel")} defaultValue={row?.classLabel} maxLength={LIMITS.classLabel} errorKeys={["classLabel", "class"]} />
        <SelectField name="studyForm" label={t("studyForm")} defaultValue={row?.studyForm ?? "full_time"} options={options.forms} />
        <TextField name="mentorName" label={t("mentorName")} defaultValue={row?.mentorName} maxLength={LIMITS.mentorName} />
        <TextField name="mentorPosition" label={t("mentorPosition")} defaultValue={row?.mentorPosition} maxLength={LIMITS.mentorName} />
      </div>
      <SelectField name="supervisor" label={t("supervisor")} hint={t("supervisorHint")} defaultValue={row?.supervisorId ?? ""} options={options.experts} />
    </>
  );
}

export function EnrollGroupForm({ period, places, experts, institutions, locale }: { period: Period; places: Place[]; experts: ExpertOption[]; institutions: Institution[]; locale: string }) {
  const t = useTranslations("Practice.manage");
  const options = useEnrollmentOptions(places, experts);
  return (
    <PracticeForm action={enrollGroupAction} hidden={{ period: period.id }} label={t("enrollGroup")} pendingLabel={t("enrolling")}>
      <p className="text-sm text-muted">{t("enrollGroupHint")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="institution"
          label={t("institution")}
          defaultValue={period.institutionId ?? institutions[0]?.id ?? ""}
          options={institutions.map((item) => ({ value: item.id, label: pickText(item.name, locale) }))}
        />
        <SelectField name="courseYear" label={t("courseYear")} defaultValue={String(period.courseYears[0] ?? 4)} options={COURSES.map((value) => ({ value, label: t("course", { course: value }) }))} />
        <TextField name="group" label={t("group")} hint={t("groupHint")} maxLength={LIMITS.group} />
        <SelectField name="studyForm" label={t("studyForm")} defaultValue="full_time" options={options.forms} />
        <SelectField name="place" label={t("place")} options={options.places} />
        <SelectField name="supervisor" label={t("supervisor")} options={options.experts} />
      </div>
    </PracticeForm>
  );
}

export function EnrollmentEditForm({ row, places, experts }: { row: EnrollmentRow; places: Place[]; experts: ExpertOption[] }) {
  const t = useTranslations("Practice");
  const options = useEnrollmentOptions(places, experts);
  return (
    <PracticeForm action={updateEnrollmentAction} hidden={{ id: row.id, revision: String(row.revision) }} label={t("workspace.save")} pendingLabel={t("workspace.saving")} success={t("workspace.saved")}>
      <EnrollmentFields options={options} row={row} />
      <SelectField
        name="status"
        label={t("manage.enrollmentStatus")}
        hint={t("manage.enrollmentStatusHint")}
        defaultValue={row.status}
        options={(row.status === "completed" ? (["completed"] as const) : (["active", "withdrawn"] as const)).map((value) => ({ value, label: t(`enrollmentStatus.${value}`) }))}
      />
    </PracticeForm>
  );
}

export function TaskForm({ period, task }: { period: string; task?: Task }) {
  const t = useTranslations("Practice");
  return (
    <PracticeForm
      action={saveTaskAction}
      hidden={{ period, ...(task ? { id: task.id } : {}) }}
      label={task ? t("workspace.save") : t("manage.addTask")}
      pendingLabel={t("workspace.saving")}
      success={t("workspace.saved")}
      resetOnSuccess={!task}
    >
      <TextField name="title" label={t("manage.taskTitle")} defaultValue={task?.title} maxLength={LIMITS.title.max} />
      <AreaField name="description" label={t("manage.taskDescription")} defaultValue={task?.description} rows={3} maxLength={LIMITS.taskDescription} />
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField name="kind" label={t("manage.taskKind")} defaultValue={task?.kind ?? "document"} options={TASK_KINDS.map((kind) => ({ value: kind, label: t(`taskKinds.${kind}`) }))} />
        <TextField name="dueOn" type="date" label={t("manage.dueOn")} defaultValue={task?.dueOn ?? ""} optional={t("workspace.optional")} errorKeys={["dueOn", "due"]} />
        <SelectField name="status" label={t("manage.taskStatus")} defaultValue={task?.status ?? "active"} options={[{ value: "active", label: t("manage.taskActive") }, { value: "closed", label: t("manage.taskClosed") }]} />
      </div>
      <CheckField name="required" label={t("manage.required")} hint={t("manage.requiredHint")} defaultChecked={task?.required ?? true} />
    </PracticeForm>
  );
}
