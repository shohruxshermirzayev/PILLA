# Tizim arxitekturasi

Holat: maqsadli arxitektura (D-26, D-28–D-30). Amalga oshirilgan qismlar 5-bo'limda.

## 1. Sxema

```mermaid
flowchart LR
  U[Brauzer: Student, Expert, Admin, Tech Admin]
  subgraph UZ[O'zbekistondagi server]
    C[Caddy: HTTPS]
    N[Next.js: interfeys + server tomoni biznes amallari]
    F[FastAPI: AI orkestrator, agentlar, RAG, hisob-kitob]
    W[Fon vazifalari]
    subgraph S[Supabase self-hosted]
      K[Kong API shlyuzi]
      AU[Auth / GoTrue]
      RE[PostgREST]
      RT[Realtime]
      ST[Storage]
      PG[(PostgreSQL + RLS + pgvector)]
    end
  end
  AI[AI provayderlari]
  PAY[Click, Payme]
  MAIL[SMTP]
  U --> C --> N
  C --> K
  N --> K
  K --> AU & RE & RT & ST
  AU & RE & RT & ST --> PG
  N --> F
  F --> PG
  F --> AI
  W --> PG
  W --> MAIL
  PAY --> C
```

## 2. Qismlar

| Qism | Texnologiya | Vazifa |
|---|---|---|
| Interfeys | Next.js (App Router), React, TypeScript, Tailwind, shadcn/ui asosidagi komponentlar, next-intl | Sahifalar, 4 til, mavzular |
| Biznes amallari | Next.js route handlers va server actions | Ro'yxatdan o'tish, tasdiqlash, to'lov qaytuvlari, fayl havolalari, AI so'rovlarini uzatish |
| Ma'lumot | Supabase PostgreSQL | Barcha ma'lumot, RLS, triggerlar, `pgvector` |
| Kirish | Supabase Auth (GoTrue) | Parol, sessiya, email tasdiqlash, parol tiklash, TOTP (2FA) |
| Fayllar | Supabase Storage | Hujjatlar, rasmlar, portfolio; imzolangan qisqa muddatli havolalar |
| Real vaqt | Supabase Realtime | Chat, bildirishnomalar |
| AI | Python FastAPI | Provayder qatlami, orkestrator, agentlar, RAG, OCR, statistik hisob |
| Fon vazifalari | PostgreSQL asosidagi navbat (Supabase Queues / `pgmq`) — PROPOSED | Hujjat ingest, video transkod, eksport, email, eslatmalar |
| Video | O'z serverimizda HLS (ffmpeg) + Storage — PROPOSED (Q-05) | Namunali darslar va talaba videolari |
| HTTPS | Caddy | Sertifikat, yo'naltirish |

## 3. Asosiy qoidalar

1. Ruxsat ikki qatlamda: server kodida va bazada (RLS). Interfeysdagi yashirish himoya emas.
2. Brauzer faqat `anon` kalitini biladi. `service_role` kaliti va AI kalitlari faqat serverda.
3. Service role faqat aniq ro'yxatdagi Admin amallarida (masalan, Auth foydalanuvchisini yaratish) ishlatiladi va har biri auditga yoziladi.
4. AI so'rovlari faqat server orqali: Next.js → FastAPI → provayder. Brauzer provayderga to'g'ridan-to'g'ri murojaat qilmaydi.
5. Uzoq vazifalar navbatga qo'yiladi; foydalanuvchi so'rovi kutib qolmaydi.
6. Tashqi telemetriya yo'q; log va xatolar o'z serverimizda (D-21).

## 3a. Bildirishnomalar

| Kanal | Qanday ishlaydi |
|---|---|
| Platforma ichida | Har bir hodisa bitta `notifications` yozuvi (matn emas, tur va parametrlar); Supabase Realtime orqali darhol; ko'rsatishda foydalanuvchi tilida |
| Email | Fon vazifasi, SMTP (Q-03); faqat tasdiqlangan emailga; har bir turni foydalanuvchi o'chira oladi, xavfsizlik xabarlari o'chirilmaydi |
| Brauzer push | Service worker va Web Push (VAPID kalitlari faqat serverda); aniq rozilik so'raladi; obunalar `push_subscriptions` da; qo'llamaydigan brauzerda o'tkazib yuboriladi |
| Telegram, SMS | Yo'q (D-35) |

Har bir yuborish `notification_deliveries` da qayd etiladi (kanal, holat, vaqt).

## 4. Repozitoriy tuzilishi (maqsad)

```
apps/
  web/            Next.js
  ai/             FastAPI: skelet (M6); orkestrator va agentlar Phase 4
packages/
  shared/         Umumiy turlar va qoidalar (TS)
supabase/
  config.jsonc    Lokal Supabase sozlamasi
  migrations/     SQL migratsiyalar (manba)
  tests/          SQL va RLS testlari
tools/
  content-templates/
infra/
  docker/         Server uchun compose (Supabase + ilovalar)
docs/
```

## 5. Amalga oshirilgan holat (2026-11-30)

| Qism | Holat |
|---|---|
| `apps/web` | Bosh sahifa (1-versiya dizayni, 3 til); server qatlami poydevori: muhit tekshiruvi, Supabase mijozlari, `/api/health` ([M5_REPORT.md](M5_REPORT.md)) |
| `apps/api` (NestJS + Drizzle) | Mavjud; Phase 1 da `supabase/` ga ko'chiriladi va olib tashlanadi (D-28, D-29) |
| `packages/shared` | Telefon, username, apostrof; rollar: 1-versiya (3 ta, eski server uchun) va 2-versiya (`accessV2`, 4 ta) |
| CI | GitHub Actions: 7 ish (eski tizim uchun 3 ta, migratsiya himoyasi va kalit skaneri, Supabase tekshiruvi, Supabase lokal muhiti, AI xizmati), o'tmoqda |
| Supabase | Lokal va CI muhiti sozlangan ([M1_REPORT.md](M1_REPORT.md)); hisob, ruxsatlar va audit jadvallari ([M2_REPORT.md](M2_REPORT.md)); RLS siyosatlari va rol testlari ([M4_REPORT.md](M4_REPORT.md)) |
| FastAPI (`apps/ai`) | Skelet: provayder qatlami, shlyuz, `/ai/health` ([M6_REPORT.md](M6_REPORT.md)); jonli API bilan tekshirilmagan |
| Navbat, video | Yo'q |

## 6. Muhitlar

| Muhit | Maqsad | Ma'lumot |
|---|---|---|
| Lokal | Ishlab chiqish | Supabase CLI (`supabase start`, Docker), namuna ma'lumot |
| CI | Avtomatik tekshiruv | Har ishga tushishda toza Supabase |
| Sinov (staging) | Mijoz ko'rib chiqadi | Soxta ma'lumot |
| Ishchi | Haqiqiy foydalanuvchilar | O'zbekistondagi server |

## 7. Arxitektura qarorlari

[DECISIONS.md](DECISIONS.md): D-26 (self-hosted Supabase), D-28 (NestJS'siz), D-29 (SQL migratsiyalar), D-30 (RLS bilan kirish), D-31 (username bilan kirish), D-32 (testlar).
