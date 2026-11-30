import { describe, expect, it } from 'vitest';
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH, utf8ByteLength, validatePassword } from './password.js';

describe('validatePassword', () => {
  it.each([
    'Tosh-kent 2026 bahor',
    'kitob!daftar7ruchka',
    "o'qituvchi-Bo'laman9",
    'Ҳар куни 3 саҳифа',
    '  bosh va oxirida bo\'shliq  ',
    'x'.repeat(PASSWORD_MIN_LENGTH - 1) + '7',
  ])('%j qabul qilinadi', (password) => {
    expect(validatePassword(password, { username: 'aziza_k' })).toBeNull();
  });

  it('10 belgidan qisqa parol qabul qilinmaydi', () => {
    expect(validatePassword('Qisqa-123')).toBe('too_short');
    expect(validatePassword('')).toBe('too_short');
  });

  it("uzunlik belgilar bo'yicha sanaladi: 10 ta kirill harfi yetarli", () => {
    expect(validatePassword('ўқитувчи27')).toBeNull();
    expect(validatePassword('ўқитувчи2')).toBe('too_short');
  });

  it('72 baytdan uzun parol qabul qilinmaydi: undan keyingi qismi hisobga olinmas edi', () => {
    expect(validatePassword('a1'.repeat(PASSWORD_MAX_BYTES / 2) + 'b')).toBe('too_long');
    // Kirill harfi ikki bayt: 37 ta harf 74 bayt.
    expect(validatePassword('ж'.repeat(36) + 'я')).toBe('too_long');
    expect(validatePassword('Kitob-daftar-7'.padEnd(PASSWORD_MAX_BYTES, 'z'))).toBeNull();
  });

  it.each([
    ['d.karimova', 'd.karimova'],
    ['D.Karimova', '  d.karimova '],
    ['aziza_kaziza_k', 'aziza_k'],
    ['aziza_k2004', 'aziza_k'],
    ['Aziza_K123!', 'aziza_k'],
    ['sardor.99_1', 'sardor.99'],
  ])("%j parol %j username'ga teng yoki undan yasalgan", (password, username) => {
    expect(validatePassword(password, { username })).toBe('same_as_username');
  });

  it("username'dan boshlanib, davomi mazmunli bo'lgan parol qabul qilinadi", () => {
    expect(validatePassword('aziza_k kitob o\'qiydi', { username: 'aziza_k' })).toBeNull();
  });

  it.each([
    '1234567890',
    '0987654321',
    'qwertyuiop',
    'QwertyUIOP',
    'Password123',
    '1q2w3e4r5t',
    'uzbekistan',
    'parol12345',
    'administrator',
  ])("keng tarqalgan parol %j qabul qilinmaydi (harf registri farq qilmaydi)", (password) => {
    expect(validatePassword(password)).toBe('too_common');
  });

  it.each(['aaaaaaaaaa', '7777777777777', '1212121212', 'abcabcabcabc', 'abcabcabcab', 'xyzwxyzwxyzw'])(
    'bitta bo\'lakning takroridan iborat parol %j qabul qilinmaydi',
    (password) => {
      expect(validatePassword(password)).toBe('too_common');
    },
  );

  it.each(['2345678901', '5432109876', 'asdfghjklz', 'wertyuiopa', 'defghijklmn', 'йцукенгшщз'])(
    'klaviatura qatori yoki ketma-ketlikdan iborat parol %j qabul qilinmaydi',
    (password) => {
      expect(validatePassword(password)).toBe('too_common');
    },
  );

  it("parol o'zgartirilmaydi: bo'shliq ham hisobga olinadi", () => {
    // 9 belgi va bitta bo'shliq — 10 belgi.
    expect(validatePassword('Kitob-12 ')).toBe('too_short');
    expect(validatePassword('Kitob-123 ')).toBeNull();
  });
});

describe('utf8ByteLength', () => {
  it.each([
    ['', 0],
    ['abc', 3],
    ["o'qituvchi", 10],
    ['oʻqituvchi', 11],
    ['ўқитувчи', 16],
    ['€', 3],
    ['😀', 4],
    ['a😀b', 6],
  ])('%j — %i bayt', (value, bytes) => {
    expect(utf8ByteLength(value)).toBe(bytes);
  });

  it("juftsiz surrogat almashtiruvchi belgi (3 bayt) sifatida sanaladi", () => {
    expect(utf8ByteLength('\ud800')).toBe(3);
    expect(utf8ByteLength('a\udfffb')).toBe(5);
  });
});
