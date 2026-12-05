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
