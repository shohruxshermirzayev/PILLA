import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type EssayStatus, isEssayStatus } from "./essays-shared";
import type { Script } from "./scripts";
import { type ContentOrigin, type ExpertReview, toExpertReview, toOrigin, toScript } from "./server";
import { CONTENT_STATUSES, type ContentStatus, isSection, type Section, SECTIONS } from "./shared";

/**
 * L-1 yozma javoblar — o'qish. Ruxsat bazada: topshiriq — nashr qilingani faol foydalanuvchiga, qoralama —
 * tahrirlovchiga; javob — egasiga va uni ko'rib chiqa oladiganga (biriktirilgan Expert yoki Admin).
 */
type Loaded<T> = { ok: true; value: T } | { ok: false };

function failed(scope: string, error: { code?: string | null } | null): { ok: false } {
  console.error(`[pilla-web] linguistics.load.essays.${scope} code=${error?.code ? String(error.code).slice(0, 40) : "empty"}`);
  return { ok: false };
}

const str = (value: unknown) => (typeof value === "string" ? value : null);
const contentStatus = (value: unknown): ContentStatus => (CONTENT_STATUSES.includes(value as ContentStatus) ? (value as ContentStatus) : "draft");
const essayStatus = (value: unknown): EssayStatus => (isEssayStatus(value) ? value : "submitted");

export interface EssayTask {
  id: string;
  section: Section;
  lectureId: string | null;
  title: string;
  prompt: string;
  criteria: string;
  minWords: number;
  maxWords: number;
  status: ContentStatus;
  revision: number;
  publishedAt: string | null;
  updatedAt: string;
  expertReview: ExpertReview | null;
  script: Script;
  variantOf: string | null;
  origin: ContentOrigin;
}

export interface EssayAttempt {
  id: string;
  attempt: number;
  body: string;
  wordCount: number;
  status: EssayStatus;
  submittedAt: string;
  reviewedAt: string | null;
  feedback: string | null;
}

const TASK_COLUMNS = "id, section, lecture_id, title, prompt, criteria, min_words, max_words, status, revision, published_at, updated_at, expert_reviewed_by, expert_reviewed_at, script, variant_of, origin";
const ESSAY_COLUMNS = "id, attempt, body, word_count, status, submitted_at, reviewed_at, feedback";

function toTask(row: Record<string, unknown>): EssayTask {
  return {
    id: String(row.id),
    section: isSection(row.section) ? row.section : "text",
    lectureId: str(row.lecture_id),
    title: String(row.title ?? ""),
    prompt: String(row.prompt ?? ""),
    criteria: String(row.criteria ?? ""),
    minWords: Number(row.min_words ?? 0),
    maxWords: Number(row.max_words ?? 0),
    status: contentStatus(row.status),
    revision: Number(row.revision ?? 0),
    publishedAt: str(row.published_at),
    updatedAt: String(row.updated_at ?? ""),
    expertReview: toExpertReview(row),
    script: toScript(row.script),
    variantOf: str(row.variant_of),
    origin: toOrigin(row.origin),
  };
}

function toAttempt(row: Record<string, unknown>): EssayAttempt {
  return {
    id: String(row.id),
    attempt: Number(row.attempt ?? 1),
    body: String(row.body ?? ""),
    wordCount: Number(row.word_count ?? 0),
    status: essayStatus(row.status),
    submittedAt: String(row.submitted_at ?? ""),
    reviewedAt: str(row.reviewed_at),
    feedback: str(row.feedback),
  };
}

const bySection = (a: EssayTask, b: EssayTask) => SECTIONS.indexOf(a.section) - SECTIONS.indexOf(b.section);

export interface EssayTaskCard extends EssayTask {
  /** Talabaning oxirgi urinishi (yo'q — hali yozmagan). */
  latest: { attempt: number; status: EssayStatus } | null;
}

/** Talaba uchun: nashr qilingan topshiriqlar va har biri bo'yicha o'z oxirgi holati. */
export async function loadEssayTasks(session: SupabaseClient, userId: string, script: Script): Promise<Loaded<EssayTaskCard[]>> {
  const [tasks, essays] = await Promise.all([
    session.from("lg_essay_tasks").select(TASK_COLUMNS).eq("status", "published").eq("script", script).order("published_at", { ascending: true }).limit(500),
    session.from("lg_essays").select("task_id, attempt, status").eq("student_id", userId).order("attempt", { ascending: false }).limit(2000),
  ]);
  if (tasks.error) return failed("tasks", tasks.error);
  if (essays.error) return failed("mine", essays.error);
  const latest = new Map<string, { attempt: number; status: EssayStatus }>();
  for (const row of (essays.data ?? []) as Record<string, unknown>[]) {
    const task = String(row.task_id);
    if (!latest.has(task)) latest.set(task, { attempt: Number(row.attempt ?? 1), status: essayStatus(row.status) });
  }
  return {
    ok: true,
    value: ((tasks.data ?? []) as Record<string, unknown>[])
      .map(toTask)
      .sort(bySection)
      .map((task) => ({ ...task, latest: latest.get(task.id) ?? null })),
  };
}

