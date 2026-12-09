# CURRENT-STATE — P moduli (Pedagogik kuzatuv) va koordinator ishlari

> Bu fayl ChatGPT nazoratchisi va keyingi Claude Code sessiyasi uchun. Maxfiy qiymatlar yozilmaydi.
> Ziddiyat bo'lsa Git, kod va testlarning haqiqiy holati asosiy hisoblanadi.

**Yangilangan:** 2026-12-09 (+0500).

## 2026-12-09 — Serverga tayyorlash: to'lov, blokerlar, videolar (eng so'nggi holat)

**Preview'ga merge (egasi ruxsati, 2026-12-09):** `preview/p-i-local` 4127985 → `cdfba6c`.

* `44ff561` — `feat/pilla-payment-system`.
* `cdfba6c` — `feat/production-blockers`; ci.yml ziddiyati `feat/guide-videos` dagi sinalgan birlashma bilan hal qilindi.

`main`/`develop` ga merge yo'q. Deploy yo'q. Production bazasi va Storage tegilmagan.

Preview CI Run 351 yashil.

**Asosiy lokal baza (54322) va `~/Dev/PILLA` (3000-port) yangilandi** (egasi ruxsati, 2026-12-09):

* Avval zaxira: `~/Dev/PILLA-backups/2026-12-09-before-payment-merge/pilla-20261209T030716Z`. Tiklash sinovi: 90 jadval,
  2154 qator mos.
* 3 migratsiya qo'llandi — jami 60. Mavjud qatorlar o'zgarmadi: faqat 2 ta yangi bo'sh jadval va 1 ta ruxsat qo'shildi.
* Karta to'lovi bazada o'chiq. `staff_mfa_required` o'chiq.
* `~/Dev/PILLA` → cdfba6c (fast-forward). Bog'liqliklar o'zgarmagan.
* Xizmatlar qayta ishga tushirildi: web 3000 (`PAYMENTS_TEST_MODE=on`), AI 8000, API 4000.
* Brauzerda tekshirildi (`FAQAT SINOV` hisoblari, 1280 va 360 px): Admin to'lovlar, foydalanuvchilar («Hisobni
  o'chirish»), audit, statistika; talaba bosh sahifa, katalog, to'lovlar, lingvistika. Hammasi 200, brauzer xatosi yo'q.

**Diqqat.**

* `~/Dev/PILLA` da 32 ta kuzatilmagan fayl (`_pilla_shots/`, `docs/user-guides/`, `package-lock.json`) — egasi qarori.
* Ulardan real ma'lumotlilari `origin/backup/auto-sync` da ochiq.
* Uy papkasi (`/Users/macbook`) — `carlink.git` remote'li git repo (oldindan bor).

**Shoxchalar:**

- `feat/pilla-payment-system` 2bdb397. Tarkibi:
  * karta to'lovi (20261213100000);
  * 180 kunlik tozalash (20261214100000);
  * anonimlashtirishda maxfiylik (20261215100000): faol cheklar bekor qilinadi, bildirishnomada ism yo'q, rad etish
    sababida shaxsiy ma'lumot bloklanadi, auditda sabab matni yo'q.
- `feat/production-blockers` afbdd52. Tarkibi:
  * M1 — baza uzilganda 10 s chegara va tanaffus;
  * M4 — mobil 44 px va avtomatik tekshiruv;
  * H3 — Admin «Hisobni o'chirish» interfeysi;
  * M10 — watchdog;
  * joylash hujjatlari: deploy/README, RESILIENCE, INTEGRATION-PLAN.
- `feat/guide-videos`: ikkala shoxcha birlashmasi, video ssenariysi va vositalari. Videolar repoda emas:
  `~/Dev/PILLA-media/guides-2026-12-08/`.

**Topilgan va tuzatilgan test xatosi.** `supabase/tests/admin-analytics.test.ts` Toshkent vaqti bilan 00:00–10:00 orasida
yiqilardi: «bugun 10:00» kirish yozuvi kelajakda qolardi. Uchala shoxchada tuzatildi (c114ac0). Mahsulot kodi to'g'ri.

**Iso stek (55622).** 60 migratsiya. Asosiy lokal baza (54322) — 57, yangi 3 ta qo'llanmagan (egasi ruxsati bilan).

