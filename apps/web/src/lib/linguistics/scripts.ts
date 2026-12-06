/**
 * L moduli: o'quv kontentining yozuv variantlari.
 *
 * - `latn` — amaldagi o'zbek lotin alifbosi (asosiy kontent shu yozuvda saqlanadi);
 * - `cyrl` — o'zbek kirill alifbosi;
 * - `latn2027` — yangi tahrirdagi lotin alifbosi (Ğ, Ö, Ş, Ç). Qonun 2026-yil 21-oktabrda imzolangan, 2027-yil
 *   22-apreldan kuchga kiradi; yangi imlo qoidalari hali rasmiy e'lon qilinmagan — maqomi UI'da ko'rsatiladi.
 *
 * Bu faylda: yozuvlar ro'yxati va avtomatik o'girish (transliteratsiya). Avtomatik o'girish faqat QORALAMA uchun:
 * natija ekspert tekshiruvisiz nashr qilinmaydi (o'zlashma so'zlar, ц/ь/ъ, е/э kabi holatlarni lug'at to'liq qamramaydi).
 * Node (importer) va brauzerda ishlaydi: tashqi bog'liqlik yo'q.
 */

export const SCRIPTS = ["latn", "cyrl", "latn2027"] as const;
export type Script = (typeof SCRIPTS)[number];
/** Asosiy (`lg_lectures` va h.k. jadvallardagi) kontent yozuvi. Boshqalari — variantlar. */
export const BASE_SCRIPT: Script = "latn";
export const VARIANT_SCRIPTS = ["cyrl", "latn2027"] as const satisfies readonly Script[];
export type VariantScript = (typeof VARIANT_SCRIPTS)[number];

export const isScript = (value: unknown): value is Script => typeof value === "string" && (SCRIPTS as readonly string[]).includes(value);
export const isVariantScript = (value: unknown): value is VariantScript => typeof value === "string" && (VARIANT_SCRIPTS as readonly string[]).includes(value);

/** Yangi lotin alifbosi maqomi (hujjatlarda va UI'da bir xil sanalar). */
export const LATN2027 = { signed: "2026-10-21", inForce: "2027-04-22" } as const;

/** Interfeys tilidan standart o'quv yozuvi: kirill interfeysi — kirill; qolganlari — amaldagi lotin. */
export function defaultScriptFor(locale: string): Script {
  return locale === "uz-Cyrl" ? "cyrl" : "latn";
}

// -------------------------------------------------------------------------------------------------
// Yordamchilar
// -------------------------------------------------------------------------------------------------

/** Oʻ / Gʻ belgisining barcha uchraydigan shakllari (to'g'ri ʻ, apostrof, teskari apostrof va h.k.). */
const TURNED = "ʻ‘'`’";
const LATIN_VOWELS = new Set(["a", "e", "i", "o", "u", "ö", "ў"]);

