# M7 — paritet hisoboti: eski va yangi tizim

**Sana:** 2026-11-30 · **Tarmoq:** `develop` · **Ruxsat:** D-40, D-44 · **Reja:** [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) §4

Bu hisobot eski tizim (1-versiya poydevori: `apps/api`, Drizzle, Docker Compose) bajargan har bir ish yangi tizimda (Supabase, Next.js server qatlami, FastAPI) qanday bajarilishini va qanday tekshirilganini ko'rsatadi. Eski kod o'chirilmagan: u yangi tizim yonida turibdi va CI'da tekshiriladi.

## 1. Xulosa

| Savol | Javob |
|---|---|
| Eski tizimning hamma vazifasi yangi tizimda bormi? | Ha, 2-bo'limdagi jadval bo'yicha. Ikkita qoida ataylab ko'chirilmagan (bosqich raqami): 2-versiyada bunday tushuncha yo'q |
| Eski testlarning hammasi qamrab olinganmi? | 42 tadan 40 tasi yangi testlarga bog'langan, 2 tasi asosli bekor qilingan. CI buni har bir push'da tekshiradi |
| Yangi tizim eskisidan nimasi bilan kuchliroq? | Hisob va parol Supabase Auth'da; har bir jadvalda RLS; Admin uchun TOTP bazada tekshiriladi; ortiqcha baza huquqlari olib tashlangan; AI xizmati skeleti; 3-bo'lim |
| Eski kodni olib tashlash mumkinmi? | Texnik jihatdan ha (5-bo'lim). **Bajarilmagan:** egasining alohida tasdig'i kerak ([BLOCKERS.md](../BLOCKERS.md) B-02) |
| Yangi tizim foydalanuvchiga tayyormi? | **Yo'q.** Bu poydevor: ro'yxatdan o'tish, kirish va panellar hali qurilmagan (Phase 1 dan) |

## 2. Vazifalar bo'yicha taqqoslash

| Eski tizim (`apps/api`) | Yangi tizim | Tekshiruv |
|---|---|---|
| `GET /api/v1/health`: 200 yoki 503, sabab oshkor qilinmaydi, server nomi yo'q | `GET /api/health` (`apps/web`) | 8 ta test yig'ilgan serverda; haqiqiy Supabase bilan butun zanjir ([M5_REPORT.md](M5_REPORT.md)) |
| Muhit tekshiruvi: `DATABASE_URL` noto'g'ri bo'lsa ishga tushmaydi | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` tekshiruvi; ishchi rejimda ishga tushmaydi | 9 ta birlik testi + "ishga tushmaydi" testi |
| `users` jadvali: username va telefon formati, yagonalik, til, mavzu | `profiles` (kaliti `auth.users.id`) | 37 ta test, ikki muhitda ([M2_REPORT.md](M2_REPORT.md)) |
| Parol xeshi `users` jadvalida | Supabase Auth; parol kamida 10 belgi | `supabase-stack-check`: qisqa parol rad etiladi |
| Bosqich raqami (1–5) | **Yo'q** — 2-versiyada bosqich tushunchasi yo'q | 2 ta eski test asosli bekor qilingan |
| `updated_at` ni ilova yozadi (K-07 xatosi bilan) | Baza triggeri yozadi; ilova qiymati hisobga olinmaydi | 2 ta test, soat farqiga bog'liq emas |
| `roles`, `permissions`, `role_permissions`: 3 rol, 17 ruxsat | 4 rol, 18 ruxsat, `masked` qamrovi; manba `accessV2` | 6 ta test: baza va umumiy paket bir xil |
| `user_roles`: bitta faol rol, tarix, qamrov juftligi | Xuddi shu qoidalar | 10 ta test |
| `audit_logs`: faqat qo'shiladi; amal nomi formati; izi bor foydalanuvchi o'chirilmaydi | Xuddi shu; trigger funksiyasi `private` sxemasida | 12 ta test |
| Identifikatorlar: o'rnatilgan `uuidv7()` (PostgreSQL 18) | `private.uuidv7()` (Supabase'da PostgreSQL 17) | 5 ta test |
| Ruxsat tekshiruvi: faqat rejada | RLS siyosatlari, aniq huquqlar, niqoblangan ko'rinishlar | 39 ta rol testi + 14 ta REST API orqali ([M4_REPORT.md](M4_REPORT.md)) |
| Lokal baza: `pnpm db:dev` (jarayon ichidagi PostgreSQL) yoki Docker Compose | `supabase start` | Lokal va CI: 13 ta tekshiruv ([M1_REPORT.md](M1_REPORT.md)) |
| Migratsiyalar: Drizzle (`apps/api/drizzle`) | SQL (`supabase/migrations`), 9 ta fayl | `supabase db reset` CI'da; testlar migratsiyalar bazadagilar bilan mosligini tekshiradi |
| Fayl ombori: MinIO (tasviri endi mavjud emas, K-04), Redis | Supabase Storage va Realtime (to'plam tarkibida) | Storage javob beradi; funksiyalar hali qurilmagan |
| CI: PostgreSQL 18 va Compose ishlari | + Supabase lokal muhiti, Supabase PostgreSQL tekshiruvi, AI xizmati, himoyalar | 7 ta ish, hammasi yashil |
| AI: yo'q | `apps/ai`: provayder qatlami skeleti, `/ai/health` | 91 ta test ([M6_REPORT.md](M6_REPORT.md)); jonli API bilan emas |

## 3. Yangi tizimda bor, eskisida bo'lmagan narsalar

| Narsa | Qayerda |
|---|---|
| Ochiq ro'yxatdan o'tish o'chiq; email tasdiqlash; TOTP | [M1_REPORT.md](M1_REPORT.md) |
| Tasdiqlanmagan hisob faqat o'z ariza holatini ko'radi | [M4_REPORT.md](M4_REPORT.md) |
| Admin va Expert ruxsatlari faqat TOTP'dan o'tgan seansda | [M4_REPORT.md](M4_REPORT.md) |
| Technical Administrator uchun shaxsiy maydonlarsiz ko'rinishlar | [M4_REPORT.md](M4_REPORT.md) |
| API rollarida ortiqcha huquq yo'q (jumladan TRUNCATE); huquqlar ro'yxati test bilan qotirilgan | [M2_REPORT.md](M2_REPORT.md) §4 |
| Bitta test to'plami ikki muhitda: jarayon ichidagi baza va haqiqiy Supabase | [M3_REPORT.md](M3_REPORT.md) |
| Regressiyadan himoyalar: test soni, paritet, eski fayllar, kalit skaneri | [QA_TEST_PLAN.md](QA_TEST_PLAN.md) §1b |

## 4. Migratsiya davomida topilgan va tuzatilgan muammolar

| ID | Muammo | Holat |
|---|---|---|
| K-04 | Eski Docker faylidagi MinIO tasviri endi mavjud emas | Eski fayl o'zgartirilmagan; 2-versiyada Supabase Storage |
| K-06 | Supabase PostgreSQL 17 da `uuidv7()` yo'q — eski migratsiyalar qo'llanmaydi | `private.uuidv7()` (D-38) |
| K-07 | `updated_at` ikki xil soat bilan yozilardi | Eski kodda tuzatildi (D-41); yangi sxemada trigger (D-39) |
| K-08 | Supabase CLI sozlama fayli `config.jsonc` | Reja va hujjatlar tuzatildi |
| K-09 | Supabase CLI telemetriyasi | O'chirilgan (lokal va CI) |
| K-11 | Supabase API rollariga TRUNCATE va boshqa huquqlarni avtomatik berardi | Birinchi migratsiyada olib tashlandi; test bilan nazorat |
| K-12 | Python paketlari uchun "yangi versiya kutadi" qoidasi yo'q | Versiyalar qotirilgan; yaxshilash rejada |

## 5. Eski kodni olib tashlash (M8) — tayyorlik va nima o'chiriladi

**Bu bajarilmagan va egasining alohida tasdig'isiz bajarilmaydi** (D-36, D-40, D-44; [BLOCKERS.md](../BLOCKERS.md) B-02).

| Shart | Holat |
|---|---|
| Har bir eski vazifa yangi tizimda test bilan tasdiqlangan | ✅ 2-bo'lim |
| Eski 42 testning hammasi bog'langan yoki asosli bekor qilingan | ✅ 40 + 2 |
| Yangi kod eski kodga bog'liq emas | ✅ `apps/web`, `supabase` va `apps/ai` `apps/api` dan hech narsa import qilmaydi; umumiy paketda eski va yangi rollar ro'yxati alohida fayllarda |
| Haqiqiy ma'lumot ko'chirish kerak emas | ✅ Platforma ishga tushmagan: eski bazada haqiqiy ma'lumot yo'q |
| Orqaga qaytish yo'li | ✅ `f0-final` tegi; eski kod Git tarixida to'liq saqlanadi |
| Egasining tasdig'i | ⛔ Kutilmoqda |

Tasdiq berilsa quyidagilar olib tashlanadi (alohida commit bilan, `git revert` bilan qaytariladigan):

| Nima | Izoh |
|---|---|
| `apps/api/` | NestJS serveri, Drizzle sxemasi va migratsiyalari, eski testlar |
| `infra/docker/compose.dev.yml` | Eski lokal xizmatlar |
| `packages/shared/src/access.ts` va uning testi | 1-versiya rollari; `accessV2` asosiy nomga o'tadi |
| CI: `postgres`, `compose`, `supabase-probe` ishlari; `check` ishidagi eski qadamlar | Eski tizim tekshiruvlari |
| `tools/ci/supabase-probe.sh`, `uuidv7-probe.sql`, paritet tekshiruvi | Vazifasini bajarib bo'lgan; paritet ro'yxati tarix sifatida `docs/` ga ko'chiriladi |
| `.env.example` dagi eski bo'limlar; `pnpm db:*` buyruqlari | — |
| `guard-deletions.sh` | Yangi asos nuqtasiga o'tkaziladi |

## 6. Lokal ishga tushirish: yangi yo'l

To'liq yo'riqnoma: [README.md](../README.md). Tekshirilgan (2026-11-30): lokal Supabase va `apps/web/.env.local` bilan `/api/health` 200 qaytaradi; Supabase'siz ishlab chiqish rejimida bosh sahifa ishlaydi, salomatlik manzili 503 qaytaradi.

Eski yo'l (`pnpm db:dev`, Docker Compose, `apps/api`) **eskirgan**, lekin ishlaydi va CI'da tekshiriladi.

## 7. Bajarilmagan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| Eski kodni olib tashlash | Alohida tasdiq (B-02) | Tasdiqdan keyin |
| Baza turlarini TypeScript uchun avtomatik yaratish (`supabase gen types`, D-29) | Veb-ilova hali jadvallarga murojaat qilmaydi | Phase 1 ning birinchi so'rovi bilan |
| Foydalanuvchi funksiyalari (ro'yxatdan o'tish, kirish, panellar) | Migratsiya faqat poydevorni ko'chirdi | Phase 1 dan |
| Sinov serverida tekshiruv | Server yo'q (B-04) | Server bo'lganda |
