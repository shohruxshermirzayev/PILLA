# PILLA — test holati

Bu yerda faqat **haqiqatan bajarilgan** testlarning natijalari yoziladi: qachon, qaysi commitda, qayerda. Bajarilmagan tekshiruvlar alohida ro'yxatda. Har bir bosqichdan keyin yangilanadi.

**Oxirgi yangilanish:** 2026-11-30 (Phase 1, kirish qismining server tomoni)

## 1. Oxirgi to'liq natija

CI run [46394198463](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46394198463) — commit `2ffb6e4`, 2026-11-30, yettita ishning barchasi muvaffaqiyatli. Shu commitda lokal (macOS, Apple Silicon) natijalar ham bir xil.

| To'plam | Natija | Qayerda yuradi |
|---|---|---|
| Umumiy paket (`packages/shared`) — birlik (jumladan parol siyosati) | 206/206 | Lokal, CI |
| Eski server (`apps/api`) — birlik | 4/4 | Lokal, CI |
| Eski baza va API testlari (`apps/api/test`) | 42/42 | Jarayon ichidagi PostgreSQL (lokal, CI); PostgreSQL 18, Docker Compose, Supabase PostgreSQL 17.12 (CI); lokal Docker |
| Yangi baza va rol testlari (`supabase/tests`): sxema, RLS, ro'yxatdan o'tish va hisoblarni boshqarish, urinishlar hisoblagichi | 276/276 (+31 tasi bu muhitda o'tkazib yuboriladi) | Jarayon ichidagi PostgreSQL (lokal, CI) |
| Xuddi shular + REST API orqali haqiqiy tokenlar bilan (haqiqiy Auth, TOTP; ro'yxatdan o'tishning to'liq zanjiri; ikki ulanishli poyga testlari) | 307/307 | Haqiqiy Supabase (lokal Docker, CI) |
| Supabase to'plami tekshiruvi (`supabase-stack-check`) | 13/13, bazani qayta yaratishdan oldin va keyin | Haqiqiy Supabase (lokal, CI) |
| Veb-server — birlik (`apps/web/tests/unit`): muhit, salomatlik, ro'yxatdan o'tish, kirish, chiqish, urinishlar chegarasi, so'rov manzili | 194/194 | Lokal, CI |
| Veb-server — yig'ilgan ilova haqiqiy server sifatida (`apps/web/tests/e2e`): salomatlik manzili, to'rt tilli ochiq sayt, username bandligi manzili | 39/39 | Lokal, CI (Supabase o'rnida soxta server) |
| Veb-server kodi haqiqiy Supabase bilan (`apps/web/tests/integration`): ro'yxatdan o'tish, kirish, chiqish, seansni yangilash, urinishlar chegarasi, "yetim" hisob | 20/20 | Lokal Docker (ketma-ket 5 marta, qoldiqsiz), CI |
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
| Ro'yxatdan o'tish, kirish va Admin sahifalari; ularning server manzillari | Hali qurilmagan. Baza funksiyalari tayyor va sinalgan, lekin foydalanuvchi brauzer orqali ro'yxatdan o'ta olmaydi |
| "Kamida bitta faol Admin" qoidasi READ COMMITTED dan boshqa izolyatsiya darajasida | Kafolat faqat READ COMMITTED uchun (PostgreSQL va PostgREST standarti); boshqa daraja ishlatilmaydi va sinalmagan |
| Haqiqiy email yuborish | SMTP xizmati yo'q (B-06) |
| Brauzer testlari (Playwright), ko'rinish va qulaylik (a11y) testlari | Yangi interfeys hali qurilmagan; Phase 1 dan boshlab qo'shiladi |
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