**Testlar (birlashma, lokal).**

| Suite | Natija |
|---|---|
| Unit | 644 |
| PGlite | 892 (+31 skip) |
| Integratsiya | 41 |
| Brauzer | 109 |

Alohida shoxchalarda to'liq brauzer to'plami 134/2 skip. Brauzerdagi jami son CI chegarasidan katta, chunki chegara —
minimal son.

**Hali ochiq (NO-GO):**

* C2 — server va domen;
* C3 — kontent tasdig'i;
* C4 — huquqiy matnlar;
* H2 — universitet IP'lari;
* H5–H7 — real Gmail, Gemini, zaxira, yuklama;
* H8 — `main`.

Batafsil: [OWNER-ACTIONS.md](OWNER-ACTIONS.md).

## 2026-12-08 — Chek fayllarini 180 kundan keyin avtomatik o'chirish: `feat/pilla-payment-system` (eng so'nggi holat)

- Migratsiya `20261214100000_card_receipt_purge` (+ rollback): yangi; eski `pj_card_receipts_purge(days)` o'rniga
  `purge_due` / `purge_mark` / `purge_failed` (faqat service_role). `purged_at` faqat fayl `storage.objects`da yo'q bo'lsa.
  PGlite va iso bazada qo'llangan; asosiy lokal baza (54322) va production — tegilmagan.
- Ishga tushirgich `apps/web/scripts/purge-receipts.mts` (100 talik partiyalar, kursor, xato kodi bilan qayta urinish,
  jurnalda faqat sonlar); compose `receipts-purge` (`[ops]`), systemd `infra/production/pilla-receipts-purge.timer`
  har kuni 04:30 — serverda o'rnatish egasi amali (OWNER-ACTIONS).
- Testlar: PGlite 889 (+31 skip), integratsiya (haqiqiy Storage, iso) 39, unit 620. Hujjat: payments/CARD-RECEIPT-PAYMENTS.md §6.

## 2026-12-08 — Karta orqali to'lov va AI Mentor chek tekshiruvi: `feat/manual-card-payments` 

- Branch `feat/manual-card-payments` (worktree PILLA-KOORDINATOR), preview'ga merge qilinMAGAN, deploy yo'q.
  Reja va dizayn: [../payments/CARD-RECEIPT-PAYMENTS.md](../payments/CARD-RECEIPT-PAYMENTS.md).
- Migratsiya `20261213100000_card_payments` (+ rollback): PGlite va iso bazada (55622) qo'llangan; asosiy lokal baza
  (54322) va production — tegilmagan. Bazada karta to'lovi standart O'CHIQ (`card_payments_enabled = false`).
- Administrator kartasi repoga yozilmaydi: server `.env` dagi `PAYMENT_CARD_NUMBER/HOLDER`, `PAYMENT_ADMIN_PHONE/TELEGRAM`.
  Testlar va videolar faqat soxta rekvizitlar (4111 1111 1111 1111, +998900000000, @pilla_test_admin).
- AI chek tekshiruvi — lokal OCR (tesseract + poppler, `apps/ai/src/pilla_ai/receipts/`), tashqi AI yo'q; AI faqat
  «Administrator tekshiruvida» holatiga o'tkazadi, tasdiq va yuklab olish huquqi faqat Administratorda.
