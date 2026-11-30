# Arxitektura migratsiyasi rejasi

**Holat:** egasi M0–M7 bosqichlarini ketma-ket bajarishga ruxsat bergan (D-40, 2026-11-30). M8 (eski kodni olib tashlash) va `main` ga birlashtirish alohida tasdiqni talab qiladi. Asos: D-27, D-28, D-36, D-40.

## 1. Hozirgi va maqsadli holat

| Qatlam | Hozir (`f0-poydevor`) | Maqsad (D-27) |
|---|---|---|
| Interfeys | Next.js (`apps/web`) | Next.js — o'zgarmaydi |
| Biznes amallari | NestJS (`apps/api`) | Next.js server tomoni (route handlers, server actions) |
| Baza | PostgreSQL 18, Drizzle, `apps/api/drizzle/` | Supabase PostgreSQL, `supabase/migrations/` (SQL) |
| Kirish | Yo'q | Supabase Auth |
| Fayllar, real vaqt | Yo'q (MinIO, Redis rejada) | Supabase Storage, Realtime |
| AI | Yo'q | Python FastAPI (`apps/ai`), provayder abstraksiyasi (Gemini, OpenAI, Claude), Multi-Agent |
| Lokal muhit | `infra/docker/compose.dev.yml` (PostgreSQL va Redis CI'da va lokal sinalgan; MinIO ishlamaydi, K-04), `pnpm db:dev` (PGlite) | Supabase CLI (`supabase start`, Docker) |
| CI | 3 ish: PGlite, PostgreSQL 18, compose | + Supabase ishi, + Python ishi |

## 2. Qoidalar (D-36)

1. **Eski fayllar o'chirilmaydi.** Yangi tizim eski kod yonida quriladi; ikkalasi ham CI'da tekshiriladi.
2. **Har bir bosqich — alohida tarmoq va pull request.** Bosqich faqat uning testlari va eski testlar o'tganda birlashtiriladi.
3. **Orqaga qaytish nuqtasi:** M0 da `f0-poydevor` ning oxirgi commiti `f0-final` yorlig'i (tag) bilan belgilanadi. Har bir bosqich PR'ini `git revert` bilan qaytarish mumkin; eski kod oxirigacha ishlab turadi.
4. **Paritet:** eski tizim bajaradigan har bir funksiya yangi tizimda test bilan tasdiqlanmaguncha eski kod saqlanadi (4-bo'lim).
5. **Eski kodni olib tashlash** (M8) — alohida PR va egasining alohida tasdig'i bilan.
6. Kelishilgan talablar o'zgartirilmaydi; har bir bosqich talablar matritsasiga ([REQUIREMENTS_ALIGNMENT_AUDIT.md](REQUIREMENTS_ALIGNMENT_AUDIT.md) §4) bog'lanadi.

## 3. Bosqichlar

| Bosqich | Mazmuni | O'tish sharti (tekshiruv) | Tarmoq |
|---|---|---|---|
| **M0 — Tayyorgarlik** | Lokal Docker (Colima) va Supabase CLI ishlashini tasdiqlash; Supabase PostgreSQL versiyasini aniqlash (5-bo'lim, X-01); `f0-final` yorlig'i | `supabase start` lokal ishlaydi; versiya hujjatlangan. Tayyorgarlik holati: [M0_READINESS.md](M0_READINESS.md) | `migration/m0-prep` |
| **M1 — Supabase loyihasi** | `supabase/config.jsonc` (Supabase CLI 3.4.0 sozlama faylini shu nom bilan yaratadi; reja yozilganda `config.toml` deyilgan edi, K-08): ochiq ro'yxat o'chiq, email tasdiqlash, TOTP (2FA) yoqilgan; CI'ga yangi ish: Supabase CLI, `supabase start`, `supabase db reset` | Yangi CI ishi va eski 3 ish (PGlite, PostgreSQL 18, compose) o'tadi | `migration/m1-supabase` |
| **M2 — Sxema pariteti** | Drizzle migratsiyalarini `supabase/migrations/` ga ko'chirish: `profiles` (`auth.users` ga bog'langan), rollar, ruxsatlar, rol biriktirish, faqat qo'shiladigan `audit_logs` va trigger, boshlang'ich ma'lumot. Avval 1:1 ko'chirish, keyin alohida migratsiya bilan 4 rol (tasdiqlangan talab ROL-01) | Paritet ro'yxatidagi har bir qoida uchun test haqiqiy Supabase'da o'tadi | `migration/m2-schema` |
| **M3 — Test infratuzilmasi** | Vitest: lokal tez yo'l (PGlite + Supabase `auth` sxemasining test o'rnini bosuvchisi) va to'liq yo'l (lokal yoki CI'dagi Supabase); 42 ta eski baza testining har biriga mos yangi test | Ikkala yo'l ham o'tadi | `migration/m3-tests` |
| **M4 — RLS** | `profiles`, `user_roles`, `audit_logs` uchun siyosatlar; tasdiqlanmagan hisob hech narsa ko'rmaydi; Admin, Student, Expert, Tech Admin uchun testlar | Rol matritsasidagi tegishli kataklar testlari o'tadi | `migration/m4-rls` |
| **M5 — Next.js server qatlami** | `apps/web` da `/api/health` (baza tekshiruvi, 200/503, sabab oshkor qilinmaydi), Supabase server mijozi, muhit o'zgaruvchilarini Zod bilan tekshirish | NestJS salomatlik testlariga mos testlar Next.js'da o'tadi | `migration/m5-next-server` |
| **M6 — FastAPI skeleti** | `apps/ai`: `/ai/health`, provayder interfeysi va Gemini, OpenAI, Claude adapterlari qobig'i (kalitsiz), soxta provayder bilan shartnoma testlari, vaqt chegarasi va zaxira mantiqi testlari; pytest, ruff; CI'da Python ishi | Python testlari CI'da o'tadi; kalit repozitoriyga tushmaydi | `migration/m6-fastapi` |
| **M7 — Paritet hisoboti** | Eski va yangi tizim taqqoslanadi (4-bo'lim); lokal ishga tushirish yo'riqnomasi Supabase'ga o'tkaziladi; eski yo'l hujjatda "eskirgan" deb belgilanadi, lekin ishlaydi | Egasi hisobotni ko'rib chiqadi | — |
| **M8 — Eski kodni olib tashlash** | `apps/api`, Drizzle bog'liqliklari, `infra/docker/compose.dev.yml`, `pnpm db:dev`, eski CI ishi | **Egasining alohida tasdig'i** | `migration/m8-cleanup` |

To'liq Multi-Agent tizimi, RAG va mentor bu rejaga kirmaydi: ular Phase 4 da M6 skeleti ustiga quriladi ([AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md)).

## 4. Paritet ro'yxati (eski → yangi)

| Eski (`apps/api`) | Yangi | Tasdiqlovchi test |
|---|---|---|
| `GET /api/v1/health`: 200 ok, baza ishlamasa 503, sabab oshkor qilinmaydi, `x-powered-by` yo'q | `apps/web` `/api/health` | 4 ta salomatlik testi |
| Muhit tekshiruvi (`DATABASE_URL` yo'q yoki noto'g'ri — ishga tushmaydi) | Zod bilan muhit tekshiruvi | Birlik testi |
| `users`: username formati, telefon formati, yagonalik, bosqich, til, mavzu cheklovlari | `profiles` (+ `auth.users`); bosqich o'rniga 2-versiya maydonlari | 21 ta foydalanuvchi testi |
| `roles`, `permissions`, `role_permissions`: `@pilla/shared` bilan bir xil | Xuddi shunday, 4 rol bilan | 3 ta ro'yxat mosligi testi |
| `user_roles`: bitta faol rol, tarix, qamrov juftligi | Xuddi shunday | 5 ta test |
| `audit_logs`: o'zgartirish, o'chirish, tozalash taqiqlangan; amal nomi formati; izi bor foydalanuvchini o'chirib bo'lmaydi | Xuddi shu trigger va cheklovlar | 9 ta test |
| `pnpm db:dev` (PGlite TCP) | `supabase start` | Qo'lda tekshiruv |
| CI: PostgreSQL 18 ishi | CI: Supabase ishi | CI |

## 5. Ma'lumotlar migratsiyasi

- **Haqiqiy ma'lumot yo'q:** platforma ishga tushmagan; lokal va CI bazalari vaqtinchalik. Ko'chiriladigan narsa — sxema va boshlang'ich ma'lumot (rollar, ruxsatlar); ular testlar bilan tekshiriladi.
- Agar o'tishgacha qandaydir haqiqiy ma'lumot paydo bo'lsa (kutilmaydi): `pg_dump` → o'zgartirish skripti → yangi bazaga yuklash → jadvallar bo'yicha qatorlar soni va nazorat yig'indisini solishtirish. Bu holat alohida rejalashtiriladi.

## 6. Orqaga qaytish

| Holat | Harakat |
|---|---|
| Bosqich PR'i muammo keltirdi | `git revert` bilan PR qaytariladi; eski kod ishlashda davom etadi |
| Yangi yo'l butunlay muvaffaqiyatsiz | `f0-final` yorlig'idan davom etiladi |
| M8 dan keyin muammo | M8 PR'i qaytariladi (eski kod tarixda to'liq saqlanadi) |

## 7. Xavflar

| ID | Xavf | Chora |
|---|---|---|
| X-01 | Supabase PostgreSQL versiyasi 18 dan past, `uuidv7()` yo'q. **Lokal tasdiqlandi (2026-11-30):** Supabase CLI 3.4.0 → PostgreSQL 17.12; mavjud migratsiyalar `function uuidv7() does not exist` xatosi bilan to'xtaydi ([M0_READINESS.md](M0_READINESS.md) §1a) | Qaror D-38 (egasi tasdiqlagan): sof SQL `uuidv7()` funksiyasi; sinovda migratsiyalar va testlar shu bilan ishladi |
| X-02 | Supabase Auth faqat email yoki telefon bilan ishlaydi; talab — username bilan kirish (D-31) | M5 dan keyingi kirish ishida prototip va test |
| X-03 | Lokal Supabase ~10 konteyner, xotira va disk talab qiladi (faqat `db start` uchun 4 ta tasvir, Docker keshida jami 4,19 GB) | Colima 4 CPU, 8 GB RAM bilan sozlangan |
| X-04 | Ikki tizim parallel yashagan davrda chalkashlik | Har bir hujjat va README qaysi yo'l amaldagi ekanini aniq aytadi |
| X-05 | Self-hosted Supabase ishchi serverdagi sozlamasi lokal CLI'dan farq qiladi (jumladan standart huquqlar, K-11) | Sinov serverida alohida tekshiruv (Q-01): migratsiyalardan keyin `supabase/tests` haqiqiy bazada yuritiladi |
| X-06 | `updated_at` ilova soati bilan yozilsa, ilova va baza alohida serverlarda bo'lganda vaqt orqaga ketishi mumkin (K-07; lokal Docker'da aniqlangan) | Qaror D-39 (egasi tasdiqlagan): yangi sxemada `updated_at` ni baza triggeri yuritadi; M2 paritet testlariga soat farqiga bog'liq bo'lmagan tekshiruv qo'shiladi. Eski kodda tuzatilgan (D-41, `a8121e0`) |

## 8. Taxminiy hajm

M0–M7: taxminan 2–3 hafta. M8: 1 kun (tasdiqdan keyin).

## 9. Bajarilish holati

M0–M6 har biri o'z tarmog'ida, oldingi bosqich tarmog'i ustiga qurilgan. M7 dan boshlab ish bitta `develop` tarmog'ida davom etadi (D-44). Pull requestlarni egasi ochadi va birlashtiradi.

| Bosqich | Holat | Tarmoq | Hisobot va dalil |
|---|---|---|---|
| M0 — Tayyorgarlik | ✅ Bajarildi (2026-11-30) | `migration/m0-prep` | [M0_REPORT.md](M0_REPORT.md); CI run [46348262749](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46348262749) |
| M1 — Supabase loyihasi | ✅ Bajarildi (2026-11-30) | `migration/m1-supabase` | [M1_REPORT.md](M1_REPORT.md); CI run [46349032882](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46349032882) |
| M2 — Sxema pariteti | ✅ Bajarildi (2026-11-30) | `migration/m2-schema` | [M2_REPORT.md](M2_REPORT.md); CI run [46350237693](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46350237693) |
| M3 — Test infratuzilmasi | ✅ Bajarildi (2026-11-30) | `migration/m3-tests` | [M3_REPORT.md](M3_REPORT.md); CI run [46352200794](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46352200794) |
| M4 — RLS | ✅ Bajarildi (2026-11-30) | `migration/m4-rls` | [M4_REPORT.md](M4_REPORT.md); CI run [46353536235](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46353536235) |
| M5 — Next.js server qatlami | ✅ Bajarildi (2026-11-30) | `migration/m5-next-server` | [M5_REPORT.md](M5_REPORT.md); CI run [46355540354](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46355540354) |
| M6 — FastAPI skeleti | ✅ Bajarildi (2026-11-30) | `migration/m6-fastapi` | [M6_REPORT.md](M6_REPORT.md); CI run [46357725448](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46357725448) |
| M7 — Paritet hisoboti | ✅ Bajarildi (2026-11-30) | `develop` | [M7_PARITY_REPORT.md](M7_PARITY_REPORT.md) |
| M8 — Eski kodni olib tashlash | ⛔ Egasining alohida tasdig'ini kutadi ([BLOCKERS.md](../BLOCKERS.md) B-02); nima o'chirilishi: [M7_PARITY_REPORT.md](M7_PARITY_REPORT.md) §5 | — | — |
