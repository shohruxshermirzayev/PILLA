import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  answerText,
  AUDIENCES,
  buildMatching,
  buildOrdering,
  countBlanks,
  displayPrompt,
  fillKeyText,
  optionCount,
  parseFillKey,
  parseWordsMarkup,
  splitOrdering,
  wordsMarkup,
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
  SECTION_CODE_PATTERN,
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

const LECTURE: [string, string][] = [
  ["section", "alphabet"],
  ["title", "Alifbo tarixi"],
  ["body", "Matn."],
  ["position", "1"],
];

describe("L moduli: ro'yxatlar migratsiya bilan bir xil", () => {
  const sql = readFileSync(path.join(__dirname, "../../../../supabase/migrations/20261205100000_linguistic_knowledge.sql"), "utf8");
  const list = (fn: string) => [...sql.match(new RegExp(`function private\\.${fn}\\(\\)[\\s\\S]*?array\\[([^\\]]+)\\]`))![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  it("manba turlari", () => expect(list("lg_source_types")).toEqual([...SOURCE_TYPES]));
  const l2 = readFileSync(path.join(__dirname, "../../../../supabase/migrations/20261205110000_linguistic_tests.sql"), "utf8");
  const check = (name: string) => [...l2.match(new RegExp(`constraint ${name} check \\([a-z_]+ in \\(([^)]+)\\)`))![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  it("mashq turlari, qo'llanish doirasi va sinov maqsadlari (L-2)", () => {
    expect(check("lg_exercises_audience")).toEqual([...AUDIENCES]);
    expect(check("lg_tests_purpose")).toEqual([...TEST_PURPOSES]);
  });
  // L-3 bo'limlar ro'yxatini (11 ta) va mashq turlarini (7 ta) qayta belgilaydi — eng oxirgi ta'rif amal qiladi.
  const l3 = readFileSync(path.join(__dirname, "../../../../supabase/migrations/20261205120000_linguistic_topics.sql"), "utf8");
  // D-76: bo'limlar bazada (`lg_sections`) — L-3 dagi 11 bo'lim aynan shu tartibda ko'chirilgan, kod shakli bir xil.
  const d76 = readFileSync(path.join(__dirname, "../../../../supabase/migrations/20261210100000_linguistic_admin_content.sql"), "utf8");
  it("bo'limlar va mashq turlari (L-3 → D-76)", () => {
    const sections = [...l3.match(/function private\.lg_sections\(\)[\s\S]*?array\[([^\]]+)\]/)![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    const seeded = [...d76.match(/insert into public\.lg_sections \(code, position, title\) values([\s\S]*?);\n/)![1]!.matchAll(/\('([a-z_]+)', (\d+),/g)];
    expect(sections).toHaveLength(11);
    expect(seeded.map((m) => m[1])).toEqual(sections);
    expect(seeded.map((m) => Number(m[2]))).toEqual(sections.map((_, index) => index + 1));
    for (const code of sections) expect(isSection(code), code).toBe(true);
    // Kod shakli bazadagi CHECK bilan aynan bir xil.
    expect(d76.match(/code text primary key constraint lg_sections_code check \(code ~ '([^']+)'\)/)![1]).toBe(SECTION_CODE_PATTERN.source);
    const kinds = [...l3.match(/add constraint lg_exercises_kind check \(kind in \(([^)]+)\)/)![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(kinds).toEqual([...KINDS]);
  });
  it("kod shakli baza bilan bir xil (L-3)", () => {
    const pattern = l3.match(/function private\.lg_code_valid[\s\S]*?~ '([^']+)'/)![1]!;
    const db = new RegExp(pattern);
    for (const code of ["L-01-03", "L-01-03-Q05", "DIAG-Q12", "A1", "l-01", "L 01", "-L01", "L", `L${"0".repeat(40)}`]) {
      expect(parseLectureForm(form([...LECTURE, ["code", code]])).ok, code).toBe(db.test(code) && code.length <= 40);
    }
  });
});

describe("L moduli: ma'ruza formasi", () => {
  it("to'g'ri qiymatlar", () => {
    expect(parseLectureForm(form([["section", "syntax"], ["title", " Gap "], ["body", "Matn"], ["position", "3"]]))).toEqual({
      ok: true,
      // L-3: mavzu maydonlari standart qiymatlar bilan (maqsad bo'sh, manba — ekspert, kod yo'q).
      value: { section: "syntax", title: "Gap", body: "Matn", position: 3, objective: "", sourceType: "expert", sourceRef: "", code: null, parent: null },
    });
  });
  it("noto'g'ri bo'lim, qisqa nom, bo'sh matn, tartib chegarasi", () => {
    // Bo'lim kodi shakli tekshiriladi (bo'lim mavjudligini baza tekshiradi).
    expect(parseLectureForm(form([["section", "Grammar"], ["title", "Gap"], ["body", "x"]]))).toEqual({ ok: false, field: "section" });
    expect(parseLectureForm(form([["section", "1grammar"], ["title", "Gap"], ["body", "x"]]))).toEqual({ ok: false, field: "section" });
    expect(parseLectureForm(form([["title", "Gap"], ["body", "x"]]))).toEqual({ ok: false, field: "section" });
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
    // Yangi bo'lim kodi (Admin qo'shgan) ham to'g'ri; noto'g'ri shakl — yo'q.
    expect(isSection("grammar")).toBe(true);
    for (const bad of ["Grammar", "g", "1abc", "ab-c", "ab c", "", `a${"b".repeat(40)}`, null, 3]) expect(isSection(bad), String(bad)).toBe(false);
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
      // L-3: doira ko'rsatilmasa — umumiy nazorat.
      value: { title: "Diagnostika", description: "", purpose: "diagnostic", timeLimit: null, items: [ID_A, ID_B], section: null, lecture: null, code: null },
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

describe("L-3: mavzu maydonlari", () => {
  it("maqsad, manba va kod; kod bo'sh bo'lsa null; rasmiy manbada havola majburiy", () => {
    const parsed = parseLectureForm(form([...LECTURE, ["objective", " Maqsad. "], ["source_type", "ai"], ["source_ref", ""], ["code", "L-01-01"]]));
    expect(parsed).toEqual({
      ok: true,
      value: { section: "alphabet", title: "Alifbo tarixi", body: "Matn.", position: 1, objective: "Maqsad.", sourceType: "ai", sourceRef: "", code: "L-01-01", parent: null },
    });
    // Kichik mavzu: ota — uuid (mavjudligi va bo'limi bazada tekshiriladi); noto'g'ri shakl — `parent` xatosi.
    const parent = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
    const child = parseLectureForm(form([...LECTURE, ["parent", parent]]));
    expect(child.ok && child.value.parent).toBe(parent);
    expect(parseLectureForm(form([...LECTURE, ["parent", "ota"]]))).toEqual({ ok: false, field: "parent" });
    const plain = parseLectureForm(form(LECTURE));
    expect(plain.ok && plain.value.sourceType).toBe("expert");
    expect(plain.ok && plain.value.code).toBeNull();
    expect(parseLectureForm(form([...LECTURE, ["source_type", "official_open"]]))).toEqual({ ok: false, field: "source_ref" });
    expect(parseLectureForm(form([...LECTURE, ["objective", "x".repeat(1001)]]))).toEqual({ ok: false, field: "objective" });
    expect(parseLectureForm(form([...LECTURE, ["code", "l-01"]]))).toEqual({ ok: false, field: "code" });
  });
  it("mashq mavzuga bog'lanadi; noto'g'ri id — `lecture` xatosi", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const parsed = parseExerciseForm(exercise([["lecture", id], ["code", "L-02-01-Q01"]]));
    expect(parsed.ok && parsed.value.lecture).toBe(id);
    expect(parsed.ok && parsed.value.code).toBe("L-02-01-Q01");
    expect(parseExerciseForm(exercise([["lecture", "x"]]))).toEqual({ ok: false, field: "lecture" });
  });
  it("sinov doirasi: umumiy, bo'lim, mavzu", () => {
    const base: [string, string][] = [["title", "Sinov"], ["purpose", "practice"]];
    const general = parseTestForm(form(base));
    expect(general.ok && [general.value.section, general.value.lecture, general.value.code]).toEqual([null, null, null]);
    const scoped = parseTestForm(form([...base, ["section", "syntax"], ["lecture", "11111111-1111-4111-8111-111111111111"], ["code", "L-08-T01"]]));
    expect(scoped.ok && [scoped.value.section, scoped.value.lecture, scoped.value.code]).toEqual(["syntax", "11111111-1111-4111-8111-111111111111", "L-08-T01"]);
    expect(parseTestForm(form([...base, ["section", "x"]]))).toEqual({ ok: false, field: "section" });
    expect(parseTestForm(form([...base, ["lecture", "x"]]))).toEqual({ ok: false, field: "lecture" });
  });
});

describe("L-3: tartiblash mashqi", () => {
  const items = ["Men", "kitob", "o'qidim", "kecha"];
  it("aralash tartib barqaror, to'g'ri tartibga teng emas; kalit orqali to'g'ri tartib tiklanadi", () => {
    const built = buildOrdering(items);
    expect(buildOrdering(items)).toEqual(built);
    expect(built.options).not.toEqual(items);
    expect([...built.options].sort()).toEqual([...items].sort());
    expect(built.answer.map((index) => built.options[index])).toEqual(items);
    expect(splitOrdering(built.options, built.answer)).toEqual(items);
  });
  it("forma: qatorma-qator; 2–12 bo'lak", () => {
    const parsed = parseExerciseForm(exercise([["kind", "ordering"], ["ordering", items.join("\n")]], ["kind", "option", "correct"]));
    expect(parsed.ok && parsed.value.options).toEqual(buildOrdering(items).options);
    expect(parseExerciseForm(exercise([["kind", "ordering"], ["ordering", "yolg'iz"]], ["kind", "option", "correct"]))).toEqual({ ok: false, field: "options" });
  });
  it("talaba javobi — to'liq va takrorsiz tartib; javob matni bo'laklar ketma-ketligi", () => {
    expect(normalizeAnswer("ordering", ["2", "0", "1"], { options: 3 })).toEqual([2, 0, 1]);
    expect(normalizeAnswer("ordering", [0, 0, 1], { options: 3 })).toBeNull();
    expect(normalizeAnswer("ordering", [0, 1], { options: 3 })).toBeNull();
    expect(answerText({ kind: "ordering", options: ["b", "a"], match: null }, [1, 0])).toBe("a b");
  });
});

describe("L-3: so'z belgilash mashqi", () => {
  it("yulduzcha belgisi: so'zlar va belgilanganlar indeksi; teskari amal", () => {
    const parsed = parseWordsMarkup("Bolalar  *maktabga* bordi va *kitob* o'qidi.");
    expect(parsed).toEqual({ tokens: ["Bolalar", "maktabga", "bordi", "va", "kitob", "o'qidi."], marked: [1, 4] });
    expect(wordsMarkup(parsed.tokens, parsed.marked)).toBe("Bolalar *maktabga* bordi va *kitob* o'qidi.");
  });
  it("forma: belgilangan so'z bo'lmasa — `answer` xatosi", () => {
    const ok = parseExerciseForm(exercise([["kind", "words"], ["words", "Men *kitob* o'qidim"]], ["kind", "option", "correct"]));
    expect(ok.ok && [ok.value.options, ok.value.answer]).toEqual([["Men", "kitob", "o'qidim"], [1]]);
    expect(parseExerciseForm(exercise([["kind", "words"], ["words", "Men kitob o'qidim"]], ["kind", "option", "correct"]))).toEqual({ ok: false, field: "answer" });
  });
  it("talaba javobi — takrorsiz, tartiblangan indekslar", () => {
    expect(normalizeAnswer("words", ["4", "1", "4"], { options: 6 })).toEqual([1, 4]);
    expect(normalizeAnswer("words", [], { options: 6 })).toBeNull();
    expect(answerText({ kind: "words", options: ["a", "b", "c"], match: null }, [0, 2])).toBe("a; c");
  });
});

describe("L-3: bo'sh joyni to'ldirish mashqi", () => {
  it("bo'sh joylar soni va raqamlangan ko'rinish", () => {
    expect(countBlanks("Kitob___ o'qidim, daftar___ yozdim. __ emas")).toBe(2);
    expect(displayPrompt("fill", "a ___ b _____")).toBe("a ___ (1) b _____ (2)");
    expect(displayPrompt("single", "a ___")).toBe("a ___");
  });
  it("kalit: qatorma-qator, muqobillar «/» bilan; teskari amal", () => {
    expect(parseFillKey("ni / ni\n\n ga ")).toEqual([["ni", "ni"], ["ga"]]);
    expect(fillKeyText([["ni", "ning"], ["ga"]])).toBe("ni / ning\nga");
  });
  it("forma: kalit qatorlari bo'sh joylar soniga teng bo'lishi shart", () => {
    const fields: [string, string][] = [["kind", "fill"], ["prompt", "Kitob___ o'qidim, daftar___ yozdim."]];
    const ok = parseExerciseForm(exercise([...fields, ["blanks", "ni\nga / ni"]], ["kind", "prompt", "option", "correct"]));
    expect(ok.ok && [ok.value.options, ok.value.answer]).toEqual([{ blanks: 2 }, [["ni"], ["ga", "ni"]]]);
    expect(parseExerciseForm(exercise([...fields, ["blanks", "ni"]], ["kind", "prompt", "option", "correct"]))).toEqual({ ok: false, field: "answer" });
    expect(parseExerciseForm(exercise([["kind", "fill"], ["prompt", "Bo'sh joy yo'q"], ["blanks", "ni"]], ["kind", "prompt", "option", "correct"]))).toEqual({ ok: false, field: "prompt" });
  });
  it("talaba javobi: har bo'sh joy uchun satr, kamida bittasi to'ldirilgan", () => {
    expect(normalizeAnswer("fill", [" ni ", ""], { options: 2 })).toEqual(["ni", ""]);
    expect(normalizeAnswer("fill", ["", " "], { options: 2 })).toBeNull();
    expect(normalizeAnswer("fill", ["ni"], { options: 2 })).toBeNull();
    expect(optionCount({ kind: "fill", options: [], match: null, blanks: 3 })).toBe(3);
    expect(optionCount({ kind: "matching", options: [], match: { left: ["a"], right: ["x", "y"] }, blanks: 0 })).toBe(2);
    expect(answerText({ kind: "fill", options: [], match: null }, [["ni", "ning"], ["ga"]])).toBe("(1) ni / ning; (2) ga");
  });
  it("baza xatosi: umumiy savol (`shared`)", () => {
    expect(mapDatabaseError("PL002", "shared")).toBe("shared");
  });
});
