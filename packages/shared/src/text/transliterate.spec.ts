import { describe, expect, it } from 'vitest';
import { latinToCyrillic } from './transliterate.js';

describe('latinToCyrillic', () => {
  it.each([
    ['kitob', 'китоб'],
    ['maktab', 'мактаб'],
    ['qalam', 'қалам'],
    ['hayot', 'ҳаёт'],
    ['xalq', 'халқ'],
    ['shahar', 'шаҳар'],
    ['choy', 'чой'],
    ["o'qituvchi", 'ўқитувчи'],
    ["g'alaba", 'ғалаба'],
    ["to'g'ri", 'тўғри'],
    ["yo'l", 'йўл'],
    ["yo'q", 'йўқ'],
    ['yoz', 'ёз'],
    ['dunyo', 'дунё'],
    ['yulduz', 'юлдуз'],
    ['yaxshi', 'яхши'],
    ['yer', 'ер'],
    ['ertak', 'эртак'],
    ['kecha', 'кеча'],
    ['poeziya', 'поэзия'],
    ["ma'no", 'маъно'],
    ["san'at", 'санъат'],
    ['bosqich', 'босқич'],
    ['tilshunoslik', 'тилшунослик'],
  ])('%s → %s', (latin, cyrillic) => {
    expect(latinToCyrillic(latin)).toBe(cyrillic);
  });

  it.each([
    ['integratsiya', 'интеграция'],
    ['navigatsiya', 'навигация'],
    ['Integratsiya', 'Интеграция'],
    ['kompetensiya', 'компетенция'],
    ['kompetensiyalar', 'компетенциялар'],
    ['Kompetensiya', 'Компетенция'],
    ['otsiz', 'отсиз'],
    ['pensiya', 'пенсия'],
    // "ts" + "i" + unli yoki "e": ц
    ['innovatsion', 'инновацион'],
    ['Innovatsion darslar', 'Инновацион дарслар'],
    ['sotsial', 'социал'],
    ['emotsional', 'эмоционал'],
    ['litsey', 'лицей'],
    ['protsess', 'процесс'],
    ['retsept', 'рецепт'],
    ['konstitutsiyaviy', 'конституциявий'],
    // o'zbekcha so'zlarda "t" + "s" o'zgarmaydi
    ['oʻtsa', 'ўтса'],
    ['oʻtsin', 'ўтсин'],
    ['ketsangiz', 'кетсангиз'],
    ['aytsam', 'айтсам'],
    // -ksiya: кция
    ['funksiya', 'функция'],
    ['leksiya', 'лекция'],
    ['Aksiya', 'Акция'],
    ['kolleksiyalar', 'коллекциялар'],
    ['instruksiya', 'инструкция'],
    // istisno o'zaklar
    ['ssenariy', 'сценарий'],
    ['Ssenariylar', 'Сценарийлар'],
    ['stansiya', 'станция'],
    ['tendensiya', 'тенденция'],
    // "s" o'z o'rnida qoladigan o'zlashma so'zlar
    ['versiya', 'версия'],
    ['sertifikat', 'сертификат'],
    ['sessiya', 'сессия'],
  ])('o\'zlashma so\'zlar: %s → %s', (latin, cyrillic) => {
    expect(latinToCyrillic(latin)).toBe(cyrillic);
  });

  it('istisno faqat so\'z boshida ishlaydi', () => {
    expect(latinToCyrillic('kasbiy kompetensiya')).toBe('касбий компетенция');
  });

  it('apostrofning turli yozilishini bir xil qabul qiladi', () => {
    for (const variant of ["o'qish", 'o`qish', 'o’qish', 'oʻqish']) {
      expect(latinToCyrillic(variant)).toBe('ўқиш');
    }
  });

  it('bosh harfni saqlaydi', () => {
    expect(latinToCyrillic('Toshkent')).toBe('Тошкент');
    expect(latinToCyrillic('Shahar')).toBe('Шаҳар');
    expect(latinToCyrillic("O'zbekiston")).toBe('Ўзбекистон');
    expect(latinToCyrillic('Yangi')).toBe('Янги');
    expect(latinToCyrillic('Ertak')).toBe('Эртак');
  });

  it("gapdagi tinish belgilari va raqamlar o'zgarmaydi", () => {
    expect(latinToCyrillic("Besh modul, bitta yo'l.")).toBe('Беш модул, битта йўл.');
    expect(latinToCyrillic('10 000 soʻm')).toBe('10 000 сўм');
  });

  it("ICU o'rinbosar nomini o'zgartirmaydi", () => {
    expect(latinToCyrillic('{number}-bosqich')).toBe('{number}-босқич');
    expect(latinToCyrillic('Salom, {name}!')).toBe('Салом, {name}!');
  });

  it("ICU plural kalit so'zlarini o'zgartirmaydi, ichidagi matnni o'giradi", () => {
    expect(latinToCyrillic('{count, plural, one {# dars} other {# dars}}')).toBe(
      '{count, plural, one {# дарс} other {# дарс}}',
    );
  });

  it("kirill matnni o'zgartirmaydi", () => {
    expect(latinToCyrillic('Русский')).toBe('Русский');
  });
});
