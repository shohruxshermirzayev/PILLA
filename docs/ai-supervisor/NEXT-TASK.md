# NEXT-TASK

**Yangilangan:** 2026-12-02 ~20:40

## Vazifa

Qayta audit (egasining koʻrsatmasi: joriy vazifalardan keyin testlar, xavfsizlik, kod sifati, UX/UI, metodika va hujjatlarni yana bir bor tekshirish), soʻng topilganlarni ustuvorlik boʻyicha tuzatish.

1. CI natijasini tekshirish (`3f5fa44` va hujjatlar commiti). Xato boʻlsa — birinchi navbatda.
2. Mustaqil qayta koʻrib chiqish (yangi agent, kod oʻzgarishlari `55fc31d..HEAD`): S1–S9 va UX tuzatishlari toʻgʻrimi, yangi xato kiritilmaganmi (ayniqsa `workspace.tsx` zaxira va reviziya mantigʻi, `po_media_readable`, `po_save_observation`).
3. Brauzerda qoʻlda koʻrish (skrinshot): ish joyi (sticky panel), «stale» xabari, tiklangan javoblar xabari, baholash xatosi, 360 px ru.
4. Hujjatlar izchilligi: raqamlar (testlar, funksiyalar, xeshlar) barcha hujjatlarda bir xil.

## Nima uchun muhim

Katta oʻzgarishlar toʻplami (SQL, avtosaqlash) kiritildi. Mustaqil koʻz va vizual tekshiruv regressiyani ushlaydi.

## Fayllar

- `apps/web/src/components/observation/{workspace,notes-panel,review-form,manage-forms}.tsx`, `resilient.ts`;
- migratsiya;
- `docs/modules/pedagogical-observation/**`.

## Testlar

Toʻliq toʻplam (sinov steki): tsc, eslint, i18n, build, birlik, PGlite, haqiqiy Supabase, integratsiya, e2e, brauzer.

## Kutilayotgan natija

Tasdiqlangan topilmalar tuzatilgan, testlar yashil, CI yashil, holat fayllari yangilangan.
