import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isSection, mapDatabaseError, paragraphs, parseAnswer, parseExerciseForm, parseLectureForm, SECTIONS, SOURCE_TYPES } from "@/lib/linguistics/shared";

/** L moduli: forma tahlili va yordamchilar. Ro'yxatlar migratsiyadagi bilan aynan teng bo'lishi shart. */
const form = (entries: [string, string][]) => {
  const data = new FormData();
  for (const [key, value] of entries) data.append(key, value);
  return data;
};
const BASE: [string, string][] = [
  ["section", "phonetics"],
  ["kind", "single"],
  ["prompt", "Qaysi tovush unli?"],
  ["option", "b"],
  ["option", "o"],
  ["option", "k"],
  ["correct", "1"],
  ["explanation", "«o» — unli."],
  ["difficulty", "1"],
  ["source_type", "expert"],
  ["source_ref", ""],
];
/** Standart mashq formasi: `drop` — standart qiymatlardan olib tashlanadigan kalitlar, `overrides` — keyin qo'shiladi. */
const exercise = (overrides: [string, string][] = [], drop: string[] = []) => form([...BASE.filter(([key]) => !drop.includes(key)), ...overrides]);

describe("L moduli: ro'yxatlar migratsiya bilan bir xil", () => {
  const sql = readFileSync(path.join(__dirname, "../../../../supabase/migrations/20261205100000_linguistic_knowledge.sql"), "utf8");
  const list = (fn: string) => [...sql.match(new RegExp(`function private\\.${fn}\\(\\)[\\s\\S]*?array\\[([^\\]]+)\\]`))![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  it("bo'limlar", () => expect(list("lg_sections")).toEqual([...SECTIONS]));
  it("manba turlari", () => expect(list("lg_source_types")).toEqual([...SOURCE_TYPES]));
});

describe("L moduli: ma'ruza formasi", () => {
  it("to'g'ri qiymatlar", () => {
    expect(parseLectureForm(form([["section", "syntax"], ["title", " Gap "], ["body", "Matn"], ["position", "3"]]))).toEqual({
      ok: true,
      value: { section: "syntax", title: "Gap", body: "Matn", position: 3 },
    });
  });
  it("noto'g'ri bo'lim, qisqa nom, bo'sh matn, tartib chegarasi", () => {
    expect(parseLectureForm(form([["section", "grammar"], ["title", "Gap"], ["body", "x"]]))).toEqual({ ok: false, field: "section" });
    expect(parseLectureForm(form([["section", "syntax"], ["title", "ab"], ["body", "x"]]))).toEqual({ ok: false, field: "title" });
    expect(parseLectureForm(form([["section", "syntax"], ["title", "Gap"], ["body", "   "]]))).toEqual({ ok: false, field: "body" });
    expect(parseLectureForm(form([["section", "syntax"], ["title", "Gap"], ["body", "x"], ["position", "1000"]]))).toEqual({ ok: false, field: "position" });
  });
});

describe("L moduli: mashq formasi", () => {
  it("bitta to'g'ri javob", () => {
    const parsed = parseExerciseForm(exercise());
    expect(parsed.ok && parsed.value).toMatchObject({ kind: "single", options: ["b", "o", "k"], answer: 1, difficulty: 1, sourceType: "expert" });
  });
  it("bir nechta to'g'ri javob — takrorsiz va tartiblangan", () => {
    const parsed = parseExerciseForm(exercise([["kind", "multiple"], ["correct", "2"], ["correct", "1"]], ["kind", "correct"]));
    expect(parsed.ok && parsed.value.answer).toEqual([1, 2]);
  });
  it("matnli javob — qabul qilinadigan javoblar qatorma-qator, variantlar yo'q", () => {
    const parsed = parseExerciseForm(exercise([["kind", "text"], ["accepted", "ot\n\n ot turkumi \n"]], ["kind", "option", "correct"]));
    expect(parsed.ok && parsed.value).toMatchObject({ kind: "text", options: [], answer: ["ot", "ot turkumi"] });
  });
  it("xato maydon nomi bilan", () => {
    expect(parseExerciseForm(exercise([], ["correct"]))).toEqual({ ok: false, field: "answer" });
    expect(parseExerciseForm(exercise([["correct", "2"]]))).toEqual({ ok: false, field: "answer" });
    expect(parseExerciseForm(exercise([["option", ""]]))).toEqual({ ok: false, field: "options" });
    expect(parseExerciseForm(exercise([["difficulty", "4"]], ["difficulty"]))).toEqual({ ok: false, field: "difficulty" });
    expect(parseExerciseForm(exercise([["source_type", "bmba_official"]], ["source_type"]))).toEqual({ ok: false, field: "source_type" });
    expect(parseExerciseForm(exercise([["source_type", "official_open"]], ["source_type"]))).toEqual({ ok: false, field: "source_ref" });
    expect(parseExerciseForm(exercise([["kind", "text"], ["accepted", ""]], ["kind", "option", "correct"]))).toEqual({ ok: false, field: "answer" });
  });
});

describe("L moduli: talaba javobi va yordamchilar", () => {
  it("javob shakli turga mos", () => {
    expect(parseAnswer("single", form([["answer", "2"]]), 3)).toBe(2);
    expect(parseAnswer("single", form([["answer", "3"]]), 3)).toBeNull();
    expect(parseAnswer("multiple", form([["answer", "2"], ["answer", "0"], ["answer", "2"]]), 3)).toEqual([0, 2]);
    expect(parseAnswer("multiple", form([]), 3)).toBeNull();
    expect(parseAnswer("text", form([["answer", "  ot "]]), 0)).toBe("ot");
    expect(parseAnswer("text", form([["answer", "   "]]), 0)).toBeNull();
  });
  it("xatboshilar bo'sh qator bilan ajratiladi", () => {
    expect(paragraphs("Birinchi.\nDavomi.\n\n\nIkkinchi.")).toEqual(["Birinchi.\nDavomi.", "Ikkinchi."]);
  });
  it("baza xato kodlari", () => {
    expect(mapDatabaseError("PL001")).toBe("notFound");
    expect(mapDatabaseError("PL002", "stale")).toBe("stale");
    expect(mapDatabaseError("PL002", "rate")).toBe("rate");
    expect(mapDatabaseError("PL002")).toBe("invalidState");
    expect(mapDatabaseError("22023", "prompt")).toBe("invalid");
    expect(mapDatabaseError("XX000")).toBe("failed");
    expect(isSection("punctuation")).toBe(true);
    expect(isSection("grammar")).toBe(false);
  });
});
