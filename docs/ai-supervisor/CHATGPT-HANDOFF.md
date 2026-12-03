# CHATGPT-HANDOFF — PILLA (P moduli, auth, koordinator)

**Yangilangan:** 2026-12-03 (+0500), avtonom rejim davomida.
**Belgilar:** ✅ haqiqiy, tekshirilgan · ⏳ kutilmoqda · ❌ bajarilmagan · 🔮 reja.

## 1. Loyihaning joriy holati

- ✅ P moduli kod va testlar bo'yicha tayyor; tayyorlik ro'yxati 6/14 — qolgani egasi, ekspert va mijozga bog'liq ([launch-readiness.md](../modules/pedagogical-observation/docs/launch-readiness.md)).
- ❌ Asosiy lokal bazada P migratsiyalari yo'q (Q-1) — shuning uchun P sahifasi «ishga tushirilmagan» deydi.
- ✅ Login muammosi tushuntirildi va tuzatildi: dev server asosiy stekka qaytarildi; auth kodi «seans eskirgan» holatini to'g'ri ko'rsatadi (alohida branch).
- ✅ Sinov va asosiy muhit ajratildi (cookie doirasi, sinov stekining JWT kaliti, testlar uchun fail-closed himoya).
- ⏳ I moduli (Fanlararo integratsiya) — navbatdagi ish, alohida branch.

## 2. Oxirgi commitlar va branchlar

| Branch | Commit | CI |
|---|---|---|
| `feat/p-pedagogical-observation` | `7dee940` (J-21), `73a4490` (I nomi), keyin hujjat commiti | Run 123 ✅, 124 ✅ |
| `fix/p-upload-cancel` | `212f3a7` (J-22) | Run 130 ✅ |
| `fix/auth-session-isolation` | `cee8898`, `5b07164`, `6054d0c`, `291edf1` | 126 ✅, 127 ✅, 128 ❌ (skaner), 129 ✅ |
| `docs/coordinator-audit` | `5640870` | 125 ✅ |
| `feat/i-integration` | `724a970`, `e711202` (I moduli MVP) | CP-10 |

`main`/`develop` ga push va merge yo'q. PR ochilmagan.

## 3. Oxirgi bajarilgan ish (✅)

1. P: J-21 — «modul bazada yo'q» holati alohida xabar va jurnal bilan.
2. Auth: profil topilmasa Auth'dan tekshirish (`stale_session`), «Chiqish va qayta kirish».
3. Muhitlar: `SESSION_COOKIE_SCOPE`; sinov stekiga o'z JWT kaliti — tokenlar steklar orasida rad etiladi (isbotlangan).
4. Testlar asosiy yoki tashqi bazaga ulanmaydi (fail-closed; tuzoq ostida isbotlangan).
5. 26 ta test qoldig'i: zaxira, tiklash va o'chirish skripti (sinov stekida ROLLBACK bilan sinalgan) — o'chirilmagan.
6. P: J-22 — bekor qilingan video yuklash darsga biriktirilmaydi (e2e, mutatsiya isboti).
7. P tayyorlik hisoboti va qabul sinovi ssenariylari.

## 4. Hozirgi vazifa

I moduli MVP tayyor (`feat/i-integration`, lokal testlar o'tdi; CI — CP-10). P sahifasidagi «hech narsa ko'rinmaydi» hodisasi tushuntirildi va tuzatildi (asosiy papka P branchiga qaytarildi).

## 5. Tugallanmagan ishlar

- Q-1 qo'llash; 26 ta qoldiqni o'chirish; ekspert ko'rigi; haqiqiy darslar va rozilik; B-05.
- PR va merge tartibi; Q-3…Q-13.
- Sinov steki konfiguratsiyasini doimiy joyga ko'chirish.

## 6. Muammolar

- GitHub Free + private repo: branch himoyasi yo'q, Actions limiti yetmaydi (github/docs manbasi bilan tasdiqlangan).
- `first-admin` integratsiya testi va haqiqiy Supabase sxema testlari lokal yurmaydi (sinov stekida `sinov_admin` bor); CI'da o'tadi.
- Bekor qilish juda kech bosilsa (biriktirish tugagan) fayl qoladi — J-22 cheklovi.

## 7. Qabul qilingan qarorlar

DECISIONS.md — 2026-12-03 qatorlari: A variant; `stale_session`; muhitlarni ajratish; fail-closed himoya; J-22; Q-1 ni ekspertdan oldin qo'llash taklifi.

## 8. Foydalanuvchi ruxsatini talab qiladiganlar

1. Q-1 (asosiy lokal bazaga P migratsiyalari).
2. 26 ta test qoldig'ini o'chirish (`-v confirm=DELETE`).
3. PR'lar va merge (PL → P + J-22 → auth → I).
4. Ekspert, B-05, O-1…O-9; Q-3…Q-13; pullik tarif yoki ko'rinish (taqiqlangan, faqat egasi).

## 9. Oxirgi test natijalari (lokal)

| Branch | Natija |
|---|---|
| P (`73a4490`) | tsc/ESLint 0 xato, i18n 814×4, birlik 286, PGlite 586 (+31), e2e 54, build |
| `fix/p-upload-cancel` | birlik 289, e2e 56, brauzer 64 (+1 o'tkazildi), integratsiya 28; skaner toza |
| `fix/auth-session-isolation` | birlik 303, PGlite 600 (+31), e2e 54, brauzer 65, integratsiya 29 |

## 10. Keyingi 5 ustuvor vazifa

1. 🔮 I moduli MVP — kod, testlar, CI.
2. Egasi: Q-1 qarori.
3. Egasi: 26 ta qoldiqni o'chirish tasdig'i.
4. Egasi: ekspert paketi.
5. Koordinator: PR'lar tartibi va GitHub himoyasi rejasi (Q-3/Q-4).

## 11. ChatGPT tekshirishi kerak bo'lgan fayllar

- `apps/web/src/lib/account.ts` (`resolveMissingProfile`), `src/lib/supabase/session-cookie.ts`, `src/lib/env.ts` — auth branch.
- `supabase/tests/support/target-guard.ts` — auth branch.
- `apps/web/src/app/api/observation/manage/lessons/[id]/media/route.ts`, `src/lib/observation/storage.ts`, `tests/e2e/observation-upload-cancel.e2e.test.ts` — J-22.
- `docs/modules/pedagogical-observation/docs/launch-readiness.md`.

## 12. Claude tavsiyasi

- Q-1 ni hozir qo'llash (zaxira bilan) — Admin darhol qoralama darslar va videolar bilan ishlay oladi; tasdiqlanmagan mazmun bazada e'lon qilinmaydi.
- Ekspertni tanlash — talabalar uchun ishga tushishning yagona uzun yo'li.
