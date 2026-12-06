import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { exerciseEntries, type ExamsFile, type Pack, prepareExams, preparePack } from "@/lib/linguistics/content-pack";
// Bo'limlar bazada (D-76): paketlar boshlang'ich katalogdagi 11 bo'limni o'quv tartibida qamraydi.
const migration = readFileSync(path.join(__dirname, "../../../../supabase/migrations/20261210100000_linguistic_admin_content.sql"), "utf8");
const SECTIONS = [...migration.match(/insert into public\.lg_sections \(code, position, title\) values([\s\S]*?);\n/)![1]!.matchAll(/\('([a-z_]+)', \d+,/g)].map((m) => m[1]!);

/**
 * L moduli kontent paketi (content/linguistics): har bir mavzu, mashq va test muharrir formasining qoidalaridan o'tadi,
 * kodlar yagona va README qoidasiga mos, har bo'limda kamida bitta mavzu, barcha 7 mashq turi qo'llangan.
 * Paket — AI qoralama: manba turi «ai» (rasmiy material deb ko'rsatilmaydi).
 */
const dir = path.join(__dirname, "../../../../content/linguistics");
const files = readdirSync(dir).filter((name) => /^L-\d{2}\.json$/.test(name)).sort();
const packs = files.map((name) => ({ name, pack: JSON.parse(readFileSync(path.join(dir, name), "utf8")) as Pack }));

describe("L kontent paketi", () => {
  it("11 bo'lim, o'quv tartibida, fayl raqami bo'lim tartibiga mos", () => {
    expect(SECTIONS).toHaveLength(11);
    expect(packs.map(({ pack }) => pack.section)).toEqual([...SECTIONS]);
    for (const { name, pack } of packs) expect(name).toBe(`L-${pack.number}.json`);
    for (const [index, { pack }] of packs.entries()) expect(pack.number).toBe(String(index + 1).padStart(2, "0"));
  });

  it("har bir mavzu, mashq va test muharrir qoidalaridan o'tadi; kodlar takrorlanmaydi", () => {
    const seen = new Set<string>();
    for (const { name, pack } of packs) {
      const prepared = preparePack(pack, seen);
      expect(prepared.ok ? [] : prepared.errors, name).toEqual([]);
    }
    expect(seen.size).toBeGreaterThan(40);
  });

  it("kodlar README qoidasida: L-XX-YY, L-XX-YY-QNN, L-XX-YY-TNN", () => {
    for (const { pack } of packs) {
      for (const topic of pack.topics) {
        expect(topic.code).toMatch(new RegExp(`^L-${pack.number}-\\d{2}$`));
        for (const exercise of topic.exercises) expect(exercise.code).toMatch(new RegExp(`^${topic.code}-Q\\d{2}$`));
        if (topic.test) expect(topic.test.code).toMatch(new RegExp(`^${topic.code}-T\\d{2}$`));
      }
    }
  });

  it("manba — AI (qoralama), har mavzuda maqsad va yagona tuzilma bo'limlari bor", () => {
    const headings = ["## Kirish", "## Nazariya", "## Qoidalar va misollar", "## Tekshiruv savollari", "## Amaliy topshiriq", "## Koʻp uchraydigan xatolar", "## Keyingi mavzu"];
    for (const { pack } of packs) {
      for (const topic of pack.topics) {
        expect(topic.source_type).toBe("ai");
        expect(topic.objective.length).toBeGreaterThan(20);
        for (const heading of headings) expect(topic.body, `${topic.code}: ${heading}`).toContain(heading);
        expect(topic.test?.purpose).toBe("practice");
      }
    }
  });

  it("barcha 7 mashq turi ishlatilgan; o'zbekcha matnda oddiy apostrof yo'q (oʻ, gʻ — U+02BB, tutuq — U+02BC)", () => {
    const kinds = new Set(packs.flatMap(({ pack }) => pack.topics.flatMap((topic) => topic.exercises.map((exercise) => exercise.kind))));
    expect([...kinds].sort()).toEqual(["fill", "matching", "multiple", "ordering", "single", "text", "words"]);
    for (const { name } of packs) expect(readFileSync(path.join(dir, name), "utf8"), name).not.toMatch(/[A-Za-z]'[A-Za-z]/);
  });

  it("muallif shakli → forma maydonlari (importer bilan bir xil)", () => {
    const entries = exerciseEntries("syntax", "11111111-1111-4111-8111-111111111111", {
      code: "L-08-01-Q09",
      kind: "fill",
      prompt: "a ___ b ___",
      difficulty: 1,
      explanation: "",
      audience: "practice",
      blanks: [["x", "y"], ["z"]],
    });
    expect(entries).toContainEqual(["blanks", "x / y\nz"]);
    expect(entries).toContainEqual(["source_type", "ai"]);
    expect(entries).toContainEqual(["lecture", "11111111-1111-4111-8111-111111111111"]);
  });

  it("umumiy takrorlash testi: har bo'limdan savol, kodlar paketlarda bor, faqat qayta topshiriladigan", () => {
    const seen = new Set<string>();
    const codes = new Set<string>();
    const sectionOf = new Map<string, string>();
    for (const { pack } of packs) {
      const prepared = preparePack(pack, seen);
      if (!prepared.ok) throw new Error(prepared.errors.join("; "));
      for (const topic of prepared.topics)
        for (const exercise of topic.exercises) {
          codes.add(exercise.code);
          sectionOf.set(exercise.code, pack.section);
        }
    }
    const file = JSON.parse(readFileSync(path.join(dir, "exams.json"), "utf8")) as ExamsFile;
    const result = prepareExams(file, codes, seen);
    expect(result.ok ? [] : result.errors).toEqual([]);
    if (!result.ok) return;
    for (const exam of result.exams) {
      expect(exam.fields.purpose).toBe("practice");
      expect(exam.fields.section).toBeNull();
      expect(new Set(exam.items.map((code) => sectionOf.get(code)))).toEqual(new Set(SECTIONS));
    }
    // Dastlabki/yakuniy test, yo'q mashq va takroriy savol rad etiladi.
    const base = file.exams[0]!;
    const bad = (exam: Partial<ExamsFile["exams"][number]>) => prepareExams({ exams: [{ ...base, ...exam }] }, codes);
    expect(bad({ purpose: "post" }).ok).toBe(false);
    expect(bad({ items: [...base.items.slice(0, 3), "L-99-01-Q01"] }).ok).toBe(false);
    expect(bad({ items: [base.items[0]!, base.items[0]!] }).ok).toBe(false);
  });
});
