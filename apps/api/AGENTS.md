# apps/api — PILLA server ilovasi

**Diqqat:** bu ilova 1-versiya poydevori; Phase 1 da baza `supabase/` ga ko'chiriladi va ilova olib tashlanadi (docs/DECISIONS.md: D-28, D-29). Yangi funksiya bu yerga qo'shilmaydi.

Spetsifikatsiya: `docs/` (2-versiya). Xulq o'zgarsa, avval hujjat yangilanadi.

## NestJS 12 haqida

- Bu versiya bilimingizdan yangiroq bo'lishi mumkin. Hujjatlar indeksi: https://docs.nestjs.com/llms.txt
- Paketlar faqat ESM: nisbiy importlar `.js` bilan tugaydi, `__dirname` yo'q (`import.meta.dirname`).
- Testlar Vitest da: `vi.fn()`, `jest.fn()` emas. Birlik testlari kod yonida (`*.spec.ts`), e2e testlar `test/` da.
- Tekshirish Zod bilan: `StandardSchemaValidationPipe` va `@Body({ schema })`.
- Yangi kutubxona qo'shishdan oldin Nest ning o'z paketi bor-yo'qligini tekshiring (`@nestjs/config`, `@nestjs/throttler`, `@nestjs/websockets`, `@nestjs/bullmq`, `@nestjs/terminus`, `@nestjs/storage`, `@nestjs/outbox`, `@nestjs/idempotency`).

## Loyiha qoidalari

- Tashqi telemetriya va bulut xizmatlari ulanmaydi: ma'lumot o'z serverimizda qoladi (docs/SECURITY_AND_PRIVACY.md).
  Generator qo'shgan `@nestjs/observe` shu sababli olib tashlangan; qayta qo'shilmaydi.
- Har bir so'rovda ruxsat serverda tekshiriladi (docs/ROLE_PERMISSION_MATRIX.md).
- Server xato matnini emas, xato kodini qaytaradi (docs/API_SPECIFICATION.md §2).
- Parol, kod, token va telefon raqami logga yozilmaydi.
- Barcha manzillar `/api/v1` ostida.

## Baza

- Drizzle ORM va PostgreSQL 18+ (D-23, D-24). Sxema: `src/database/schema/`; migratsiyalar: `drizzle/` (commit qilinadi).
- Sxema o'zgarsa: faylni tahrirlang → `pnpm db:generate --name=<qisqa_nom>` → hosil bo'lgan SQL ni o'qib chiqing → test yozing.
  Qo'llangan migratsiya fayli hech qachon tahrirlanmaydi: tuzatish yangi migratsiya bilan kiritiladi.
- Drizzle ifodalay olmaydigan narsalar (trigger, funksiya, boshlang'ich ma'lumot) uchun: `pnpm db:generate --custom --name=<nom>`.
- Bazani xizmatga `@InjectDrizzle()` bilan oling, turi `Database` (`src/database/database.types.ts`).
- Tranzaksiya: `db.transaction(async (tx) => ...)`; ichidagi barcha so'rovlar `tx` orqali.
- Faqat qo'shiladigan jadvallar (`audit_logs` va keyingilari) trigger bilan himoyalangan: ular uchun yangilash yoki o'chirish kodi yozilmaydi.
  Yangi shunday jadvalga `pilla_forbid_mutation()` funksiyasi uchun ikki trigger qo'shing (namuna: `drizzle/0001_...sql`).
- Ilovadagi qoidalar (username, telefon formati) bazada `CHECK` bilan takrorlanadi.
- Rollar va ruxsatlar manbai `@pilla/shared` (`access.ts`); bazadagi ro'yxat migratsiya bilan to'ldiriladi va test ikkalasi bir xilligini tekshiradi.
- Baza testlari `test/*.e2e-spec.ts` da: `createTestDatabase()` (`test/support/test-database.ts`). Standart holatda jarayon ichidagi PostgreSQL (PGlite), Docker kerak emas.
  `TEST_DATABASE_URL` berilsa, shu serverda vaqtinchalik baza yaratiladi va o'chiriladi; CI shu yo'l bilan haqiqiy PostgreSQL 18 ustida ham tekshiradi.
  Test har ikki yo'lda o'tishi kerak: xom SQL natijasini `executeRows()` bilan o'qing, drayverga xos turlarga tayanmang.
