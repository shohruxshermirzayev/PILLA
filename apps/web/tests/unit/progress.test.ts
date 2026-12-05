import { describe, expect, it } from "vitest";
import { parseMyProgress } from "@/lib/progress-shared";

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
