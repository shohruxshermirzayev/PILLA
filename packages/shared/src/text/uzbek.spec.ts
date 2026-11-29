import { describe, expect, it } from 'vitest';
import { UZ_TURNED_COMMA, UZ_TUTUQ, equalsUzbek, normalizeUzbekApostrophes, toComparableUzbek } from './uzbek.js';

describe('normalizeUzbekApostrophes', () => {
  it.each(["o'", 'o`', 'o’', 'o‘', 'oʻ', 'oʼ', 'o´'])('%s → oʻ', (variant) => {
    expect(normalizeUzbekApostrophes(variant)).toBe(`o${UZ_TURNED_COMMA}`);
  });

  it.each(["g'", 'g`', 'g’', 'gʻ'])('%s → gʻ', (variant) => {
    expect(normalizeUzbekApostrophes(variant)).toBe(`g${UZ_TURNED_COMMA}`);
  });

  it('katta harflarda ham ishlaydi', () => {
    expect(normalizeUzbekApostrophes("O'zbekiston G'alaba")).toBe(
      `O${UZ_TURNED_COMMA}zbekiston G${UZ_TURNED_COMMA}alaba`,
    );
  });

  it('boshqa harfdan keyingi belgi tutuq belgisiga aylanadi', () => {
    expect(normalizeUzbekApostrophes("ma'no")).toBe(`ma${UZ_TUTUQ}no`);
    expect(normalizeUzbekApostrophes('sur’at')).toBe(`sur${UZ_TUTUQ}at`);
  });

  it("bir so'zda ikkala belgi", () => {
    expect(normalizeUzbekApostrophes("to'g'ri")).toBe(`to${UZ_TURNED_COMMA}g${UZ_TURNED_COMMA}ri`);
    expect(normalizeUzbekApostrophes("mo'tabar")).toBe(`mo${UZ_TURNED_COMMA}tabar`);
  });

  it("harfdan keyin kelmagan belgini o'zgartirmaydi", () => {
    expect(normalizeUzbekApostrophes("'kitob")).toBe("'kitob");
    expect(normalizeUzbekApostrophes("5' 10")).toBe("5' 10");
  });

  it("allaqachon me'yordagi matnni o'zgartirmaydi", () => {
    const normalized = normalizeUzbekApostrophes("o'qituvchi ma'ruza");
    expect(normalizeUzbekApostrophes(normalized)).toBe(normalized);
  });

  it("apostrofsiz matnni o'zgartirmaydi", () => {
    expect(normalizeUzbekApostrophes('kitob')).toBe('kitob');
    expect(normalizeUzbekApostrophes('')).toBe('');
  });
});

describe('toComparableUzbek', () => {
  it("katta-kichik harf va bo'shliqlarni tenglashtiradi", () => {
    expect(toComparableUzbek("  O'QITUVCHI   keldi ")).toBe(`o${UZ_TURNED_COMMA}qituvchi keldi`);
  });
});

describe('equalsUzbek', () => {
  it('turli apostrof bilan yozilgan bir xil javobni teng deb biladi', () => {
    expect(equalsUzbek("o'qituvchi", 'oʻqituvchi')).toBe(true);
    expect(equalsUzbek('O`qituvchi', 'o’qituvchi')).toBe(true);
    expect(equalsUzbek("g'isht", 'G‘isht ')).toBe(true);
  });

  it("apostrof tushib qolgan javobni teng deb bilmaydi", () => {
    expect(equalsUzbek("o'qituvchi", 'oqituvchi')).toBe(false);
    expect(equalsUzbek("ma'no", 'mano')).toBe(false);
  });

  it("boshqa so'zni teng deb bilmaydi", () => {
    expect(equalsUzbek('kitob', 'kitobi')).toBe(false);
  });
});
