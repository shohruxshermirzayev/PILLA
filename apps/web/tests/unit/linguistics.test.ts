import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  answerText,
  AUDIENCES,
  buildMatching,
  isSection,
  KINDS,
  mapDatabaseError,
  normalizeAnswer,
  paragraphs,
  parseAnswer,
  parseExerciseForm,
  parseLectureBody,
  parseLectureForm,
  parseTestForm,
  SECTIONS,
  SOURCE_TYPES,
  splitMatching,
  TEST_PURPOSES,
} from "@/lib/linguistics/shared";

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
  const l2 = readFileSync(path.join(__dirname, "../../../../supabase/migrations/20261205110000_linguistic_tests.sql"), "utf8");
  const check = (name: string) => [...l2.match(new RegExp(`constraint ${name} check \\([a-z_]+ in \\(([^)]+)\\)`))![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  it("mashq turlari, qo'llanish doirasi va sinov maqsadlari (L-2)", () => {
    expect(check("lg_exercises_kind")).toEqual([...KINDS]);
    expect(check("lg_exercises_audience")).toEqual([...AUDIENCES]);
    expect(check("lg_tests_purpose")).toEqual([...TEST_PURPOSES]);
  });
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
    expect(["in_test", "once", "expired", "submitted", "items", "attempts"].map((hint) => mapDatabaseError("PL002", hint))).toEqual(["inTest", "once", "expired", "submitted", "itemsState", "attempts"]);
    expect(mapDatabaseError("PL002", "boshqa")).toBe("invalidState");
    expect(isSection("punctuation")).toBe(true);
    expect(isSection("grammar")).toBe(false);
  });
});

describe("L-2: moslashtirish mashqi", () => {
  const pairs = [
    { left: "kitob", right: "ot" },
    { left: "yugurmoq", right: "fe'l" },
    { left: "daftar", right: "ot" },
  ];
  it("o'ng ustun takrorsiz va alifbo tartibida, kalit — indekslar; muharrir uchun teskari amal", () => {
    const built = buildMatching(pairs, ["sifat", "ot"]);
    expect(built).toEqual({ options: { left: ["kitob", "yugurmoq", "daftar"], right: ["fe'l", "ot", "sifat"] }, answer: [1, 0, 1] });
    expect(splitMatching(built.options, built.answer)).toEqual({ pairs, distractors: ["sifat"] });
  });
  it("forma: juftliklar va ortiqcha javoblar; xato — `options` maydoni", () => {
    const formOf = (entries: [string, string][]) => exercise([["kind", "matching"], ...entries], ["kind", "option", "correct"]);
    const parsed = parseExerciseForm(formOf([...pairs.flatMap((pair): [string, string][] => [["pair_left", pair.left], ["pair_right", pair.right]]), ["distractors", "sifat\n\n"]]));
    expect(parsed.ok && parsed.value).toMatchObject({ kind: "matching", options: { left: ["kitob", "yugurmoq", "daftar"], right: ["fe'l", "ot", "sifat"] }, answer: [1, 0, 1], audience: "practice" });
    expect(parseExerciseForm(formOf([["pair_left", "kitob"], ["pair_right", "ot"]]))).toEqual({ ok: false, field: "options" });
    expect(parseExerciseForm(formOf([["pair_left", "kitob"], ["pair_right", "ot"], ["pair_left", "daftar"], ["pair_right", "ot"]]))).toEqual({ ok: false, field: "options" });
    expect(parseExerciseForm(formOf([["pair_left", "kitob"], ["pair_right", ""], ["pair_left", "daftar"], ["pair_right", "ot"]]))).toEqual({ ok: false, field: "options" });
  });
  it("talaba javobi: har bir band tanlangan bo'lishi shart; javob matni juftliklar bilan", () => {
    expect(parseAnswer("matching", form([["answer", "1"], ["answer", "0"], ["answer", "1"]]), 2, 3)).toEqual([1, 0, 1]);
    expect(parseAnswer("matching", form([["answer", "1"], ["answer", ""], ["answer", "1"]]), 2, 3)).toBeNull();
    expect(parseAnswer("matching", form([["answer", "1"], ["answer", "2"], ["answer", "1"]]), 2, 3)).toBeNull();
    const shape = { kind: "matching" as const, options: [], match: { left: ["kitob", "yugurmoq"], right: ["fe'l", "ot"] } };
    expect(answerText(shape, [1, 0])).toBe("kitob → ot; yugurmoq → fe'l");
    expect(answerText(shape, [1, null])).toBe("kitob → ot; yugurmoq → —");
  });
});

