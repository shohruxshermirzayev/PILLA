"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { EnvironmentError } from "@/lib/env";
import { allowPracticeRequest, PRACTICE_LIMITS, sessionSubject } from "@/lib/practice/rate-limit";
import {
  isFileKind,
  isIsoDate,
  isLessonKind,
  isModuleSource,
  isPeriodStatus,
  isReportSection,
  isStudyForm,
  isTaskKind,
  isUuid,
  isWorkType,
  LIMITS,
  mapDatabaseError,
  type PracticeError,
  REPORT_SECTIONS,
} from "@/lib/practice/shared";
import { removeObjects } from "@/lib/practice/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * A amallari. Har biri foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: ruxsat (talaba — o'ziniki,
 * rahbar — biriktirilgan talabalari, Admin), holat qoidalari, `revision` va audit bazada. Bu yerda forma shakli
 * tekshiriladi va xato kodi interfeysga qaytariladi (matn yo'qolmaydi — forma qiymatlari brauzerda qoladi).
 */
export interface PracticeActionState {
  attempt: number;
  error?: PracticeError;
  /** Xato qaysi maydonga tegishli (bazadagi 22023 hint yoki forma tekshiruvi). */
  field?: string;
  done?: boolean;
  revision?: number;
  /** Qo'shimcha natija (masalan, guruhni biriktirishda qo'shilgan/o'tkazib yuborilgan soni). */
  info?: Record<string, number>;
}

type Rule = (typeof PRACTICE_LIMITS)[keyof typeof PRACTICE_LIMITS];
type RpcResult = { ok: true; data: unknown } | { ok: false; error: PracticeError; hint?: string };

async function userSession(): Promise<SupabaseClient | null> {
  try {
    return await getSupabaseServerClient();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return null;
  }
}

async function rpc(name: string, args: Record<string, unknown>, rule: Rule = PRACTICE_LIMITS.edit): Promise<RpcResult> {
  const session = await userSession();
  if (!session) return { ok: false, error: "failed" };
  if (!(await allowPracticeRequest(rule, await sessionSubject(session))).ok) return { ok: false, error: "rateLimited" };
  const { data, error } = await session.rpc(name, args);
  if (error) {
    const { data: claims } = await session.auth.getClaims();
    if (!claims?.claims?.sub) return { ok: false, error: "signedOut" };
    const mapped = mapDatabaseError(error.code, error.hint);
    if (mapped === "failed") console.error(`[pilla-web] practice.${name}: ${String(error.code).slice(0, 40)}`);
    return { ok: false, error: mapped, hint: typeof error.hint === "string" ? error.hint : undefined };
  }
  return { ok: true, data };
}

const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};
const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value.normalize("NFC").replace(/\r\n/g, "\n").trim() : "";
};
const uuidOrNull = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return isUuid(value) ? value : null;
};
const intOrNull = (formData: FormData, name: string) => {
  const raw = formData.get(name);
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
};
const checked = (formData: FormData, name: string) => formData.get(name) === "on";
const next = (previous: PracticeActionState, extra: Omit<PracticeActionState, "attempt"> = {}): PracticeActionState => ({ attempt: previous.attempt + 1, ...extra });
const invalid = (previous: PracticeActionState, field: string) => next(previous, { error: "invalid", field });
/** Bazadagi xato → holat (22023 + hint — maydon). */
const failure = (previous: PracticeActionState, result: Extract<RpcResult, { ok: false }>) =>
  next(previous, { error: result.error, field: result.error === "invalid" || result.error === "incomplete" ? result.hint : undefined });
