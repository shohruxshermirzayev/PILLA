import { describe, expect, it } from 'vitest';
import { DATABASE_ERRORS, isDatabaseErrorCode } from './database-errors.js';

describe('DATABASE_ERRORS', () => {
  it("har bir kod besh belgili SQLSTATE va 'PL' bilan boshlanadi", () => {
    for (const code of Object.values(DATABASE_ERRORS)) expect(code).toMatch(/^PL[0-9]{3}$/);
  });

  it('kodlar takrorlanmaydi', () => {
    const codes = Object.values(DATABASE_ERRORS);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("isDatabaseErrorCode faqat ro'yxatdagi kodlarni taniydi", () => {
    expect(isDatabaseErrorCode('PL001')).toBe(true);
    expect(isDatabaseErrorCode('PL999')).toBe(false);
    expect(isDatabaseErrorCode('23505')).toBe(false);
    expect(isDatabaseErrorCode(null)).toBe(false);
  });
});
