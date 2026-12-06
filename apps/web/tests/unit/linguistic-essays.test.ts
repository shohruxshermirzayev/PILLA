import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canWriteEssay, countWords, ESSAY_LIMITS, mapEssayError, parseEssayTaskForm } from "@/lib/linguistics/essays-shared";

const MIGRATION = readFileSync(new URL("../../../../supabase/migrations/20261207160000_linguistic_essays.sql", import.meta.url), "utf8");

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const valid = { section: "lexicology", lecture: "", title: "Ona tilim", prompt: "Ona tili haqida qisqa insho yozing.", criteria: "", min_words: "50", max_words: "600" };

describe("L-1 yozma javob: umumiy yordamchilar", () => {
  it("so'z soni bo'shliqlar bo'yicha (bazadagi lg_word_count bilan bir xil)", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   \n\t ")).toBe(0);
    expect(countWords("Ona tilim — faxrim")).toBe(4);
    expect(countWords("  bir\n\nikki\tuch  ")).toBe(3);
    expect(countWords("oʻzbek tili")).toBe(2);
    expect(MIGRATION).toContain("regexp_split_to_array(btrim(coalesce(p_text, '')), '\\s+')");
  });

  it("topshiriq formasi: maydonlar va so'z chegarasi bazadagi cheklovlar bilan bir xil", () => {
    const ok = parseEssayTaskForm(form(valid));
    expect(ok).toEqual({ ok: true, value: { section: "lexicology", lecture: null, title: "Ona tilim", prompt: "Ona tili haqida qisqa insho yozing.", criteria: "", minWords: 50, maxWords: 600 } });
    // Bo'limlar endi bazadagi katalogda (D-76): forma faqat kod shaklini tekshiradi, mavjudligini — baza (FK, hint `section`).
    for (const section of ["Chemistry", "9chemistry", "c", "chem istry", "kimyo-fan", "x".repeat(41), ""]) {
      expect(parseEssayTaskForm(form({ ...valid, section })), section).toEqual({ ok: false, field: "section" });
    }
    expect(parseEssayTaskForm(form({ ...valid, section: "chemistry" })).ok).toBe(true);
    expect(mapEssayError("22023", "section")).toBe("section");
    expect(parseEssayTaskForm(form({ ...valid, lecture: "not-a-uuid" }))).toEqual({ ok: false, field: "lecture" });
    expect(parseEssayTaskForm(form({ ...valid, title: "ab" }))).toEqual({ ok: false, field: "title" });
    expect(parseEssayTaskForm(form({ ...valid, prompt: "qisqa" }))).toEqual({ ok: false, field: "prompt" });
    expect(parseEssayTaskForm(form({ ...valid, criteria: "x".repeat(ESSAY_LIMITS.criteria + 1) }))).toEqual({ ok: false, field: "criteria" });
    for (const [min, max] of [["600", "600"], ["10", "19"], ["2001", "3000"], ["-1", "50"], ["1.5", "50"], ["", "50"], ["0", "5001"]]) {
      expect(parseEssayTaskForm(form({ ...valid, min_words: min!, max_words: max! })), `${min}–${max}`).toEqual({ ok: false, field: "words" });
    }
    expect(parseEssayTaskForm(form({ ...valid, min_words: "0", max_words: "20" })).ok).toBe(true);
    expect(MIGRATION).toContain("min_words between 0 and 2000 and max_words between 20 and 5000 and min_words < max_words");
  });

  it("baza xatolari: holat sabablari va maydonlar; noma'lum — umumiy", () => {
    expect(mapEssayError("PL001")).toBe("notFound");
    expect(mapEssayError("PL002", "pending")).toBe("pending");
    expect(mapEssayError("PL002", "accepted")).toBe("accepted");
    expect(mapEssayError("PL002", "reviewed")).toBe("reviewed");
    expect(mapEssayError("PL002", "has_answers")).toBe("hasAnswers");
    expect(mapEssayError("PL002", "stale")).toBe("stale");
    expect(mapEssayError("PL002", "boshqa")).toBe("invalidState");
    expect(mapEssayError("22023", "words")).toBe("words");
    expect(mapEssayError("22023", "feedback")).toBe("feedback");
    expect(mapEssayError("22023", "<script>")).toBe("invalid");
    expect(mapEssayError("23514")).toBe("invalid");
    expect(mapEssayError("XX000")).toBe("failed");
    // Bazadagi har bir PL002 hint'i interfeysda o'z matniga ega.
    const hints = [...MIGRATION.matchAll(/errcode = 'PL002', hint = '([a-z_]+)'/g)].map((match) => match[1]);
    expect(hints.length).toBeGreaterThan(0);
    for (const hint of hints) expect(mapEssayError("PL002", hint), hint).not.toBe("invalidState");
  });

  it("qayta yozish: faqat hali yozmagan yoki qaytarilgan bo'lsa", () => {
    expect(canWriteEssay(null)).toBe(true);
    expect(canWriteEssay("returned")).toBe(true);
    expect(canWriteEssay("submitted")).toBe(false);
    expect(canWriteEssay("accepted")).toBe(false);
  });

  it("har bir xato kaliti to'rt tilda tarjima qilingan", () => {
    const keys = ["notFound", "invalidState", "stale", "invalid", "failed", "pending", "accepted", "reviewed", "hasAnswers", "body", "feedback", "decision", "section", "lecture", "title", "prompt", "criteria", "words"];
    for (const locale of ["uz", "uz-Cyrl", "ru", "en"]) {
      const errors = (JSON.parse(readFileSync(`messages/${locale}.json`, "utf8")) as { Linguistics: { essays: { errors: Record<string, string> } } }).Linguistics.essays.errors;
      for (const key of keys) expect(errors[key], `${locale}: ${key}`).toBeTruthy();
    }
  });
});
