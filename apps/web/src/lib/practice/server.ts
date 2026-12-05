import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasLocale, type Locale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { loadMfaState, mfaSatisfied } from "@/lib/auth/mfa";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  type AssessmentStatus,
  type EnrollmentStatus,
  type FileKind,
  isAssessmentStatus,
  isEnrollmentStatus,
  isFileKind,
  isLessonKind,
  isPeriodStatus,
  isStudyForm,
  isTaskKind,
  isWorkStatus,
  type LessonKind,
  type LocalizedText,
  MODULE_CODE,
  type PeriodStatus,
  type ReportSection,
  type RubricCriterion,
  type StudyForm,
  type TaskKind,
  type WorkStatus,
} from "./shared";

export { mapDatabaseError, type PracticeError } from "./shared";

/**
 * A — Amaliyot moduli, server qatlami: kirish tekshiruvi va o'qish. Ruxsat bazada (RLS va SECURITY DEFINER funksiyalar);
 * bu yerdagi tekshiruv foydalanuvchini to'g'ri sahifaga olib boradi va bo'limlarni ko'rsatadi (yashirish himoya emas).
 */
export interface PracticeAccess {
  locale: Locale;
  session: SupabaseClient;
  userId: string;
  isStudent: boolean;
  /** `practice_portfolio` bo'yicha biriktirilgan Expert (rahbar). */
  isSupervisor: boolean;
  /** Boshqaruv (Admin, `practice.review/all`). */
  canManage: boolean;
}

export type PracticeGuard = PracticeAccess | { unavailable: true; locale: Locale };

export async function requirePracticeUser(requested: string, need: "any" | "reviewer" | "manager" = "any"): Promise<PracticeGuard> {
  await connection();
  const locale: Locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (error instanceof EnvironmentError) return { unavailable: true, locale };
    throw error;
  }
  const { data, error } = await session.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    if (error?.name === "AuthRetryableFetchError") return { unavailable: true, locale };
    redirect(getPathname({ href: "/login", locale }));
  }
  const { data: profile, error: profileError } = await session.from("profiles").select("status").eq("id", userId).maybeSingle();
  if (profileError) return { unavailable: true, locale };
  if (profile?.status !== "active") redirect(getPathname({ href: "/app", locale }));

  const roles = await session.from("user_roles").select("role_code").eq("user_id", userId).is("revoked_at", null).is("scope_type", null);
  if (roles.error) return { unavailable: true, locale };
  const codes = (roles.data ?? []).map((row) => String(row.role_code));
  // TOTP yoqilgan, lekin seans kod bilan tasdiqlanmagan — hisob sahifasiga (D-67).
  const mfa = await loadMfaState(session, codes, typeof data?.claims?.aal === "string" ? data.claims.aal : null);
  if (!mfaSatisfied(mfa)) redirect(getPathname({ href: "/app", locale }));

  let isSupervisor = false;
  if (codes.includes("expert")) {
    const assignments = await session.from("expert_assignments").select("id").eq("expert_id", userId).eq("module_code", MODULE_CODE).is("revoked_at", null).limit(1);
    if (assignments.error) return { unavailable: true, locale };
    isSupervisor = (assignments.data ?? []).length > 0;
  }
  const canManage = codes.includes("admin");
  const access: PracticeAccess = { locale, session, userId: String(userId), isStudent: codes.includes("student"), isSupervisor, canManage };
  if (need === "reviewer" && !isSupervisor && !canManage) notFound();
  if (need === "manager" && !canManage) notFound();
  return access;
}

export type Loaded<T> = { ok: true; value: T } | { ok: false };

function failed(scope: string, error: { code?: string | null } | null): { ok: false } {
  console.error(`[pilla-web] practice.load.${scope} code=${error?.code ? String(error.code).slice(0, 40) : "empty"}`);
  return { ok: false };
}

const str = (value: unknown) => (typeof value === "string" ? value : null);
const num = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0));
const optNum = (value: unknown) => (value === null || value === undefined ? null : num(value));
const status = (value: unknown): WorkStatus => (isWorkStatus(value) ? value : "draft");
const obj = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

// ---------------------------------------------------------------------------------------------------------------
// Turlar
// ---------------------------------------------------------------------------------------------------------------

export interface PeriodSummary {
  id: string;
  title: string;
  academicYear: string;
  startsOn: string;
  endsOn: string;
  status: PeriodStatus;
}