const tooLong = (value: string, max: number) => value.length > max;
const firstRow = (data: unknown) => (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
const done = (previous: PracticeActionState, revision?: unknown, info?: Record<string, number>) => {
  refresh();
  return next(previous, { done: true, revision: typeof revision === "number" ? revision : undefined, info });
};

// ---------------------------------------------------------------------------------------------------------------
// Talaba: kundalik, darslar, topshiriq javoblari, hisobot, portfolio
// ---------------------------------------------------------------------------------------------------------------

export async function saveEntryAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const enrollment = uuidOrNull(formData, "enrollment");
  if (!enrollment) return next(previous, { error: "notFound" });
  const id = uuidOrNull(formData, "id");
  const revision = intOrNull(formData, "revision");
  if (id && revision === null) return next(previous, { error: "stale" });
  const date = text(formData, "date");
  if (!isIsoDate(date)) return invalid(previous, "date");
  const place = text(formData, "place");
  if (tooLong(place, LIMITS.place)) return invalid(previous, "place");
  const fields = ["activities", "observations", "results", "reflection"] as const;
  const values = Object.fromEntries(fields.map((name) => [name, text(formData, name)])) as Record<(typeof fields)[number], string>;
  for (const name of fields) if (tooLong(values[name], LIMITS.diaryText)) return invalid(previous, name);
  const submit = formData.get("intent") === "submit";
  // Yuborish sharti (bazadagi `pp_submit` bilan bir xil) saqlashdan OLDIN: aks holda qoralama yaratilib, forma qayta
  // yuborilganda o'sha kunga ikkinchi yozuv urinilardi.
  if (submit && values.activities.length < 10) return next(previous, { error: "incomplete", field: "activities" });
  const result = await rpc("pp_save_entry", {
    p_enrollment: enrollment,
    p_id: id,
    p_revision: id ? revision : null,
    p_entry_date: date,
    p_place: place,
    p_activities: values.activities,
    p_observations: values.observations,
    p_results: values.results,
    p_reflection: values.reflection,
  });
  if (!result.ok) return failure(previous, result);
  const row = firstRow(result.data);
  // Yangi yozuv — darhol yuborish ham so'ralgan bo'lsa.
  if (submit && row?.id) {
    const sent = await rpc("pp_submit", { p_type: "entry", p_id: row.id, p_revision: row.revision }, PRACTICE_LIMITS.workflow);
    if (!sent.ok) {
      // Qoralama saqlandi (ro'yxatda «Yuborish» tugmasi bilan) — forma tozalanadi, yuborish xatosi ko'rsatiladi.
      refresh();
      return next(previous, { done: true, error: sent.error });
    }
    return done(previous, sent.data);
  }
  return done(previous, row?.revision);
}

export async function saveLessonAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const enrollment = uuidOrNull(formData, "enrollment");
  if (!enrollment) return next(previous, { error: "notFound" });
  const id = uuidOrNull(formData, "id");
  const revision = intOrNull(formData, "revision");
  if (id && revision === null) return next(previous, { error: "stale" });
  const kind = formData.get("kind");
  if (!isLessonKind(kind)) return invalid(previous, "kind");
  const date = text(formData, "date");
  if (!isIsoDate(date)) return invalid(previous, "date");
  const classLabel = text(formData, "classLabel");
  if (tooLong(classLabel, LIMITS.classLabel)) return invalid(previous, "class");
  const subject = text(formData, "subject");
  if (subject.length < LIMITS.subject.min || tooLong(subject, LIMITS.subject.max)) return invalid(previous, "subject");
  const topic = text(formData, "topic");
  if (topic.length < LIMITS.topic.min || tooLong(topic, LIMITS.topic.max)) return invalid(previous, "topic");
  const teacherRole = text(formData, "teacherRole");
  if (tooLong(teacherRole, LIMITS.teacherRole)) return invalid(previous, "teacherRole");
  const notes = text(formData, "notes");
  const analysis = text(formData, "analysis");
  if (tooLong(notes, LIMITS.lessonText)) return invalid(previous, "notes");
  if (tooLong(analysis, LIMITS.lessonText)) return invalid(previous, "analysis");
  const mentorFeedback = text(formData, "mentorFeedback");
  if (tooLong(mentorFeedback, LIMITS.mentorFeedback)) return invalid(previous, "mentorFeedback");
  const result = await rpc("pp_save_lesson", {
    p_enrollment: enrollment,
    p_id: id,
    p_revision: id ? revision : null,
    p_kind: kind,
    p_lesson_date: date,
    p_class: classLabel,
    p_subject: subject,
    p_topic: topic,
    p_teacher_role: teacherRole,
    p_notes: notes,
    p_analysis: analysis,
    p_mentor_feedback: mentorFeedback,
    p_plan_ref: kind === "taught" ? uuidOrNull(formData, "planRef") : null,
  });
  if (!result.ok) return failure(previous, result);
  return done(previous, firstRow(result.data)?.revision);
}