- Telegram xabari qilinmagan (xavfsiz integratsiya yo'q); Adminlarga ilova ichidagi bildirishnoma.
- Testlar (lokal): PGlite 875 (+31 skip), unit 620, web e2e 68, AI 398 (+1 skip), brauzer `card-payments.spec.ts` (iso,
  AI konteyneri bilan) + qo'shni bo'limlar regressiyasi.

## 2026-12-08 — C1/H1 va H2

- C1 (zaxira yangi volume'da) va H1 (tiklash qo'llanmasi) — preview `4127985` ga merge qilingan (egasi OK, CI yashil).
- H2 (umumiy tarmoq — universitet Wi-Fi — uchun urinish chegaralari x20): `feat/h2-shared-network-limits` `3a3b6ff`,
  CI yashil; preview'ga merge qilinMAGAN — universitet IP ro'yxati va egasi ruxsati kerak.

## 2026-12-07 — Production'ga tayyorlash: `feat/production-readiness` (eng so'nggi holat)

- Branch `feat/production-readiness` (worktree PILLA-KOORDINATOR). Egasi ruxsati bilan `preview/p-i-local` ga ikki marta
  `--no-ff` merge qilingan: `3e93457` (asosiy ish, CI yashil) va `b025422` (`8fb9eed` CI'da pip-audit, `4ef6bc6` kirillchada
  fayl formatlari lotincha; CI Run 298 yashil). `main`/`develop` ga merge qilinMAGAN, deploy yo'q, production baza tegilmagan.
- Asosiy lokal baza (54322): zaxiradan keyin (`~/Dev/PILLA-backups/2026-12-07-1934-before-production-readiness/`, tiklash
  sinovi o'tgan) 3 migratsiya qo'llangan — jami 57; `staff_mfa_required` o'chiq. `~/Dev/PILLA` = `b025422`.
- 2026-12-07 ~21:30: 3000-portdagi Next dev server osilib qoldi (CPU 0%); egasi ruxsati bilan faqat `next dev` to'xtatildi,
  buzilgan `.next/dev/prerender-manifest.json` sababli `apps/web/.next/dev` tozalandi va `pnpm dev` qayta ishga tushirildi.
  Commitlar: `0b3b7d7`, `1ac10e1` (Gmail SMTP), `c4b250d` (Gemini Free), `3e67e43` (admin TOTP), `7087f88` (zaxira),
  `851e4fd`, `540f4b2` (Docker/Caddy/monitoring), `5fdd748` (yuklash xavfsizligi), `d64fde9`, `e3e2f83` (CI tuzatish),
  `cf28024` (Caddy tana chegarasi, portfolio auth tartibi), `5a23d7e` (rozilik, Maxfiylik/Shartlar loyihasi, SEO),
  `eb9645c` (huquqiy va sig'im hujjatlari).
- Yangi migratsiyalar: `20261212110000_staff_mfa_required`, `20261212120000_terms_consent` — PGlite, iso va asosiy lokal
  bazada; production — tegilmagan.
- Testlar (2026-12-07, lokal): unit 611, PGlite 858 (+31 skip), web integratsiya 36, web e2e 61, AI 380 (+1 skip),
  to'liq brauzer 134 / 1 skip. CI `cf28024` — yashil (production-stack bilan).
- Hujjatlar: `docs/deploy/` (DEPLOY-RUNBOOK, MONITORING, BACKUP, ADMIN-MFA, EMAIL-GMAIL, AI-GEMINI-FREE, UPLOAD-SECURITY,
  SECURITY-REVIEW-2026-12-07, CAPACITY-2000), `docs/legal/` (README, AI-PRIVACY-AND-PERSONAL-DATA).
- Production bloklovchilari va egasi amallari: [OWNER-ACTIONS.md](OWNER-ACTIONS.md) yuqori bo'limi.

## 2026-12-06 (tun) — Integratsiya: uch yozuv + L-1 admin kontenti (eng so'nggi holat)

- `feat/linguistics-scripts-on-l1` = `feat/linguistics-scripts` + `feat/l1-admin-content` (u `feat/admin-analytics`ni ham
  o'z ichiga oladi). 26 ziddiyatli fayl birlashtirildi; `20261211100000` l1 ga moslashtirildi (11 argumentli
  `lg_save_lecture`, `lg_topics` da `parent_id`, `position` tarixdan tashqari, ota mavzu va `lg_reorder` yozuvni aralashtirmaydi).
  l1 migratsiyalari o'zgartirilmadi. Asl `feat/linguistics-scripts` preview'ga merge qilinMAYDI.
- Testlar: PGlite 843 ✅, unit 550 ✅, to'liq brauzer 129/1 skip ✅ (iso, bo'sh bazaga `supabase db reset`), haqiqiy
  Postgres'da scripts down→up sxemasi bir xil. l1 media rollback haqiqiy Supabase'da bucket o'chirishda yiqiladi (mavjud).
- Reja, rollback va tekshiruv ro'yxati: [../modules/linguistic-knowledge/SCRIPTS-ROLLOUT.md](../modules/linguistic-knowledge/SCRIPTS-ROLLOUT.md).
  Preview merge va asosiy baza migratsiyasi — egasi ruxsati bilan.

## 2026-12-06 (kech) — L moduli: uch yozuvdagi o'quv mazmuni

- `feat/linguistics-scripts` (`feat/linguistics-click-targets` `e45b2bd` ustida, preview'ga merge qilinMAGAN):
  lotin / kirill / yangi lotin — alohida o'quv materiallari (`script`, `variant_of`, `origin`), aralashmaslik bazada,
  talaba yozuv tanlovi, Admin qamrov sahifasi va avtomatik qoralama, AI mentor javobi tanlangan yozuvda.
  Batafsil: [../modules/linguistic-knowledge/SCRIPTS.md](../modules/linguistic-knowledge/SCRIPTS.md).
- Kontent: L-01K (kirill alifbo, 5 mavzu), L-01Y (yangi alifbo, 6 mavzu, maqom ogohlantirishi bilan), 8 mavzu har ikki
  yozuvda qo'lda moslashtirilgan; qolgan 42 mavzu — `--auto` bilan avtomatik qoralama (mutaxassis ko'rigi kerak).
- Migratsiya `20261211100000_linguistic_scripts` — faqat PGlite va iso bazada. Iso bazada `feat/l1-admin-content`
  migratsiyalari rollback qilingan (bo'sh `lg-media` bucket qolgan). Asosiy lokal baza, preview, production — tegilmagan.
- Ziddiyat: `feat/l1-admin-content` birinchi merge qilinsa, bu migratsiya rebase qilinishi kerak (lg_save_lecture, lg_topics).
- Testlar: PGlite 822 ✅, unit 523 ✅, lint (1 eski ogohlantirish), secret scan ✅, yangi brauzer spec 3/3 ✅.

## 2026-12-06 (kechqurun) — Preview'ga merge va Lingvistika navigatsiyasi

- Egasi ruxsati bilan («preview'ga shu tartibda merge qil») `feat/glass-nav` → `feat/header-profile` → `feat/module-cards`
  `preview/p-i-local` ga merge qilindi (`7b5cc52`, `9c61c77`, `d574965`) va push qilindi (`32cff85..d574965`); CI #257 — 7/7 yashil.
  `localhost:3000` (asosiy lokal baza) da talaba va admin bilan tekshirildi. DB migratsiyasi yo'q. `feat/auto-backup` preview'da EMAS.
- `feat/linguistics-click-targets` (preview `d574965` ustida, preview'ga merge qilinMAGAN): L modulida bo'lim, mavzu, topshiriq,
  natija nomlari endi oddiy matn — bosilganda sahifa ochilmaydi. O'tish faqat chegarali tugmalar orqali: `OpenLink`
  («Boʻlimni ochish», «Mavzuni ochish», «Topshiriqni ochish», «Koʻrib chiqish», «Natijani koʻrish», «Tahrirlash») va `BackLink`
  (`components/linguistics/ui.tsx`). Brauzer testi: 11 bo'lim, «Alifbo va yozuv» mavzusi, bo'sh joy bosish, Tab/Enter, 1920–360 px.

## 2026-12-06 (kunduzi) — Navigatsiya, profil, modul kartochkalari, avtomatik zaxira

- Ketma-ket branch'lar (`preview/p-i-local` `32cff85` ustida): `feat/glass-nav` (`1878661`, to'liq brauzer to'plami 119/1 skip)
  → `feat/header-profile` (`543b458`, 120/1 skip) → `feat/module-cards` (`2c67036`). Hammasi GitHub'da; preview'ga merge — egasi ruxsati bilan.
  - glass-nav: to'q lojuvard shisha sarlavha (yopishqoq, balandlik ≥ 30rem bo'lsa), modullar sarlavhada, oltin faol belgi,
    1024 px da 4 tilda ham sig'adi; modul ichki navigatsiyasi umumiy `SubNav`.
  - header-profile: avatar (bosh harflar — bazada rasm maydoni yo'q), ism, rol (bazadan, so'rov vaqtida), menyu: Mening profilim,
    Shaxsiy ma'lumotlar (`/app#personal`), Hisob sozlamalari (`/app#security`), Tizimdan chiqish; `devIndicators: false`.
  - module-cards: bosh sahifadagi P/I/L/L/A kartochkalari — butun yuza bitta havola, «Ochish» yo'q.
- `feat/auto-backup` (`1aa003f`, preview ustida): launchd `uz.pilla.auto-sync` (5 daqiqa) — ishchi papkalar →
  `backup/auto-sync` (`~/Dev/PILLA`) va `backup/auto-sync-koordinator`; `uz.pilla.db-backup` — kunlik lokal baza → `~/PILLA-backups`.
  O'rnatilgan va amalda sinalgan. Doimiy qoida: [../development-workflow.md](../development-workflow.md); tiklash: [../RESTORE_FROM_GITHUB.md](../RESTORE_FROM_GITHUB.md).
- `feat/l1-admin-content` CI run 240 (ID 47624059083) — 7/7 yashil.
## 2026-12-06 — L-1 kontentini Admin boshqaradi (eng so'nggi holat)

- Branch `feat/l1-admin-content` (`feat/admin-analytics` ustida). D-76. Migratsiyalar `20261210100000_linguistic_admin_content`,
  `20261210110000_linguistic_media` — faqat PGlite va iso bazada; **asosiy lokal bazaga qo'llanmagan** (egasi ruxsati kerak, avval zaxira).
- Bo'limlar bazada (`lg_sections`, 11 ta ko'chirildi): `/linguistics/manage/sections` — 4 tilda nom/tavsif, tartib, arxiv, bo'sh
  bo'limni o'chirish. Arxivdagi bo'limda chop etilgan kontent bo'lmaydi (bazada: arxivlash va chop etish to'siladi).
- Kichik mavzular (bir daraja), mavzu/mashq/bo'lim tartibi (Admin), «ekspert ko'rigida» holati (ekspert tasdig'i emas),
  tarixdan bir tugma bilan tiklash (testlar ham), yozma topshiriq qoralamasini o'chirish.
- Mavzu rasmlari va fayllari: yopiq `lg-media` bucketi, `POST /api/linguistics/lectures/{id}/media`, `GET|PATCH|DELETE
  /api/linguistics/media/{id}`; imzo/o'lcham/SHA-256 tekshiruvi, rasmdan EXIF/GPS/matn bo'laklari olib tashlanadi, rasm tavsifi
  majburiy; ko'rinish mavzu bilan bir xil (RLS); 30 ta/mavzu, 60 ta/soat.
- 11 yo'nalishdagi 55 AI mavzu va mashqlar qoralama holicha qoldi; manba havolasi qo'shilmadi (tekshirilmagan). Ekspert manbasi —
  `source_type = expert` va `source_ref` maydoni (mavzu va mashq muharririda).
- Ma'lum cheklov: DOCX/PPTX/XLSX ichidagi muallif metama'lumoti olib tashlanmaydi (chat va A moduli kabi).

## 2026-12-06 — Admin statistika va analitika markazi

- Branch `feat/admin-analytics` (`fix/l1-history-labels` ustida). D-75. Migratsiya `20261209100000_admin_analytics` —
  faqat PGlite va iso bazada; **asosiy lokal bazaga qo'llanmagan** (egasi ruxsati kerak, avval zaxira).
- `/admin/overview` markazga aylantirildi (yangi dublikat bo'lim yo'q): KPI, dinamika, modullar, topshiriqlar, taqsimot,
  portfolio, 7 filtr; `/admin/overview/present` (taqdimot), `/admin/overview/report` (chop etish/PDF),
  `GET /api/admin/analytics/export?format=csv|xlsx`. Sinov hisobi belgisi `/admin/users` da (`admin_set_test_account`, audit).
- Testlar: PGlite 6 (+rls-defaults), unit 11, brauzer `admin-analytics.spec` (raqamlar SQL bilan solishtiriladi, sinov hisobi
  chiqariladi, filtr, taqdimot, hisobot, CSV/XLSX, talaba 404, axe, 360 px) + yangilangan `admin-console.spec`.
- Keyingi: L-1 kontentini Admin boshqaruvi (alohida branch).

## 2026-12-06 — Preview'ga birlashtirildi

- Egasi ruxsati bilan `feat/ai-mentor-audit` (`b3ce5a1`) `preview/p-i-local` ga merge qilindi (`32cff85`, daraxt `b3ce5a1` bilan
  aynan bir xil) va GitHub'ga push qilindi; CI run 235 ✅. Avval faqat lokal bo'lgan 8 ta preview merge ham shu bilan chiqdi.
- Asosiy lokal baza: zaxira (`~/pilla-backups/pilla-20261206-092548`), so'ng 6 migratsiya qo'llandi — `20261207180000`,
  `20261207190000`, `20261208100000`…`130000`.
- `localhost:3000` da brauzerda (FAQAT SINOV hisoblari): chat «Yuborildi → O'qildi» va qidiruv, L-1 tahrirlar tarixi
  (qoralama o'chirilganda tarix ham o'chadi), Admin emailsiz hisob sahifasi, mentor «ulanmagan» holati, bosh sahifa 360 px.
- Main papkada merge'dan keyin: `corepack pnpm install --frozen-lockfile` (yangi `nodemailer`); eski CSS uchun `apps/web/.next` tozalandi.
- Asosiy `.env.local` da SMTP yo'q — email kodi qadami o'tkazib yuboriladi (D-71 bo'yicha, email tasdiqlanmagan holda saqlanadi).
- Keyingi kichik tuzatish: `fix/l1-history-labels` — tarixda kodli maydonlar (bo'lim, tur, manba, qiyinlik, mavzu) yorliq bilan.
- `main`/`develop`, deploy, production baza — tegilmagan.

## 2026-12-06 — Tungi direktiva

- Ketma-ket feature branchlar (har biri oldingisi ustida; eng uchi `feat/ai-mentor-audit` hammasini o'z ichiga oladi):
  `feat/design-system` (CI 226 ✅) → `feat/auth-email-otp` (CI 228 ✅) → `feat/admin-accounts` (CI 229 ✅) →
  `feat/dashboard-activity` (CI 230 ✅) → `feat/chat-upgrades` (`54f7553`) → `feat/l1-revisions` (`ccc95a3`) →
  `feat/ai-mentor-audit` (`56c912c`, hujjatlar `b3ce5a1`, CI 234 ✅). Batafsil: [../PILLA-FINAL-READINESS.md](../PILLA-FINAL-READINESS.md) (15–21-ishlar).
- Yangi qarorlar: D-71 (email kodi), D-72 (Admin emailsiz hisob), D-73 (chat: Realtime emas, 5 s so'rov), D-74 (L-1 tarixi).
- Yangi migratsiyalar (`20261208100000`…`130000`) dastlab faqat PGlite va iso bazada edi — keyin preview bilan asosiy lokal bazaga ham qo'llandi (yuqoriga qarang).
- AI: pullik provayder yoqilmagan; promptlar AI qoralama (tasdiqlanmagan); soxta provayder javobi endi ochiq belgilanadi.

## 2026-12-05 — Umumiy yakuniy audit

- [../PILLA-UMUMIY-AUDIT-2026-12-05.md](../PILLA-UMUMIY-AUDIT-2026-12-05.md): P, I, L-1, L-2, A, AI mentor, kontent, xavfsizlik,
  2000 foydalanuvchi va production talablari alohida baholangan; production'ga chiqish ro'yxati va tavsiya etilgan tartib.
- `preview/p-i-local` GitHub'da `cc59f06` (egasi ruxsati bilan push, 2026-12-05).

## 2026-12-05 — A moduli (Amaliyot va portfolio) — eng so'nggi holat

- Branch `feat/a-practice-portfolio` (P + I + L-1 + L-2 + umumiy Textarea ustida). Batafsil: [../A-MODULE-PROGRESS.md](../A-MODULE-PROGRESS.md),
  modul hujjati: [../modules/practice-portfolio/README.md](../modules/practice-portfolio/README.md).
- Migratsiya `20261206100000_practice_portfolio`: PGlite, iso, asosiy lokal baza (zaxira `~/Dev/PILLA-backups/2026-12-05-1638-before-a-merge`). Production — yo'q.
- `preview/p-i-local` ga LOKAL merge (`357f0fb`, `b8516fd`, `3495991`); GitHub'ga push — egasi ruxsati bilan. `localhost:3000` da brauzerda tekshirilgan (veb ko'rigi tuzatishlaridan keyin qayta).
- CI: run 201 ✅ (`42f420c`). Run 199/200 ❌ — auth testidagi «Tez orada» kutuvi va axe sarlavha beqarorligi, ikkalasi tuzatilgan.
- Mustaqil xavfsizlik ko'riklari (baza va veb qatlam): Critical/High/Medium yo'q, Low topilmalar tuzatilgan.
- Boshlang'ich 9 mezonli to'plam — AI qoralamasi, kafedra tasdig'igacha ishlatilmaydi (Claude tasdiqlamaydi).
- Quyidagi bo'limlar 2026-12-04 holati (tarix uchun).

## Branchlar va commitlar (hech biri `develop`/`main` ga merge qilinmagan)

| Branch | Uchi | Mazmun | CI |
|---|---|---|---|
| `feat/p-pedagogical-observation` | `b3d2e0b` + shu commit | P moduli; J-21; I nomi; tayyorlik hujjati (ekspert biriktirish da'vosi tuzatildi); nazoratchi fayllari | 135 ✅, 141 ✅, 144 ✅ |
| `fix/p-upload-cancel` (P ustida) | `212f3a7` | J-22: bekor qilingan video yuklash darsga biriktirilmaydi | Run 130 ✅ |
| `fix/p-functional-audit` (J-22 ustida) | `07af286` | P funksional auditi (4 rol × 11 sahifa); biriktirilmagan Expert tushuntirishi; Expert baholash va Admin boshqaruvi brauzer testlari | Run 147 ✅, 149 ❌ (infratuzilma), 151 ✅ |
| `fix/auth-session-isolation` (P ustida) | `291edf1` | Auth: «seans eskirgan» holati; `SESSION_COOKIE_SCOPE`; test bazasi himoyasi (fail-closed) | Run 129 ✅ |
| `docs/coordinator-audit` (`develop` ustida) | `51027f5` | COORDINATOR-AUDIT (12.3, 12.4 — branchlar, PR tartibi, birlashtirish mashqi 2026-12-04, asosiy baza holati) | Run 143 ✅ (keyingisi — CHECKPOINTS) |
| `feat/i-integration` (`feat/portfolio-launch` ustida) | `4821e9e` | I MVP; funksional audit; qarorlar filtri; versiyalar tarixi; saqlanmagan o'zgarishlar himoyasi; Expert talaba ismini ko'radi; izohsiz tasdiqlash matni; migratsiya rejasi (qo'llangan) | Run 164 ✅ |
| `fix/form-message-contrast` (PL ustida) | `436e1c7` | Umumiy `FormMessage` muvaffaqiyat kontrasti | Run 136 ✅ |
| `feat/admin-expert-assignments` (PL ustida) | `b27a121` | Admin → Foydalanuvchilar: ekspertni modul/muassasa/guruhga biriktirish (migratsiyasiz) | Run 142 ✅ |
| `fix/scroll-behavior` (PL ustida) | `b885acc` | `<html data-scroll-behavior="smooth">` (Next.js 16) | Run 165 ✅ |
| `preview/p-i-local` (PL ustida; lokal ko'rish uchun) | `c38f517` | 7 branchning amaliy birlashmasi + «Ochish» havolalari aria-label | Run 172 ✅ |

## Muhit

- **Asosiy papka** (`/Users/macbook/Dev/PILLA`) — dev server (3000) shu yerdan: `preview/p-i-local` (barcha branchlarning lokal birlashmasi — P va I bitta saytda; modul branchi o'zgarsa, preview'ga qayta birlashtiriladi). Boshqa modul ishi — koordinator papkasida (`/Users/macbook/Dev/PILLA-KOORDINATOR`); koordinator papkasi turli branchlar orasida almashadi (I ishi — `feat/i-integration`).
- Dev server (3000) — asosiy lokal stek `pilla` (`.env.local` zaxiradan tiklangan, A variant). P migratsiyalari asosiy bazaga qo'llangan (Q-1, 2026-12-04; zaxiralar `2026-12-04-0832-before-q1`, `2026-12-04-0839-after-q1` — ikkalasi tiklanib tekshirilgan). I migratsiyalari ham qo'llangan (2026-12-04; zaxira `2026-12-04-1021-before-i`). ⚠ 3001-port sinovidan qolgan 4 FAQAT-SINOV hisobi va 2 reja — tozalash skripti egasida (CP-19). I interfeysi: `http://localhost:3000/uz/integration` (preview branch; 3001 to'xtatilgan).
- Sinov steki `pilla_iso`: o'z JWT imzo kaliti (asosiy stekniki o'zgarmagan); sun'iy `sinov_admin` hisobi. Sozlamalar doimiy papkada: `/Users/macbook/Dev/PILLA-sinov-steki/` ([OWNER-ACTIONS.md](OWNER-ACTIONS.md) 4).
- Asosiy baza: o'zgarmagan. To'liq zaxira olingan va tiklanishi tekshirilgan: `~/Dev/PILLA-backups/2026-12-03-before-q1/`. 26 ta test qoldig'ini o'chirish va Q-1 — egasi ruxsat bergan, lekin Claude Code'ning avtomatik xavfsizlik tekshiruvi rad etdi; tayyor buyruqlar — [OWNER-ACTIONS.md](OWNER-ACTIONS.md).

## P moduli

- Kod va testlar tayyor; tayyorlik ro'yxati 6/14 (qolgani egasi, ekspert, mijoz). Asosiy bazada qo'llash uchun texnik to'siq yo'q; migratsiyalar muzlatilgani sababli Q-1 ni ekspertdan oldin qo'llash mumkin — egasining qarori.
- Oxirgi testlar (P branch, lokal): birlik 286, PGlite 586 (+31), e2e 54, build; brauzer (observation + admin + a11y) — J-22 tuzatishidan keyin 24/24 (ikki marta). Haqiqiy Supabase sxema testlari lokal yurmaydi: sinov stekida `sinov_admin` bor (toza baza talab qilinadi), CI'da o'tadi.

## I moduli (Fanlararo integratsiya)

- MVP ishlaydi (AI'siz, D-63): reja muharriri (2–5 fan, maqsad, kompetensiyalar, bosqichlar va metodlar, materiallar), topshirish, Admin/biriktirilgan Expert ko'rib chiqishi (tasdiqlash yoki izoh bilan qaytarish), 4 til, 360 px.
- Testlar (lokal): baza 19, veb birlik 19, brauzer 4 (to'liq oqim, ruxsatlar, axe); branch bo'yicha — PGlite 574 (+31), birlik 271, e2e 49, brauzer 56. CI Run 132 ✅.
- I migratsiyasi faqat sinov stekiga qo'llangan; asosiy bazada yo'q. Marshrut `/integration` va prefiks `il_` — taklif (Q-6 qolgan qismi). Hujjat: `docs/modules/innovative-lessons/README.md` (I branchida).

## Ochiq muammolar

- Q-1, ekspert paketi, B-05, O-1…O-9 — egasi.
- Q-3/Q-4: GitHub Free'da private repo — branch himoyasi yo'q; Actions limiti joriy CI hajmidan 6–8 marta kam (COORDINATOR-AUDIT 12.3.3).
- TD-1 (production yuklash usuli), TD-6, TD-9 gateway, TD-10, TD-7 production.
- Umumiy `FormMessage` kontrasti — `fix/form-message-contrast` da tuzatilgan (merge kutilmoqda); HTTP 404 o'rniga 200 («sahifa topilmadi» oqim bilan) — **qabul qilingan, Next.js 16 hujjatlangan xulqi** (2026-12-04, Context7: `streaming.mdx` «Status codes»): oqim boshlangach holat o'zgarmaydi; oqim ichidagi `notFound()` ga Next.js `noindex` qo'shadi, `redirect()` brauzerda bajariladi. Tekshirildi: mavjud bo'lmagan marshrut — haqiqiy 404 + `noindex`; anonim foydalanuvchi himoyalangan sahifadan `/uz/login` ga yo'naltiriladi. `notFound()` ni Suspense'dan oldinga ko'chirish `cacheComponents` bilan ziddiyatli (seans Suspense ichida o'qiladi); himoyalangan sahifalar indekslanmaydi, ma'lumot oshkor bo'lmaydi.
