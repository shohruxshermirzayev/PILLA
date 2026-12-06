import { describe, expect, it } from "vitest";
import { joinPersonName, localizePersonName } from "@/lib/person-name";

/** Ismning interfeys tiliga mos ko'rinishi (faqat ko'rsatish; bazadagi qiymat va login o'zgarmaydi). */
describe("localizePersonName", () => {
  it("Mahliyo — uz: Mahliyo, ru: Махлиё, en: Makhliyo, uz-Cyrl: Маҳлиё", () => {
    expect(localizePersonName("Mahliyo", "uz")).toBe("Mahliyo");
    expect(localizePersonName("Mahliyo", "ru")).toBe("Махлиё");
    expect(localizePersonName("Mahliyo", "en")).toBe("Makhliyo");
    expect(localizePersonName("Mahliyo", "uz-Cyrl")).toBe("Маҳлиё");
  });

  it("bazada boshqa yozilishda saqlangan bo'lsa ham (kirill, inglizcha, katta-kichik harf) tanib oladi", () => {
    expect(localizePersonName("Махлиё", "uz")).toBe("Mahliyo");
    expect(localizePersonName("Маҳлиё", "en")).toBe("Makhliyo");
    expect(localizePersonName("makhliyo", "ru")).toBe("Махлиё");
    expect(localizePersonName("MAHLIYO", "en")).toBe("Makhliyo");
  });

  it("faqat butun so'zni almashtiradi; familiya va boshqa ismlar o'zgarmaydi", () => {
    expect(localizePersonName("Djaknarova Mahliyo", "ru")).toBe("Djaknarova Махлиё");
    expect(localizePersonName("Mahliyoxon", "en")).toBe("Mahliyoxon");
    expect(localizePersonName("Dilnoza Yusupova", "ru")).toBe("Dilnoza Yusupova");
    expect(localizePersonName("", "en")).toBe("");
  });

  it("joinPersonName: bo'sh qismlar tashlanadi, har qism tilga moslanadi", () => {
    expect(joinPersonName(["Djaknarova", "Mahliyo", null], "en")).toBe("Djaknarova Makhliyo");
    expect(joinPersonName([undefined, " ", "Mahliyo"], "ru")).toBe("Махлиё");
    expect(joinPersonName([], "uz")).toBe("");
  });
});
