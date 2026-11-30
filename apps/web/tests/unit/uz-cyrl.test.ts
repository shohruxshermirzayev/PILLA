import { describe, expect, it } from "vitest";
import { buildUzCyrl } from "../../scripts/uz-cyrl.mjs";

const build = buildUzCyrl as (tree: unknown, overrides?: Record<string, string>) => Record<string, unknown>;

describe("uz-Cyrl tarjimasini yaratish (D-33)", () => {
  it("matnni kirillga o'giradi, daraxt tuzilishini saqlaydi", () => {
    expect(build({ Home: { title: "Oʻquv yoʻli", items: { a: "Tadqiqot haqida" } } })).toEqual({
      Home: { title: "Ўқув йўли", items: { a: "Тадқиқот ҳақида" } },
    });
  });

  it("brend va xalqaro qisqartmalar lotincha qoladi", () => {
    expect(build({ a: "PILLA platformasi", b: "AI mentor yordam beradi", c: "PILLA va AI" })).toEqual({
      a: "PILLA платформаси",
      b: "AI ментор ёрдам беради",
      c: "PILLA ва AI",
    });
  });

  it("qisqartma faqat alohida so'z sifatida himoyalanadi", () => {
    // "AIDA" yoki "TRAIL" ichidagi "AI" ga tegilmaydi: so'z butunligicha o'giriladi.
    expect(build({ a: "MAIL" })).toEqual({ a: "МАИЛ" });
  });

  it("o'zgarmas kalitlar: brend, shior va tillarning o'z nomlari", () => {
    const tree = {
      Common: { brand: "PILLA", tagline: "From Learner to Educator", home: "Bosh sahifa" },
      Locale: { uz: "Oʻzbekcha", "uz-Cyrl": "Ўзбекча", ru: "Русский", en: "English" },
    };
    expect(build(tree)).toEqual({
      Common: { brand: "PILLA", tagline: "From Learner to Educator", home: "Бош саҳифа" },
      Locale: { uz: "Oʻzbekcha", "uz-Cyrl": "Ўзбекча", ru: "Русский", en: "English" },
    });
  });

  it("inson ko'rib chiqib tuzatgan qiymat avtomatik o'girishdan ustun", () => {
    const tree = { Home: { path: "Tartib: P → I → L → L → A", other: "Loyihalar" } };
    expect(build(tree, { "Home.path": "Тартиб: P → I → L → L → A" })).toEqual({
      Home: { path: "Тартиб: P → I → L → L → A", other: "Лойиҳалар" },
    });
  });

  it("o'rinbosarlar ({name}) o'zgarmaydi", () => {
    expect(build({ a: "Salom, {name}! Sizda {count} ta vazifa bor." })).toEqual({
      a: "Салом, {name}! Сизда {count} та вазифа бор.",
    });
  });
});
