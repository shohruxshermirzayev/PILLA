import { describe, expect, it } from "vitest";
import { growthOf, nextStepsOf, parseMyProgress } from "@/lib/progress-shared";

/** Bosh sahifa progressi: `public.my_progress()` javobi → modul kartochkasi. Buzilgan qiymat 0, hech narsa uydirilmaydi. */
const raw = {
  observation: { available: 4, started: 3, submitted: 2, graded: 1 },
  integration: { lessons: 3, submitted: 2, approved: 1 },
  linguistics: { exercises: 10, mastered: 7, lectures: 5, lectures_done: 2 },
  projects: { projects: 2, approved: 1 },
  practice: { enrolled: true, completed: false, entries: 6, entries_accepted: 4, tasks_accepted: 2 },
};

describe("parseMyProgress", () => {
  it("beshala modul: sonlar va chiziq (faqat jami bor joyda)", () => {
    const p = parseMyProgress(raw)!;
    expect(p.pedagogy).toEqual({ key: "pedagogy", values: { available: 4, submitted: 2, graded: 1 }, bar: { done: 2, total: 4 } });
    expect(p.integration).toEqual({ key: "integration", values: { lessons: 3, submitted: 2, approved: 1 }, bar: null });
    expect(p.linguistics).toEqual({ key: "linguistics", values: { exercises: 10, mastered: 7, lectures: 5, lecturesDone: 2 }, bar: { done: 7, total: 10 } });
    expect(p.projects).toEqual({ key: "projects", values: { projects: 2, approved: 1 }, bar: null });
    expect(p.practice).toEqual({ key: "practice", values: { entries: 6, accepted: 4, tasks: 2 }, bar: null });
  });

  it("amaliyot: biriktirilmagan va yakunlangan holatlar", () => {
    expect(parseMyProgress({ ...raw, practice: { enrolled: false } })!.practice).toEqual({ key: "practiceNone", values: {}, bar: null });
    expect(parseMyProgress({ ...raw, practice: { ...raw.practice, completed: true } })!.practice.key).toBe("practiceCompleted");
    expect(parseMyProgress({ ...raw, practice: undefined })!.practice.key).toBe("practiceNone");
  });

  it("jami 0 — chiziq yo'q; bajarilgan jamidan oshmaydi; noto'g'ri son 0 bo'ladi", () => {
    const p = parseMyProgress({ ...raw, observation: { available: 0, submitted: 0 }, linguistics: { exercises: 3, mastered: 9, lectures: "x", lectures_done: -2 } })!;
    expect(p.pedagogy.bar).toBeNull();
    expect(p.linguistics.bar).toEqual({ done: 3, total: 3 });
    expect(p.linguistics.values).toMatchObject({ lectures: 0, lecturesDone: 0 });
  });

  it("null (faol emas / MFA) yoki buzilgan javob — progress ko'rsatilmaydi", () => {
    expect(parseMyProgress(null)).toBeNull();
    expect(parseMyProgress("x")).toBeNull();
    expect(parseMyProgress([1, 2])).toBeNull();
    expect(parseMyProgress({})!.projects.values).toEqual({ projects: 0, approved: 0 });
  });
});

describe("rivojlanish yo'li (qurt → pilla → kapalak)", () => {
  const raw = (over: Record<string, unknown> = {}) => ({
    observation: { available: 3, submitted: 0, graded: 0 },
    integration: { lessons: 2, submitted: 0, approved: 0 },
    linguistics: { exercises: 10, mastered: 0, lectures: 4, lectures_done: 0 },
    projects: { projects: 0, approved: 0 },
    practice: { enrolled: false },
    ...over,
  });

  it("faol modullar soniga qarab; ochiq, lekin boshlanmagan modul hisoblanmaydi", () => {
    expect(growthOf(parseMyProgress(raw())!)).toEqual({ stage: "qurt", active: 0 });
    expect(growthOf(parseMyProgress(raw({ observation: { available: 3, submitted: 1 } }))!)).toEqual({ stage: "qurt", active: 1 });
    expect(growthOf(parseMyProgress(raw({ observation: { submitted: 1 }, linguistics: { lectures_done: 2 } }))!)).toEqual({ stage: "pilla", active: 2 });
    expect(
      growthOf(parseMyProgress(raw({ observation: { submitted: 1 }, linguistics: { mastered: 1 }, projects: { projects: 1 }, integration: { approved: 1 } }))!),
    ).toEqual({ stage: "kapalak", active: 4 });
  });

  it("amaliyot yakunlangan bo'lsa — kapalak", () => {
    expect(growthOf(parseMyProgress(raw({ practice: { enrolled: true, completed: true, entries: 0 } }))!).stage).toBe("kapalak");
    expect(growthOf(parseMyProgress(raw({ practice: { enrolled: true, entries: 3 } }))!)).toEqual({ stage: "qurt", active: 1 });
  });
});

describe("nextStepsOf — keyingi qadamlar faqat haqiqiy sonlardan", () => {
  it("tugallanmagan ishlar birinchi, keyin yangi materiallar; ko'pi bilan 4 ta", () => {
    expect(nextStepsOf(raw)).toEqual([
      { key: "observationDraft", count: 1, href: "/observation" },
      { key: "integrationDraft", count: 1, href: "/integration" },
      { key: "practiceDiary", count: 1, href: "/practice" },
      { key: "lectures", count: 3, href: "/linguistics" },
    ]);
    expect(nextStepsOf(raw, 10).map((step) => step.key)).toEqual([
      "observationDraft",
      "integrationDraft",
      "practiceDiary",
      "lectures",
      "observationNew",
    ]);
  });

  it("ma'ruzalar o'qilgach — mashqlar; loyiha yo'q — «loyiha boshlang»; amaliyot yakunlangan — qadam yo'q", () => {
    const steps = nextStepsOf({
      ...raw,
      observation: { available: 2, started: 2, submitted: 2 },
      integration: { lessons: 1, submitted: 1 },
      linguistics: { exercises: 10, mastered: 7, lectures: 5, lectures_done: 5 },
      projects: { projects: 0 },
      practice: { enrolled: true, completed: true },
    });
    expect(steps).toEqual([
      { key: "exercises", count: 3, href: "/linguistics" },
      { key: "projectsStart", count: 1, href: "/projects" },
    ]);
  });

  it("hammasi bajarilgan yoki javob yo'q/buzilgan — bo'sh ro'yxat (uydirilgan vazifa yo'q)", () => {
    const done = {
      observation: { available: 1, started: 1, submitted: 1 },
      integration: { lessons: 0, submitted: 0 },
      linguistics: { exercises: 2, mastered: 2, lectures: 1, lectures_done: 1 },
      projects: { projects: 1 },
      practice: { enrolled: false },
    };
    expect(nextStepsOf(done)).toEqual([]);
    expect(nextStepsOf(null)).toEqual([]);
    expect(nextStepsOf("x")).toEqual([]);
    expect(nextStepsOf({ observation: { started: -5, submitted: "x" }, projects: { projects: 3 } })).toEqual([]);
  });
});