export async function saveSubmissionAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const task = uuidOrNull(formData, "task");
  if (!task) return next(previous, { error: "notFound" });
  const body = text(formData, "body");
  if (tooLong(body, LIMITS.submission)) return invalid(previous, "body");
  const result = await rpc("pp_save_submission", { p_task: task, p_revision: intOrNull(formData, "revision"), p_body: body });
  if (!result.ok) return failure(previous, result);
  return done(previous, firstRow(result.data)?.revision);
}

export async function saveReportAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const enrollment = uuidOrNull(formData, "enrollment");
  if (!enrollment) return next(previous, { error: "notFound" });
  const sections: Record<string, string> = {};
  for (const name of REPORT_SECTIONS) {
    const value = text(formData, name);
    if (tooLong(value, LIMITS.reportSection)) return invalid(previous, name);
    if (value && isReportSection(name)) sections[name] = value;
  }
  const result = await rpc("pp_save_report", { p_enrollment: enrollment, p_revision: intOrNull(formData, "revision"), p_sections: sections });
  if (!result.ok) return failure(previous, result);
  return done(previous, result.data);
}

export async function savePortfolioItemAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const enrollment = uuidOrNull(formData, "enrollment");
  if (!enrollment) return next(previous, { error: "notFound" });
  const id = uuidOrNull(formData, "id");
  const revision = intOrNull(formData, "revision");
  if (id && revision === null) return next(previous, { error: "stale" });
  // Manba bitta maydonda: "entry:<uuid>", "module:<kod>:<uuid>".
  const source = text(formData, "source");
  const [type, first, second] = source.split(":");
  let sourceType: string | null = null;
  let sourceId: string | null = null;
  let moduleCode: string | null = null;
  if (type === "module" && isModuleSource(first) && isUuid(second)) {
    sourceType = "module";
    moduleCode = first;
    sourceId = second;
  } else if ((type === "entry" || type === "lesson" || type === "submission" || type === "file") && isUuid(first)) {
    sourceType = type;
    sourceId = first;
  }
  if (!id && (!sourceType || !sourceId)) return invalid(previous, "source");
  const title = text(formData, "title");
  if (title.length < LIMITS.title.min || tooLong(title, LIMITS.title.max)) return invalid(previous, "title");
  const note = text(formData, "note");
  if (tooLong(note, LIMITS.portfolioNote)) return invalid(previous, "note");
  const result = await rpc("pp_save_portfolio_item", {
    p_enrollment: enrollment,
    p_id: id,
    p_revision: id ? revision : null,
    p_source_type: sourceType,
    p_source_id: sourceId,
    p_module_code: moduleCode,
    p_title: title,
    p_note: note,
  });
  if (!result.ok) return failure(previous, result);
  return done(previous, firstRow(result.data)?.revision);
}

export async function movePortfolioItemAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const id = uuidOrNull(formData, "id");
  const direction = intOrNull(formData, "direction");
  if (!id || (direction !== 1 && direction !== -1)) return next(previous, { error: "invalid" });
  const result = await rpc("pp_move_portfolio_item", { p_id: id, p_direction: direction });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

/** Yuborish (kundalik, dars, javob, portfolio, hisobot). To'liq bo'lmasa — `incomplete`. */
export async function submitWorkAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const type = formData.get("type");
  const id = uuidOrNull(formData, "id");
  const revision = intOrNull(formData, "revision");
  if (!isWorkType(type) || !id || revision === null) return next(previous, { error: "invalid" });
  const result = await rpc("pp_submit", { p_type: type, p_id: id, p_revision: revision }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous, result.data);
}

export async function deleteDraftAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const type = formData.get("type");
  const id = uuidOrNull(formData, "id");
  if ((type !== "entry" && type !== "lesson" && type !== "portfolio") || !id) return next(previous, { error: "invalid" });
  const result = await rpc("pp_delete_draft", { p_type: type, p_id: id });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

