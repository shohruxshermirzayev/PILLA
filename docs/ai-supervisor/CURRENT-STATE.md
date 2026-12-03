# CURRENT-STATE — P moduli (Pedagogik kuzatuv) va koordinator ishlari

> Bu fayl ChatGPT nazoratchisi va keyingi Claude Code sessiyasi uchun. Maxfiy qiymatlar yozilmaydi.
> Ziddiyat bo'lsa Git, kod va testlarning haqiqiy holati asosiy hisoblanadi.

**Yangilangan:** 2026-12-03 (+0500), avtonom rejim yakunida. P tayyorligi: [launch-readiness.md](../modules/pedagogical-observation/docs/launch-readiness.md).

## Branchlar va commitlar (hech biri `develop`/`main` ga merge qilinmagan)

| Branch | Uchi | Mazmun | CI |
|---|---|---|---|
| `feat/p-pedagogical-observation` | `54cfb54` + shu commit | P moduli; J-21 (`7dee940`); I nomi (`73a4490`); tayyorlik hujjati (`04c3c1a`); nazoratchi fayllari | 123, 124 ✅; 131 ❌ (probe, vaqtinchalik); 133 ✅ |
| `fix/p-upload-cancel` (P ustida) | `212f3a7` | J-22: bekor qilingan video yuklash darsga biriktirilmaydi | Run 130 ✅ |
| `fix/auth-session-isolation` (P ustida) | `291edf1` | Auth: «seans eskirgan» holati; `SESSION_COOKIE_SCOPE`; test bazasi himoyasi (fail-closed) | Run 126 ✅, 127 ✅, 128 ❌ (skaner), 129 ✅ |
| `docs/coordinator-audit` (`develop` ustida) | `5640870` | COORDINATOR-AUDIT (12.3 loyiha, Q-6 regex'lari) | Run 125 ✅ |
| `feat/i-integration` (`feat/portfolio-launch` ustida) | `e711202` | I moduli MVP — Fanlararo integratsiya (AI'siz) | Run 132 ✅ |

## Muhit

- **Asosiy papka** (`/Users/macbook/Dev/PILLA`) — dev server shu yerdan: doim P branchida (`fix/p-upload-cancel`). Boshqa modul ishi — koordinator papkasida (`/Users/macbook/Dev/PILLA-KOORDINATOR`); hozir u `develop` da, toza.
- Dev server (3000) — asosiy lokal stek `pilla` (`.env.local` zaxiradan tiklangan, A variant). P sahifasi «ishga tushirilmagan» deydi: P migratsiyalari asosiy bazada yo'q (Q-1).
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
- Umumiy `FormMessage` kontrasti; HTTP 404 o'rniga 200 («sahifa topilmadi» oqim bilan).