export interface Period extends PeriodSummary {
  revision: number;
  courseYears: number[];
  institutionId: string | null;
  requirements: { min_diary_days?: number; min_observed_lessons?: number; min_taught_lessons?: number };
}

const toPeriodSummary = (row: Record<string, unknown>): PeriodSummary => ({
  id: String(row.id),
  title: String(row.title ?? ""),
  academicYear: String(row.academic_year ?? ""),
  startsOn: String(row.starts_on ?? ""),
  endsOn: String(row.ends_on ?? ""),
  status: isPeriodStatus(row.status) ? row.status : "draft",
});

const toPeriod = (row: Record<string, unknown>): Period => ({
  ...toPeriodSummary(row),
  revision: num(row.revision),
  courseYears: Array.isArray(row.course_years) ? row.course_years.map(num) : [],
  institutionId: str(row.institution_id),
  requirements: obj(row.requirements) as Period["requirements"],
});

export interface MyEnrollment {
  id: string;
  status: EnrollmentStatus;
  period: PeriodSummary;
}

/** Talabaning o'z amaliyotlari (eng yangisi birinchi). */
export async function loadMyEnrollments(session: SupabaseClient, userId: string): Promise<Loaded<MyEnrollment[]>> {
  const { data, error } = await session
    .from("pp_enrollments")
    .select("id, status, pp_periods(id, title, academic_year, starts_on, ends_on, status)")
    .eq("student_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return failed("myEnrollments", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[])
      .filter((row) => row.pp_periods)
      .map((row) => ({ id: String(row.id), status: isEnrollmentStatus(row.status) ? row.status : "active", period: toPeriodSummary(obj(row.pp_periods)) })),
  };
}

export interface EnrollmentCard {
  id: string;
  status: EnrollmentStatus;
  revision: number;
  studentId: string;
  supervisorId: string | null;
  studentName: string;
  groupName: string | null;
  courseYear: number | null;
  supervisorName: string | null;
  placeId: string | null;
  place: string | null;
  placeAddress: string | null;
  placeOther: string;
  classLabel: string;
  mentorName: string;
  mentorPosition: string;
  studyForm: StudyForm | null;
  institution: LocalizedText | null;
  period: Period;
  viewer: "student" | "supervisor" | "admin";
}

export interface Entry {
  id: string;
  date: string;
  place: string;
  activities: string;
  observations: string;
  results: string;
  reflection: string;
  status: WorkStatus;
  revision: number;
  submittedAt: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
}

export interface Lesson {
  id: string;
  kind: LessonKind;
  date: string;
  classLabel: string;
  subject: string;
  topic: string;
  teacherRole: string;
  notes: string;
  analysis: string;
  mentorFeedback: string;
  planRef: string | null;
  planTitle: string | null;
  status: WorkStatus;
  revision: number;
  submittedAt: string | null;
  decisionNote: string | null;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  kind: TaskKind;
  dueOn: string | null;
  required: boolean;
  status: "active" | "closed";
}

export interface Submission {
  id: string;
  taskId: string;
  attempt: number;
  body: string;
  status: WorkStatus;
  revision: number;
  submittedAt: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
}

export interface PracticeFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: FileKind;
  minorsCleared: boolean;
  hidden: boolean;
  createdAt: string;
}

export interface Attachment {
  targetType: "entry" | "lesson" | "submission";
  targetId: string;
  fileId: string;
}

export interface Comment {
  id: string;
  targetType: string;
  targetId: string | null;
  authorId: string;
  kind: "comment" | "recommendation";
  body: string;
  createdAt: string;
}

export interface PortfolioItem {
  id: string;
  sourceType: "entry" | "lesson" | "submission" | "file" | "module";
  sourceId: string;
  moduleCode: string | null;
  title: string;
  note: string;
  position: number;
  status: WorkStatus;
  revision: number;
  decisionNote: string | null;
}

export interface Report {
  id: string;
  sections: Partial<Record<ReportSection, string>>;
  status: WorkStatus;
  revision: number;
  currentVersion: number;
}

export interface ReportVersion {
  id: string;
  versionNo: number;
  sections: Partial<Record<ReportSection, string>>;
  submittedAt: string;
  decision: "pending" | "accepted" | "returned";
  decidedAt: string | null;
  decisionNote: string | null;
}

