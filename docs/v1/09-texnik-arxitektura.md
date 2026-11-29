> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [SYSTEM_ARCHITECTURE.md](../SYSTEM_ARCHITECTURE.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 09. Texnik arxitektura

## 1. Yondashuv

**Modulli monolit:** bitta server ilovasi, ichida aniq chegaralangan modullar. **[C]**

Sabablar:

- Bitta dasturchi va bitta server. Mikroservislar bu hajmda faqat murakkablik qo'shadi.
- Modullar chegarasi aniq bo'lgani uchun keyin biror qismni ajratib olish mumkin.
- Hamma narsa o'z serverimizda ishlaydi; pullik tashqi xizmatga bog'liqlik yo'q.
- Universitet serveridan VPS ga yoki aksincha qayta yozmasdan ko'chadi (O-04).

## 2. Umumiy sxema

```mermaid
flowchart TB
    U[Brauzer: foydalanuvchi, mentor, Admin]
    TG[Telegram]
    PP[To'lov provayderi: hozir test]

    subgraph Server
        C[Caddy: HTTPS, yo'naltirish]
        W[web: Next.js]
        A[api: NestJS REST va WebSocket]
        K[worker: fon vazifalari va Telegram-bot]
        DB[(PostgreSQL)]
        R[(Redis)]
        S[(MinIO: fayllar)]
    end

    B[(Zaxira nusxa: boshqa joyda)]

    U --> C
    C --> W
    C --> A
    W --> A
    A --> DB
    A --> R
    A --> S
    K --> DB
    K --> R
    K --> S
    K <--> TG
    PP --> C
    DB --> B
    S --> B
```

## 3. Qismlar

| Qism | Texnologiya | Vazifasi |
|---|---|---|
| `web` | Next.js, React, TypeScript | Interfeys; sahifalarni serverda tayyorlash; uch til |
| `api` | NestJS, TypeScript | Biznes mantiq, ruxsatlar, REST API, WebSocket |
| `worker` | NestJS (o'sha kod), BullMQ | Eksport, sertifikat PDF, bildirishnoma, ko'rsatkichlarni hisoblash, video ishlash, Telegram-bot |
| `postgres` | PostgreSQL 18+ (D-24) | Asosiy ma'lumotlar bazasi |
| `redis` | Redis | Seanslar keshi, urinishlar cheklovi, vazifalar navbati, WebSocket tarqatish |
| `minio` | MinIO | Fayllar ombori (S3 bilan mos) |
| `caddy` | Caddy | HTTPS sertifikati, so'rovlarni yo'naltirish, siqish |

Telegram-bot **uzun so'rov** (long polling) usulida ishlaydi: server Telegram'ga o'zi murojaat qiladi. Shu tufayli universitet tarmog'ida tashqaridan kirish cheklangan bo'lsa ham bot ishlaydi. **[C]**

## 4. Texnologiya tanlovlari

| Qatlam | Tanlov | Nega | Rad etilgan muqobil |
|---|---|---|---|
| Til | TypeScript hamma joyda | Bitta til, umumiy turlar | Python backend: ikki til |
| Interfeys | Next.js (App Router) | Serverda tayyorlash, til prefikslari, tez yuklanish | Oddiy React SPA: sekin birinchi yuklanish |
| Uslublar | Tailwind CSS, shadcn/ui asosida o'z komponentlar | To'liq nazorat, o'z dizayn tizimi | Tayyor UI kutubxonasi: brendga moslash qiyin |
| Server | NestJS | Modullar, ruxsat qo'riqchilari, WebSocket tayyor | Next.js ichida API: fon vazifalari va WebSocket uchun noqulay |
| Baza bilan ishlash | Drizzle (D-23) | NestJS ning o'z integratsiyasi; oddiy SQL migratsiyalar (trigger va tahliliy so'rovlar uchun qulay) | Prisma: NestJS integratsiyasi yo'q, joriy versiyasi sinov bosqichida |
| Tekshirish | Zod (umumiy sxemalar) | Interfeys va serverda bir xil qoida | — |
| Real vaqt | Socket.IO | Qayta ulanish, xonalar | Oddiy WebSocket: ko'p narsani qo'lda yozish kerak |
| Navbat | BullMQ | Qayta urinish, rejalashtirish | — |
| Tarjima | next-intl, ICU formati | Ko'plik shakllari (rus tili) | — |
| Ma'lumot so'rovlari | TanStack Query | Kesh, qayta so'rash | — |
| Formalar | React Hook Form va Zod | — | — |
| Matn muharriri | Tiptap | Blokli tahrir, kengaytiriladi | — |
| Diagrammalar | Apache ECharts | Radar, quti diagrammasi, issiqlik xaritasi | Recharts: turlari kamroq |
| PDF | HTML dan PDF (Chromium, worker ichida) | Shrift va dizayn aniq chiqadi | — |
| Excel | ExcelJS | — | — |
| Qidiruv | PostgreSQL to'liq matnli qidiruv va trigram | Alohida xizmat kerak emas | Elasticsearch: ortiqcha |
| Bot | grammY | — | — |
| O'rnatish | Docker Compose | Bir xil muhit hamma joyda | Kubernetes: ortiqcha |

Bulutli Supabase tanlanmadi: ma'lumotni chet elda saqlaydi, o'z serverga o'rnatiladigan varianti og'ir, username bilan kirishni to'g'ridan-to'g'ri qo'llamaydi.

## 5. Repozitoriy tuzilishi

```
pilla/
├── apps/
│   ├── web/              Next.js ilovasi
│   └── api/              NestJS ilovasi (api va worker)
├── packages/
│   ├── shared/           Umumiy turlar, Zod sxemalari, xato kodlari, ruxsat kodlari
│   └── i18n/             Tarjima fayllari (uz, ru, en)
├── infra/
│   ├── docker/           Dockerfile va compose fayllari
│   ├── caddy/            Caddy sozlamasi
│   └── scripts/          Zaxira, tiklash, deploy skriptlari
├── content-templates/    Kontent uchun Excel va matn shablonlari
└── docs/                 Ushbu hujjatlar
```

Paketlar boshqaruvi: pnpm workspaces.

## 6. Server modullari

| Modul | Mas'uliyati |
|---|---|
| `auth` | Ro'yxat, kirish, seanslar, kodlar, tiklash |
| `users` | Profil, ma'lumotnomalar, rollar |
| `access` | Ruxsatlar, qamrov, bosqich imkoniyatlari |
| `consent` | Huquqiy hujjatlar va roziliklar |
| `competencies` | Ramka, bog'lanishlar |
| `content` | Kurslar, darslar, resurslar, media |
| `assessments` | Savollar, vositalar, urinishlar, baholash, rubrikalar |
| `stages` | Mezonlar, hisoblash, o'tishlar |
| `projects` | Loyihalar, a'zolar, versiyalar, moderatsiya, izohlar |
| `payments` | Buyurtmalar, provayderlar, huquqlar, yuklab olish |
| `practice` | Kundalik, topshiriqlar, dars ishlanmalari, video, portfolio, mentorlik |
| `messaging` | Suhbatlar, xabarlar, WebSocket |
| `notifications` | Bildirishnomalar, kanallar, ommaviy yuborish |
| `rewards` | Nishonlar, sertifikatlar |
| `research` | Voqealar, tadqiqotlar, guruhlar, ko'rsatkichlar, eksport |
| `audit` | Audit jurnali |
| `telegram` | Bot |
| `storage` | Fayl yuklash va berish |
| `settings` | Sozlamalar |

Qoida: modul boshqa modulning jadvaliga to'g'ridan-to'g'ri murojaat qilmaydi, uning ochiq xizmatidan foydalanadi.

## 7. Asosiy mexanizmlar

### 7.1. Ruxsat qatlami

Har bir so'rov uchta tekshiruvdan o'tadi: seans → ruxsat kodi → obyekt qamrovi. Qoidalar bitta joyda (`access` moduli) yoziladi va testlar [04-hujjat](04-rollar-va-ruxsatlar.md)dagi matritsadan avtomatik yaratiladi.

### 7.2. Voqealar jurnali

Har bir modul muhim harakatda voqea chiqaradi (`lesson.completed`, `attempt.submitted`, `project.published`). Voqea asosiy amal bilan **bir tranzaksiyada** jadvalga yoziladi, shunda amal bajarilib, voqea yo'qolib qolmaydi. Keyin worker uni o'qib, bildirishnoma, nishon, bosqich hisobi va ko'rsatkichlarni yangilaydi.

### 7.3. Fayllar

- Yuklash: server qisqa muddatli imzolangan manzil beradi; brauzer faylni to'g'ridan-to'g'ri omborga yuklaydi; server turini va hajmini tekshirib qayd etadi.
- Berish: yopiq fayl faqat ruxsat tekshirilgandan keyin, 5 daqiqalik imzolangan manzil orqali.
- Omborlar: `public` (dars rasmlari), `private` (audio, video, foydalanuvchi ishlari), `projects` (loyiha fayllari), `exports` (Admin eksportlari).

### 7.4. Real vaqt

- WebSocket ulanishi seans cookie'si bilan tasdiqlanadi.
- Xonalar: `user:{id}`, `conversation:{id}`, `admin:inbox`, `mentor:{id}`.
- Xabar avval bazaga yoziladi, keyin tarqatiladi. Uzilishdan keyin mijoz o'tkazib yuborilganlarni REST orqali oladi.

### 7.5. Fon vazifalari

| Vazifa | Qachon |
|---|---|
| Eksport tayyorlash | So'rov bo'yicha |
| Sertifikat PDF | Berilganda |
| Bildirishnoma yuborish | Voqea bo'yicha |
| Bosqich mezonlarini hisoblash | Voqea bo'yicha |
| Ko'rsatkichlarni hisoblash | Voqea bo'yicha va tunda |
| Video ishlash (siqish, ko'rinish rasmi) | Yuklanganda |
| Zaxira nusxa | Har kecha |
| Eski kodlar va seanslarni tozalash | Har kecha |
| Baholash oynasi eslatmalari | Jadval bo'yicha |

## 8. Muhitlar

| Muhit | Maqsad | Ma'lumot |
|---|---|---|
| Mahalliy | Dasturlash | Namuna ma'lumot |
| Sinov (staging) | Mijoz ko'rib chiqadi | Soxta ma'lumot; haqiqiy foydalanuvchi ma'lumoti hech qachon |
| Ishchi | Haqiqiy foydalanuvchilar | Haqiqiy |

Sinov va ishchi muhit bir xil Docker tasvirlaridan ishga tushadi.

## 9. Server talablari

| Bosqich | Protsessor | Xotira | Disk |
|---|---|---|---|
| Boshlang'ich (1 000 gacha) | 2 yadro | 4 GB | 60 GB SSD |
| Maqsadli (5 000 gacha) | 4 yadro | 8 GB | 100 GB SSD, videoga qarab ko'proq |

Operatsion tizim: Ubuntu LTS. Kerak: Docker, tashqi IP, 80 va 443 portlar, domen.

## 10. O'sish yo'li

| Belgi | Qadam |
|---|---|
| Baza sekinlashdi | Indekslar, so'rovlarni optimallashtirish; keyin bazani alohida serverga ko'chirish |
| Disk to'lmoqda | Fayllar omborini alohida diskka yoki serverga ko'chirish (kod o'zgarmaydi) |
| Bir vaqtda foydalanuvchilar ko'paydi | `api` nusxalarini ko'paytirish; Socket.IO Redis orqali tarqatadi |
| Voqealar jadvali kattalashdi | Oylik bo'limlarni arxivlash |
| Bir nechta universitet boshqaruvi kerak | OTM koordinatori roli ([04-hujjat](04-rollar-va-ruxsatlar.md) §7) |

## 11. Kuzatuv

- Loglar: tuzilgan (JSON), so'rov identifikatori bilan; shaxsiy ma'lumot va parollar logga yozilmaydi.
- Xatolar: o'z serverimizdagi xato yig'uvchi (GlitchTip) yoki log asosida. **[C]**
- Salomatlik tekshiruvi: `/api/health` (baza, Redis, ombor).
- Ogohlantirish: xizmat to'xtasa, disk 80% dan oshsa yoki zaxira muvaffaqiyatsiz bo'lsa, dasturchi va Adminga Telegram orqali xabar.
