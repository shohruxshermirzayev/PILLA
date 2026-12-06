import { describe, expect, it } from "vitest";
import {
  compareBySection,
  groupBySection,
  i18nFields,
  localizedText,
  mapSectionError,
  parseSectionForm,
  type SectionOption,
  sectionTitle,
  selectableSections,
} from "@/lib/linguistics/sections";
import { mapDatabaseError, moveItem, nestTopics, statusTransitions } from "@/lib/linguistics/shared";
import { mapEssayError } from "@/lib/linguistics/essays-shared";

/**
 * L-1 kontentini Admin boshqaradi (D-76): bo'limlar katalogi yordamchilari, bo'lim formasi, tartib, kichik mavzular
 * daraxti va «ekspert ko'rigida» holati tugmalari. Qoidalar bazadagi bilan bir xil (20261210100000_linguistic_admin_content.sql).
 */
const form = (entries: [string, string][]) => {
  const data = new FormData();
  for (const [key, value] of entries) data.append(key, value);
  return data;
};

const catalog: SectionOption[] = [
  { code: "alphabet", title: "Alifbo va yozuv", status: "active" },
  { code: "phonetics", title: "Fonetika", status: "active" },
  { code: "old", title: "Eski bo'lim", status: "archived" },
];

describe("bo'lim nomi: joriy til, bo'lmasa o'zbekcha", () => {
  it("o'z tili, o'zbekchaga qaytish, kirillda lotindan o'girish", () => {
    const title = { uz: "Fonetika", ru: "Фонетика" };
    expect(localizedText(title, "ru")).toBe("Фонетика");
    expect(localizedText(title, "en")).toBe("Fonetika");
    expect(localizedText(title, "uz")).toBe("Fonetika");
    expect(localizedText(title, "uz-Cyrl")).toBe("Фонетика");
    expect(localizedText({ uz: "Adabiyot", en: "  " }, "en")).toBe("Adabiyot");
    expect(localizedText(null, "uz")).toBe("");
    expect(localizedText("matn", "uz")).toBe("");
  });
  it("forma qiymatlari: 4 til, yo'q til — bo'sh", () => {
    expect(i18nFields({ uz: "Adabiyot", ru: "Литература", de: "x" })).toEqual({ uz: "Adabiyot", "uz-Cyrl": "", ru: "Литература", en: "" });
  });
  it("katalogda yo'q kod — kodning o'zi; tartib va guruhlash katalog bo'yicha", () => {
    expect(sectionTitle(catalog, "phonetics")).toBe("Fonetika");
    expect(sectionTitle(catalog, "lost")).toBe("lost");
    expect(sectionTitle(catalog, null)).toBe("");
    expect(["lost", "phonetics", null, "alphabet"].sort(compareBySection(catalog))).toEqual(["alphabet", "phonetics", null, "lost"]);
    const items = [
      { id: 1, section: "phonetics" },
      { id: 2, section: "zeta" },
      { id: 3, section: "alphabet" },
      { id: 4, section: "phonetics" },
    ];
    expect(groupBySection(catalog, items, (item) => item.section).map((group) => [group.section.code, group.section.title, group.items.map((item) => item.id)])).toEqual([
      ["alphabet", "Alifbo va yozuv", [3]],
      ["phonetics", "Fonetika", [1, 4]],
      ["zeta", "zeta", [2]],
    ]);
  });
  it("tanlov: faqat faol bo'limlar; joriy qiymat arxivda yoki katalogda yo'q bo'lsa — saqlanadi", () => {
    expect(selectableSections(catalog, null).map((section) => section.code)).toEqual(["alphabet", "phonetics"]);
    expect(selectableSections(catalog, "old").map((section) => section.code)).toEqual(["alphabet", "phonetics", "old"]);
    expect(selectableSections(catalog, "lost").at(-1)).toEqual({ code: "lost", title: "lost", status: "archived" });
  });
});