export interface Rubric {
  id: string;
  code: string;
  version: number;
  title: LocalizedText;
  criteria: RubricCriterion[];
  status: "draft" | "approved" | "retired";
  source: "ai_draft" | "manual";
  expertReview: string | null;
  approvedAt: string | null;
}

export interface Assessment {
  id: string;
  rubricId: string;
  scores: Record<string, number>;
  notes: Record<string, string>;
  percent: number | null;
  summary: string;
  recommendations: string;
  status: AssessmentStatus;
  revision: number;
  submittedAt: string | null;
  confirmedAt: string | null;
  returnNote: string | null;
}

export interface HistoryEvent {
  id: string;
  event: string;
  targetType: string | null;
  actorId: string | null;
  createdAt: string;
}

export interface Progress {
  requirements: Period["requirements"];
  entries: Partial<Record<WorkStatus, number>>;
  observed: Partial<Record<WorkStatus, number>>;
  taught: Partial<Record<WorkStatus, number>>;
  tasksRequired: number;
  tasksAccepted: number;
  tasksOverdue: number;
  tasksLate: number;
  portfolio: number;
  files: number;
  report: WorkStatus | null;
  assessment: { status: AssessmentStatus; percent: number | null } | null;
}

export interface ModuleItem {
  moduleCode: string;
  sourceId: string;
  title: string;
  finishedAt: string | null;
}

export interface PracticeSettings {
  uploadsEnabled: boolean;
  videoEnabled: boolean;
  maxFileBytes: number;
  maxVideoBytes: number;
  maxFiles: number;
}

export interface Workspace {
  card: EnrollmentCard;
  progress: Progress;
  entries: Entry[];
  lessons: Lesson[];
  tasks: Task[];
  submissions: Submission[];
  files: PracticeFile[];
  attachments: Attachment[];
  comments: Comment[];
  portfolio: PortfolioItem[];
  report: Report | null;
  versions: ReportVersion[];
  assessment: Assessment | null;
  rubrics: Rubric[];
  history: HistoryEvent[];
  moduleItems: ModuleItem[];
  plans: { id: string; title: string }[];
  settings: PracticeSettings;
}

const counts = (value: unknown): Partial<Record<WorkStatus, number>> =>
  Object.fromEntries(Object.entries(obj(value)).filter(([key]) => isWorkStatus(key)).map(([key, n]) => [key, num(n)]));

export const toRubric = (row: Record<string, unknown>): Rubric => ({
  id: String(row.id),
  code: String(row.code ?? ""),
  version: num(row.version),
  title: obj(row.title) as LocalizedText,
  criteria: (Array.isArray(row.criteria) ? row.criteria : []) as RubricCriterion[],
  status: row.status === "approved" || row.status === "retired" ? row.status : "draft",
  source: row.source === "ai_draft" ? "ai_draft" : "manual",
  expertReview: str(row.expert_review),
  approvedAt: str(row.approved_at),
});

export async function loadSettings(session: SupabaseClient): Promise<Loaded<PracticeSettings>> {
  const { data, error } = await session.rpc("pp_settings");
  if (error) return failed("settings", error);
  const row = obj(Array.isArray(data) ? data[0] : data);
  return {
    ok: true,
    value: {
      uploadsEnabled: row.uploads_enabled !== false,
      videoEnabled: row.video_enabled === true,
      maxFileBytes: num(row.max_file_bytes) || 20971520,
      maxVideoBytes: num(row.max_video_bytes) || 52428800,
      maxFiles: num(row.max_files_per_enrollment) || 100,
    },
  };
}

/**
 * Amaliyot ish maydoni: hamma bo'limlar bir so'rovlar to'plamida (RLS: talaba — o'ziniki, rahbar va Admin — qoralamasiz).
 * Ko'ra olmaydigan foydalanuvchi uchun `null` (sahifa «topilmadi» ko'rsatadi).
 */