/** Topshiriq va talabaning shu topshiriq bo'yicha barcha urinishlari (eskisidan yangisiga). */
export async function loadEssayTask(session: SupabaseClient, userId: string, id: string): Promise<Loaded<{ task: EssayTask; attempts: EssayAttempt[] } | null>> {
  const [task, essays] = await Promise.all([
    session.from("lg_essay_tasks").select(TASK_COLUMNS).eq("id", id).maybeSingle(),
    session.from("lg_essays").select(ESSAY_COLUMNS).eq("task_id", id).eq("student_id", userId).order("attempt", { ascending: true }).limit(100),
  ]);
  if (task.error) return failed("task", task.error);
  if (essays.error) return failed("attempts", essays.error);
  if (!task.data) return { ok: true, value: null };
  return { ok: true, value: { task: toTask(task.data as Record<string, unknown>), attempts: ((essays.data ?? []) as Record<string, unknown>[]).map(toAttempt) } };
}

/** Muharrirlar uchun barcha topshiriqlar (qoralamalar ham). */
export async function loadEssayManageList(session: SupabaseClient, script: Script): Promise<Loaded<EssayTask[]>> {
  const { data, error } = await session.from("lg_essay_tasks").select(TASK_COLUMNS).eq("script", script).order("updated_at", { ascending: false }).limit(500);
  if (error) return failed("manage", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toTask).sort(bySection) };
}

export async function loadEssayTaskForEdit(session: SupabaseClient, id: string): Promise<Loaded<{ task: EssayTask; answers: number } | null>> {
  const [task, answers] = await Promise.all([
    session.from("lg_essay_tasks").select(TASK_COLUMNS).eq("id", id).maybeSingle(),
    session.from("lg_essays").select("id", { count: "exact", head: true }).eq("task_id", id),
  ]);
  if (task.error) return failed("edit", task.error);
  if (answers.error) return failed("edit.answers", answers.error);
  if (!task.data) return { ok: true, value: null };
  return { ok: true, value: { task: toTask(task.data as Record<string, unknown>), answers: answers.count ?? 0 } };
}

export interface QueueItem {
  id: string;
  taskId: string;
  taskTitle: string;
  section: Section;
  studentId: string;
  studentName: string;
  groupName: string | null;
  attempt: number;
  wordCount: number;
  status: EssayStatus;
  submittedAt: string;
  reviewedAt: string | null;
}

function toQueueItem(row: Record<string, unknown>): QueueItem {
  const name = [str(row.last_name), str(row.first_name)].filter(Boolean).join(" ");
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    taskTitle: String(row.task_title ?? ""),
    section: isSection(row.section) ? row.section : "text",
    studentId: String(row.student_id),
    studentName: name,
    groupName: str(row.group_name),
    attempt: Number(row.attempt ?? 1),
    wordCount: Number(row.word_count ?? 0),
    status: essayStatus(row.status),
    submittedAt: String(row.submitted_at ?? ""),
    reviewedAt: str(row.reviewed_at),
  };
}

/** Ko'rib chiqish navbati: faqat shu foydalanuvchi ko'rib chiqa oladigan ishlar (bazada filtrlanadi). */
export async function loadEssayQueue(session: SupabaseClient, status: EssayStatus): Promise<Loaded<QueueItem[]>> {
  const { data, error } = await session.rpc("lg_essay_queue", { p_status: status, p_limit: 200 });
  if (error) return failed("queue", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toQueueItem) };
}

export interface EssayReview {
  item: QueueItem;
  task: EssayTask;
  essay: EssayAttempt;
  /** Shu talabaning shu topshiriq bo'yicha oldingi urinishlari (izohlari bilan). */
  history: EssayAttempt[];
}

export async function loadEssayReview(session: SupabaseClient, id: string): Promise<Loaded<EssayReview | null>> {
  const queue = await session.rpc("lg_essay_queue", { p_status: null, p_limit: 1, p_essay: id });
  if (queue.error) return failed("review.item", queue.error);
  const row = ((queue.data ?? []) as Record<string, unknown>[])[0];
  if (!row) return { ok: true, value: null };
  const item = toQueueItem(row);
  const [task, essays] = await Promise.all([
    session.from("lg_essay_tasks").select(TASK_COLUMNS).eq("id", item.taskId).maybeSingle(),
    session.from("lg_essays").select(ESSAY_COLUMNS).eq("task_id", item.taskId).eq("student_id", item.studentId).order("attempt", { ascending: true }).limit(100),
  ]);
  if (task.error) return failed("review.task", task.error);
  if (essays.error) return failed("review.essays", essays.error);
  const attempts = ((essays.data ?? []) as Record<string, unknown>[]).map(toAttempt);
  const essay = attempts.find((attempt) => attempt.id === id);
  if (!task.data || !essay) return { ok: true, value: null };
  return { ok: true, value: { item, task: toTask(task.data as Record<string, unknown>), essay, history: attempts.filter((attempt) => attempt.attempt < essay.attempt) } };
}
