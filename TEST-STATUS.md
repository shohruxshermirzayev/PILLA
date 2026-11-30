# PILLA — test holati

Bu yerda faqat **haqiqatan bajarilgan** testlarning natijalari yoziladi: qachon, qaysi commitda, qayerda. Bajarilmagan tekshiruvlar alohida ro'yxatda. Har bir bosqichdan keyin yangilanadi.

**Oxirgi yangilanish:** 2026-11-30 (Phase 1: sahifalar, Admin, TOTP, xavfsizlik sarlavhalari)

## 1. Oxirgi to'liq natija

CI run [46410201879](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46410201879) — commit `ab2046d`, 2026-11-30, yettita ishning barchasi muvaffaqiyatli. Keyingi commit (`654f16a`, parolni tiklash kodlari — baza) lokal: 305 va 336 test o'tdi.

| To'plam | Natija | Qayerda yuradi |
|---|---|---|
| Umumiy paket (`packages/shared`) — birlik (jumladan parol siyosati) | 206/206 | Lokal, CI |
| Eski server (`apps/api`) — birlik | 4/4 | Lokal, CI |
| Eski baza va API testlari (`apps/api/test`) | 42/42 | Jarayon ichidagi PostgreSQL (lokal, CI); PostgreSQL 18, Docker Compose, Supabase PostgreSQL 17.12 (CI); lokal Docker |
| Yangi baza va rol testlari (`supabase/tests`): sxema, RLS, ro'yxatdan o'tish, hisoblarni boshqarish, urinishlar hisoblagichi, birinchi Admin, parolni tiklash kodlari | 305/305 (+31 tasi bu muhitda o'tkazib yuboriladi) | Jarayon ichidagi PostgreSQL (lokal, CI) |
| Xuddi shular + REST API orqali haqiqiy tokenlar bilan (haqiqiy Auth, TOTP; ro'yxatdan o'tishning to'liq zanjiri; ikki ulanishli poyga testlari) | 336/336 | Haqiqiy Supabase (lokal Docker; CI'da `ab2046d` gacha 315/315) |
| Supabase to'plami tekshiruvi (`supabase-stack-check`) | 13/13, bazani qayta yaratishdan oldin va keyin | Haqiqiy Supabase (lokal, CI) |
| Veb-server — birlik (`apps/web/tests/unit`): muhit, salomatlik, ro'yxatdan o'tish, kirish, chiqish, urinishlar chegarasi, so'rov manzili, Admin qidiruvi, TOTP yordamchilari | 202/202 | Lokal, CI |
| Veb-server — yig'ilgan ilova haqiqiy server sifatida (`apps/web/tests/e2e`): salomatlik, to'rt tilli sayt, username bandligi, xavfsizlik sarlavhalari | 45/45 | Lokal, CI (Supabase o'rnida soxta server) |
| Veb-server kodi haqiqiy Supabase bilan (`apps/web/tests/integration`): ro'yxatdan o'tish, kirish, chiqish, seansni yangilash, urinishlar chegarasi, "yetim" hisob, birinchi Admin buyrug'i | 22/22 | Lokal Docker, CI |
| Brauzer testlari (`apps/web/tests/browser`, Playwright): ro'yxatdan o'tish → holat → chiqish → kirish, Admin TOTP, arizalar navbati va qarorlar, rollar, bloklash, axe (WCAG 2.2 AA, ikki mavzu), 360 px ekran 4 tilda, JavaScript'siz formalar | 35/35 | Lokal (o'rnatilgan Chrome, ketma-ket ikki marta), CI (Chromium) |
| Salomatlik manzili haqiqiy Supabase bilan (`web-health-check`) | 200 → shlyuz to'xtaganda 503 → qaytgach 200 | Lokal Docker, CI |
| AI xizmati (`apps/ai/tests`, pytest) | 91/91 | Lokal, CI (provayderlar o'rnida soxta serverlar) |
| AI xizmatini ishga tushirish sinovi (`ai-smoke`) | O'tdi | Lokal, CI |
| Paritet: eski 42 testning yangi tizimdagi o'rni | 40 bog'langan, 2 asosli bekor qilingan, 0 kutmoqda | CI |
| Eski fayllar o'chirilmagan (`guard`) | `f0-final` dagi 158 ta faylning barchasi saqlangan | CI |
| Maxfiy kalitlar skaneri | 277 ta fayl, kalit topilmadi | Lokal, CI |
| Yig'ish, lint, turlar (barcha paketlar); `ruff` (Python) | Toza | Lokal, CI |
| Tarjima kalitlari tekshiruvi (uz, uz-Cyrl, ru, en; har birida 50 kalit; kirill fayli eskirmagan) | Toza | Yig'ishda |

## 2. Testlarning o'zi sinalgan joylar

Himoya testlari haqiqatan xatoni ushlashini tekshirish uchun qoidalar ataylab buzilgan; har safar tegishli testlar yiqilgan, keyin asl holat tiklangan.

| Nima buzildi | Natija | Qayerda yozilgan |
|---|---|---|
| RLS: TOTP sharti, faol hisob sharti, profil siyosati, holat ustuniga huquq | 2, 2, 6+, 4 ta test yiqildi | [docs/M4_REPORT.md](docs/M4_REPORT.md) §5 |
| Ro'yxatdan o'tish migratsiyasi: 35 ta buzilish — ruxsat tekshiruvlari, o'z hisobi ustidan amal taqiqi, holat tekshiruvlari, "oxirgi Admin" triggerlari, funksiya va ko'rinish huquqlari, audit yozuvlari, sabab majburiyligi, `security_barrier`, `seq` | 35 tadan 35 tasi ushlandi (har birida 1–19 ta test yiqildi) | Jarayon ichidagi PostgreSQL; 2026-11-30 |
| Navbat qulfi (haqiqiy Supabase, ikki ulanish): qulf boshqalarni to'xtatmaydigan qilindi; navbatdan keyingi qayta tekshiruv olib tashlandi | 2 va 1 ta test yiqildi (ikkinchi holatda qoida baribir trigger bilan saqlandi: `PL004`) | Lokal Docker; 2026-11-30 |
| Veb-serverning kirish qismi: 30 ta buzilish — hisobni qaytarib olish, yetim hisob, urinishlar chegaralari (juftlik, hisob, manzil, ro'yxat), username me'yori, xizmat xatolari, cookie sozlamalari (HttpOnly, Secure, SameSite), hisoblagich kaliti va xatosi, manzilni aniqlash, forma qoidalari, seansni yangilash | 30 tadan 30 tasi ushlandi (birlik yoki haqiqiy Supabase bilan testlarda) | Lokal Docker; 2026-11-30 |
| AI shlyuzi: zaxira shartlari, qayta urinish chegarasi, oqim o'rtasida davom etish, zaxirani yashirish, vaqt chegarasi | Har birida 1–3 ta test yiqildi | [docs/M6_REPORT.md](docs/M6_REPORT.md) §5 |
| Paritet: yangi test yo'qolishi, ro'yxatsiz eski test | Tekshiruv yiqildi | [docs/M3_REPORT.md](docs/M3_REPORT.md) §2 |
| Kalit skaneri: namuna kalit qo'yildi | Ushladi | [docs/M6_REPORT.md](docs/M6_REPORT.md) §5 |

## 3. Bajarilmagan tekshiruvlar

Quyidagilar **tekshirilmagan** va tayyor deb hisoblanmaydi.

| Nima | Sabab |
|---|---|
| AI provayderlari (Claude, OpenAI, Gemini) jonli API bilan | Kalit yo'q ([BLOCKERS.md](BLOCKERS.md) B-07) |
| Parolni tiklash sahifasi, email tasdiqlash | Hali qurilmagan (baza qismi tayyor); email — B-06 |
| "Kamida bitta faol Admin" qoidasi READ COMMITTED dan boshqa izolyatsiya darajasida | Kafolat faqat READ COMMITTED uchun (PostgreSQL va PostgREST standarti); boshqa daraja ishlatilmaydi va sinalmagan |
| Haqiqiy email yuborish | SMTP xizmati yo'q (B-06) |
| Qo'lda klaviatura va ekran o'quvchi bilan tekshiruv | Avtomatik axe va brauzer testlari bor; qo'lda tekshiruv faza oxirida |
| Yuklama sinovi, xavfsizlik ko'rigi | Phase 7 |
| Sinov va ishchi serverda ishga tushirish | Server yo'q (B-04) |
| Bosh sahifaning ko'rinishi (360 px, 44 px, ikki mavzu, 4 til) | 2026-11-30 da yangi dizaynda brauzer orqali o'lchangan (toshish 0, 44 px dan kichik element yo'q); avtomatik brauzer testi hali yo'q |
| 404 sahifasining matni JavaScript'siz ko'rinmaydi (K-13) | Holat kodi 404 va `noindex` to'g'ri; matn brauzerda chiziladi. Tuzatish rejada |
| MinIO xizmati (eski Docker fayli) | Tasvir Docker Hub'da yo'q (K-04); 2-versiyada Supabase Storage ishlatiladi |

## 4. Tarix

| Sana | Commit | Hodisa |
|---|---|---|
| 2026-11-29 | `e03019e` | F0: 73 + 4 + 42 test; CI'da PostgreSQL 18 |
| 2026-11-29 | `310f541` | Docker Compose CI'da: 42/42; MinIO tasviri yo'qligi aniqlandi |
| 2026-11-29 | `9802686` | Lokal Docker: 41/42 — K-07 topildi (`updated_at` ikki xil soat) |
| 2026-11-30 | `a8121e0` | K-07 tuzatildi: lokal Docker'da 42/42 |
| 2026-11-30 | `a3ea32c` | M0: himoyalar; Supabase PostgreSQL 17.12 da eski 42 test |
| 2026-11-30 | `3238093` | M1: Supabase to'plami, 12 tekshiruv |
| 2026-11-30 | `efe9525` | M2: 82 yangi test ikki muhitda; K-11 topildi va tuzatildi |
| 2026-11-30 | `5a88a7a` | M3: 89 test; paritet tekshiruvi |
| 2026-11-30 | `eb710f3` | M4: 131 va 145 test (rol testlari, REST API orqali) |
| 2026-11-30 | `05bc598` | M5: veb 18 + 8; baza 135 va 149; paritet to'liq |
| 2026-11-30 | `67cf8e9` | M6: AI xizmati 91 test; kalit skaneri |
| 2026-11-30 | `43faeb3` | Phase 1: to'rt til va yangi dizayn; umumiy paket 149, veb 24 + 21. Topildi va tuzatildi: yig'ilgan serverda `/uz-cyrl` cheksiz yo'naltirish |
| 2026-11-30 | `ac8c6e3` | Phase 1, baza qismi: ro'yxatdan o'tish va hisoblarni boshqarish. Umumiy paket 159; baza 250 va 281. Topildi va tuzatildi: audit yozuvlarining tartibi aniqlanmasligi (beqaror test) — `seq` ustuni; test muhitida Auth manzili yagona emasligi |
| 2026-11-30 | `2ffb6e4` | Phase 1, kirish qismining server tomoni: umumiy paket 206; baza 276 va 307; veb 194 + 39 + 20 (haqiqiy Supabase). Topildi va tuzatildi: umumiy paket yig'ilishi `TextEncoder` sababli xato bilan tugardi (fayllar baribir yaratilgani uchun boshqa tekshiruvlar sezmagan) |
| 2026-11-30 | `ab2046d` | Phase 1: sahifalar, Admin, TOTP, xavfsizlik sarlavhalari. Brauzer 35, veb 202 + 45 + 22, baza 284 va 315. Topildi va tuzatildi: Admin seansida hisob sahifasi ochilmasligi; skriptsiz yuborilgan formada xato ko'rinmasligi (CI'dagi beqaror test sababi); havola nomlari (axe) |
