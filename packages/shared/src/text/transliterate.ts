import { normalizeUzbekApostrophes } from './uzbek.js';

/**
 * O'zbek lotin yozuvidan kirill yozuviga o'girish (docs/LOCALIZATION_AND_ACCESSIBILITY.md §2).
 *
 * Interfeys matnining `uz-Cyrl` tarjimasini lotin matnidan yaratish uchun.
 * Qoidalar umumiy holatlarni qamraydi; kontekstga bog'liq istisnolar (o'zlashma
 * so'zlar, nomlar) alohida tuzatishlar fayli bilan to'g'rilanadi va natija inson
 * tomonidan ko'rib chiqiladi.
 *
 * ICU o'rinbosarlari (`{number}`) va `{...}` ichidagi nomlar o'zgarmaydi.
 */

const SINGLE: Readonly<Record<string, string>> = {
  a: 'а',
  b: 'б',
  d: 'д',
  f: 'ф',
  g: 'г',
  h: 'ҳ',
  i: 'и',
  j: 'ж',
  k: 'к',
  l: 'л',
  m: 'м',
  n: 'н',
  o: 'о',
  p: 'п',
  q: 'қ',
  r: 'р',
  s: 'с',
  t: 'т',
  u: 'у',
  v: 'в',
  x: 'х',
  z: 'з',
};

const TURNED_COMMA = 'ʻ';
const TUTUQ = 'ʼ';
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

/**
 * Qoida bilan to'g'ri o'girilmaydigan o'zlashma so'z o'zaklari (kichik harfda).
 * O'zak so'z boshida turganda almashtiriladi, qo'shimchalar odatdagidek o'giriladi:
 * "kompetensiyalar" → "компетенциялар". Ro'yxat ko'rib chiqilgan sari to'ldiriladi.
 */
const STEM_EXCEPTIONS: ReadonlyArray<readonly [string, string]> = [
  ['kompetensiya', 'компетенция'],
  ['konferensiya', 'конференция'],
  ['tendensiya', 'тенденция'],
  ['distansiya', 'дистанция'],
  ['stansiya', 'станция'],
  ['seminar', 'семинар'],
  // So'z boshidagi "ц" lotinda "s" bilan yoziladi; qoida bilan ajratib bo'lmaydi.
  ['ssenari', 'сценари'],
];

function isLetter(char: string | undefined): boolean {
  return char !== undefined && /\p{L}/u.test(char);
}

function isUpper(char: string): boolean {
  return char !== char.toLowerCase() && char === char.toUpperCase();
}

/**
 * Kirill harfini lotin manbaning registriga moslaydi. Ikki harfli lotin birikmasi
 * (Sh, SH) bitta kirill harfiga aylanganda birinchi harfning registri olinadi;
 * butun so'z katta harfda bo'lsa (SHAHAR) natija ham katta harfda qoladi.
 */
function withCase(cyrillic: string, source: string): string {
  return isUpper(source.charAt(0)) ? cyrillic.toUpperCase() : cyrillic;
}

