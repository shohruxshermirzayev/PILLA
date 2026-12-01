# Portfolio — ishga tushirish jurnali (tungi avtonom ish, 2026-12-01/02)

Kim uchun: loyiha egasi va ishni davom ettiradigan sessiya. Branch: `feat/portfolio-launch`. Push/merge yo'q.

## Holat (oxirgi yangilanish shu faylning git tarixida)

| Bosqich | Holat |
|---|---|
| Manifest: 13 ta e'lon; 6 ta qoralama va 100 — `excluded` (SHA-256 bilan bloklangan); 3 ta taqiqlangan | ✅ (manifest repodan tashqarida, `portfolio hujjatlar/_tayyor/`) |
| Alohida sinov Supabase steki (`pilla_iso`, portlar 556xx, scratchpad'da) — asosiy lokal bazaga tegilmaydi | ✅ |
| Haqiqiy Supabase baza testlari (alohida stekda) | ✅ 585/585 |
| Veb integratsiya testlari (alohida stekda) | ✅ 30/30 |
| Takroriy yuklashning oldini olish (SHA-256, yuklash va almashtirishda) | ✅ kod; test — brauzer testida |
| Admin portfolio oqimi uchun brauzer testi | jarayonda |
| Dizayn, build, yakuniy hisobot | navbatda |

## Davom ettirish (sessiya uzilsa)

1. `git status`, `git log --oneline -5` — branch `feat/portfolio-launch`.
2. Alohida stek: `supabase start --workdir <scratchpad>/iso` (nusxa: `supabase/config.jsonc` + `migrations`, `project_id` `pilla_iso`, portlar 55620–55624). Scratchpad tozalangan bo'lsa — qayta yaratish. Asosiy stek (`pilla`, 543xx) — egasining ma'lumoti, `db reset` taqiqlangan.
3. Haqiqiy yuklash — **faqat egasining ruxsati bilan**: `cd apps/web && node scripts/portfolio-upload.mts --manifest "../../portfolio hujjatlar/_tayyor/portfolio-manifest.json"`.
