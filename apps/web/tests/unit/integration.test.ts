import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isEditable, isUuid, LIMITS, mapDatabaseError, METHODS, parseLessonForm, splitCompetencies, SUBJECTS, totalMinutes } from "@/lib/integration/shared";

/** I moduli — Fanlararo integratsiya: forma tahlili va bazadagi qoidalar bilan mosligi. */
const MIGRATION = readFileSync(new URL("../../../../supabase/migrations/20261204100000_innovative_lessons.sql", import.meta.url), "utf8");
const sqlList = (name: string) => {
  const body = new RegExp(`function private\\.${name}\\(\\)[\\s\\S]*?array\\[([\\s\\S]*?)\\]`).exec(MIGRATION)![1]!;
  return [...body.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);
};

function form(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) for (const item of Array.isArray(value) ? value : [value]) data.append(name, item);
  return data;
}

const valid = {
  title: "  Tabiat va matematika  ",
  grade: "3",
  subjects: ["mathematics", "natural_science"],
  topic: "Fasllar",
  objective: "O'quvchilar fasllarni sanash orqali kuzatish ko'nikmasini rivojlantiradi.",
  competencies: "Kuzatish\n\n  Hisoblash  \n",
  stages: JSON.stringify([{ title: "Kirish", minutes: 5, activities: "Savol-javob", methods: ["brainstorming"] }]),
  materials: JSON.stringify([{ title: "Darslik", url: "", note: "" }, { title: "Video", url: "https://example.org/v", note: "2-qism" }]),
};

describe("I moduli: ro'yxatlar bazadagi bilan bir xil", () => {
  it("fanlar va metodlar — migratsiyadagi il_subjects / il_methods bilan aynan teng (tartib bilan)", () => {
    expect([...SUBJECTS]).toEqual(sqlList("il_subjects"));
    expect([...METHODS]).toEqual(sqlList("il_methods"));
  });
});

describe("I moduli: reja formasini tahlil qilish", () => {
  it("to'g'ri forma — tozalangan qiymatlar; bo'sh havola null; bo'sh kompetensiya qatorlari tashlanadi", () => {
    const parsed = parseLessonForm(form(valid));
    expect(parsed).toEqual({
      ok: true,
      value: {
        title: "Tabiat va matematika",
        grade: 3,
        subjects: ["mathematics", "natural_science"],
        topic: "Fasllar",
        objective: valid.objective,
        competencies: ["Kuzatish", "Hisoblash"],
        stages: [{ title: "Kirish", minutes: 5, activities: "Savol-javob", methods: ["brainstorming"] }],
        materials: [
          { title: "Darslik", url: null, note: "" },
          { title: "Video", url: "https://example.org/v", note: "2-qism" },
        ],
      },
    });
  });

  it.each([
    ["title", { title: "ab" }],
    ["grade", { grade: "12" }],
    ["subjects", { subjects: ["mathematics"] }],
    ["subjects", { subjects: ["mathematics", "mathematics"] }],
    ["subjects", { subjects: ["mathematics", "astrology"] }],
    ["subjects", { subjects: ["mathematics", "music", "history", "geography", "reading", "fine_arts"] }],
    ["competencies", { competencies: "x".repeat(LIMITS.competency + 1) }],
    ["stages", { stages: JSON.stringify([{ title: "", minutes: 5, activities: "", methods: [] }]) }],
    ["stages", { stages: JSON.stringify([{ title: "A", minutes: 91, activities: "", methods: [] }]) }],
    ["stages", { stages: JSON.stringify([{ title: "A", minutes: 5, activities: "", methods: ["magic"] }]) }],
    ["stages", { stages: JSON.stringify([{ title: "A", minutes: 5, activities: "", methods: [], extra: 1 }]) }],
    ["stages", { stages: "{buzilgan" }],
    ["materials", { materials: JSON.stringify([{ title: "X", url: "javascript:alert(1)", note: "" }]) }],
    ["materials", { materials: JSON.stringify([{ title: "", url: null, note: "" }]) }],
  ])("noto'g'ri qiymat — birinchi xato maydon: %s", (field, overrides) => {
    expect(parseLessonForm(form({ ...valid, ...overrides }))).toEqual({ ok: false, field });
  });

  it("bosqich va material bo'lmasa ham qoralama sifatida qabul qilinadi (topshirish shartini baza tekshiradi)", () => {
    const parsed = parseLessonForm(form({ ...valid, stages: "", materials: "", objective: "" }));
    expect(parsed.ok && parsed.value.stages).toEqual([]);
  });
});

describe("I moduli: yordamchilar", () => {
  it("kompetensiyalar qatorma-qator, jami daqiqa, tahrirlash holati, UUID", () => {
    expect(splitCompetencies("a\r\n\n b ")).toEqual(["a", "b"]);
    expect(totalMinutes([{ minutes: 5 }, { minutes: 20 }, { minutes: Number.NaN }])).toBe(25);
    expect(["draft", "returned"].every((status) => isEditable(status as never))).toBe(true);
    expect(["submitted", "approved"].some((status) => isEditable(status as never))).toBe(false);
    expect(isUuid("11111111-2222-4333-8444-555555555555")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
  });

  it("baza xato kodlari interfeys xatolariga: topilmadi, holat, eskirgan, noto'g'ri, boshqa", () => {
    expect(mapDatabaseError("PL001")).toBe("notFound");
    expect(mapDatabaseError("42501")).toBe("notFound");
    expect(mapDatabaseError("PL002")).toBe("invalidState");
    expect(mapDatabaseError("PL002", "stale")).toBe("stale");
    expect(mapDatabaseError("22023", "stages")).toBe("invalid");
    expect(mapDatabaseError("23514")).toBe("invalid");
    expect(mapDatabaseError("XX000")).toBe("failed");
    expect(mapDatabaseError(undefined)).toBe("failed");
  });
});