export async function loadWorkspace(session: SupabaseClient, id: string): Promise<Loaded<Workspace | null>> {
  const card = await session.rpc("pp_enrollment_card", { p_enrollment: id });
  if (card.error) return card.error.code === "PL001" ? { ok: true, value: null } : failed("card", card.error);
  const c = obj(card.data);
  const periodRow = obj(c.period);
  const owner = c.viewer === "student";
  const [progress, entries, lessons, tasks, submissions, files, comments, portfolio, report, versions, assessment, rubrics, history, settings, moduleItems, plans] =
    await Promise.all([
      session.rpc("pp_progress", { p_enrollment: id }),
      session.from("pp_entries").select("*").eq("enrollment_id", id).is("deleted_at", null).order("entry_date", { ascending: false }).limit(400),
      session.from("pp_lessons").select("*").eq("enrollment_id", id).is("deleted_at", null).order("lesson_date", { ascending: false }).limit(400),
      session.from("pp_tasks").select("*").eq("period_id", String(periodRow.id)).order("due_on", { ascending: true, nullsFirst: false }).limit(200),
      session.from("pp_submissions").select("*").eq("enrollment_id", id).order("attempt", { ascending: false }).limit(500),
      session.from("pp_files").select("id, file_name, mime_type, size_bytes, kind, minors_cleared, hidden_at, created_at").eq("enrollment_id", id).is("removed_at", null).order("created_at").limit(500),
      session.from("pp_comments").select("*").eq("enrollment_id", id).order("created_at").limit(1000),
      session.from("pp_portfolio_items").select("*").eq("enrollment_id", id).is("deleted_at", null).order("position").limit(200),
      session.from("pp_reports").select("*").eq("enrollment_id", id).maybeSingle(),
      session.from("pp_report_versions").select("*, pp_reports!inner(enrollment_id)").eq("pp_reports.enrollment_id", id).order("version_no", { ascending: false }).limit(100),
      session.from("pp_assessments").select("*").eq("enrollment_id", id).maybeSingle(),
      session.from("pp_rubrics").select("*").neq("status", "draft").order("code").order("version", { ascending: false }).limit(50),
      session.from("pp_events").select("id, event, target_type, actor_id, created_at").eq("enrollment_id", id).order("seq", { ascending: false }).limit(300),
      loadSettings(session),
      owner ? session.rpc("pp_module_items", { p_enrollment: id }) : Promise.resolve({ data: [], error: null }),
      owner ? session.from("il_lessons").select("id, title").eq("author_id", String(c.student_id)).order("updated_at", { ascending: false }).limit(200) : Promise.resolve({ data: [], error: null }),
    ]);
  for (const [scope, result] of Object.entries({ progress, entries, lessons, tasks, submissions, files, comments, portfolio, report, versions, assessment, rubrics, history, moduleItems, plans })) {
    if (result.error) return failed(scope, result.error);
  }
  if (!settings.ok) return settings;
  // Ilova fayllari faqat ko'rinadigan ishlar uchun (RLS fayl darajasida).
  const fileIds = ((files.data ?? []) as Record<string, unknown>[]).map((row) => String(row.id));
  const attachments = fileIds.length ? await session.from("pp_attachments").select("target_type, target_id, file_id").in("file_id", fileIds).limit(2000) : { data: [], error: null };
  if (attachments.error) return failed("attachments", attachments.error);
  const p = obj(progress.data);
  const assessmentRow = p.assessment ? obj(p.assessment) : null;
  return {
    ok: true,
    value: {
      card: {
        id: String(c.id),
        status: isEnrollmentStatus(c.status) ? c.status : "active",
        revision: num(c.revision),
        studentId: String(c.student_id),
        supervisorId: str(c.supervisor_id),
        studentName: String(c.student_name ?? ""),
        groupName: str(c.group_name),
        courseYear: optNum(c.course_year),
        supervisorName: str(c.supervisor_name),
        placeId: str(c.place_id),
        place: str(c.place),
        placeAddress: str(c.place_address),
        placeOther: String(c.place_other ?? ""),
        classLabel: String(c.class_label ?? ""),
        mentorName: String(c.mentor_name ?? ""),
        mentorPosition: String(c.mentor_position ?? ""),
        studyForm: isStudyForm(c.study_form) ? c.study_form : null,
        institution: c.institution ? (obj(c.institution) as LocalizedText) : null,
        period: toPeriod(periodRow),
        viewer: c.viewer === "student" || c.viewer === "admin" ? c.viewer : "supervisor",
      },
      progress: {
        requirements: obj(p.requirements) as Period["requirements"],
        entries: counts(p.entries),
        observed: counts(p.observed),
        taught: counts(p.taught),
        tasksRequired: num(p.tasks_required),
        tasksAccepted: num(p.tasks_accepted),
        tasksOverdue: num(p.tasks_overdue),
        tasksLate: num(p.tasks_late),
        portfolio: num(p.portfolio),
        files: num(p.files),
        report: isWorkStatus(p.report) ? p.report : null,
        assessment: assessmentRow && isAssessmentStatus(assessmentRow.status) ? { status: assessmentRow.status, percent: optNum(assessmentRow.percent) } : null,
      },
      entries: ((entries.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        date: String(row.entry_date),
        place: String(row.place ?? ""),
        activities: String(row.activities ?? ""),
        observations: String(row.observations ?? ""),
        results: String(row.results ?? ""),
        reflection: String(row.reflection ?? ""),
        status: status(row.status),
        revision: num(row.revision),
        submittedAt: str(row.submitted_at),
        decidedAt: str(row.decided_at),
        decisionNote: str(row.decision_note),
      })),
      lessons: ((lessons.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        kind: isLessonKind(row.kind) ? row.kind : "observed",
        date: String(row.lesson_date),
        classLabel: String(row.class_label ?? ""),
        subject: String(row.subject ?? ""),
        topic: String(row.topic ?? ""),
        teacherRole: String(row.teacher_role ?? ""),
        notes: String(row.notes ?? ""),
        analysis: String(row.analysis ?? ""),
        mentorFeedback: String(row.mentor_feedback ?? ""),
        planRef: str(row.plan_ref),
        planTitle: str(row.plan_title),
        status: status(row.status),
        revision: num(row.revision),
        submittedAt: str(row.submitted_at),
        decisionNote: str(row.decision_note),
      })),
      tasks: ((tasks.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        title: String(row.title ?? ""),
        description: String(row.description ?? ""),
        kind: isTaskKind(row.kind) ? row.kind : "other",
        dueOn: str(row.due_on),
        required: row.required !== false,
        status: row.status === "closed" ? "closed" : "active",
      })),
      submissions: ((submissions.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        taskId: String(row.task_id),
        attempt: num(row.attempt),
        body: String(row.body ?? ""),
        status: status(row.status),
        revision: num(row.revision),
        submittedAt: str(row.submitted_at),
        decidedAt: str(row.decided_at),
        decisionNote: str(row.decision_note),
      })),
      files: ((files.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        name: String(row.file_name ?? ""),
        mime: String(row.mime_type ?? ""),
        size: num(row.size_bytes),
        kind: isFileKind(row.kind) ? row.kind : "document",
        minorsCleared: row.minors_cleared === true,
        hidden: Boolean(row.hidden_at),
        createdAt: String(row.created_at),
      })),
      attachments: ((attachments.data ?? []) as Record<string, unknown>[]).map((row) => ({
        targetType: row.target_type === "lesson" || row.target_type === "submission" ? row.target_type : "entry",
        targetId: String(row.target_id),
        fileId: String(row.file_id),
      })),
      comments: ((comments.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        targetType: String(row.target_type),
        targetId: str(row.target_id),
        authorId: String(row.author_id),
        kind: row.kind === "recommendation" ? "recommendation" : "comment",
        body: String(row.body ?? ""),
        createdAt: String(row.created_at),
      })),
      portfolio: ((portfolio.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        sourceType: (["entry", "lesson", "submission", "file", "module"].includes(String(row.source_type)) ? row.source_type : "entry") as PortfolioItem["sourceType"],
        sourceId: String(row.source_id),
        moduleCode: str(row.module_code),
        title: String(row.title ?? ""),
        note: String(row.note ?? ""),
        position: num(row.position),
        status: status(row.status),
        revision: num(row.revision),
        decisionNote: str(row.decision_note),
      })),
      report: report.data
        ? {
            id: String(obj(report.data).id),
            sections: obj(obj(report.data).sections) as Report["sections"],
            status: status(obj(report.data).status),
            revision: num(obj(report.data).revision),
            currentVersion: num(obj(report.data).current_version),
          }
        : null,
      versions: ((versions.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        versionNo: num(row.version_no),
        sections: obj(row.sections) as ReportVersion["sections"],
        submittedAt: String(row.submitted_at),
        decision: row.decision === "accepted" || row.decision === "returned" ? row.decision : "pending",
        decidedAt: str(row.decided_at),
        decisionNote: str(row.decision_note),
      })),
      assessment: assessment.data
        ? (() => {
            const row = obj(assessment.data);
            return {
              id: String(row.id),
              rubricId: String(row.rubric_id),
              scores: Object.fromEntries(Object.entries(obj(row.scores)).map(([key, value]) => [key, num(value)])),
              notes: Object.fromEntries(Object.entries(obj(row.notes)).map(([key, value]) => [key, String(value ?? "")])),
              percent: optNum(row.percent),
              summary: String(row.summary ?? ""),
              recommendations: String(row.recommendations ?? ""),
              status: isAssessmentStatus(row.status) ? row.status : "draft",
              revision: num(row.revision),
              submittedAt: str(row.submitted_at),
              confirmedAt: str(row.confirmed_at),
              returnNote: str(row.return_note),
            };
          })()
        : null,
      rubrics: ((rubrics.data ?? []) as Record<string, unknown>[]).map(toRubric),
      history: ((history.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        event: String(row.event ?? ""),
        targetType: str(row.target_type),
        actorId: str(row.actor_id),
        createdAt: String(row.created_at),
      })),
      moduleItems: ((moduleItems.data ?? []) as Record<string, unknown>[]).map((row) => ({
        moduleCode: String(row.module_code),
        sourceId: String(row.source_id),
        title: String(row.title ?? ""),
        finishedAt: str(row.finished_at),
      })),
      plans: ((plans.data ?? []) as Record<string, unknown>[]).map((row) => ({ id: String(row.id), title: String(row.title ?? "") })),
      settings: settings.value,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Ko'rib chiqish va statistika
