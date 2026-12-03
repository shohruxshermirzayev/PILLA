import { describe, expect, it } from 'vitest';
import { tmpdir } from 'node:os';
import { assertSafeTestTarget, mainStackConfigPath, mainStackPorts, UnsafeTestTargetError } from './support/target-guard.js';

/**
 * Test bazasi himoyasi (fail-closed): to'liq yo'l testlari asosiy lokal stekda yoki tashqi serverda boshlanmaydi.
 * Muhit har testda aniq beriladi — CI'ning o'z o'zgaruvchilari natijaga ta'sir qilmaydi.
 */
const MAIN = mainStackPorts();
const sandbox = {
  SUPABASE_DB_URL: 'postgresql://postgres:postgres@127.0.0.1:55622/postgres',
  SUPABASE_API_URL: 'http://127.0.0.1:55621',
};

describe('test bazasi himoyasi', () => {
  it('asosiy stek portlari supabase/config.jsonc dan olinadi (API, baza, shadow)', () => {
    expect([...MAIN].sort((a, b) => a - b)).toEqual([54320, 54321, 54322]);
  });

  it('manzil berilmagan (jarayon ichidagi baza) yoki alohida lokal sinov steki — ruxsat', () => {
    expect(() => assertSafeTestTarget({}, MAIN)).not.toThrow();
    expect(() => assertSafeTestTarget(sandbox, MAIN)).not.toThrow();
    expect(() => assertSafeTestTarget({ SUPABASE_API_URL: 'http://localhost:55621' }, MAIN)).not.toThrow();
  });

  it.each([
    ['SUPABASE_DB_URL', 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'],
    ['SUPABASE_API_URL', 'http://127.0.0.1:54321'],
    ['SUPABASE_API_URL', 'http://localhost:54321/'],
    ['SUPABASE_DB_URL', 'postgres://postgres:postgres@[::1]:54320/postgres'],
  ])('asosiy lokal stek (%s = %s) — lokalda testlar boshlanmaydi', (variable, value) => {
    expect(() => assertSafeTestTarget({ ...sandbox, [variable]: value }, MAIN)).toThrowError(UnsafeTestTargetError);
  });

  it('GitHub Actions — asosiy portlar ruxsat (stek har safar toza yaratiladi)', () => {
    const ci = { GITHUB_ACTIONS: 'true', SUPABASE_DB_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', SUPABASE_API_URL: 'http://127.0.0.1:54321' };
    expect(() => assertSafeTestTarget(ci, MAIN)).not.toThrow();
    // `CI=true` yetarli emas: faqat GitHub Actions'ning o'zgaruvchisi.
    expect(() => assertSafeTestTarget({ ...ci, GITHUB_ACTIONS: undefined, CI: 'true' }, MAIN)).toThrowError(UnsafeTestTargetError);
  });

  it.each([
    'postgresql://postgres:maxfiy-parol@db.abcdefghijklmnop.supabase.co:5432/postgres',
    'postgresql://postgres:maxfiy-parol@10.0.0.5:55622/postgres',
    'https://abcdefghijklmnop.supabase.co',
  ])('tashqi yoki lokal bo‘lmagan server (%s) — hech qachon, CI\'da ham', (value) => {
    const variable = value.startsWith('postgres') ? 'SUPABASE_DB_URL' : 'SUPABASE_API_URL';
    for (const ci of [undefined, 'true']) {
      expect(() => assertSafeTestTarget({ ...sandbox, GITHUB_ACTIONS: ci, [variable]: value }, MAIN)).toThrowError(UnsafeTestTargetError);
    }
  });

  it("o'qib bo'lmaydigan manzil — rad etiladi (jim o'tkazib yuborilmaydi)", () => {
    expect(() => assertSafeTestTarget({ SUPABASE_DB_URL: 'bu manzil emas' }, MAIN)).toThrowError(UnsafeTestTargetError);
  });

  it("xato xabarida manzil va parol yo'q — faqat o'zgaruvchi nomi va port", () => {
    try {
      assertSafeTestTarget({ SUPABASE_DB_URL: 'postgresql://postgres:maxfiy-parol@127.0.0.1:54322/postgres' }, MAIN);
      expect.unreachable();
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('SUPABASE_DB_URL');
      expect(message).toContain('54322');
      expect(message).not.toContain('maxfiy-parol');
      expect(message).not.toContain('postgresql://');
    }
  });

  it('konfiguratsiya repozitoriyning istalgan papkasidan topiladi; topilmasa — xato (portlar noma’lum bo‘lsa ruxsat yo‘q)', () => {
    expect(mainStackConfigPath(process.cwd())).toMatch(/supabase\/config\.jsonc$/);
    expect(() => mainStackConfigPath(tmpdir())).toThrowError(UnsafeTestTargetError);
  });

  it('JSONC izohlari olib tashlanadi, satr ichidagi `//` (manzil) saqlanadi', () => {
    const text = '{\n  // izoh\n  "api": { "port": 1111 }, /* blok */\n  "db": { "port": 2222, "shadow_port": 3333 },\n  "auth": { "site_url": "http://localhost:3000" }\n}';
    expect([...mainStackPorts(text)]).toEqual([1111, 2222, 3333]);
  });
});