// ---------------------------------------------------------------------------------------------------------------
// Fayllar (yuklash — /api/practice/{id}/files)
// ---------------------------------------------------------------------------------------------------------------

export async function updateFileAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const file = uuidOrNull(formData, "fileId");
  const kind = formData.get("kind");
  if (!file) return next(previous, { error: "notFound" });
  if (!isFileKind(kind)) return invalid(previous, "kind");
  const result = await rpc("pp_update_file", { p_file: file, p_kind: kind, p_minors_cleared: checked(formData, "minorsCleared") });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

export async function removeFileAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const file = uuidOrNull(formData, "fileId");
  if (!file) return next(previous, { error: "notFound" });
  const result = await rpc("pp_remove_file", { p_file: file });
  if (!result.ok) return failure(previous, result);
  const session = await userSession();
  if (session && typeof result.data === "string") await removeObjects(session, [result.data]);
  return done(previous);
}

export async function attachFileAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const type = formData.get("targetType");
  const target = uuidOrNull(formData, "targetId");
  const file = uuidOrNull(formData, "fileId");
  if ((type !== "entry" && type !== "lesson" && type !== "submission") || !target || !file) return next(previous, { error: "invalid" });
  const result = await rpc(formData.get("mode") === "detach" ? "pp_detach" : "pp_attach", { p_target_type: type, p_target_id: target, p_file: file });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

// ---------------------------------------------------------------------------------------------------------------
// Izoh (talaba — o'z yuborilgan ishiga; rahbar va Admin — izoh va tavsiya)
// ---------------------------------------------------------------------------------------------------------------

