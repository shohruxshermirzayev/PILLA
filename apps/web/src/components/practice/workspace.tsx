import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  attachFileAction,
  commentAction,
  confirmAssessmentAction,
  deleteDraftAction,
  flagFileAction,
  movePortfolioItemAction,
  removeFileAction,
  reviewWorkAction,
  saveAssessmentAction,
  saveEntryAction,
  saveLessonAction,
  savePortfolioItemAction,
  saveReportAction,
  saveSubmissionAction,
  submitWorkAction,
  updateFileAction,
} from "@/app/[locale]/(app)/practice/actions";
import { AreaField, CheckField, PracticeForm, PracticeUploader, RadioField, SelectField, TextField } from "@/components/practice/forms";
import { AssessmentBadge, Disclosure, Empty, Facts, ItemCard, Meter, Notice, Panel, Paragraphs, smallButton, Warning, WorkBadge } from "@/components/practice/ui";
import { Link } from "@/i18n/navigation";
import type { Attachment, Comment, Entry, Lesson, PracticeFile, Rubric, Submission, Workspace } from "@/lib/practice/server";
import { FILE_KINDS, EXPORT_URL, formatBytes, isModuleSource, LESSON_KINDS, LIMITS, pickText, REPORT_SECTIONS, REQUIRED_REPORT_SECTIONS, type Tab, type WorkStatus } from "@/lib/practice/shared";

/**
 * Amaliyot ish maydoni bo'limlari (server komponentlari). Bir xil sahifa ikki rejimda: talaba (o'z qoralamalari, yuborish,
 * tuzatish) va rahbar/Admin (yuborilgan ishlar, tasdiqlash yoki sabab bilan qaytarish, izoh, baho). Ruxsatni baza beradi;
 * bu yerda faqat mos formalar ko'rsatiladi.
 */
export interface WorkspaceView {
  ws: Workspace;
  locale: string;
  userId: string;
  /** Talaba o'zi va yoza oladi (biriktirish faol, davr ochiq). */
  canWrite: boolean;
  isOwner: boolean;
  isReviewer: boolean;
  isAdmin: boolean;
  today: string;
}

const editable = (status: WorkStatus) => status === "draft" || status === "returned";

