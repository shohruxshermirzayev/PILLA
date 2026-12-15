# NEXT-TASK

**Yangilangan:** 2026-12-07 (+0500).

## 2026-12-07 — `feat/production-readiness`: egasi qarori kutilmoqda

1. ✅ `preview/p-i-local` ga merge (`3e93457`, `b025422`; egasi ruxsati, CI yashil). `main`/`develop` ga merge va deploy —
   faqat egasi ruxsati bilan.
2. Staging server, domen, maxfiy sozlamalar — [OWNER-ACTIONS.md](OWNER-ACTIONS.md) «Production bloklovchilari».
3. Yurist: Maxfiylik siyosati va Shartlar loyihasi, transchegaraviy uzatish (Gmail, Gemini) —
   [../legal/AI-PRIVACY-AND-PERSONAL-DATA.md](../legal/AI-PRIVACY-AND-PERSONAL-DATA.md).

## 2026-12-06 — egasi qarori kutilmoqda

1. ✅ `feat/ai-mentor-audit` → `preview/p-i-local` (`32cff85`, push, CI 235); asosiy lokal bazaga 6 migratsiya (zaxiradan keyin).
2. `fix/l1-history-labels` (tarixda kodli maydonlar yorliq bilan) — ko'rib chiqish; preview'ga qo'shish egasi ruxsati bilan.
3. Ishchi SMTP (B-06, Q-03) — email kodi va email orqali tiklash shundan keyin haqiqiy foydalanuvchilarga ishlaydi.
4. L-1 AI qoralamalarini ekspert ko'rigi ([../L1-EXPERT-REVIEW.md](../L1-EXPERT-REVIEW.md)); AI mentor promptlari tasdig'i.
5. `main`/`develop` ga merge, deploy, production baza — faqat egasi qarori bilan.
6. `feat/admin-analytics` (D-75) — ko'rib chiqish; preview'ga qo'shish va asosiy lokal bazaga `20261209100000` (zaxiradan keyin) — egasi ruxsati bilan.
7. ✅ Claude: L-1 kontentini Admin to'liq boshqarishi — `feat/l1-admin-content` (D-76). Ko'rib chiqish; preview'ga qo'shish va asosiy lokal bazaga `20261210100000`, `20261210110000` (zaxiradan keyin) — egasi ruxsati bilan.
8. Ekspert: L-1 qoralamalarini ko'rib chiqib, tekshirilgan manbani `source_ref` ga yozish; nashr — Admin.

## Tarix (2026-12-04)

## Claude uchun faol vazifa yo'q — egasining qarorlari kutilmoqda

Bajarilgan va CI'dan o'tgan: auth (`fix/auth-session-isolation`), J-22 (`fix/p-upload-cancel`), I moduli MVP va qo'llanmasi (`feat/i-integration`), umumiy kontrast (`fix/form-message-contrast`), ekspert biriktirish interfeysi (`feat/admin-expert-assignments`), P tayyorlik hujjati va nazoratchi fayllari (`feat/p-pedagogical-observation`).

## Egasi (tayyor buyruqlar — [OWNER-ACTIONS.md](OWNER-ACTIONS.md); zaxira olingan)

1. **Q-1 ✅ qo'llandi (CP-15).** Egasi: `localhost:3000/uz/observation` ni Admin va talaba bilan ochib tasdiqlash; keyin ekspert biriktirish va xarita/rubrika ekspert ko'rigi.
2. **I migratsiyasi ✅ qo'llandi (CP-18).** Egasi: `localhost:3001/uz/integration` da Admin va talaba bilan tekshirish; I endi 3000-portda (`preview/p-i-local`); haqiqiy PR va `develop` ga birlashtirish — egasining qarori (yechimlar preview'da sinalgan). Qolgan I vazifalari — AI (N-10), rubrika (D-63), fayl biriktirish, Q-6.
2a. **3001-port sinovi qoldig'i (4 FAQAT-SINOV hisobi, 2 reja):** `docker exec -i supabase_db_pilla psql -U postgres < ~/Dev/PILLA-backups/2026-12-04-test-residue-i/delete-faqat-sinov.sql` (nusxada sinalgan).
2b. **26 ta test qoldig'ini o'chirish:** `~/Dev/PILLA-backups/2026-12-03-test-residue/delete-test-residue.sql`, `-v confirm=DELETE`.
3. **PR va merge tartibi:** PL → scroll-behavior → kontrast → admin ekspert biriktirish → P (+ J-22 + audit) → auth → I (konfliktlar va yechimlar — COORDINATOR-AUDIT 12.4.5).
4. **I:** marshrut `/integration` va prefiks `il_` (Q-6), rus/ingliz nomi.
5. Ekspert paketi; B-05; O-1…O-9; Q-3…Q-13.

## Claude (tasdiqdan keyin)

- Q-1: zaxira → `supabase migration up` → qabul sinovi (launch-readiness 6-bo'lim); 4-qadam — ekspertni yangi interfeys orqali biriktirish (admin branch birlashtirilgach).
- I: rubrika tasdiqlangach baholash; fayl biriktirish (qaror bilan); umumiy `Home.modules.integration` nomi (koordinator).

## Testlar

Har o'zgarishdan keyin: tsc, ESLint, i18n, birlik, PGlite, e2e, build, brauzer (sinov stekida), maxfiy kalit skaneri (`node tools/ci/scan-secrets.mjs`) — push'dan oldin; keyin CI.