describe("bo'lim formasi", () => {
  const base: [string, string][] = [
    ["code", " Adabiyot "],
    ["position", "12"],
    ["title_uz", "  Adabiyot "],
    ["title_ru", "Литература"],
    ["title_en", ""],
    ["description_uz", "Badiiy matn tahlili"],
  ];
  it("to'g'ri qiymatlar: kod kichik harfga, bo'sh tillar tashlanadi, bo'shliqlar kesiladi", () => {
    expect(parseSectionForm(form(base))).toEqual({
      ok: true,
      value: { code: "adabiyot", position: 12, title: { uz: "Adabiyot", ru: "Литература" }, description: { uz: "Badiiy matn tahlili" } },
    });
  });
  it("xato maydon nomi bilan (bazadagi hint'lar bilan bir xil)", () => {
    const without = (name: string) => base.filter(([key]) => key !== name);
    expect(parseSectionForm(form([...without("code"), ["code", "ad abiyot"]]))).toEqual({ ok: false, field: "code" });
    expect(parseSectionForm(form([...without("code"), ["code", "9adabiyot"]]))).toEqual({ ok: false, field: "code" });
    expect(parseSectionForm(form([...without("title_uz"), ["title_uz", "A"]]))).toEqual({ ok: false, field: "title" });
    expect(parseSectionForm(form(without("title_uz")))).toEqual({ ok: false, field: "title" });
    expect(parseSectionForm(form([...without("title_ru"), ["title_ru", "x".repeat(121)]]))).toEqual({ ok: false, field: "title" });
    expect(parseSectionForm(form([...without("description_uz"), ["description_uz", "x".repeat(1001)]]))).toEqual({ ok: false, field: "description" });
    expect(parseSectionForm(form([...without("position"), ["position", "1000"]]))).toEqual({ ok: false, field: "position" });
    expect(parseSectionForm(form([...without("position"), ["position", "-1"]]))).toEqual({ ok: false, field: "position" });
    const empty = parseSectionForm(form(without("position")));
    expect(empty.ok && empty.value.position).toBe(0);
  });
  it("baza xatolari: band kod, kontentli bo'lim, nashr qilingan kontent", () => {
    expect(mapSectionError("22023", "code_taken")).toBe("codeTaken");
    expect(mapSectionError("22023", "title")).toBe("title");
    expect(mapSectionError("22023", "boshqa")).toBe("invalid");
    expect(mapSectionError("PL002", "in_use")).toBe("inUse");
    expect(mapSectionError("PL002", "published")).toBe("published");
    expect(mapSectionError("PL001")).toBe("notFound");
    expect(mapSectionError("XX000")).toBe("failed");
  });
});

describe("tartib va kichik mavzular", () => {
  it("bir pog'ona surish; chegarada — null", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveItem(["a", "b", "c"], 0, -1)).toBeNull();
    expect(moveItem(["a", "b", "c"], 2, 1)).toBeNull();
    expect(moveItem(["a"], 0, 1)).toBeNull();
    expect(moveItem(["a", "b"], 5, -1)).toBeNull();
    const source = ["a", "b"];
    moveItem(source, 0, 1);
    expect(source).toEqual(["a", "b"]); // asl ro'yxat o'zgarmaydi
  });
  it("daraxt: kichik mavzular otasi ostida (tartib saqlanadi); otasi ro'yxatda yo'q — yuqori darajada", () => {
    const items = [
      { id: "p1", parentId: null },
      { id: "c2", parentId: "p1" },
      { id: "p2", parentId: null },
      { id: "c1", parentId: "p1" },
      { id: "orphan", parentId: "hidden" },
    ];
    expect(nestTopics(items).map(({ item, children }) => [item.id, children.map((child) => child.id)])).toEqual([
      ["p1", ["c2", "c1"]],
      ["p2", []],
      ["orphan", []],
    ]);
  });
});

describe("«ekspert ko'rigida» holati", () => {
  const actions = (...args: Parameters<typeof statusTransitions>) => statusTransitions(...args).map((item) => `${item.action}:${item.next}`);
  it("muharrir: qoralama ↔ ko'rik; nashr tugmasi yo'q", () => {
    expect(actions("draft", false, false)).toEqual(["toReview:review"]);
    expect(actions("review", false, false)).toEqual(["toDraft:draft"]);
    expect(actions("published", false, false)).toEqual([]);
    expect(actions("archived", false, true)).toEqual([]);
  });
  it("Admin: qoralama yoki ko'rikdan nashr; nashrdan olish va arxiv; arxivdan qaytarish (testda qayta nashr ham)", () => {
    expect(actions("draft", true, false)).toEqual(["publish:published", "toReview:review"]);
    expect(actions("review", true, false)).toEqual(["publish:published", "toDraft:draft"]);
    expect(actions("published", true, false)).toEqual(["toDraft:draft", "archive:archived"]);
    expect(actions("archived", true, false)).toEqual(["restore:draft"]);
    expect(actions("archived", true, true)).toEqual(["republish:published", "restore:draft"]);
  });
  it("baza xatolari: arxivdagi bo'lim, kichik mavzular, eskirgan tiklash", () => {
    expect(mapDatabaseError("PL002", "section_archived")).toBe("sectionArchived");
    expect(mapDatabaseError("PL002", "children")).toBe("children");
    expect(mapDatabaseError("PL002", "stale")).toBe("stale");
    expect(mapEssayError("PL002", "section_archived")).toBe("sectionArchived");
  });
});
