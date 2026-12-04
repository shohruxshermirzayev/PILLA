# NEXT-TASK

**Yangilangan:** 2026-12-04 (+0500), CP-14.

## Claude uchun faol vazifa yo'q — egasining qarorlari kutilmoqda

Bajarilgan va CI'dan o'tgan: auth (`fix/auth-session-isolation`), J-22 (`fix/p-upload-cancel`), I moduli MVP va qo'llanmasi (`feat/i-integration`), umumiy kontrast (`fix/form-message-contrast`), ekspert biriktirish interfeysi (`feat/admin-expert-assignments`), P tayyorlik hujjati va nazoratchi fayllari (`feat/p-pedagogical-observation`).

## Egasi (tayyor buyruqlar — [OWNER-ACTIONS.md](OWNER-ACTIONS.md); zaxira olingan)

1. **Q-1 (bloker):** P migratsiyalarini asosiy lokal bazaga qo'llash — busiz brauzerda «ishga tushirilmagan» xabari qoladi. Asosiy baza nusxasida repetitsiya ✅ (OWNER-ACTIONS 2.1); tartib, xavflar, yangi zaxira va orqaga qaytarish — 2.2–2.4. Migratsiyalar muzlatilgan — ekspertdan oldin ham mumkin ([launch-readiness.md](../modules/pedagogical-observation/docs/launch-readiness.md)).
2. **26 ta test qoldig'ini o'chirish:** `~/Dev/PILLA-backups/2026-12-03-test-residue/delete-test-residue.sql`, `-v confirm=DELETE`.
3. **PR va merge tartibi:** PL → kontrast → admin ekspert biriktirish → P (+ J-22 + audit) → auth → I (konfliktlar va yechimlar — COORDINATOR-AUDIT 12.4.5).
4. **I:** marshrut `/integration` va prefiks `il_` (Q-6), rus/ingliz nomi.
5. Ekspert paketi; B-05; O-1…O-9; Q-3…Q-13.

## Claude (tasdiqdan keyin)

- Q-1: zaxira → `supabase migration up` → qabul sinovi (launch-readiness 6-bo'lim); 4-qadam — ekspertni yangi interfeys orqali biriktirish (admin branch birlashtirilgach).
- I: rubrika tasdiqlangach baholash; fayl biriktirish (qaror bilan); umumiy `Home.modules.integration` nomi (koordinator).

## Testlar

Har o'zgarishdan keyin: tsc, ESLint, i18n, birlik, PGlite, e2e, build, brauzer (sinov stekida), maxfiy kalit skaneri (`node tools/ci/scan-secrets.mjs`) — push'dan oldin; keyin CI.