// ---------------------------------------------------------------------------------------------------------------

export interface QueueItem {
  targetType: "entry" | "lesson" | "submission" | "portfolio" | "report" | "assessment";
  targetId: string;
  enrollmentId: string;
  studentName: string;
  groupName: string | null;
  title: string | null;
  submittedAt: string | null;
}

export async function loadReviewQueue(session: SupabaseClient, period: string | null): Promise<Loaded<QueueItem[]>> {
  const { data, error } = await session.rpc("pp_review_queue", { p_period: period });
  if (error) return failed("queue", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      targetType: (["entry", "lesson", "submission", "portfolio", "report", "assessment"].includes(String(row.target_type)) ? row.target_type : "entry") as QueueItem["targetType"],
      targetId: String(row.target_id),
      enrollmentId: String(row.enrollment_id),
      studentName: String(row.student_name ?? ""),
      groupName: str(row.group_name),
      title: str(row.title),
      submittedAt: str(row.submitted_at),
    })),
  };
}

export interface StatsRow {
  enrollmentId: string;
  studentId: string;
  username: string | null;
  studentName: string;
  groupName: string | null;
  courseYear: number | null;
  studyForm: StudyForm | null;
  place: string | null;
  supervisorName: string | null;
  status: EnrollmentStatus;
  entriesAccepted: number;
  entriesSubmitted: number;
  observedAccepted: number;
  taughtAccepted: number;
  tasksRequired: number;
  tasksAccepted: number;
  tasksOverdue: number;
  portfolioAccepted: number;
  reportStatus: WorkStatus | null;
  assessmentStatus: AssessmentStatus | null;
  assessmentPercent: number | null;
}