export async function commentAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const enrollment = uuidOrNull(formData, "enrollment");
  if (!enrollment) return next(previous, { error: "notFound" });
  const targetType = text(formData, "targetType") || "general";
  const targetId = targetType === "general" ? null : uuidOrNull(formData, "targetId");
  if (targetType !== "general" && !targetId) return next(previous, { error: "invalid" });
  const kind = formData.get("kind") === "recommendation" ? "recommendation" : "comment";
  const body = text(formData, "body");
  if (body.length < 2 || tooLong(body, LIMITS.comment)) return invalid(previous, "body");
  const result = await rpc("pp_add_comment", { p_enrollment: enrollment, p_target_type: targetType, p_target_id: targetId, p_kind: kind, p_body: body }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

// ---------------------------------------------------------------------------------------------------------------
// Rahbar va Admin: ko'rib chiqish, fayl yopish, baho
// ---------------------------------------------------------------------------------------------------------------

export async function reviewWorkAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const type = formData.get("type");
  const id = uuidOrNull(formData, "id");
  const revision = intOrNull(formData, "revision");
  const decision = formData.get("decision");
  if (!isWorkType(type) || !id || revision === null) return next(previous, { error: "invalid" });
  if (decision !== "accepted" && decision !== "returned") return invalid(previous, "decision");
  const note = text(formData, "note");
  if (decision === "returned" && (note.length < LIMITS.reason.min || tooLong(note, LIMITS.note))) return invalid(previous, "note");
  if (tooLong(note, LIMITS.note)) return invalid(previous, "note");
  const result = await rpc("pp_review", { p_type: type, p_id: id, p_revision: revision, p_decision: decision, p_note: note || null }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

export async function flagFileAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const file = uuidOrNull(formData, "fileId");
  if (!file) return next(previous, { error: "notFound" });
  const reason = text(formData, "reason");
  if (reason.length < LIMITS.reason.min || tooLong(reason, LIMITS.reason.max)) return invalid(previous, "reason");
  const result = await rpc("pp_flag_file", { p_file: file, p_hidden: formData.get("hidden") !== "false", p_reason: reason }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

/** Baho qoralamasi: `score:<mezon>` (1–4) va `note:<mezon>` maydonlari. Saqlash yoki saqlab yuborish (`intent=submit`). */
export async function saveAssessmentAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const enrollment = uuidOrNull(formData, "enrollment");
  const rubric = uuidOrNull(formData, "rubric");
  if (!enrollment) return next(previous, { error: "notFound" });
  if (!rubric) return invalid(previous, "rubric");
  const scores: Record<string, number> = {};
  const notes: Record<string, string> = {};
  for (const [key, raw] of formData.entries()) {
    if (typeof raw !== "string") continue;
    if (key.startsWith("score:") && raw !== "") {
      const value = Number(raw);
      if (![1, 2, 3, 4].includes(value)) return invalid(previous, "scores");
      scores[key.slice(6)] = value;
    } else if (key.startsWith("note:")) {
      const value = raw.normalize("NFC").trim();
      if (tooLong(value, LIMITS.criterionNote)) return invalid(previous, "notes");
      if (value) notes[key.slice(5)] = value;
    }
  }
  const summary = text(formData, "summary");
  const recommendations = text(formData, "recommendations");
  if (tooLong(summary, LIMITS.summary)) return invalid(previous, "summary");
  if (tooLong(recommendations, LIMITS.summary)) return invalid(previous, "recommendations");
  const result = await rpc("pp_save_assessment", {
    p_enrollment: enrollment,
    p_revision: intOrNull(formData, "revision"),
    p_rubric: rubric,
    p_scores: scores,
    p_notes: notes,
    p_summary: summary,
    p_recommendations: recommendations,
  });
  if (!result.ok) return failure(previous, result);
  if (formData.get("intent") === "submit") {
    const sent = await rpc("pp_submit_assessment", { p_enrollment: enrollment, p_revision: result.data }, PRACTICE_LIMITS.workflow);
    if (!sent.ok) return failure(previous, sent);
    return done(previous, sent.data);
  }
  return done(previous, result.data);
}

export async function confirmAssessmentAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const enrollment = uuidOrNull(formData, "enrollment");
  const revision = intOrNull(formData, "revision");
  const decision = formData.get("decision");
  if (!enrollment || revision === null) return next(previous, { error: "invalid" });
  if (decision !== "confirm" && decision !== "return") return invalid(previous, "decision");
  const note = text(formData, "note");
  if (decision === "return" && (note.length < LIMITS.reason.min || tooLong(note, LIMITS.note))) return invalid(previous, "note");
  const result = await rpc("pp_confirm_assessment", { p_enrollment: enrollment, p_revision: revision, p_decision: decision, p_note: note || null }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

// ---------------------------------------------------------------------------------------------------------------
// Admin: joylar, davrlar, biriktirish, topshiriqlar, sozlamalar, mezonlar
// ---------------------------------------------------------------------------------------------------------------

export async function savePlaceAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const name = text(formData, "name");
  if (name.length < LIMITS.placeName.min || tooLong(name, LIMITS.placeName.max)) return invalid(previous, "name");
  const region = text(formData, "region");
  const district = text(formData, "district");
  const address = text(formData, "address");
  if (tooLong(region, LIMITS.region)) return invalid(previous, "region");
  if (tooLong(district, LIMITS.region)) return invalid(previous, "district");
  if (tooLong(address, LIMITS.address)) return invalid(previous, "address");
  const id = uuidOrNull(formData, "id");
  const result = await rpc("pp_save_place", { p_id: id, p_name: name, p_region: region, p_district: district, p_address: address, p_active: id ? checked(formData, "active") : true });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

export async function savePeriodAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const locale = localeOf(formData);
  const id = uuidOrNull(formData, "id");
  const revision = intOrNull(formData, "revision");
  if (id && revision === null) return next(previous, { error: "stale" });
  const title = text(formData, "title");
  if (title.length < LIMITS.title.min || tooLong(title, LIMITS.title.max)) return invalid(previous, "title");
  const year = text(formData, "academicYear");
  if (!/^\d{4}-\d{4}$/.test(year)) return invalid(previous, "academicYear");
  const starts = text(formData, "startsOn");
  const ends = text(formData, "endsOn");
  if (!isIsoDate(starts)) return invalid(previous, "startsOn");
  if (!isIsoDate(ends) || ends < starts) return invalid(previous, "endsOn");
  const courses = formData
    .getAll("courseYears")
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value >= 1 && value <= 6);
  if (courses.length === 0) return invalid(previous, "courseYears");
  const requirements: Record<string, number> = {};
  for (const key of ["min_diary_days", "min_observed_lessons", "min_taught_lessons"] as const) {
    const value = intOrNull(formData, key);
    if (value === null) continue;
    if (value < 0 || value > 365) return invalid(previous, "requirements");
    requirements[key] = value;
  }
  const result = await rpc("pp_save_period", {
    p_id: id,
    p_revision: id ? revision : null,
    p_title: title,
    p_academic_year: year,
    p_starts_on: starts,
    p_ends_on: ends,
    p_course_years: courses,
    p_institution: uuidOrNull(formData, "institution"),
    p_requirements: requirements,
  });
  if (!result.ok) return failure(previous, result);
  const row = firstRow(result.data);
  if (!id && typeof row?.id === "string") redirect(getPathname({ href: `/practice/manage/periods/${row.id}?created=1`, locale }));
  return done(previous, row?.revision);
}

export async function setPeriodStatusAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const id = uuidOrNull(formData, "id");
  const status = formData.get("status");
  if (!id || !isPeriodStatus(status)) return next(previous, { error: "invalid" });
  const result = await rpc("pp_set_period_status", { p_id: id, p_status: status }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

const enrollmentFields = (formData: FormData) => ({
  place: uuidOrNull(formData, "place"),
  placeOther: text(formData, "placeOther"),
  classLabel: text(formData, "classLabel"),
  mentorName: text(formData, "mentorName"),
  mentorPosition: text(formData, "mentorPosition"),
  studyForm: formData.get("studyForm"),
  supervisor: uuidOrNull(formData, "supervisor"),
});

function checkEnrollmentFields(fields: ReturnType<typeof enrollmentFields>): string | null {
  if (!isStudyForm(fields.studyForm)) return "studyForm";
  if (tooLong(fields.placeOther, LIMITS.placeName.max)) return "placeOther";
  if (tooLong(fields.classLabel, LIMITS.classLabel)) return "class";
  if (tooLong(fields.mentorName, LIMITS.mentorName)) return "mentorName";
  if (tooLong(fields.mentorPosition, LIMITS.mentorName)) return "mentorPosition";
  return null;
}

export async function enrollStudentAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const period = uuidOrNull(formData, "period");
  if (!period) return next(previous, { error: "notFound" });
  const username = text(formData, "username").toLowerCase();
  if (username.length < 3 || username.length > 64) return invalid(previous, "username");
  const fields = enrollmentFields(formData);
  const problem = checkEnrollmentFields(fields);
  if (problem) return invalid(previous, problem);
  const result = await rpc("pp_enroll_student", {
    p_period: period,
    p_username: username,
    p_place: fields.place,
    p_place_other: fields.placeOther,
    p_class: fields.classLabel,
    p_mentor_name: fields.mentorName,
    p_mentor_position: fields.mentorPosition,
    p_study_form: fields.studyForm,
    p_supervisor: fields.supervisor,
  });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

export async function enrollGroupAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const period = uuidOrNull(formData, "period");
  if (!period) return next(previous, { error: "notFound" });
  const institution = uuidOrNull(formData, "institution");
  if (!institution) return invalid(previous, "institution");
  const course = intOrNull(formData, "courseYear");
  if (course === null || course < 1 || course > 6) return invalid(previous, "courseYear");
  const group = text(formData, "group");
  if (group.length < 1 || tooLong(group, LIMITS.group)) return invalid(previous, "group");
  const studyForm = formData.get("studyForm");
  if (!isStudyForm(studyForm)) return invalid(previous, "studyForm");
  const result = await rpc("pp_enroll_group", {
    p_period: period,
    p_institution: institution,
    p_course_year: course,
    p_group: group,
    p_study_form: studyForm,
    p_place: uuidOrNull(formData, "place"),
    p_supervisor: uuidOrNull(formData, "supervisor"),
  });
  if (!result.ok) return failure(previous, result);
  const row = firstRow(result.data);
  return done(previous, undefined, { added: Number(row?.added ?? 0), skipped: Number(row?.skipped ?? 0) });
}

export async function updateEnrollmentAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const id = uuidOrNull(formData, "id");
  const revision = intOrNull(formData, "revision");
  if (!id || revision === null) return next(previous, { error: "invalid" });
  const fields = enrollmentFields(formData);
  const problem = checkEnrollmentFields(fields);
  if (problem) return invalid(previous, problem);
  const status = formData.get("status");
  if (status !== "active" && status !== "withdrawn" && status !== "completed") return invalid(previous, "status");
  const result = await rpc("pp_update_enrollment", {
    p_id: id,
    p_revision: revision,
    p_place: fields.place,
    p_place_other: fields.placeOther,
    p_class: fields.classLabel,
    p_mentor_name: fields.mentorName,
    p_mentor_position: fields.mentorPosition,
    p_study_form: fields.studyForm,
    p_supervisor: fields.supervisor,
    p_status: status,
  });
  if (!result.ok) return failure(previous, result);
  return done(previous, result.data);
}