/** So'z: harflar, oʻ/gʻ belgisi va tutuq (so'z ichida). */
const WORD = /[A-Za-zÖöĞğŞşÇç][A-Za-zÖöĞğŞşÇçʻ‘'`’ʼ]*/g;

type CaseShape = "lower" | "upper" | "title";

function caseOf(word: string): CaseShape {
  const letters = word.replace(/[^A-Za-zÖöĞğŞşÇç]/g, "");
  if (letters.length > 1 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) return "upper";
  if (letters[0] && letters[0] !== letters[0].toLowerCase()) return "title";
  return "lower";
}

function applyCase(value: string, shape: CaseShape): string {
  if (shape === "upper") return value.toUpperCase();
  if (shape === "title") return value.charAt(0).toUpperCase() + value.slice(1);
  return value;
}

/** Markdown havola manzili, `kod` va http(s) manzillarini o'zgartirmasdan, qolgan matnga `convert` qo'llanadi. */
function protectMarkdown(text: string, convert: (plain: string) => string): string {
  const pattern = /(`[^`]*`|\]\([^)]*\)|https?:\/\/\S+)/g;
  let result = "";
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    result += convert(text.slice(last, match.index)) + match[0];
    last = match.index + match[0].length;
  }
  return result + convert(text.slice(last));
}

// -------------------------------------------------------------------------------------------------
// Amaldagi lotin → yangi lotin (2027)
// -------------------------------------------------------------------------------------------------

function wordToLatn2027(word: string): string {
  return word
    .replace(new RegExp(`O[${TURNED}]`, "g"), "Ö")
    .replace(new RegExp(`o[${TURNED}]`, "g"), "ö")
    .replace(new RegExp(`G[${TURNED}]`, "g"), "Ğ")
    .replace(new RegExp(`g[${TURNED}]`, "g"), "ğ")
    .replace(/S[Hh]/g, "Ş")
    .replace(/sh/g, "ş")
    .replace(/sH/g, "ş")
    .replace(/C[Hh]/g, "Ç")
    .replace(/ch/g, "ç")
    .replace(/cH/g, "ç");
}

/** Amaldagi lotin yozuvidagi matnni yangi lotin alifbosiga o'giradi (oʻ→ö, gʻ→ğ, sh→ş, ch→ç; ʼ va ng saqlanadi). */
export function toLatn2027(text: string): string {
  return protectMarkdown(text, (plain) =>
    plain.replace(WORD, (word) => {
      const shape = caseOf(word);
      const converted = wordToLatn2027(word);
      // «SHAHAR» → «ŞAHAR»: bosh harfli so'zda Ş/Ç dan keyingi harflar ham katta qoladi.
      return shape === "upper" ? converted.toUpperCase() : converted;
    }),
  );
}

// -------------------------------------------------------------------------------------------------
// Amaldagi lotin → kirill
// -------------------------------------------------------------------------------------------------

/**
 * O'zlashma so'zlar va qoida bilan aniqlanmaydigan yozilishlar (kichik harfda; so'z boshidan moslik — qo'shimchalar
 * saqlanadi: «sirkda» → «циркда»). Ro'yxat to'liq emas: shuning uchun avtomatik natija faqat qoralama.
 */
const CYRILLIC_STEMS: [string, string][] = [
  ["kompyuter", "компьютер"],
  ["obyekt", "объект"],
  ["subyekt", "субъект"],
  ["pyesa", "пьеса"],
  ["film", "фильм"],
  ["rol", "роль"],
  ["avtomobil", "автомобиль"],
  ["oktabr", "октябрь"],
  ["noyabr", "ноябрь"],
  ["dekabr", "декабрь"],
  ["sentabr", "сентябрь"],
  ["fevral", "февраль"],
  ["aprel", "апрель"],
  ["iyun", "июнь"],
  ["iyul", "июль"],
  ["sirk", "цирк"],
  ["sement", "цемент"],
  ["sex", "цех"],
  ["litsey", "лицей"],
  ["konsert", "концерт"],
  ["sentr", "центр"],
  ["poeziya", "поэзия"],
  ["poema", "поэма"],
  ["aeroport", "аэропорт"],
  ["duel", "дуэль"],
  ["sitata", "цитата"],
  ["sikl", "цикл"],
  ["sivilizatsiya", "цивилизация"],
  ["aksent", "акцент"],
  ["protsess", "процесс"],
  ["prinsip", "принцип"],
  ["publitsist", "публицист"],
  ["funksiya", "функция"],
  ["stansiya", "станция"],
];

function stemException(lower: string): string | null {
  for (const [latin, cyrillic] of CYRILLIC_STEMS) {
    if (lower === latin) return cyrillic;
    // Qo'shimcha bilan («filmlar», «kompyuterda»): faqat o'zak to'liq mos kelsa va keyin harf bo'lsa.
    if (latin.length >= 4 && lower.startsWith(latin)) return cyrillic + latinToCyrillicCore(lower.slice(latin.length), true);
  }
  return null;
}

const SIMPLE: Record<string, string> = {
  a: "а", b: "б", d: "д", f: "ф", g: "г", h: "ҳ", i: "и", j: "ж", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п",
  q: "қ", r: "р", s: "с", t: "т", u: "у", v: "в", x: "х", y: "й", z: "з", c: "ц", w: "в",
};

/** Kichik harfli lotin so'zi → kirill. `afterStem` — so'z o'rtasidan boshlanadi (e → е, э emas). */
function latinToCyrillicCore(lower: string, afterStem = false): string {
  // Avval oʻ/gʻ va tutuqni yagona belgilarga keltiramiz.
  const word = lower
    .replace(new RegExp(`o[${TURNED}]`, "g"), "ў")
    .replace(new RegExp(`g[${TURNED}]`, "g"), "ғ")
    .replace(/ʼ/g, "ъ");
  let out = "";
  for (let i = 0; i < word.length; i += 1) {
    const char = word[i]!;
    const next = word[i + 1];
    const previous = i > 0 ? word[i - 1] : afterStem ? "x" : undefined;
    // -tsiya / -tsion (o'zlashma): «stansiya» emas, «operatsiya» → «операция».
    if (char === "t" && next === "s" && /^tsi(ya|on)/.test(word.slice(i))) {
      out += "ц";
      i += 1;
      continue;
    }
    if (char === "s" && next === "h") {
      out += "ш";
      i += 1;
      continue;
    }
    if (char === "c" && next === "h") {
      out += "ч";
      i += 1;
      continue;
    }
    if (char === "y" && next && "aoue".includes(next)) {
      // «yoʻl» → «йўл» (oʻ allaqachon ў): ya/yo/yu/ye → я/ё/ю/е.
      out += { a: "я", o: "ё", u: "ю", e: "е" }[next as "a" | "o" | "u" | "e"];
      i += 1;
      continue;
    }
    if (char === "e") {
      // So'z boshida va unlidan keyin — э (eshik → эшик, poeziya → поэзия); boshqa joyda — е.
      out += previous === undefined || LATIN_VOWELS.has(previous) ? "э" : "е";
      continue;
    }
    out += SIMPLE[char] ?? char;
  }
  return out;
}

function wordToCyrillic(word: string): string {
  const shape = caseOf(word);
  const lower = word.toLowerCase();
  const converted = stemException(lower) ?? latinToCyrillicCore(lower);
  return applyCase(converted, shape);
}

/** Amaldagi lotin yozuvidagi matnni o'zbek kirill alifbosiga o'giradi (qoralama sifatida; ekspert tekshiradi). */
export function toCyrillic(text: string): string {
  return protectMarkdown(text, (plain) => plain.replace(WORD, wordToCyrillic));
}

/** Asosiy (amaldagi lotin) matnni tanlangan yozuvga o'giradi; `latn` uchun o'zgarishsiz. */
export function transliterate(text: string, script: Script): string {
  if (script === "cyrl") return toCyrillic(text);
  if (script === "latn2027") return toLatn2027(text);
  return text;
}

/**
 * Javoblarni solishtirishdan oldin yagona ko'rinish (bazadagi `private.lg_normalize` bilan bir xil mantiq):
 * oʻ/gʻ va tutuq belgilarining shakllari, bo'shliqlar, katta-kichik harf. Yozuvlar aralashtirilmaydi.
 */
export function normalizeAnswer(value: string): string {
  return value
    .trim()
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("uz");
}
