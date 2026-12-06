import { describe, expect, it } from "vitest";
import { defaultScriptFor, normalizeAnswer, toCyrillic, toLatn2027, transliterate } from "@/lib/linguistics/scripts";

/** Yozuv variantlari: avtomatik o'girish (qoralama uchun) — asosiy qoidalar va chegaraviy holatlar. */
describe("toLatn2027 (amaldagi lotin → yangi lotin)", () => {
  it("oʻ→ö, gʻ→ğ, sh→ş, ch→ç; katta harf va bosh harf saqlanadi", () => {
    expect(toLatn2027("Oʻqituvchi shaharga choy olib keldi.")).toBe("Öqituvçi şaharga çoy olib keldi.");
    expect(toLatn2027("Togʻ, bogʻ, Gʻani, Shahnoza, Chorvoq")).toBe("Toğ, boğ, Ğani, Şahnoza, Çorvoq");
    expect(toLatn2027("SHAHAR VA OʻLKA")).toBe("ŞAHAR VA ÖLKA");
  });
  it("oʻ/gʻ belgisining boshqa shakllari ham taniladi; tutuq va ng saqlanadi", () => {
    expect(toLatn2027("o'quvchi g`oya")).toBe("öquvçi ğoya");
    expect(toLatn2027("maʼno, taʼlim, sheʼr, tong, ming")).toBe("maʼno, taʼlim, şeʼr, tong, ming");
    expect(toLatn2027("Isʼhoq")).toBe("Isʼhoq");
  });
  it("markdown havola va kod o'zgarmaydi", () => {
    expect(toLatn2027("[shahar](https://example.uz/shahar) va `sh`")).toBe("[şahar](https://example.uz/shahar) va `sh`");
  });
});

describe("toCyrillic (amaldagi lotin → kirill)", () => {
  it("asosiy harflar, ў/қ/ғ/ҳ, ш/ч, нг", () => {
    expect(toCyrillic("Oʻzbekiston")).toBe("Ўзбекистон");
    expect(toCyrillic("shahar, choy, qogʻoz, hovli, tong")).toBe("шаҳар, чой, қоғоз, ҳовли, тонг");
  });
  it("е/э: so'z boshida va unlidan keyin э, boshqa joyda е; ye/yo/yu/ya → е/ё/ю/я", () => {
    expect(toCyrillic("eshik ertak kitobni ochdi")).toBe("эшик эртак китобни очди");
    expect(toCyrillic("yer yoz yulduz yaxshi yoʻl")).toBe("ер ёз юлдуз яхши йўл");
    expect(toCyrillic("aeroport, poeziya")).toBe("аэропорт, поэзия");
  });
  it("tutuq → ъ; o'zlashma so'zlar lug'atdan; -tsiya → -ция", () => {
    expect(toCyrillic("maʼno, taʼlim, sheʼr")).toBe("маъно, таълим, шеър");
    expect(toCyrillic("Kompyuter, filmlar, sirkda, operatsiya")).toBe("Компьютер, фильмлар, циркда, операция");
  });
  it("katta harfli so'z va markdown belgilari", () => {
    expect(toCyrillic("SHAHAR")).toBe("ШАҲАР");
    expect(toCyrillic("*Shahar* katta, **choy** issiq")).toBe("*Шаҳар* катта, **чой** иссиқ");
  });
});

describe("yordamchilar", () => {
  it("transliterate: latn — o'zgarishsiz", () => {
    expect(transliterate("shahar", "latn")).toBe("shahar");
    expect(transliterate("shahar", "cyrl")).toBe("шаҳар");
    expect(transliterate("shahar", "latn2027")).toBe("şahar");
  });
  it("defaultScriptFor: kirill interfeysi — kirill, qolganlari — lotin", () => {
    expect(defaultScriptFor("uz-Cyrl")).toBe("cyrl");
    expect(defaultScriptFor("uz")).toBe("latn");
    expect(defaultScriptFor("ru")).toBe("latn");
  });
  it("normalizeAnswer: bo'shliq, apostrof shakli, katta-kichik harf (yangi harflar va kirill ham)", () => {
    expect(normalizeAnswer("  ŞAHAR  ")).toBe("şahar");
    expect(normalizeAnswer("ЎЗБЕК  ТИЛИ")).toBe("ўзбек тили");
    expect(normalizeAnswer("maʼno")).toBe(normalizeAnswer("ma'no"));
  });
});

describe("avtomatik variant qoralamasi", () => {
  it("mashq: matnlar o'giriladi, indeksli javob va tuzilma saqlanadi", async () => {
    const { exerciseVariant } = await import("@/lib/linguistics/variants");
    const base = { prompt: "Qaysi soʻz toʻgʻri yozilgan?", options: ["shahar", "sahar"], explanation: "Sh — bitta tovush.", answer: 0, difficulty: 2 };
    expect(exerciseVariant(base, "cyrl")).toEqual({ prompt: "Қайси сўз тўғри ёзилган?", options: ["шаҳар", "саҳар"], explanation: "Ш — битта товуш.", answer: 0, difficulty: 2 });
    expect(exerciseVariant(base, "latn2027").options).toEqual(["şahar", "sahar"]);
    const matching = { prompt: "Moslang", options: { left: ["choʻl"], right: ["gʻalla"] }, explanation: "", answer: [0] };
    expect(exerciseVariant(matching, "latn2027")).toMatchObject({ options: { left: ["çöl"], right: ["ğalla"] }, answer: [0] });
    const text = { prompt: "Yozing", options: { blanks: 1 }, explanation: "", answer: [["oʻqituvchi", "muallim"]] };
    expect(exerciseVariant(text, "cyrl")).toMatchObject({ options: { blanks: 1 }, answer: [["ўқитувчи", "муаллим"]] });
  });
});

describe("kirill: o'zlashma so'zlar", () => {
  it("-ts- va -nsiya o'zlashmalari ц bilan", () => {
    expect(toCyrillic("publitsistik uslub")).toBe("публицистик услуб");
    expect(toCyrillic("Stansiyada funksiyalar")).toBe("Станцияда функциялар");
    expect(toCyrillic("qayerda poyezd")).toBe("қаерда поезд");
  });
});