function transliterateText(text: string): string {
  const input = normalizeUzbekApostrophes(text);
  let out = '';
  let i = 0;

  while (i < input.length) {
    const char = input.charAt(i);
    const lower = char.toLowerCase();
    const next = input.charAt(i + 1);
    const nextLower = next.toLowerCase();
    const previousLower = input.charAt(i - 1).toLowerCase();

    // Istisno o'zaklar: faqat so'z boshida.
    if (!isLetter(input.charAt(i - 1))) {
      const rest = input.slice(i).toLowerCase();
      const exception = STEM_EXCEPTIONS.find(([latin]) => rest.startsWith(latin));
      if (exception) {
        const [latin, cyrillic] = exception;
        out += withCase(cyrillic.charAt(0), char) + cyrillic.slice(1);
        i += latin.length;
        continue;
      }
    }

    // O'zlashma so'zlarda unlidan keyingi "ts" — "ц": integratsiya → интеграция, innovatsion → инновацион,
    // sotsial → социал, litsey → лицей, protsess → процесс. O'zbekcha so'zlarda "t" + "s" bo'g'in chegarasida
    // keladi va undan keyin "i" + unli yoki "e" kelmaydi (oʻtsa, oʻtsin, otsiz), shuning uchun ularga tegilmaydi.
    if (lower === 't' && nextLower === 's') {
      const after = input.charAt(i + 2).toLowerCase();
      const afterNext = input.charAt(i + 3).toLowerCase();
      if (after === 'e' || (after === 'i' && (afterNext === 'y' || afterNext === 'a' || afterNext === 'o'))) {
        out += withCase('ц', char);
        i += 2;
        continue;
      }
    }

    // -ksiya qo'shimchasi o'zlashma so'zlarda "кция" (funksiya → функция, leksiya → лекция, aksiya → акция).
    if (lower === 'k' && input.slice(i + 1, i + 5).toLowerCase() === 'siya') {
      out += withCase('к', char) + (isUpper(next) && isUpper(char) ? 'Ц' : 'ц');
      i += 2;
      continue;
    }

    // oʻ va gʻ
    if ((lower === 'o' || lower === 'g') && next === TURNED_COMMA) {
      out += withCase(lower === 'o' ? 'ў' : 'ғ', char);
      i += 2;
      continue;
    }

    // sh, ch
    if ((lower === 's' || lower === 'c') && nextLower === 'h') {
      out += withCase(lower === 's' ? 'ш' : 'ч', char);
      i += 2;
      continue;
    }

    // yo, yu, ya, ye (yoʻ — bu "й" + "ў", "ё" emas)
    if (lower === 'y') {
      const afterNext = input.charAt(i + 2);
      if (nextLower === 'o' && afterNext !== TURNED_COMMA) {
        out += withCase('ё', char);
        i += 2;
        continue;
      }
      if (nextLower === 'u' || nextLower === 'a' || nextLower === 'e') {
        out += withCase(nextLower === 'u' ? 'ю' : nextLower === 'a' ? 'я' : 'е', char);
        i += 2;
        continue;
      }
      out += withCase('й', char);
      i += 1;
      continue;
    }

    // e: so'z boshida va unlidan keyin "э", qolgan joyda "е"
    if (lower === 'e') {
      const wordStart = !isLetter(input.charAt(i - 1));
      out += withCase(wordStart || VOWELS.has(previousLower) ? 'э' : 'е', char);
      i += 1;
      continue;
    }

    if (char === TUTUQ) {
      out += 'ъ';
      i += 1;
      continue;
    }

    const mapped = SINGLE[lower];
    out += mapped ? withCase(mapped, char) : char;
    i += 1;
  }

  return out;
}

/**
 * Matnni o'giradi, ICU tuzilmasini saqlaydi: `{name}` o'rinbosar nomlari, tur va
 * kalit so'zlar (`plural`, `one`, `other`, `=0`) o'zgarmaydi; tanlovlar ichidagi
 * matn esa o'giriladi.
 */
export function latinToCyrillic(message: string): string {
  return new IcuTransliterator(message).run();
}

const SELECT_TYPES = new Set(['plural', 'select', 'selectordinal']);

class IcuTransliterator {
  private i = 0;

  constructor(private readonly source: string) {}

  run(): string {
    return this.message(false);
  }

  /** Oddiy matn va argumentlar ketma-ketligi; `insideOption` bo'lsa yopuvchi `}` da to'xtaydi. */
  private message(insideOption: boolean): string {
    let out = '';
    let text = '';
    while (this.i < this.source.length) {
      const char = this.source.charAt(this.i);
      if (char === '{') {
        out += transliterateText(text);
        text = '';
        out += this.argument();
        continue;
      }
      if (char === '}' && insideOption) break;
      text += char;
      this.i += 1;
    }
    return out + transliterateText(text);
  }

  private readUntil(stops: string): string {
    let value = '';
    while (this.i < this.source.length && !stops.includes(this.source.charAt(this.i))) {
      value += this.source.charAt(this.i);
      this.i += 1;
    }
    return value;
  }

  /** `{` dan boshlanib mos `}` gacha bo'lgan argument. */
  private argument(): string {
    this.i += 1; // {
    const name = this.readUntil(',}');
    if (this.source.charAt(this.i) === '}') {
      this.i += 1;
      return `{${name}}`;
    }
    this.i += 1; // ,
    const type = this.readUntil(',}');
    if (this.source.charAt(this.i) === '}') {
      this.i += 1;
      return `{${name},${type}}`;
    }
    this.i += 1; // ,
    if (!SELECT_TYPES.has(type.trim())) {
      // number, date, time uslublari o'zgarmaydi.
      const style = this.readUntil('}');
      this.i += 1;
      return `{${name},${type},${style}}`;
    }
    let out = `{${name},${type},`;
    while (this.i < this.source.length && this.source.charAt(this.i) !== '}') {
      out += this.readUntil('{}'); // kalit so'z va bo'shliqlar
      if (this.source.charAt(this.i) !== '{') break;
      this.i += 1;
      out += `{${this.message(true)}}`;
      this.i += 1; // }
    }
    this.i += 1; // argumentni yopuvchi }
    return `${out}}`;
  }
}
