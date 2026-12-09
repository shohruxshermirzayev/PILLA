# PILLA — shoxchalarni birlashtirish rejasi (2026-12-09)

Kim uchun: loyiha egasi. Hech bir shoxcha `main`, `develop` yoki `preview/p-i-local` ga hali birlashtirilmagan.
Birlashtirish faqat egasining ruxsati bilan, PR orqali. Bu hujjat tartib va xavflarni taklif qiladi.

## 1. Hozirgi holat

| Shoxcha | Commit | Izoh |
|---|---|---|
| `preview/p-i-local` | 4127985 | Asosiy ish shoxchasi. Oxirgi migratsiya 20261212120000 |
| `main` | ab905be (2026-11-29) | preview'dan 421 commit orqada, oldinda hech narsa yo'q |
| `develop` | 885d22f | preview'dan 268 commit orqada, oldinda hech narsa yo'q |

## 2. Birlashtirishga tayyor shoxchalar (tavsiya etilgan tartibda)

| # | Shoxcha | Nima | Migratsiya | Ziddiyat |
|---|---|---|---|---|
| 1 | `feat/pilla-payment-system` | Karta orqali qo'lda to'lov, chek AI tekshiruvi, 180 kundan keyin chek fayllarini tozalash, anonimlashtirishda maxfiylik | 20261213100000, 20261214100000, 20261215100000 (yangi, preview'dagilardan keyin) | Yo'q (preview ustida) |
| 2 | `feat/production-blockers` | Baza uzilganda osilmaslik (M1), mobil 44 px (M4), hisobni o'chirish interfeysi (H3), watchdog (M10), joylash hujjatlari | Yo'q | 1 bilan faqat `.github/workflows/ci.yml` test soni chegaralarida |
| 3 | `feat/guide-videos` | Qo'llanma videolari ssenariysi va vositalari (`tests/guides`, `tools/guides`) | Yo'q | 1+2 birlashmasi ustida qurilgan |

`feat/guide-videos` 1 va 2 ning birlashmasini o'z ichiga oladi. Shuning uchun uning CI natijasi birlashmaning
tekshiruvi hamdir. Birlashmadagi ci.yml chegaralari quyidagicha (preview + ikki shoxcha yig'indisi):

* birlik testlari: 644;
* integratsiya: 41;
* brauzer: 109.

**Migratsiyalar.** 20261213100000 fayli hamma shoxchalarda bir xil (bayt darajasida), to'qnashuv yo'q.

* Production `tools/deploy/migrate.sh` qo'llanmagan migratsiyalarni to'plamlar farqi bo'yicha topadi. Shuning uchun tartib
  muammo emas.
* Supabase CLI `db push` ishlatilsa, preview'dagi eng yangi migratsiyadan eskiroq versiyalar uchun `--include-all`
  kerak bo'ladi.
* Mahalliy asosiy bazaga va production'ga qo'llash faqat egasining ruxsati bilan, zaxiradan keyin.

## 3. Ochiq qaror kutayotgan shoxchalar

| Shoxcha | Nima | Holat | Tavsiya |
|---|---|---|---|
| `feat/h2-shared-network-limits` (3a3b6ff) | Universitet NAT/proksi uchun IP chegaralari | `apps/web/src/lib/env.ts` da 1 bilan, audit hujjatida 2 bilan kichik ziddiyat | Universitet tarmoqlari IP'lari ma'lum bo'lgach, 1–2 dan keyin. Ziddiyatlarni o'sha paytda hal qilish |
| `feat/person-name-localization` (73b6e80) | Admin ismining interfeys tilida ko'rinishi | Ziddiyat yo'q; preview'dan 40 commit orqada | Egasi ismning yozilishini tasdiqlagach |
| `feat/auto-backup` (1aa003f) | Ish kompyuteridagi avtomatik GitHub sinxronlash va lokal baza nusxasi | Ziddiyat yo'q. Server zaxirasi emas (u preview'da: `tools/backup`, `infra/backup`) | Mahsulotga emas: dasturchi vositasi sifatida alohida saqlash yoki yopish |
| `feat/manual-card-payments` | 1 ning ichida to'liq bor | — | 1 birlashtirilgach o'chirish |
| `docs/coordinator-audit`, `docs/a-practice-portfolio-spec`, `feat/p-pedagogical-observation`, `research/yopiq-video-saqlash` | Eski hujjatlar va tadqiqot | Mazmuni preview'da bor yoki eskirgan | Birlashtirmaslik; kerak bo'lsa teg bilan arxivlash |
| `backup/auto-sync*` | Avtomatik zaxira nusxalar | — | Birlashtirilmaydi |

## 4. Tartib (taklif)

1. PR: `feat/pilla-payment-system` → `preview/p-i-local`. CI yashil, egasi ko'rib chiqadi.
2. PR: `feat/production-blockers` → `preview/p-i-local`. ci.yml ziddiyati: chegaralar yig'indisi olinadi.
3. Mahalliy asosiy bazaga uchta yangi migratsiya (egasi ruxsati bilan, zaxiradan keyin).
4. Ixtiyoriy: `feat/guide-videos` → preview (faqat vositalar).
5. Production GO bo'lgach: PR `preview/p-i-local` → `main`, CI yashil, reliz tegi (masalan `v1.0.0`). Serverga
   faqat teg joylanadi ([DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §5).
6. `develop` kerak bo'lmasa — egasi qarori bilan arxivlanadi. Kerak bo'lsa `main` dan qayta yaratiladi.
