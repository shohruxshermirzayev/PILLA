# CHATGPT-HANDOFF — PILLA (P, I, auth, koordinator)

**Yangilangan:** 2026-12-03 (+0500), CP-12 dan keyin (branchlar jadvali — [CURRENT-STATE.md](CURRENT-STATE.md)).
**Belgilar:** ✅ haqiqiy, tekshirilgan · ⏳ kutilmoqda · ❌ bajarilmagan · 🔮 reja.

## 1. Loyihaning joriy holati

- ✅ **P moduli** — kod va testlar tayyor; tayyorlik ro'yxati 6/14 ([launch-readiness.md](../modules/pedagogical-observation/docs/launch-readiness.md)). ❌ Asosiy lokal bazada P jadvallari yo'q (Q-1) — sahifa «ishga tushirilmagan» panelini ko'rsatadi.
- ✅ **I moduli (Fanlararo integratsiya)** — ishlaydigan MVP, AI'siz, alohida branch; CI ✅. Asosiy bazada yo'q (migratsiya faqat sinov stekida).
- ✅ **Auth** — login muammosi tushuntirildi (sayt sinov bazasiga ulangan edi); «seans eskirgan» holati; muhitlar ajratildi; testlar asosiy bazaga ulanmaydi.
- ✅ **Ekspert biriktirish interfeysi** (Admin → Foydalanuvchilar) — yangi `feat/admin-expert-assignments` branch, migratsiyasiz, CI Run 142 ✅. Oldin bu interfeys yo'q edi (tayyorlik hujjatidagi xato da'vo tuzatildi, CP-12); P va I ekspert oqimi shunga tayanadi.
- ✅ Asosiy baza faqat o'qildi: 28 Auth hisobi (2 haqiqiy + 26 test qoldig'i), P va I jadvallari 0.

## 2. Oxirgi commitlar va branchlar (merge, PR yo'q)

| Branch | Commitlar | CI |
|---|---|---|
| `feat/p-pedagogical-observation` | `7dee940` (J-21), `73a4490` (I nomi), `04c3c1a` (tayyorlik), `54cfb54` (CP-10), keyin shu commit | 123 ✅, 124 ✅, 131 ❌ (probe, vaqtinchalik), 133 ✅ |
| `fix/p-upload-cancel` (P ustida) | `212f3a7` (J-22) | 130 ✅ |
| `fix/auth-session-isolation` (P ustida) | `cee8898`, `5b07164`, `6054d0c`, `291edf1` | 126 ✅, 127 ✅, 128 ❌ (skaner), 129 ✅ |
| `feat/i-integration` (PL ustida) | `724a970`, `e711202` | 132 ✅ |
| `docs/coordinator-audit` (`develop` ustida) | `5640870` | 125 ✅ |

Papkalar: asosiy (`/Users/macbook/Dev/PILLA`, dev server 3000) — `fix/p-upload-cancel`; koordinator — `develop`.

## 3. Oxirgi bajarilgan ish (✅)

