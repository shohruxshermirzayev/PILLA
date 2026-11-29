import { describe, expect, it } from 'vitest';
import { formatUzPhone, normalizeUzPhone } from './phone.js';

describe('normalizeUzPhone', () => {
  it.each([
    ['901234567', '+998901234567'],
    ['90 123 45 67', '+998901234567'],
    ['(90) 123-45-67', '+998901234567'],
    ['998901234567', '+998901234567'],
    ['+998901234567', '+998901234567'],
    ['+998 90 123 45 67', '+998901234567'],
    ['  +998 (90) 123-45-67  ', '+998901234567'],
    ['998 33 000.00.01', '+998330000001'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeUzPhone(input)).toBe(expected);
  });

  it('bir raqamning turli yozilishi bitta qiymat beradi', () => {
    const variants = ['90 123 45 67', '+998901234567', '998 (90) 123-45-67'];
    expect(new Set(variants.map(normalizeUzPhone)).size).toBe(1);
  });

  it.each([
    ['', "bo'sh"],
    ['12345', 'qisqa'],
    ['9012345678', "o'n raqam"],
    ['+7 901 234 56 78', 'boshqa davlat kodi'],
    ['+901234567', "davlat kodisiz plyus"],
    ['998 012 345 678', 'operator kodi 0 bilan boshlanadi'],
    ['90 123 45 6a', 'harf aralashgan'],
    ['tel: 901234567', 'matn aralashgan'],
    ['99890+1234567', "plyus o'rtada"],
    ['9989012345678', "o'n uch raqam"],
  ])('%s rad etiladi (%s)', (input) => {
    expect(normalizeUzPhone(input)).toBeNull();
  });
});

describe('formatUzPhone', () => {
  it("me'yoriy raqamni o'qishga qulay ko'rinishga keltiradi", () => {
    expect(formatUzPhone('+998901234567')).toBe('+998 90 123 45 67');
  });

  it("me'yoriy bo'lmagan qiymatni o'zgartirmaydi", () => {
    expect(formatUzPhone('901234567')).toBe('901234567');
  });
});
