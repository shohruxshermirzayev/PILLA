/**
 * Bosh sahifa progressi (`public.my_progress()`): bazadan kelgan JSON → modul kartochkasi uchun sonlar. Noma'lum yoki
 * buzilgan qiymat 0 bo'ladi (hech narsa uydirilmaydi); butun javob buzilgan bo'lsa — null (kartochkada progress yo'q).
 */
export const PROGRESS_MODULES = ["pedagogy", "integration", "linguistics", "projects", "practice"] as const;
export type ProgressModule = (typeof PROGRESS_MODULES)[number];

export interface ModuleProgress {
  /** Tarjima kaliti (`Account.home.progress.<key>`) va uning o'zgaruvchilari. */
  key: string;
  values: Record<string, number>;
  /** Chiziq uchun: bajarilgan / jami (jami 0 yoki yo'q bo'lsa chiziq ko'rsatilmaydi). */
  bar: { done: number; total: number } | null;
}

export type MyProgress = Record<ProgressModule, ModuleProgress>;

const record = (value: unknown): Record<string, unknown> => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);
const bar = (done: number, total: number) => (total > 0 ? { done: Math.min(done, total), total } : null);

export function parseMyProgress(raw: unknown): MyProgress | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const data = record(raw);
  const o = record(data.observation);
  const i = record(data.integration);
  const l = record(data.linguistics);
  const p = record(data.projects);
  const a = record(data.practice);
  const observation = { available: count(o.available), submitted: count(o.submitted), graded: count(o.graded) };
  const linguistics = { exercises: count(l.exercises), mastered: count(l.mastered), lectures: count(l.lectures), lecturesDone: count(l.lectures_done) };
  const practice = { entries: count(a.entries), accepted: count(a.entries_accepted), tasks: count(a.tasks_accepted) };
  return {
    pedagogy: { key: "pedagogy", values: observation, bar: bar(observation.submitted, observation.available) },
    integration: { key: "integration", values: { lessons: count(i.lessons), submitted: count(i.submitted), approved: count(i.approved) }, bar: null },
    linguistics: { key: "linguistics", values: linguistics, bar: bar(linguistics.mastered, linguistics.exercises) },
    projects: { key: "projects", values: { projects: count(p.projects), approved: count(p.approved) }, bar: null },
    practice: a.enrolled === true ? { key: a.completed === true ? "practiceCompleted" : "practice", values: practice, bar: null } : { key: "practiceNone", values: {}, bar: null },
  };
}

/**
 * Rivojlanish yo'li (qurt → pilla → kapalak): talaba nechta modulda faol ekaniga qarab. Shaffof qoida, baho emas:
 * faol modul — kamida bitta topshirilgan/o'zlashtirilgan/qabul qilingan ish. 0–1 → qurt, 2–3 → pilla, 4–5 yoki
 * amaliyot yakunlangan → kapalak.
 */
export type GrowthStage = "qurt" | "pilla" | "kapalak";
export const GROWTH_STAGES: readonly GrowthStage[] = ["qurt", "pilla", "kapalak"];

export function growthOf(progress: MyProgress): { stage: GrowthStage; active: number } {
  const v = (module: ProgressModule, key: string) => progress[module].values[key] ?? 0;
  const flags = [
    v("pedagogy", "submitted") > 0,
    v("integration", "submitted") > 0 || v("integration", "approved") > 0,
    v("linguistics", "mastered") > 0 || v("linguistics", "lecturesDone") > 0,
    v("projects", "projects") > 0,
    v("practice", "entries") > 0 || v("practice", "tasks") > 0,
  ];
  const active = flags.filter(Boolean).length;
  const stage: GrowthStage = progress.practice.key === "practiceCompleted" || active >= 4 ? "kapalak" : active >= 2 ? "pilla" : "qurt";
  return { stage, active };
}

/**
 * «Keyingi qadamlar» (bosh sahifa): faqat `my_progress()` sonlaridan — tugallanmagan ish birinchi, keyin yangi imkoniyat.
 * Hech narsa uydirilmaydi: son 0 bo'lsa qadam ko'rsatilmaydi. Muddatlar va baholar bu yerda yo'q (ular modul sahifalarida).
 */
export type NextStepKey = "observationDraft" | "integrationDraft" | "practiceDiary" | "lectures" | "exercises" | "observationNew" | "projectsStart";
export interface NextStep {
  key: NextStepKey;
  count: number;
  href: "/observation" | "/integration" | "/linguistics" | "/projects" | "/practice";
}

export function nextStepsOf(raw: unknown, limit = 4): NextStep[] {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return [];
  const data = record(raw);
  const o = record(data.observation);
  const i = record(data.integration);
  const l = record(data.linguistics);
  const p = record(data.projects);
  const a = record(data.practice);
  const steps: NextStep[] = [];
  const add = (key: NextStepKey, value: number, href: NextStep["href"]) => {
    if (value > 0) steps.push({ key, count: value, href });
  };
  // 1. Boshlangan, lekin topshirilmagan ishlar.
  add("observationDraft", count(o.started) - count(o.submitted), "/observation");
  add("integrationDraft", count(i.lessons) - count(i.submitted), "/integration");
  if (a.enrolled === true && a.completed !== true) add("practiceDiary", 1, "/practice");
  // 2. Hali ochilmagan materiallar.
  add("lectures", count(l.lectures) - count(l.lectures_done), "/linguistics");
  if (count(l.lectures) <= count(l.lectures_done)) add("exercises", count(l.exercises) - count(l.mastered), "/linguistics");
  add("observationNew", count(o.available) - count(o.started), "/observation");
  if (count(p.projects) === 0) add("projectsStart", 1, "/projects");
  return steps.slice(0, limit);
}