export async function saveTaskAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const period = uuidOrNull(formData, "period");
  if (!period) return next(previous, { error: "notFound" });
  const title = text(formData, "title");
  if (title.length < LIMITS.title.min || tooLong(title, LIMITS.title.max)) return invalid(previous, "title");
  const description = text(formData, "description");
  if (tooLong(description, LIMITS.taskDescription)) return invalid(previous, "description");
  const kind = formData.get("kind");
  if (!isTaskKind(kind)) return invalid(previous, "kind");
  const due = text(formData, "dueOn");
  if (due && !isIsoDate(due)) return invalid(previous, "dueOn");
  const status = formData.get("status") === "closed" ? "closed" : "active";
  const result = await rpc("pp_save_task", {
    p_id: uuidOrNull(formData, "id"),
    p_period: period,
    p_title: title,
    p_description: description,
    p_kind: kind,
    p_due_on: due || null,
    p_required: checked(formData, "required"),
    p_status: status,
  });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

const MB = 1_048_576;

export async function saveSettingsAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const maxFile = intOrNull(formData, "maxFileMb");
  const maxVideo = intOrNull(formData, "maxVideoMb");
  const maxFiles = intOrNull(formData, "maxFiles");
  if (maxFile === null || maxFile < 1 || maxFile > 50) return invalid(previous, "maxFile");
  if (maxVideo === null || maxVideo < 1 || maxVideo > 50) return invalid(previous, "maxVideo");
  if (maxFiles === null || maxFiles < 1 || maxFiles > 500) return invalid(previous, "maxFiles");
  const result = await rpc("pp_set_settings", {
    p_uploads: checked(formData, "uploads"),
    p_video: checked(formData, "video"),
    p_max_file: maxFile * MB,
    p_max_video: maxVideo * MB,
    p_max_files: maxFiles,
  });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

