import { describe, expect, it } from 'vitest';
import { AUTH_IDENTIFIER_DOMAIN, authIdentifier, normalizeUsername, validateUsername } from './username.js';

describe('normalizeUsername', () => {
  it("registr va chetdagi bo'shliqlarni olib tashlaydi", () => {
    expect(normalizeUsername('  Aziza_K ')).toBe('aziza_k');
  });

  it('turli registrda yozilgan bir xil username bitta qiymat beradi', () => {
    expect(normalizeUsername('Sardor.99')).toBe(normalizeUsername('SARDOR.99'));
  });
});

describe('validateUsername', () => {
  it.each(['aziza', 'sardor_99', 'd.karimova', 'abc', 'a'.repeat(30), 'Aziza'])('%s qabul qilinadi', (username) => {
    expect(validateUsername(username)).toBeNull();
  });

  it.each([
    ['ab', 'too_short'],
    ['', 'too_short'],
    ['a'.repeat(31), 'too_long'],
    ['9aziza', 'invalid_start'],
    ['_aziza', 'invalid_start'],
    ['.aziza', 'invalid_start'],
    ['aziza karimova', 'invalid_chars'],
    ["o'tkir", 'invalid_chars'],
    ['азиза', 'invalid_start'],
    ['aziza-k', 'invalid_chars'],
    ['aziza@mail', 'invalid_chars'],
    ['admin', 'reserved'],
    ['PILLA', 'reserved'],
    [' Support ', 'reserved'],
    ['expert', 'reserved'],
    ['Ekspert', 'reserved'],
    ['tech_admin', 'reserved'],
    ['superadmin', 'reserved'],
  ])('%s → %s', (username, expected) => {
    expect(validateUsername(username)).toBe(expected);
  });
});

describe('authIdentifier', () => {
  it("username'dan texnik manzil hosil qiladi", () => {
    expect(authIdentifier('aziza_k')).toBe('aziza_k@users.pilla.invalid');
  });

  it("registr va chetdagi bo'shliqlar natijaga ta'sir qilmaydi: bir username — bitta manzil", () => {
    expect(authIdentifier('  Aziza_K ')).toBe(authIdentifier('aziza_k'));
  });

  it('domen hech qachon xat qabul qilmaydigan zaxira domen (.invalid)', () => {
    expect(AUTH_IDENTIFIER_DOMAIN.endsWith('.invalid')).toBe(true);
  });
});