export async function loadStats(session: SupabaseClient, period: string, exportFlag = false): Promise<Loaded<StatsRow[] | null>> {
  const { data, error } = await session.rpc("pp_stats", { p_period: period, p_export: exportFlag });
  if (error) return error.code === "PL001" ? { ok: true, value: null } : failed("stats", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      enrollmentId: String(row.enrollment_id),
      studentId: String(row.student_id),
      username: str(row.username),
      studentName: String(row.student_name ?? ""),
      groupName: str(row.group_name),
      courseYear: optNum(row.course_year),
      studyForm: isStudyForm(row.study_form) ? row.study_form : null,
      place: str(row.place),
      supervisorName: str(row.supervisor_name),
      status: isEnrollmentStatus(row.status) ? row.status : "active",
      entriesAccepted: num(row.entries_accepted),
      entriesSubmitted: num(row.entries_submitted),
      observedAccepted: num(row.observed_accepted),
      taughtAccepted: num(row.taught_accepted),
      tasksRequired: num(row.tasks_required),
      tasksAccepted: num(row.tasks_accepted),
      tasksOverdue: num(row.tasks_overdue),
      portfolioAccepted: num(row.portfolio_accepted),
      reportStatus: isWorkStatus(row.report_status) ? row.report_status : null,
      assessmentStatus: isAssessmentStatus(row.assessment_status) ? row.assessment_status : null,
      assessmentPercent: optNum(row.assessment_percent),
    })),
  };
}

