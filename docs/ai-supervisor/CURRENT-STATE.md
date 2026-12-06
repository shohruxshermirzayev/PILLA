# CURRENT-STATE — P moduli (Pedagogik kuzatuv) va koordinator ishlari

> Bu fayl ChatGPT nazoratchisi va keyingi Claude Code sessiyasi uchun. Maxfiy qiymatlar yozilmaydi.
> Ziddiyat bo'lsa Git, kod va testlarning haqiqiy holati asosiy hisoblanadi.

**Yangilangan:** 2026-12-06 (+0500).

## 2026-12-06 (kech) — L moduli: uch yozuvdagi o'quv mazmuni (eng so'nggi holat)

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

## 2026-12-06 — Tungi direktiva

- Ketma-ket feature branchlar (har biri oldingisi ustida; eng uchi `feat/ai-mentor-audit` hammasini o'z ichiga oladi):
  `feat/design-system` (CI 226 ✅) → `feat/auth-email-otp` (CI 228 ✅) → `feat/admin-accounts` (CI 229 ✅) →
  `feat/dashboard-activity` (CI 230 ✅) → `feat/chat-upgrades` (`54f7553`) → `feat/l1-revisions` (`ccc95a3`) →
  `feat/ai-mentor-audit` (`56c912c`). Batafsil: [../PILLA-FINAL-READINESS.md](../PILLA-FINAL-READINESS.md) (15–21-ishlar).
- Yangi qarorlar: D-71 (email kodi), D-72 (Admin emailsiz hisob), D-73 (chat: Realtime emas, 5 s so'rov), D-74 (L-1 tarixi).
- Yangi migratsiyalar (`20261208100000`, `…110000`, `…120000`, `…130000`) faqat PGlite va izolyatsiyalangan sinov
  bazasida. Asosiy lokal baza, `preview/p-i-local`, `main`/`develop`, production — tegilmagan (egasi ruxsati kerak).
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

## Muhit

- **Asosiy papka** (`/Users/macbook/Dev/PILLA`) — dev server shu yerdan: doim P branchida (`fix/p-functional-audit`). Boshqa modul ishi — koordinator papkasida (`/Users/macbook/Dev/PILLA-KOORDINATOR`); koordinator papkasi turli branchlar orasida almashadi (I ishi — `feat/i-integration`).
- Dev server (3000) — asosiy lokal stek `pilla` (`.env.local` zaxiradan tiklangan, A variant). P migratsiyalari asosiy bazaga qo'llangan (Q-1, 2026-12-04; zaxiralar `2026-12-04-0832-before-q1`, `2026-12-04-0839-after-q1` — ikkalasi tiklanib tekshirilgan). I migratsiyalari ham qo'llangan (2026-12-04; zaxira `2026-12-04-1021-before-i`). ⚠ 3001-port sinovidan qolgan 4 FAQAT-SINOV hisobi va 2 reja — tozalash skripti egasida (CP-19). I interfeysi: `http://localhost:3001` (koordinator papkasi, `feat/i-integration`).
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
