# NEXT-TASK

**Yangilangan:** 2026-12-02 19:50

## Vazifa

Xavfsizlik tuzatishlari S1–S9 ni tekshirish va yakunlash:
1. `supabase/tests/pedagogical-observation.test.ts`:
   - talabaning Storage oʻqishlari `download()` orqali;
   - yangi testlar: imzolash rad etiladi, Expert B-05 «koʻrinadi» videosini oʻqimaydi, eski reviziya `stale`, notoʻgʻri javoblar `22023`, rozilik yoki B-05 da eʼlon qilingan dars arxivga oʻtadi, qoralamada muqova rozilikni tozalaydi, audit maydonlari.
2. PGlite: `pnpm --filter @pilla/supabase test`.
3. Sinov steki (`pilla_iso`): rollback → ikkala migratsiyani qayta qoʻllash → haqiqiy Supabase testlari.
4. Ilova: `saveAnswersAction` reviziya bilan, `workspace.tsx` `stale` holati, UX A1–A6.

## Nima uchun muhim

S1 rozilik va B-05 kafolatini toʻldiradi. S2 talaba maʼlumoti yoʻqolishining oldini oladi.

## Fayllar

- migratsiya, rollback, `supabase/tests/{pedagogical-observation,rls-defaults}.test.ts`;
- `apps/web/src/app/[locale]/(app)/observation/actions.ts`;
- `apps/web/src/components/observation/{workspace,notes-panel,review-form}.tsx`;
- `apps/web/src/lib/observation/server.ts`.

## Testlar

PGlite, haqiqiy Supabase (sinov steki), `tsc`, `eslint`, veb birlik, build, e2e, brauzer.

## Kutilayotgan natija

Barcha testlar yashil. Ikki mantiqiy commit: (1) hujjatlar, (2) xavfsizlik tuzatishlari. Keyin push va CI.
