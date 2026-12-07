# 2000 foydalanuvchi: sig'im hisob-kitobi

Holat: 2026-12-07. **Bu yuklama sinovi emas.** Real server yo'q, shuning uchun hech qanday o'lchov qilinmagan.
Quyidagi raqamlar — taxminlar va konfiguratsiyadan olingan chegaralar. Har bir taxmin belgilangan. Birinchi real
o'lchov staging serverda qilinishi kerak (5-bo'lim).

## 1. Taxminlar (o'lchanmagan)

| Ko'rsatkich | Qiymat | Asos |
|---|---|---|
| Ro'yxatdagi foydalanuvchilar | 2000 | Vazifa |
| Bir vaqtda faol (eng yuqori soat) | 10% → **200** | Taxmin: dars yoki topshiriq muddati oldidan |
| Faol foydalanuvchi so'rovi | har 15 soniyada 1 sahifa yoki API so'rovi | Taxmin |
| Eng yuqori so'rov oqimi | 200 / 15 ≈ **13 so'rov/s** (zaxira bilan 20–30 so'rov/s) | Hisob |
| Bir vaqtda video ko'ruvchilar | 50 (kuzatuv darsi butun guruhga berilganda) | Taxmin |
| Video bitreyti | 1.5–3 Mbit/s (MP4 H.264, 720p) | Taxmin; fayllar qayta kodlanmaydi |

## 2. Konfiguratsiyadagi chegaralar (`infra/production/compose.yml`)

| Xizmat | Xotira chegarasi | Izoh |
|---|---|---|
| web (Next.js) | 1536 MB | **Bitta nusxa**, bitta Node jarayoni. Videolar ham shu orqali o'tadi (Range so'rovlari) |
| db (PostgreSQL 17) | 2 GB | Ulanishlar: PostgREST, Auth, Storage hovuzlari |
| ai | 384 MB | Gemini'ga tashqi so'rov; hisoblash serverda emas |
| storage, auth, rest | 512 / 256 / 256 MB | — |
| caddy, gateway | 256 / 128 MB | — |
| clamav (ixtiyoriy) | 1536 MB | Faqat `antivirus` profili bilan |
| **Jami** | ≈ 5.4 GB (ClamAV bilan ≈ 6.9 GB) | Tavsiya etilgan server: 4 vCPU, 8 GB RAM (DEPLOY-RUNBOOK.md) |

## 3. Tor joylar (ehtimollik tartibida)

1. **AI mentor — Gemini Free kunlik limiti.** Bu eng qattiq chegara. Bitta mentor savoli 11 tagacha provayder
   chaqiruvini band qiladi (AI-GEMINI-FREE.md). Masalan, loyiha limiti kuniga 1000 chaqiruv bo'lsa, bu butun
   platforma uchun **kuniga ~90–100 savol** degani. 2000 foydalanuvchi uchun bu juda kam. Kvota tugasa, foydalanuvchi
   tushunarli xabar oladi, pullik tarifga o'tilmaydi. Aniq son AI Studio'da ko'rinadi (egasi tekshiradi).
2. **Video trafigi.** 50 ko'ruvchi × 2 Mbit/s ≈ **100 Mbit/s** doimiy chiqish. Videolar web jarayoni orqali uzatiladi:
   tarmoq kanali (uplink) va oylik trafik limiti server tanlashda hal qiluvchi. 100 Mbit/s kanalda 50 dan ortiq
   bir vaqtdagi ko'ruvchi sifatni pasaytiradi. Kanal 1 Gbit/s bo'lsa, bu chegara ~400–500 ko'ruvchigacha suriladi
   (taxmin).
3. **Bitta Node jarayoni.** Sahifalar oldindan qisman tayyorlanadi (PPR), lekin shaxsiy qism har so'rovda serverda
   chiziladi. Bitta jarayonda o'nlab so'rov/s kutiladi (taxmin, o'lchanmagan). 13–30 so'rov/s chegaraga yaqin bo'lishi
   mumkin. Yechim: `WEB_REPLICAS` ni oshirish **va** `RATE_LIMIT_STORE=database`
   (aks holda startup tekshiruvi `RATE_LIMIT_NOT_SHARED` xatosini beradi).
4. **PostgreSQL.** 2 GB xotira va 2000 foydalanuvchining ma'lumoti uchun yetarli bo'lishi kutiladi: jadvallar
   kichik, RLS siyosatlari indekslar bilan. Og'ir so'rovlar — Admin analitikasi; u faqat Admin uchun.
5. **Disk.** 2000 × o'rtacha 30 MB fayl ≈ 60 GB (taxmin) + kuzatuv videolari (har biri 2 GB gacha; 50 dars ≈
   50–100 GB) + mahalliy vaqtinchalik zaxira. 80 GB SSD birinchi semestrga yetmasligi mumkin: **160–250 GB** tavsiya.
6. **Email.** Gmail SMTP kunlik yuborish limiti bor (Google akkaunt turiga bog'liq, bu yerda tekshirilmagan). Semestr
   boshida 2000 kishi birdan ro'yxatdan o'tsa, limitga yetish mumkin. Email ixtiyoriy, kod yuborish soni cheklangan.

## 4. Xulosa

* 2000 ro'yxatdagi va ~200 bir vaqtdagi foydalanuvchi uchun tavsiya etilgan server (4 vCPU, 8 GB RAM) **asosiy
  sahifalar uchun yetarli bo'lishi kutiladi**, lekin bu tasdiqlanmagan.
* Aniq chegara bo'ladigan joylar: **Gemini Free kvotasi** (deyarli aniq yetmaydi) va **video uchun tarmoq kanali**.
* Disk hajmini 160 GB dan kam olmang.

## 5. Staging'da o'lchash rejasi (egasi ruxsati bilan)

1. Server sotib olingach, staging'ga sinov ma'lumoti (sinov hisoblari, `is_test_account=true`) bilan joylash.
2. `k6` yoki `oha` bilan: bosh sahifa, kirish, modul sahifalari — 10, 30, 60 so'rov/s; p95 javob vaqti va xatolar.
   Kirish va ro'yxatdan o'tish yo'llarida so'rov chegarasi bor: sinovda bir nechta IP yoki sinov rejimi kerak.
3. Video: 20, 50, 100 parallel Range so'rovi; serverning chiqish trafigi.
4. `docker stats` bilan xotira va CPU; `pg_stat_activity` bilan ulanishlar.
5. Natijani shu hujjatga «o'lchangan» deb yozish. Shungacha yuqoridagi raqamlar faqat taxmin.
