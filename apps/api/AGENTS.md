# apps/api — PILLA server ilovasi

Spetsifikatsiya: `docs/` (asosiylari: 04, 08, 09, 10, 13). Xulq o'zgarsa, avval hujjat yangilanadi.

## NestJS 12 haqida

- Bu versiya bilimingizdan yangiroq bo'lishi mumkin. Hujjatlar indeksi: https://docs.nestjs.com/llms.txt
- Paketlar faqat ESM: nisbiy importlar `.js` bilan tugaydi, `__dirname` yo'q (`import.meta.dirname`).
- Testlar Vitest da: `vi.fn()`, `jest.fn()` emas. Birlik testlari kod yonida (`*.spec.ts`), e2e testlar `test/` da.
- Tekshirish Zod bilan: `StandardSchemaValidationPipe` va `@Body({ schema })`.
- Yangi kutubxona qo'shishdan oldin Nest ning o'z paketi bor-yo'qligini tekshiring (`@nestjs/config`, `@nestjs/throttler`, `@nestjs/websockets`, `@nestjs/bullmq`, `@nestjs/terminus`, `@nestjs/storage`, `@nestjs/outbox`, `@nestjs/idempotency`).

## Loyiha qoidalari

- Tashqi telemetriya va bulut xizmatlari ulanmaydi: ma'lumot o'z serverimizda qoladi (docs/01 §5, docs/13 §10).
  Generator qo'shgan `@nestjs/observe` shu sababli olib tashlangan; qayta qo'shilmaydi.
- Har bir so'rovda ruxsat serverda tekshiriladi (docs/04 §6).
- Server xato matnini emas, xato kodini qaytaradi (docs/10 §2).
- Parol, kod, token va telefon raqami logga yozilmaydi.
- Barcha manzillar `/api/v1` ostida.