1. Auth: `getClaims` faqat imzoni tekshiradi → profil topilmasa `getUser` bilan sabab aniqlanadi; «Chiqish va qayta kirish».
2. Muhitlar: `SESSION_COOKIE_SCOPE`; sinov stekiga o'z JWT kaliti — tokenlar steklar orasida rad etiladi (isbotlangan).
3. Testlar asosiy yoki tashqi bazaga ulanmaydi (fail-closed; port tuzog'i ostida isbotlangan).
4. 26 ta test qoldig'i: zaxira (131 qator), tiklash va o'chirish skripti sinov stekida tekshirilgan — o'chirilmagan.
5. P: J-22 (bekor qilingan yuklash biriktirilmaydi; e2e mutatsiya isboti); tayyorlik hujjati (migratsiya bog'liqliklari, xeshlar, qabul ssenariylari).
6. P sahifasi 404 hodisasi (mening xatom — asosiy papka branchi) tuzatildi.
7. I MVP: `il_lessons` + RLS + audit; reja muharriri, topshirish, ko'rib chiqish; 4 til; testlar.

## 4. Hozirgi vazifa

Yo'q — egasining qarorlari kutilmoqda (8-band).

## 5. Tugallanmagan ishlar

- Q-1 qo'llash; 26 ta qoldiqni o'chirish; PR'lar.
- I: rubrika (D-63), fayl biriktirish, umumiy `Home.modules.integration` nomi, rus/ingliz nomi tasdig'i.
- Sinov steki sozlamalarini doimiy joyga ko'chirish.

## 6. Muammolar

- `first-admin` integratsiya testi va haqiqiy Supabase sxema testlari lokal ishlamaydi (sinov stekida `sinov_admin`); CI'da o'tadi.
- GitHub Free + private: branch himoyasi yo'q, Actions limiti joriy CI hajmidan 6–8 marta kam.
- Birlashtirishda P va I bir xil umumiy fayllarga yozadi (`messages`, `account-sections`, `rls-defaults`, test yordamchilari) — koordinator hal qiladi.

## 7. Qabul qilingan qarorlar

DECISIONS.md, 2026-12-03 qatorlari: A variant; `stale_session`; muhitlarni ajratish; fail-closed; J-22; Q-1 ni ekspertdan oldin qo'llash taklifi; I branch asosi, ma'lumot modeli, nomlar (taklif), formalar; asosiy papka qoidasi.

## 8. Foydalanuvchi ruxsatini talab qiladiganlar

Egasi 2026-12-03 da hammasiga ruxsat berdi; asosiy bazani o'zgartiruvchi 1–2-bandlar Claude Code xavfsizlik tekshiruvi tomonidan bloklandi — tayyor buyruqlar [OWNER-ACTIONS.md](OWNER-ACTIONS.md). Zaxira olingan va tekshirilgan.

1. Q-1 (asosiy lokal bazaga P migratsiyalari).
2. 26 ta test qoldig'ini o'chirish (`-v confirm=DELETE`).
3. PR va merge: PL → P (+ J-22) → auth → I.
4. I: `/integration`, `il_` (Q-6), rus/ingliz nomi.
5. Ekspert, B-05, O-1…O-9, Q-3…Q-13.

## 9. Oxirgi test natijalari (lokal, sinov steki)

| Branch | Natija |
|---|---|
| P (`73a4490` kod) | tsc/ESLint 0 xato, i18n 814×4, birlik 286, PGlite 586 (+31), e2e 54, build |
| `fix/p-upload-cancel` | birlik 289, e2e 56, brauzer 64 (+1 o'tkazildi), integratsiya 28 |
| `fix/auth-session-isolation` | birlik 303, PGlite 600 (+31), e2e 54, brauzer 65, integratsiya 29 |
| `feat/i-integration` | birlik 271, PGlite 574 (+31), e2e 49, brauzer 56, i18n 523×4, integratsiya 28 |

## 10. Keyingi 5 ustuvor vazifa

1. Egasi: Q-1 qarori (Admin P bilan darhol ishlay oladi).
2. Egasi: ekspertni tanlash va paket.
3. Egasi: 26 ta qoldiqni o'chirish.
4. Egasi/koordinator: PR'lar tartibi.
5. 🔮 Claude: sinov steki sozlamalarini doimiy joyga ko'chirish; Q-1 dan keyin qabul sinovi.

## 11. ChatGPT tekshirishi kerak bo'lgan fayllar

- Auth: `apps/web/src/lib/account.ts`, `src/lib/supabase/session-cookie.ts`, `src/lib/env.ts`, `supabase/tests/support/target-guard.ts`.
- J-22: `apps/web/src/app/api/observation/manage/lessons/[id]/media/route.ts`, `tests/e2e/observation-upload-cancel.e2e.test.ts`.
- I: `supabase/migrations/20261204100000_innovative_lessons.sql`, `apps/web/src/lib/integration/*`, `src/components/integration/*`, `tests/browser/integration.spec.ts`.
- `docs/modules/pedagogical-observation/docs/launch-readiness.md`.

## 12. Claude tavsiyasi

- Q-1 ni hozir zaxira bilan qo'llash: tasdiqlanmagan mazmun bazada e'lon qilinmaydi (D-69), Admin esa qoralama darslar va videolar bilan ishlay boshlaydi.
- PR'larni belgilangan tartibda ochish; har biridan keyin `develop` da CI.