describe("L-2: sinov ijrochisi javoblari va sinov formasi", () => {
  it("xom javob bazaga yuboriladigan shaklga keltiriladi yoki to'liq bo'lmasa null", () => {
    expect(normalizeAnswer("single", 2, { options: 3 })).toBe(2);
    expect(normalizeAnswer("single", 3, { options: 3 })).toBeNull();
    expect(normalizeAnswer("single", null, { options: 3 })).toBeNull();
    expect(normalizeAnswer("multiple", [2, 0, 2], { options: 3 })).toEqual([0, 2]);
    expect(normalizeAnswer("multiple", [], { options: 3 })).toBeNull();
    expect(normalizeAnswer("text", "  ot ", { options: 0 })).toBe("ot");
    expect(normalizeAnswer("text", "x".repeat(201), { options: 0 })).toBeNull();
    expect(normalizeAnswer("matching", [1, null], { options: 2, left: 2 })).toBeNull();
    expect(normalizeAnswer("matching", [1, 0], { options: 2, left: 2 })).toEqual([1, 0]);
  });
  const ID_A = "6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b";
  const ID_B = "0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d";
  it("sinov formasi: maqsad, ixtiyoriy vaqt chegarasi, takrorsiz savollar", () => {
    expect(parseTestForm(form([["title", " Diagnostika "], ["purpose", "diagnostic"], ["time_limit", ""], ["item", ID_A], ["item", ID_B]]))).toEqual({
      ok: true,
      value: { title: "Diagnostika", description: "", purpose: "diagnostic", timeLimit: null, items: [ID_A, ID_B] },
    });
    expect(parseTestForm(form([["title", "Sinov"], ["purpose", "pre"], ["time_limit", "45"]]))).toMatchObject({ ok: true, value: { timeLimit: 45, items: [] } });
    expect(parseTestForm(form([["title", "ab"], ["purpose", "pre"]]))).toEqual({ ok: false, field: "title" });
    expect(parseTestForm(form([["title", "Sinov"], ["purpose", "final"]]))).toEqual({ ok: false, field: "purpose" });
    expect(parseTestForm(form([["title", "Sinov"], ["purpose", "pre"], ["time_limit", "301"]]))).toEqual({ ok: false, field: "time_limit" });
    expect(parseTestForm(form([["title", "Sinov"], ["purpose", "pre"], ["item", ID_A], ["item", ID_A]]))).toEqual({ ok: false, field: "items" });
    expect(parseTestForm(form([["title", "Sinov"], ["purpose", "pre"], ["item", "1"]]))).toEqual({ ok: false, field: "items" });
  });
});

describe("L-2: ma'ruza belgilari", () => {
  it("sarlavha, algoritm qadamlari, ro'yxat, jadval (ajratuvchi qator tashlanadi) va ishlangan misol", () => {
    const body = [
      "## Unlilar tasnifi",
      "Unli tovushlar oltita.",
      "Davomi shu xatboshida.",
      "1. So'zni bo'g'inga ajrating.",
      "2) Har bo'g'indagi unlini toping.",
      "- a, o — quyi keng",
      "- i, u — yuqori tor",
      "| Unli | Til holati |",
      "|---|---|",
      "| i | old |",
      "| u |",
      "> «Kitob»: ki-tob — ikki bo'g'in.",
      "> Unlilar: i, o.",
      "",
      "Oxirgi xatboshi.",
    ].join("\n");
    expect(parseLectureBody(body)).toEqual([
      { type: "heading", text: "Unlilar tasnifi" },
      { type: "paragraph", text: "Unli tovushlar oltita.\nDavomi shu xatboshida." },
      { type: "list", ordered: true, items: ["So'zni bo'g'inga ajrating.", "Har bo'g'indagi unlini toping."] },
      { type: "list", ordered: false, items: ["a, o — quyi keng", "i, u — yuqori tor"] },
      { type: "table", header: ["Unli", "Til holati"], rows: [["i", "old"], ["u", ""]] },
      { type: "example", text: "«Kitob»: ki-tob — ikki bo'g'in.\nUnlilar: i, o." },
      { type: "paragraph", text: "Oxirgi xatboshi." },
    ]);
  });
  it("belgisiz eski matn avvalgidek xatboshilarga bo'linadi; HTML matn sifatida qoladi", () => {
    expect(parseLectureBody("Birinchi.\nDavomi.\n\n\nIkkinchi.")).toEqual(paragraphs("Birinchi.\nDavomi.\n\n\nIkkinchi.").map((text) => ({ type: "paragraph", text })));
    expect(parseLectureBody("<script>alert(1)</script>")).toEqual([{ type: "paragraph", text: "<script>alert(1)</script>" }]);
    expect(parseLectureBody("2024. yil — yangi tahrir")).toEqual([{ type: "paragraph", text: "2024. yil — yangi tahrir" }]);
  });
});