function useDates() {
  const format = useFormatter();
  return {
    day: (value: string) => format.dateTime(new Date(`${value.slice(0, 10)}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" }),
    moment: (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Umumiy qismlar: qaytarish sababi, ko'rib chiqish, izohlar, ilova fayllar
// ---------------------------------------------------------------------------------------------------------------

function ReturnNote({ note }: { note: string | null }) {
  const t = useTranslations("Practice.review");
  if (!note) return null;
  return (
    <section className="rounded-xl border-l-4 border-[var(--warning)] bg-surface-2 p-4">
      <h4 className="font-medium">{t("returnedBecause")}</h4>
      <Paragraphs text={note} className="mt-2" />
    </section>
  );
}

/** Rahbar/Admin qarori: tasdiqlash yoki sabab bilan qaytarish (sabab talabaga izoh sifatida ko'rinadi). */
export function ReviewBox({ type, id, revision }: { type: "entry" | "lesson" | "submission" | "portfolio" | "report"; id: string; revision: number }) {
  const t = useTranslations("Practice.review");
  return (
    <Disclosure summary={t("open")} open>
      <PracticeForm action={reviewWorkAction} hidden={{ type, id, revision: String(revision) }} label={t("submit")} pendingLabel={t("submitting")} success={t("done")}>
        <RadioField
          name="decision"
          legend={t("decision")}
          options={[
            { value: "accepted", label: t("accept") },
            { value: "returned", label: t("return"), hint: t("returnHint") },
          ]}
        />
        <AreaField name="note" label={t("note")} hint={t("noteHint")} rows={3} maxLength={LIMITS.note} />
      </PracticeForm>
    </Disclosure>
  );
}

function SubmitButton({ type, id, revision, label }: { type: "entry" | "lesson" | "submission" | "portfolio" | "report"; id: string; revision: number; label?: string }) {
  const t = useTranslations("Practice.workspace");
  return <PracticeForm action={submitWorkAction} hidden={{ type, id, revision: String(revision) }} label={label ?? t("submit")} pendingLabel={t("submitting")} success={t("submitted")} />;
}

function DeleteDraft({ type, id }: { type: "entry" | "lesson" | "portfolio"; id: string }) {
  const t = useTranslations("Practice.workspace");
  return <PracticeForm action={deleteDraftAction} hidden={{ type, id }} label={t("delete")} tone="danger" confirm={t("deleteConfirm")} />;
}

function useAuthor(view: WorkspaceView) {
  const t = useTranslations("Practice.people");
  const { card } = view.ws;
  return (authorId: string) =>
    authorId === view.userId
      ? t("you")
      : authorId === card.studentId
        ? card.studentName || t("student")
        : authorId === card.supervisorId
          ? card.supervisorName
            ? t("supervisorNamed", { name: card.supervisorName })
            : t("supervisor")
          : t("admin");
}

/** Ishga bog'langan izohlar (chat emas): ro'yxat va qo'shish formasi. Rahbar va Admin tavsiya ham yozadi. */
export function CommentThread({ view, targetType, targetId, title }: { view: WorkspaceView; targetType: string; targetId: string | null; title?: string }) {
  const t = useTranslations("Practice.comments");
  const dates = useDates();
  const author = useAuthor(view);
  const items: Comment[] = view.ws.comments.filter((comment) => comment.targetType === targetType && comment.targetId === targetId);
  const canComment = view.isOwner || view.isReviewer;
  if (!canComment && items.length === 0) return null;
  return (
    <section className="grid gap-3">
      <h4 className="font-medium">{title ?? t("title")}</h4>
      {items.length > 0 && (
        <ul className="grid gap-2">
          {items.map((comment) => (
            <li key={comment.id} className={`rounded-xl border p-3 ${comment.kind === "recommendation" ? "border-[color-mix(in_srgb,var(--thread)_45%,transparent)]" : "border-line"}`}>
              <p className="text-sm text-muted">
                {author(comment.authorId)} · {dates.moment(comment.createdAt)}
                {comment.kind === "recommendation" ? ` · ${t("recommendation")}` : ""}
              </p>
              <Paragraphs text={comment.body} className="mt-1" />
            </li>
          ))}
        </ul>
      )}
      {canComment && (
        <Disclosure summary={view.isReviewer ? t("addReviewer") : t("add")}>
          <PracticeForm
            action={commentAction}
            hidden={{ enrollment: view.ws.card.id, targetType, targetId: targetId ?? "" }}
            label={t("send")}
            pendingLabel={t("sending")}
            success={t("sent")}
            resetOnSuccess
          >
            <AreaField name="body" label={t("body")} rows={3} maxLength={LIMITS.comment} />
            {view.isReviewer && (
              <RadioField
                name="kind"
                legend={t("kind")}
                compact
                defaultValue="comment"
                options={[
                  { value: "comment", label: t("comment") },
                  { value: "recommendation", label: t("recommendation") },
                ]}
              />
            )}
          </PracticeForm>
        </Disclosure>
      )}
    </section>
  );
}

function FileLink({ file }: { file: PracticeFile }) {
  const t = useTranslations("Practice.files");
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <a href={`/api/practice/files/${file.id}`} target="_blank" rel="noopener" className="min-h-11 py-2 font-medium break-all text-primary underline-offset-4 hover:underline">
        {file.name}
      </a>
      <a href={`/api/practice/files/${file.id}?download=1`} className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:text-ink hover:underline" aria-label={t("downloadNamed", { name: file.name })}>
        {t("download")}
      </a>
    </span>
  );
}

/** Ishga biriktirilgan fayllar; talaba qoralama ishga fayl qo'shadi yoki ajratadi. */
function AttachedFiles({ view, targetType, targetId, status }: { view: WorkspaceView; targetType: Attachment["targetType"]; targetId: string; status: WorkStatus }) {
  const t = useTranslations("Practice.files");
  const { ws } = view;
  const ids = new Set(ws.attachments.filter((a) => a.targetType === targetType && a.targetId === targetId).map((a) => a.fileId));
  const attached = ws.files.filter((file) => ids.has(file.id));
  const canEdit = view.canWrite && (targetType === "submission" ? status === "draft" : editable(status));
  const available = ws.files.filter((file) => !ids.has(file.id));
  if (!canEdit && attached.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h4 className="font-medium">{t("attached")}</h4>
      {attached.length === 0 ? (
        <p className="text-sm text-muted">{t("noneAttached")}</p>
      ) : (
        <ul className="grid gap-1">
          {attached.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-2">
              <FileLink file={file} />
              {canEdit && (
                <PracticeForm action={attachFileAction} hidden={{ targetType, targetId, fileId: file.id, mode: "detach" }} label={t("detach")} tone="quiet" ariaLabel={t("detachNamed", { name: file.name })} />
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <Disclosure summary={t("attachTitle")}>
          <div className="grid gap-5">
            {available.length > 0 && (
              <PracticeForm action={attachFileAction} hidden={{ targetType, targetId }} label={t("attach")} tone="quiet">
                <SelectField name="fileId" label={t("existing")} options={available.map((file) => ({ value: file.id, label: file.name }))} />
              </PracticeForm>
            )}
            {ws.settings.uploadsEnabled && (
              <PracticeUploader
                enrollmentId={ws.card.id}
                maxBytes={ws.settings.maxFileBytes}
                maxVideoBytes={ws.settings.maxVideoBytes}
                videoEnabled={ws.settings.videoEnabled}
                attach={{ type: targetType, id: targetId }}
                compact
              />
            )}
          </div>
        </Disclosure>
      )}
    </section>
  );
}

function Labeled({ label, text }: { label: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <div>
      <p className="text-sm font-medium text-muted">{label}</p>
      <Paragraphs text={text} className="mt-1" />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Umumiy ko'rinish
// ---------------------------------------------------------------------------------------------------------------

export function OverviewSection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const { card, progress } = view.ws;
  const req = progress.requirements;
  const accepted = (counts: Partial<Record<WorkStatus, number>>) => counts.accepted ?? 0;
  const sent = (counts: Partial<Record<WorkStatus, number>>) => (counts.submitted ?? 0) + (counts.accepted ?? 0);
  return (
    <div className="grid gap-6">
      <Panel id="pp-info" title={t("overview.info")}>
        <Facts
          items={[
            [t("overview.period"), card.period.title],
            [t("overview.dates"), `${dates.day(card.period.startsOn)} — ${dates.day(card.period.endsOn)}`],
            [t("overview.academicYear"), card.period.academicYear],
            [t("overview.student"), view.isOwner ? null : card.studentName],
            [t("overview.group"), card.groupName ? `${card.groupName}${card.courseYear ? ` · ${t("overview.course", { course: card.courseYear })}` : ""}` : null],
            [t("overview.studyForm"), card.studyForm ? t(`studyForms.${card.studyForm}`) : null],
            [t("overview.institution"), card.institution ? pickText(card.institution, view.locale) : null],
            [t("overview.place"), card.place ?? card.placeOther],
            [t("overview.address"), card.placeAddress],
            [t("overview.class"), card.classLabel],
            [t("overview.mentor"), [card.mentorName, card.mentorPosition].filter(Boolean).join(", ")],
            [t("overview.supervisor"), card.supervisorName ?? t("overview.noSupervisor")],
          ]}
        />
      </Panel>
      <Panel id="pp-progress" title={t("overview.progress")}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Meter label={t("overview.diaryAccepted")} value={accepted(progress.entries)} target={req.min_diary_days} />
          <Meter label={t("overview.observedAccepted")} value={accepted(progress.observed)} target={req.min_observed_lessons} />
          <Meter label={t("overview.taughtAccepted")} value={accepted(progress.taught)} target={req.min_taught_lessons} />
          <Meter label={t("overview.tasksAccepted")} value={progress.tasksAccepted} target={progress.tasksRequired} />
          <Meter label={t("overview.portfolio")} value={progress.portfolio} />
          <Meter label={t("overview.files")} value={progress.files} />
        </div>
        <ul className="mt-4 grid gap-2 text-[0.95rem]">
          <li>{t("overview.waiting", { count: sent(progress.entries) - accepted(progress.entries) + sent(progress.observed) - accepted(progress.observed) + sent(progress.taught) - accepted(progress.taught) })}</li>
          {progress.tasksOverdue > 0 && <li className="font-medium">{t("overview.overdue", { count: progress.tasksOverdue })}</li>}
          <li>
            {t("overview.report")}: {progress.report ? t(`status.${progress.report}`) : t("overview.notStarted")}
          </li>
          <li>
            {t("overview.assessment")}: {progress.assessment ? t(`assessmentStatus.${progress.assessment.status}`) : view.isOwner ? t("overview.assessmentHidden") : t("overview.notStarted")}
          </li>
        </ul>
      </Panel>
      <Panel id="pp-general" title={t("overview.general")}>
        <CommentThread view={view} targetType="general" targetId={null} title={t("overview.generalComments")} />
      </Panel>
      {view.isOwner && (
        <Panel id="pp-export" title={t("overview.exportTitle")}>
          <p className="text-[0.95rem] text-muted">{t("overview.exportText")}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a href={EXPORT_URL} className={smallButton} download>
              {t("overview.export")}
            </a>
            <Link href={`/practice/${card.id}/print`} className={smallButton}>
              {t("overview.print")}
            </Link>
          </div>
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Kundalik
// ---------------------------------------------------------------------------------------------------------------

function EntryFields({ entry, defaultPlace, today }: { entry?: Entry; defaultPlace: string; today: string }) {
  const t = useTranslations("Practice.diary");
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="date" type="date" label={t("date")} errorKeys={["date", "entryDate"]} defaultValue={entry?.date ?? today} max={today} />
        <TextField name="place" label={t("place")} defaultValue={entry?.place ?? defaultPlace} maxLength={LIMITS.place} />
      </div>
      <AreaField name="activities" label={t("activities")} hint={t("activitiesHint")} defaultValue={entry?.activities} rows={4} maxLength={LIMITS.diaryText} />
      <AreaField name="observations" label={t("observations")} defaultValue={entry?.observations} rows={3} maxLength={LIMITS.diaryText} />
      <AreaField name="results" label={t("results")} defaultValue={entry?.results} rows={3} maxLength={LIMITS.diaryText} />
      <AreaField name="reflection" label={t("reflection")} hint={t("reflectionHint")} defaultValue={entry?.reflection} rows={3} maxLength={LIMITS.diaryText} />
    </>
  );
}

export function DiarySection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const { ws } = view;
  const defaultPlace = ws.card.place ?? ws.card.placeOther;
  return (
    <div className="grid gap-6">
      <p className="max-w-[70ch] text-muted">{t("diary.intro")}</p>
      {view.canWrite && (
        <Disclosure summary={t("diary.new")} open={ws.entries.length === 0}>
          <PracticeForm
            action={saveEntryAction}
            hidden={{ enrollment: ws.card.id }}
            pendingLabel={t("workspace.saving")}
            success={t("workspace.saved")}
            resetOnSuccess
            intents={[
              { value: "save", label: t("workspace.saveDraft"), tone: "quiet" },
              { value: "submit", label: t("workspace.saveAndSubmit") },
            ]}
          >
            <EntryFields defaultPlace={defaultPlace} today={view.today} />
          </PracticeForm>
        </Disclosure>
      )}
      {ws.entries.length === 0 ? (
        <Empty>{view.isOwner ? t("diary.empty") : t("diary.emptyReviewer")}</Empty>
      ) : (
        <ul className="grid gap-4">
          {ws.entries.map((entry) => (
            <ItemCard
              key={entry.id}
              id={`entry-${entry.id}`}
              title={dates.day(entry.date)}
              badge={<WorkBadge status={entry.status} />}
              meta={entry.place ? <span>{entry.place}</span> : undefined}
            >
              {entry.status === "returned" && <ReturnNote note={entry.decisionNote} />}
              <Labeled label={t("diary.activities")} text={entry.activities} />
              <Labeled label={t("diary.observations")} text={entry.observations} />
              <Labeled label={t("diary.results")} text={entry.results} />
              <Labeled label={t("diary.reflection")} text={entry.reflection} />
              <AttachedFiles view={view} targetType="entry" targetId={entry.id} status={entry.status} />
              {view.canWrite && editable(entry.status) && (
                <div className="grid gap-3">
                  <Disclosure summary={t("workspace.edit")}>
                    <PracticeForm action={saveEntryAction} hidden={{ enrollment: ws.card.id, id: entry.id, revision: String(entry.revision) }} label={t("workspace.save")} pendingLabel={t("workspace.saving")} success={t("workspace.saved")}>
                      <EntryFields entry={entry} defaultPlace={defaultPlace} today={view.today} />
                    </PracticeForm>
                  </Disclosure>
                  <div className="flex flex-wrap gap-3">
                    <SubmitButton type="entry" id={entry.id} revision={entry.revision} label={entry.status === "returned" ? t("workspace.resubmit") : undefined} />
                    {entry.status === "draft" && <DeleteDraft type="entry" id={entry.id} />}
                  </div>
                </div>
              )}
              {view.isReviewer && entry.status === "submitted" && <ReviewBox type="entry" id={entry.id} revision={entry.revision} />}
              {entry.status !== "draft" && <CommentThread view={view} targetType="entry" targetId={entry.id} />}
            </ItemCard>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Darslar (kuzatilgan va o'tilgan)
// ---------------------------------------------------------------------------------------------------------------

function LessonFields({ lesson, view }: { lesson?: Lesson; view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const plans = view.ws.plans;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField name="kind" label={t("lessons.kind")} defaultValue={lesson?.kind ?? "observed"} options={LESSON_KINDS.map((kind) => ({ value: kind, label: t(`lessonKinds.${kind}`) }))} />
        <TextField name="date" type="date" label={t("lessons.date")} errorKeys={["date", "lessonDate"]} defaultValue={lesson?.date ?? view.today} max={view.today} />
        <TextField name="classLabel" label={t("lessons.class")} errorKeys={["classLabel", "class"]} defaultValue={lesson?.classLabel ?? view.ws.card.classLabel} maxLength={LIMITS.classLabel} />
        <TextField name="subject" label={t("lessons.subject")} defaultValue={lesson?.subject} maxLength={LIMITS.subject.max} />
      </div>
      <TextField name="topic" label={t("lessons.topic")} defaultValue={lesson?.topic} maxLength={LIMITS.topic.max} />
      <TextField name="teacherRole" label={t("lessons.teacherRole")} hint={t("lessons.teacherRoleHint")} defaultValue={lesson?.teacherRole} maxLength={LIMITS.teacherRole} />
      <AreaField name="notes" label={t("lessons.notes")} hint={t("lessons.notesHint")} defaultValue={lesson?.notes} rows={4} maxLength={LIMITS.lessonText} />
      <AreaField name="analysis" label={t("lessons.analysis")} hint={t("lessons.analysisHint")} defaultValue={lesson?.analysis} rows={4} maxLength={LIMITS.lessonText} />
      <AreaField name="mentorFeedback" label={t("lessons.mentorFeedback")} defaultValue={lesson?.mentorFeedback} rows={2} maxLength={LIMITS.mentorFeedback} />
      <SelectField
        name="planRef"
        label={t("lessons.plan")}
        hint={t("lessons.planHint")}
        errorKeys={["planRef", "plan"]}
        defaultValue={lesson?.planRef ?? ""}
        options={[{ value: "", label: t("lessons.noPlan") }, ...plans.map((plan) => ({ value: plan.id, label: plan.title }))]}
      />
    </>
  );
}

export function LessonsSection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const { ws } = view;
  return (
    <div className="grid gap-6">
      <p className="max-w-[70ch] text-muted">{t("lessons.intro")}</p>
      {view.canWrite && (
        <Disclosure summary={t("lessons.new")} open={ws.lessons.length === 0}>
          <PracticeForm action={saveLessonAction} hidden={{ enrollment: ws.card.id }} label={t("workspace.saveDraft")} pendingLabel={t("workspace.saving")} success={t("workspace.saved")} resetOnSuccess>
            <LessonFields view={view} />
          </PracticeForm>
        </Disclosure>
      )}
      {ws.lessons.length === 0 ? (
        <Empty>{view.isOwner ? t("lessons.empty") : t("lessons.emptyReviewer")}</Empty>
      ) : (
        <ul className="grid gap-4">
          {ws.lessons.map((lesson) => (
            <ItemCard
              key={lesson.id}
              id={`lesson-${lesson.id}`}
              title={lesson.topic}
              badge={<WorkBadge status={lesson.status} />}
              meta={
                <>
                  <span>{t(`lessonKinds.${lesson.kind}`)}</span>
                  <span>{dates.day(lesson.date)}</span>
                  <span>{[lesson.subject, lesson.classLabel].filter(Boolean).join(", ")}</span>
                </>
              }
            >
              {lesson.status === "returned" && <ReturnNote note={lesson.decisionNote} />}
              {lesson.teacherRole && <p className="text-[0.95rem]">{t("lessons.teacherRoleValue", { role: lesson.teacherRole })}</p>}
              {lesson.planTitle && <p className="text-[0.95rem]">{t("lessons.planValue", { title: lesson.planTitle })}</p>}
              <Labeled label={t("lessons.notes")} text={lesson.notes} />
              <Labeled label={t("lessons.analysis")} text={lesson.analysis} />
              <Labeled label={t("lessons.mentorFeedback")} text={lesson.mentorFeedback} />
              <AttachedFiles view={view} targetType="lesson" targetId={lesson.id} status={lesson.status} />
              {view.canWrite && editable(lesson.status) && (
                <div className="grid gap-3">
                  <Disclosure summary={t("workspace.edit")}>
                    <PracticeForm action={saveLessonAction} hidden={{ enrollment: ws.card.id, id: lesson.id, revision: String(lesson.revision) }} label={t("workspace.save")} pendingLabel={t("workspace.saving")} success={t("workspace.saved")}>
                      <LessonFields view={view} lesson={lesson} />
                    </PracticeForm>
                  </Disclosure>
                  <div className="flex flex-wrap gap-3">
                    <SubmitButton type="lesson" id={lesson.id} revision={lesson.revision} label={lesson.status === "returned" ? t("workspace.resubmit") : undefined} />
                    {lesson.status === "draft" && <DeleteDraft type="lesson" id={lesson.id} />}
                  </div>
                </div>
              )}
              {view.isReviewer && lesson.status === "submitted" && <ReviewBox type="lesson" id={lesson.id} revision={lesson.revision} />}
              {lesson.status !== "draft" && <CommentThread view={view} targetType="lesson" targetId={lesson.id} />}
            </ItemCard>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Topshiriqlar
// ---------------------------------------------------------------------------------------------------------------

function SubmissionView({ view, submission }: { view: WorkspaceView; submission: Submission }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  return (
    <div className="grid gap-3 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{t("tasks.attempt", { number: submission.attempt })}</p>
        <WorkBadge status={submission.status} />
      </div>
      {submission.submittedAt && <p className="text-sm text-muted">{t("tasks.submittedAt", { date: dates.moment(submission.submittedAt) })}</p>}
      {submission.status === "returned" && <ReturnNote note={submission.decisionNote} />}
      {submission.body && <Paragraphs text={submission.body} />}
      <AttachedFiles view={view} targetType="submission" targetId={submission.id} status={submission.status} />
      {view.isReviewer && submission.status === "submitted" && <ReviewBox type="submission" id={submission.id} revision={submission.revision} />}
      {submission.status !== "draft" && <CommentThread view={view} targetType="submission" targetId={submission.id} />}
    </div>
  );
}

export function TasksSection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const { ws } = view;
  if (ws.tasks.length === 0) return <Empty>{t("tasks.empty")}</Empty>;
  return (
    <ul className="grid gap-4">
      {ws.tasks.map((task) => {
        const attempts = ws.submissions.filter((submission) => submission.taskId === task.id).sort((a, b) => b.attempt - a.attempt);
        const latest = attempts[0];
        const done = attempts.some((submission) => submission.status === "submitted" || submission.status === "accepted");
        const overdue = task.status === "active" && task.dueOn !== null && task.dueOn < view.today && !done;
        const canAnswer = view.canWrite && task.status === "active" && (!latest || latest.status === "draft" || latest.status === "returned");
        return (
          <ItemCard
            key={task.id}
            id={`task-${task.id}`}
            title={task.title}
            badge={latest ? <WorkBadge status={latest.status} /> : undefined}
            meta={
              <>
                <span>{t(`taskKinds.${task.kind}`)}</span>
                <span>{task.required ? t("tasks.required") : t("tasks.optional")}</span>
                {task.dueOn && <span className={overdue ? "font-medium text-danger" : undefined}>{overdue ? t("tasks.overdue", { date: dates.day(task.dueOn) }) : t("tasks.due", { date: dates.day(task.dueOn) })}</span>}
                {task.status === "closed" && <span>{t("tasks.closed")}</span>}
              </>
            }
          >
            {task.description && <Paragraphs text={task.description} />}
            {canAnswer && (
              <Disclosure summary={latest?.status === "draft" ? t("tasks.editAnswer") : latest?.status === "returned" ? t("tasks.newAttempt") : t("tasks.answer")} open={!latest}>
                <PracticeForm
                  action={saveSubmissionAction}
                  hidden={{ task: task.id, revision: latest ? String(latest.revision) : "" }}
                  label={t("workspace.saveDraft")}
                  pendingLabel={t("workspace.saving")}
                  success={t("workspace.saved")}
                >
                  {latest?.status === "returned" && <p className="text-sm text-muted">{t("tasks.newAttemptHint")}</p>}
                  <AreaField name="body" label={t("tasks.body")} hint={t("tasks.bodyHint")} defaultValue={latest?.status === "draft" ? latest.body : latest?.body} rows={5} maxLength={LIMITS.submission} />
                </PracticeForm>
              </Disclosure>
            )}
            {view.canWrite && latest?.status === "draft" && <SubmitButton type="submission" id={latest.id} revision={latest.revision} />}
            {latest && <SubmissionView view={view} submission={latest} />}
            {attempts.length > 1 && (
              <Disclosure summary={t("tasks.history", { count: attempts.length - 1 })}>
                <div className="grid gap-3">
                  {attempts.slice(1).map((submission) => (
                    <SubmissionView key={submission.id} view={view} submission={submission} />
                  ))}
                </div>
              </Disclosure>
            )}
            {!latest && !view.canWrite && <p className="text-sm text-muted">{view.isOwner ? t("tasks.notOpen") : t("tasks.noAnswer")}</p>}
          </ItemCard>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Fayllar
// ---------------------------------------------------------------------------------------------------------------

export function FilesSection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const { ws } = view;
  return (
    <div className="grid gap-6">
      <p className="max-w-[70ch] text-muted">{view.isOwner ? t("files.intro") : t("files.introReviewer")}</p>
      {view.canWrite &&
        (ws.settings.uploadsEnabled ? (
          <Panel id="pp-upload" title={t("files.upload")}>
            <PracticeUploader enrollmentId={ws.card.id} maxBytes={ws.settings.maxFileBytes} maxVideoBytes={ws.settings.maxVideoBytes} videoEnabled={ws.settings.videoEnabled} />
          </Panel>
        ) : (
          <Warning>{t("files.disabled")}</Warning>
        ))}
      {ws.files.length === 0 ? (
        <Empty>{view.isOwner ? t("files.empty") : t("files.emptyReviewer")}</Empty>
      ) : (
        <ul className="grid gap-3">
          {ws.files.map((file) => (
            <li key={file.id} className="grid gap-3 rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <FileLink file={file} />
                <span className="text-sm text-muted">
                  {t(`fileKinds.${file.kind}`)} · {formatBytes(file.size, view.locale)} · {dates.moment(file.createdAt)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                {file.hidden && <span className="rounded-full border border-[var(--warning)] px-3 py-1">{t("files.hidden")}</span>}
                {view.isOwner && !file.minorsCleared && <span className="rounded-full border border-line px-3 py-1">{t("files.notShared")}</span>}
              </div>
              {view.canWrite && (
                <Disclosure summary={t("files.manage")}>
                  <div className="grid gap-4">
                    <PracticeForm action={updateFileAction} hidden={{ fileId: file.id }} label={t("workspace.save")} tone="quiet" success={t("workspace.saved")}>
                      <SelectField name="kind" label={t("files.kind")} defaultValue={file.kind} options={FILE_KINDS.map((kind) => ({ value: kind, label: t(`fileKinds.${kind}`) }))} />
                      <CheckField name="minorsCleared" label={t("files.minorsCleared")} hint={t("files.minorsHint")} defaultChecked={file.minorsCleared} />
                    </PracticeForm>
                    <PracticeForm action={removeFileAction} hidden={{ fileId: file.id }} label={t("files.remove")} tone="danger" confirm={t("files.removeConfirm")} />
                  </div>
                </Disclosure>
              )}
              {view.isReviewer && !file.hidden && (
                <Disclosure summary={t("files.hide")}>
                  <PracticeForm action={flagFileAction} hidden={{ fileId: file.id, hidden: "true" }} label={t("files.hideSubmit")} tone="danger" success={t("files.hiddenDone")}>
                    <TextField name="reason" label={t("files.reason")} hint={t("files.reasonHint")} maxLength={LIMITS.reason.max} />
                  </PracticeForm>
                </Disclosure>
              )}
              {view.isAdmin && file.hidden && (
                <Disclosure summary={t("files.unhide")}>
                  <PracticeForm action={flagFileAction} hidden={{ fileId: file.id, hidden: "false" }} label={t("files.unhideSubmit")} tone="quiet" success={t("files.unhiddenDone")}>
                    <TextField name="reason" label={t("files.reason")} maxLength={LIMITS.reason.max} />
                  </PracticeForm>
                </Disclosure>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Portfolio
// ---------------------------------------------------------------------------------------------------------------

export function PortfolioSection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const { ws } = view;
  const used = new Set(ws.portfolio.map((item) => `${item.sourceType}:${item.sourceId}`));
  const sources: { value: string; label: string }[] = [
    ...ws.entries.filter((e) => e.status !== "draft").map((e) => ({ value: `entry:${e.id}`, label: `${t("portfolio.fromEntry")}: ${dates.day(e.date)}` })),
    ...ws.lessons.filter((l) => l.status !== "draft").map((l) => ({ value: `lesson:${l.id}`, label: `${t(`lessonKinds.${l.kind}`)}: ${l.topic}` })),
    ...ws.submissions
      .filter((s) => s.status === "accepted")
      .map((s) => ({ value: `submission:${s.id}`, label: `${t("portfolio.fromTask")}: ${ws.tasks.find((task) => task.id === s.taskId)?.title ?? ""}` })),
    ...ws.files.map((f) => ({ value: `file:${f.id}`, label: `${t("portfolio.fromFile")}: ${f.name}` })),
    ...ws.moduleItems.map((m) => ({ value: `module:${m.moduleCode}:${m.sourceId}`, label: `${isModuleSource(m.moduleCode) ? t(`modules.${m.moduleCode}`) : m.moduleCode}: ${m.title}` })),
  ].filter((option) => !used.has(option.value.startsWith("module:") ? `module:${option.value.split(":")[2]}` : option.value));
  return (
    <div className="grid gap-6">
      <p className="max-w-[70ch] text-muted">{t("portfolio.intro")}</p>
      {view.canWrite &&
        (sources.length > 0 ? (
          <Disclosure summary={t("portfolio.add")} open={ws.portfolio.length === 0}>
            <PracticeForm action={savePortfolioItemAction} hidden={{ enrollment: ws.card.id }} label={t("portfolio.addSubmit")} pendingLabel={t("workspace.saving")} success={t("workspace.saved")} resetOnSuccess>
              <SelectField name="source" label={t("portfolio.source")} hint={t("portfolio.sourceHint")} options={sources} />
              <TextField name="title" label={t("portfolio.title")} maxLength={LIMITS.title.max} />
              <AreaField name="note" label={t("portfolio.note")} hint={t("portfolio.noteHint")} rows={3} maxLength={LIMITS.portfolioNote} />
            </PracticeForm>
          </Disclosure>
        ) : (
          <Notice tone="info">{t("portfolio.noSources")}</Notice>
        ))}
      {ws.portfolio.length === 0 ? (
        <Empty>{view.isOwner ? t("portfolio.empty") : t("portfolio.emptyReviewer")}</Empty>
      ) : (
        <ol className="grid gap-4">
          {ws.portfolio.map((item, index) => (
            <ItemCard
              key={item.id}
              id={`portfolio-${item.id}`}
              title={item.title}
              badge={<WorkBadge status={item.status} />}
              meta={<span>{item.sourceType === "module" && isModuleSource(item.moduleCode) ? t(`modules.${item.moduleCode}`) : t(`portfolio.sources.${item.sourceType}`)}</span>}
            >
              {item.status === "returned" && <ReturnNote note={item.decisionNote} />}
              {item.note && <Paragraphs text={item.note} />}
              {item.sourceType === "file" && ws.files.find((file) => file.id === item.sourceId) && <FileLink file={ws.files.find((file) => file.id === item.sourceId)!} />}
              {view.canWrite && (
                <div className="flex flex-wrap gap-2">
                  {index > 0 && <PracticeForm action={movePortfolioItemAction} hidden={{ id: item.id, direction: "-1" }} label={t("portfolio.up")} tone="quiet" ariaLabel={t("portfolio.upNamed", { title: item.title })} />}
                  {index < ws.portfolio.length - 1 && (
                    <PracticeForm action={movePortfolioItemAction} hidden={{ id: item.id, direction: "1" }} label={t("portfolio.down")} tone="quiet" ariaLabel={t("portfolio.downNamed", { title: item.title })} />
                  )}
                </div>
              )}
              {view.canWrite && editable(item.status) && (
                <div className="grid gap-3">
                  <Disclosure summary={t("workspace.edit")}>
                    <PracticeForm action={savePortfolioItemAction} hidden={{ enrollment: ws.card.id, id: item.id, revision: String(item.revision) }} label={t("workspace.save")} success={t("workspace.saved")}>
                      <TextField name="title" label={t("portfolio.title")} defaultValue={item.title} maxLength={LIMITS.title.max} />
                      <AreaField name="note" label={t("portfolio.note")} defaultValue={item.note} rows={3} maxLength={LIMITS.portfolioNote} />
                    </PracticeForm>
                  </Disclosure>
                  <div className="flex flex-wrap gap-3">
                    <SubmitButton type="portfolio" id={item.id} revision={item.revision} label={item.status === "returned" ? t("workspace.resubmit") : undefined} />
                    <DeleteDraft type="portfolio" id={item.id} />
                  </div>
                </div>
              )}
              {view.isReviewer && item.status === "submitted" && <ReviewBox type="portfolio" id={item.id} revision={item.revision} />}
              {item.status !== "draft" && <CommentThread view={view} targetType="portfolio" targetId={item.id} />}
            </ItemCard>
          ))}
        </ol>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Yakuniy hisobot
// ---------------------------------------------------------------------------------------------------------------

export function ReportSection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const { ws } = view;
  const report = ws.report;
  const canEdit = view.canWrite && (!report || editable(report.status));
  const latestVersion = ws.versions[0];
  return (
    <div className="grid gap-6">
      <p className="max-w-[70ch] text-muted">{t("report.intro")}</p>
      {report && (
        <div className="flex flex-wrap items-center gap-3">
          <WorkBadge status={report.status} />
          <Link href={`/practice/${ws.card.id}/print`} className={smallButton}>
            {t("report.print")}
          </Link>
        </div>
      )}
      {report?.status === "returned" && latestVersion && <ReturnNote note={latestVersion.decisionNote} />}
      {report?.status === "submitted" && view.isOwner && <Notice tone="info">{t("report.waiting")}</Notice>}
      {report?.status === "accepted" && <Notice>{t("report.accepted")}</Notice>}
      {canEdit ? (
        <Panel id="pp-report-form" title={t("report.edit")}>
          <PracticeForm action={saveReportAction} hidden={{ enrollment: ws.card.id, revision: report ? String(report.revision) : "" }} label={t("workspace.save")} pendingLabel={t("workspace.saving")} success={t("workspace.saved")}>
            <p className="text-sm text-muted">{t("report.requiredHint")}</p>
            {REPORT_SECTIONS.map((section) => (
              <AreaField
                key={section}
                name={section}
                label={t(`reportSections.${section}`)}
                hint={t(`reportHints.${section}`)}
                optional={REQUIRED_REPORT_SECTIONS.includes(section) ? undefined : t("workspace.optional")}
                errorKeys={[section, "sections"]}
                defaultValue={report?.sections[section] ?? ""}
                rows={section === "activities" ? 6 : 4}
                maxLength={LIMITS.reportSection}
              />
            ))}
          </PracticeForm>
          {report && <div className="mt-4">{<SubmitButton type="report" id={report.id} revision={report.revision} label={report.status === "returned" ? t("workspace.resubmit") : t("report.submit")} />}</div>}
        </Panel>
      ) : report && (view.isOwner || report.status === "submitted" || report.status === "accepted") ? (
        <Panel id="pp-report" title={t("report.current")}>
          <div className="grid gap-4">
            {REPORT_SECTIONS.map((section) => (
              <Labeled key={section} label={t(`reportSections.${section}`)} text={report.sections[section] ?? ""} />
            ))}
          </div>
        </Panel>
      ) : !report ? (
        <Empty>{view.isOwner ? t("report.notOpen") : t("report.empty")}</Empty>
      ) : null}
      {view.isReviewer && report?.status === "submitted" && <ReviewBox type="report" id={report.id} revision={report.revision} />}
      {report && report.currentVersion > 0 && <CommentThread view={view} targetType="report" targetId={report.id} />}
      {ws.versions.length > 0 && (
        <Panel id="pp-versions" title={t("report.versions")}>
          <ol className="grid gap-3">
            {ws.versions.map((version) => (
              <li key={version.id}>
                <Disclosure summary={`${t("report.version", { number: version.versionNo })} · ${dates.moment(version.submittedAt)} · ${t(`report.decisions.${version.decision}`)}`}>
                  <div className="grid gap-3">
                    {version.decisionNote && <ReturnNote note={version.decision === "returned" ? version.decisionNote : null} />}
                    {REPORT_SECTIONS.map((section) => (
                      <Labeled key={section} label={t(`reportSections.${section}`)} text={version.sections[section] ?? ""} />
                    ))}
                  </div>
                </Disclosure>
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Baho (rasmiy natija — faqat inson tasdig'i bilan)
// ---------------------------------------------------------------------------------------------------------------

function AssessmentResult({ view, rubric }: { view: WorkspaceView; rubric: Rubric | undefined }) {
  const t = useTranslations("Practice.assessment");
  const a = view.ws.assessment!;
  return (
    <div className="grid gap-4">
      <p className="text-3xl font-medium tabular-nums">{a.percent !== null ? t("percent", { value: a.percent }) : t("noPercent")}</p>
      {rubric && (
        <ul className="grid gap-3">
          {rubric.criteria.map((criterion) => {
            const score = a.scores[criterion.code];
            const level = criterion.levels.find((item) => item.level === score);
            return (
              <li key={criterion.code} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{pickText(criterion.title, view.locale)}</p>
                  <p className="text-sm text-muted">{score ? t("score", { score, weight: criterion.weight }) : t("notScored")}</p>
                </div>
                {level && <p className="mt-1 text-[0.95rem]">{pickText(level.descriptor, view.locale)}</p>}
                {a.notes[criterion.code] && <Paragraphs text={a.notes[criterion.code]!} className="mt-2 text-[0.95rem] text-muted" />}
              </li>
            );
          })}
        </ul>
      )}
      <Labeled label={t("summary")} text={a.summary} />
      <Labeled label={t("recommendations")} text={a.recommendations} />
    </div>
  );
}

export function AssessmentSection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice.assessment");
  const ts = useTranslations("Practice");
  const dates = useDates();
  const { ws } = view;
  const a = ws.assessment;
  const approved = ws.rubrics.filter((rubric) => rubric.status === "approved");
  const rubric = ws.rubrics.find((item) => item.id === a?.rubricId) ?? approved[0];

  if (view.isOwner) {
    return (
      <div className="grid gap-6">
        <Notice tone="info">{t("humanOnly")}</Notice>
        {a?.status === "confirmed" ? (
          <Panel id="pp-result" title={t("result")}>
            {a.confirmedAt && <p className="mb-4 text-sm text-muted">{t("confirmedAt", { date: dates.moment(a.confirmedAt) })}</p>}
            <AssessmentResult view={view} rubric={rubric} />
          </Panel>
        ) : (
          <Empty>{t("notYet")}</Empty>
        )}
        {a?.status === "confirmed" && <CommentThread view={view} targetType="assessment" targetId={a.id} />}
        {rubric && (
          <Disclosure summary={t("criteria")}>
            <ul className="grid gap-3">
              {rubric.criteria.map((criterion) => (
                <li key={criterion.code}>
                  <p className="font-medium">
                    {pickText(criterion.title, view.locale)} · {t("weight", { weight: criterion.weight })}
                  </p>
                  <ol className="mt-1 list-decimal pl-5 text-[0.95rem] text-muted">
                    {criterion.levels.map((level) => (
                      <li key={level.level}>{pickText(level.descriptor, view.locale)}</li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
      </div>
    );
  }

  const canEdit = !a || a.status === "draft" || a.status === "returned";
  const reportAccepted = ws.report?.status === "accepted";
  return (
    <div className="grid gap-6">
      <Notice tone="info">{t("humanOnlyReviewer")}</Notice>
      {a && (
        <div className="flex flex-wrap items-center gap-3">
          <AssessmentBadge status={a.status} />
          {a.percent !== null && <span className="tabular-nums">{t("percent", { value: a.percent })}</span>}
        </div>
      )}
      {a?.status === "returned" && a.returnNote && (
        <section className="rounded-xl border-l-4 border-[var(--warning)] bg-surface-2 p-4">
          <h3 className="font-medium">{t("returnedByAdmin")}</h3>
          <Paragraphs text={a.returnNote} className="mt-2" />
        </section>
      )}
      {canEdit ? (
        approved.length === 0 || !rubric ? (
          <Warning>
            {t("noRubric")}{" "}
            {view.isAdmin && (
              <Link href="/practice/manage#pp-rubrics" className="font-medium underline underline-offset-4">
                {t("openRubrics")}
              </Link>
            )}
          </Warning>
        ) : (
          <Panel id="pp-assess" title={t("form")}>
            <PracticeForm
              action={saveAssessmentAction}
              hidden={{ enrollment: ws.card.id, revision: a ? String(a.revision) : "", rubric: rubric.id }}
              pendingLabel={ts("workspace.saving")}
              success={ts("workspace.saved")}
              intents={[
                { value: "save", label: ts("workspace.saveDraft"), tone: "quiet" },
                { value: "submit", label: t("saveAndSubmit"), confirm: t("submitConfirm") },
              ]}
            >
              <p className="text-sm text-muted">{t("formHint", { title: pickText(rubric.title, view.locale) })}</p>
              {rubric.criteria.map((criterion) => (
                <div key={criterion.code} className="grid gap-3 rounded-xl border border-line p-4">
                  <RadioField
                    name={`score:${criterion.code}`}
                    legend={`${pickText(criterion.title, view.locale)} · ${t("weight", { weight: criterion.weight })}`}
                    defaultValue={a?.scores[criterion.code] ? String(a.scores[criterion.code]) : undefined}
                    options={criterion.levels.map((level) => ({ value: String(level.level), label: t("level", { level: level.level }), hint: pickText(level.descriptor, view.locale) }))}
                  />
                  <AreaField name={`note:${criterion.code}`} label={t("criterionNote")} defaultValue={a?.notes[criterion.code] ?? ""} rows={2} maxLength={LIMITS.criterionNote} optional={ts("workspace.optional")} />
                </div>
              ))}
              <AreaField name="summary" label={t("summary")} hint={t("summaryHint")} defaultValue={a?.summary} rows={4} maxLength={LIMITS.summary} />
              <AreaField name="recommendations" label={t("recommendations")} defaultValue={a?.recommendations} rows={3} maxLength={LIMITS.summary} />
            </PracticeForm>
          </Panel>
        )
      ) : (
        <Panel id="pp-assessment" title={a?.status === "confirmed" ? t("result") : t("submittedTitle")}>
          <AssessmentResult view={view} rubric={rubric} />
        </Panel>
      )}
      {view.isAdmin && a?.status === "submitted" && (
        <Panel id="pp-confirm" title={t("confirmTitle")}>
          {!reportAccepted && <Warning>{t("needReport")}</Warning>}
          <PracticeForm action={confirmAssessmentAction} hidden={{ enrollment: ws.card.id, revision: String(a.revision) }} label={t("decide")} pendingLabel={ts("review.submitting")} success={t("decided")}>
            <RadioField
              name="decision"
              legend={ts("review.decision")}
              options={[
                { value: "confirm", label: t("confirm"), hint: t("confirmHint") },
                { value: "return", label: t("return") },
              ]}
            />
            <AreaField name="note" label={ts("review.note")} hint={t("returnHint")} rows={3} maxLength={LIMITS.note} />
          </PracticeForm>
        </Panel>
      )}
      {a && <CommentThread view={view} targetType="assessment" targetId={a.id} title={t("discussion")} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Tarix
// ---------------------------------------------------------------------------------------------------------------

export function HistorySection({ view }: { view: WorkspaceView }) {
  const t = useTranslations("Practice");
  const dates = useDates();
  const author = useAuthor(view);
  if (view.ws.history.length === 0) return <Empty>{t("history.empty")}</Empty>;
  return (
    <ol className="grid gap-2">
      {view.ws.history.map((event) => (
        <li key={event.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-3">
          <span>
            {t.has(`events.${event.event}` as never) ? t(`events.${event.event}` as never) : event.event}
            {event.targetType && t.has(`targets.${event.targetType}` as never) ? ` · ${t(`targets.${event.targetType}` as never)}` : ""}
          </span>
          <span className="text-sm text-muted">
            {event.actorId ? author(event.actorId) : t("people.system")} · {dates.moment(event.createdAt)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Bo'limlar ro'yxati: yorliq va (rahbar uchun) kutilayotgan ishlar soni. */
export function workspaceTabs(view: WorkspaceView): { key: Tab; count?: number }[] {
  const { ws } = view;
  const waiting = (items: { status: WorkStatus }[]) => (view.isReviewer ? items.filter((item) => item.status === "submitted").length : items.filter((item) => item.status === "returned").length);
  return [
    { key: "overview" },
    { key: "diary", count: waiting(ws.entries) },
    { key: "lessons", count: waiting(ws.lessons) },
    { key: "tasks", count: view.isReviewer ? ws.submissions.filter((s) => s.status === "submitted").length : ws.submissions.filter((s) => s.status === "returned" && !ws.submissions.some((o) => o.taskId === s.taskId && o.attempt > s.attempt)).length },
    { key: "files" },
    { key: "portfolio", count: waiting(ws.portfolio) },
    { key: "report", count: ws.report ? waiting([ws.report]) : 0 },
    { key: "assessment", count: view.isAdmin && ws.assessment?.status === "submitted" ? 1 : 0 },
    { key: "history" },
  ];
}

export function SectionFor({ tab, view }: { tab: Tab; view: WorkspaceView }): ReactNode {
  switch (tab) {
    case "overview":
      return <OverviewSection view={view} />;
    case "diary":
      return <DiarySection view={view} />;
    case "lessons":
      return <LessonsSection view={view} />;
    case "tasks":
      return <TasksSection view={view} />;
    case "files":
      return <FilesSection view={view} />;
    case "portfolio":
      return <PortfolioSection view={view} />;
    case "report":
      return <ReportSection view={view} />;
    case "assessment":
      return <AssessmentSection view={view} />;
    case "history":
      return <HistorySection view={view} />;
  }
}