/** Mezonlar to'plami: yangi versiya (qoralama) JSON ko'rinishida — Admin uni ekspert xulosasi bilan alohida tasdiqlaydi. */
export async function saveRubricAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const code = text(formData, "code");
  if (!/^[a-z][a-z0-9-]{2,39}$/.test(code)) return invalid(previous, "code");
  const title = text(formData, "title");
  if (title.length < LIMITS.title.min || tooLong(title, LIMITS.title.max)) return invalid(previous, "title");
  let criteria: unknown;
  try {
    criteria = JSON.parse(text(formData, "criteria"));
  } catch {
    return invalid(previous, "criteria");
  }
  if (!Array.isArray(criteria)) return invalid(previous, "criteria");
  const result = await rpc("pp_save_rubric", { p_id: uuidOrNull(formData, "id"), p_code: code, p_title: { uz: title }, p_criteria: criteria });
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

export async function approveRubricAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const id = uuidOrNull(formData, "id");
  if (!id) return next(previous, { error: "notFound" });
  const review = text(formData, "review");
  if (review.length < LIMITS.rubricReview.min || tooLong(review, LIMITS.rubricReview.max)) return invalid(previous, "review");
  const result = await rpc("pp_approve_rubric", { p_id: id, p_review: review }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous);
}

export async function retireRubricAction(previous: PracticeActionState, formData: FormData): Promise<PracticeActionState> {
  const id = uuidOrNull(formData, "id");
  if (!id) return next(previous, { error: "notFound" });
  const result = await rpc("pp_retire_rubric", { p_id: id }, PRACTICE_LIMITS.workflow);
  if (!result.ok) return failure(previous, result);
  return done(previous);
}