/** Ko'rinadigan davrlar (RLS: Admin — hammasi; talaba va rahbar — o'zi qatnashgan, qoralama emas). */
export async function loadPeriods(session: SupabaseClient): Promise<Loaded<Period[]>> {
  const { data, error } = await session.from("pp_periods").select("*").order("starts_on", { ascending: false }).limit(200);
  if (error) return failed("periods", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toPeriod) };
}

export async function loadPeriod(session: SupabaseClient, id: string): Promise<Loaded<Period | null>> {
  const { data, error } = await session.from("pp_periods").select("*").eq("id", id).maybeSingle();
  if (error) return failed("period", error);
  return { ok: true, value: data ? toPeriod(data as Record<string, unknown>) : null };
}

export interface Place {
  id: string;
  name: string;
  region: string;
  district: string;
  address: string;
  active: boolean;
}

export async function loadPlaces(session: SupabaseClient): Promise<Loaded<Place[]>> {
  const { data, error } = await session.from("pp_places").select("id, name, region, district, address, active").order("name").limit(1000);
  if (error) return failed("places", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      region: String(row.region ?? ""),
      district: String(row.district ?? ""),
      address: String(row.address ?? ""),
      active: row.active !== false,
    })),
  };
}

export async function loadAllRubrics(session: SupabaseClient): Promise<Loaded<Rubric[]>> {
  const { data, error } = await session.from("pp_rubrics").select("*").order("code").order("version", { ascending: false }).limit(100);
  if (error) return failed("rubrics", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toRubric) };
}

export interface Institution {
  id: string;
  name: LocalizedText;
}

export async function loadInstitutions(session: SupabaseClient): Promise<Loaded<Institution[]>> {
  const { data, error } = await session.from("institutions").select("id, name").order("id").limit(500);
  if (error) return failed("institutions", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({ id: String(row.id), name: obj(row.name) as LocalizedText })) };
}

export interface ExpertOption {
  id: string;
  name: string;
}

export async function loadExperts(session: SupabaseClient): Promise<Loaded<ExpertOption[]>> {
  const { data, error } = await session.rpc("pp_experts");
  if (error) return failed("experts", error);
  const seen = new Map<string, string>();
  for (const row of (data ?? []) as Record<string, unknown>[]) seen.set(String(row.id), String(row.name ?? ""));
  return { ok: true, value: [...seen].map(([id, name]) => ({ id, name })) };
}

export interface EnrollmentRow {
  id: string;
  placeId: string | null;
  placeOther: string;
  classLabel: string;
  mentorName: string;
  mentorPosition: string;
  studyForm: StudyForm | null;
  supervisorId: string | null;
  status: EnrollmentStatus;
  revision: number;
}

/** Davrdagi biriktirishlarning tahrirlanadigan maydonlari (Admin, RLS). */
export async function loadPeriodEnrollments(session: SupabaseClient, period: string): Promise<Loaded<EnrollmentRow[]>> {
  const { data, error } = await session
    .from("pp_enrollments")
    .select("id, place_id, place_other, class_label, mentor_name, mentor_position, study_form, supervisor_id, status, revision")
    .eq("period_id", period)
    .limit(2000);
  if (error) return failed("enrollments", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      placeId: str(row.place_id),
      placeOther: String(row.place_other ?? ""),
      classLabel: String(row.class_label ?? ""),
      mentorName: String(row.mentor_name ?? ""),
      mentorPosition: String(row.mentor_position ?? ""),
      studyForm: isStudyForm(row.study_form) ? row.study_form : null,
      supervisorId: str(row.supervisor_id),
      status: isEnrollmentStatus(row.status) ? row.status : "active",
      revision: num(row.revision),
    })),
  };
}

export async function loadPeriodTasks(session: SupabaseClient, period: string): Promise<Loaded<Task[]>> {
  const { data, error } = await session.from("pp_tasks").select("*").eq("period_id", period).order("due_on", { ascending: true, nullsFirst: false }).limit(200);
  if (error) return failed("tasks", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      title: String(row.title ?? ""),
      description: String(row.description ?? ""),
      kind: isTaskKind(row.kind) ? row.kind : "other",
      dueOn: str(row.due_on),
      required: row.required !== false,
      status: row.status === "closed" ? "closed" : "active",
    })),
  };
}
