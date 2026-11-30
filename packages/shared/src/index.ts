export * from './access.js';
// 2-versiya rollari va ruxsatlari. Eski ro'yxat (yuqorida) apps/api olib tashlanmaguncha saqlanadi.
// `export * as` o'rniga import va eksport: Playwright testlari kodni Babel bilan o'giradi, u esa bu
// sintaksisni qo'shimcha sozlamasiz tushunmaydi. Natija bir xil.
import * as accessV2 from './v2/access.js';
export { accessV2 };
export * from './v2/database-errors.js';
export * from './locales.js';
export * from './platform.js';
export * from './text/uzbek.js';
export * from './text/transliterate.js';
export * from './auth/phone.js';
export * from './auth/username.js';
export * from './auth/password.js';
