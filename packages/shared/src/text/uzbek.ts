/** oʻ va gʻ harflaridagi belgi: U+02BB. */
export const UZ_TURNED_COMMA = 'ʻ';

/** Tutuq belgisi: U+02BC. */
export const UZ_TUTUQ = 'ʼ';

// Klaviaturada va nusxalangan matnda uchraydigan apostrofga o'xshash belgilar:
// ' ` ´ ‘ ’ ʻ ʼ ʹ ′
const APOSTROPHE_LIKE = /['`´‘’ʻʼʹ′]/g;

const LETTER = /\p{L}/u;

/**
 * O'zbek lotin yozuvidagi apostroflarni yagona ko'rinishga keltiradi
 * (docs/12-lokalizatsiya.md §6): `o` va `g` dan keyin — oʻ/gʻ belgisi,
 * boshqa harfdan keyin — tutuq belgisi. Harfdan keyin kelmagan belgi
 * (masalan, qo'shtirnoq sifatida ishlatilgani) o'zgarmaydi.
 *
 * Qisqa qiymatlar uchun mo'ljallangan: ism, javob, qidiruv so'zi.
 */
export function normalizeUzbekApostrophes(input: string): string {
  return input.normalize('NFC').replace(APOSTROPHE_LIKE, (mark, offset: number, whole: string) => {
    const previous = offset > 0 ? whole.charAt(offset - 1) : '';
    if (!LETTER.test(previous)) return mark;
    return previous === 'o' || previous === 'O' || previous === 'g' || previous === 'G' ? UZ_TURNED_COMMA : UZ_TUTUQ;
  });
}

/**
 * Solishtirish uchun ko'rinish: apostroflar me'yorda, kichik harf,
 * chetdagi va takroriy bo'shliqlarsiz. Faqat taqqoslash va qidiruvda
 * ishlatiladi; foydalanuvchiga ko'rsatilmaydi.
 */
export function toComparableUzbek(input: string): string {
  return normalizeUzbekApostrophes(input).toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Ikki matn yozilish variantlaridan qat'i nazar bir xilmi (imlo mashqlari uchun, L-08). */
export function equalsUzbek(a: string, b: string): boolean {
  return toComparableUzbek(a) === toComparableUzbek(b);
}
