# Portfolio — ishga tushirish jurnali (tungi avtonom ish, 2026-12-01/02)

Kim uchun: loyiha egasi va ishni davom ettiradigan sessiya. Branch: `feat/portfolio-launch`. Push/merge yo'q.

## Holat (oxirgi yangilanish shu faylning git tarixida)

| Bosqich | Holat |
|---|---|
| Manifest: 13 ta e'lon; 6 ta qoralama va 100 — `excluded` (SHA-256 bilan bloklangan); 3 ta taqiqlangan | ✅ (manifest repodan tashqarida, `portfolio hujjatlar/_tayyor/`) |
| Alohida sinov Supabase steki (`pilla_iso`, portlar 556xx, scratchpad'da) — asosiy lokal bazaga tegilmaydi | ✅ |
| Haqiqiy Supabase baza testlari / veb integratsiya (alohida stekda) | ✅ 585/585 / 30/30 |
| Takroriy yuklashning oldini olish (SHA-256, yuklash va almashtirishda) | ✅ |
| Admin portfolio oqimi — brauzer testi (8 ta); barcha brauzer testlari | ✅ 50/50 |
| Topilgan va tuzatilgan xatolar: burishdan keyin eski rasm (kesh); oynada fokus tushib qolishi | ✅ |
| Dizayn: hujjat sahifasi (ma'lumotlar, oldingi/keyingi), Admin ro'yxati guruhlab, ochiq ro'yxat | ✅ |
| Yig'ilgan server testlari: bo'sh, xato, guruhlar 4 tilda, hujjat sahifasi, topilmagan hujjat | ✅ 4 ta yangi |
| `feat/portfolio-launch` GitHub'da, CI | ✅ push qilingan; CI natijasi — git tarixi va yakuniy hisobot |
| Haqiqiy 13 hujjatni yuklash | ✅ 2026-12-02: Admin sahifasi orqali yuklandi va e'lon qilindi; xesh va nom bo'yicha 13/13 mos; profil surati yuklandi; qayta ishga tushirish — o'zgarishsiz |

**Ma'lum cheklovlar:**
- Topilmagan hujjat manzili HTTP 200 qaytaradi (`noindex` va "topilmadi" mazmuni bilan). Sabab: `cacheComponents` da sahifa oqim bilan yuboriladi. Haqiqiy 404 uchun e'lon qilinganlar ro'yxatini keshlash kerak — e'lon bekor qilinganda kesh xavfi sababli qilinmadi.
- Ochiq sahifada qayta e'lon qilingan hujjatning kichik rasmi ko'pi bilan 5 daqiqa eski bo'lishi mumkin (optimallashtiruvchi keshi). Admin sahifalarida darhol yangilanadi.
- Literata'da Ҳ/ҳ yo'q — zaxira shriftda chiqadi.
- Lokal `apps/web/.env.local` bor paytda `username-available` e2e testlaridan biri lokalda yiqiladi (test serveri kalitni shu fayldan oladi). CI'da fayl yo'q — o'tadi.

## Davom ettirish (sessiya uzilsa)

1. `git status`, `git log --oneline -5` — branch `feat/portfolio-launch`.
2. Alohida stek: `supabase start --workdir <scratchpad>/iso` (nusxa: `supabase/config.jsonc` + `migrations`, `project_id` `pilla_iso`, portlar 55620–55624). Scratchpad tozalangan bo'lsa — qayta yaratish. Asosiy stek (`pilla`, 543xx) — egasining ma'lumoti, `db reset` taqiqlangan.
3. Haqiqiy yuklash — **faqat egasining ruxsati bilan**: `cd apps/web && node scripts/portfolio-upload.mts --manifest "../../portfolio hujjatlar/_tayyor/portfolio-manifest.json"`.

## Brauzerda ko'rish

| Nima | Manzil | Ma'lumot |
|---|---|---|
| Asosiy lokal sayt (dev) | http://localhost:3000/uz/portfolio · http://localhost:3000/uz/admin/portfolio | Asosiy lokal baza — haqiqiy hujjatlar hali yuklanmagan, sahifa bo'sh holatni ko'rsatadi |
| Dizayn namunasi (yig'ilgan ilova) | http://localhost:3211/uz/portfolio | Faqat alohida sinov steki (`pilla_iso`): 10 ta sun'iy "NAMUNA" hujjat, 1 ta qoralama (ko'rinmaydi). Haqiqiy hujjat va ism yo'q |

Server to'xtab qolsa:

```bash
# Asosiy (3000): faqat port bo'sh bo'lsa
lsof -nP -iTCP:3000 -sTCP:LISTEN || (cd ~/Dev/PILLA && corepack pnpm --filter @pilla/web dev)
```

Namuna serveri (3211) va `pilla_iso` steki vaqtinchalik; kerak bo'lmasa: `supabase stop --workdir <scratchpad>/iso --no-backup` (faqat sinov steki; asosiy `pilla` stekiga tegmaydi).
