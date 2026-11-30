# Yo'l xaritasi

Muddatlar taxminiy: bitta dasturchi Claude bilan to'liq band ishlagan holat. Har faza oxirida qayta baholanadi. Holat: ✅ bajarildi · 🔄 jarayonda · ⏳ boshlanmagan.

| Faza | Mazmuni | Muddat | Holat |
|---|---|---|---|
| 0 | Audit, arxitektura, hujjatlar, F0 yakuniy hisoboti, migratsiya rejasi | 1 hafta | 🔄 (egasining tasdig'i kutilmoqda) |
| 1 | Poydevor | 4–6 hafta | ⏳ (D-36: hozircha boshlanmaydi) |
| 2 | Asosiy platforma | 5–7 hafta | ⏳ |
| 3 | O'quv funksiyalari | 8–12 hafta | ⏳ |
| 4 | AI ekotizimi | 10–14 hafta | ⏳ |
| 5 | Ilmiy tadqiqot | 3–4 hafta | ⏳ |
| 6 | To'lov va infratuzilma | 4–6 hafta | ⏳ |
| 7 | Professional QA | 4–6 hafta | ⏳ |
| 8 | Deploy va hujjatlar | 2–3 hafta | ⏳ |
| | **Jami** | **≈ 41–59 hafta** | |

Tadqiqot jadvali talab qilsa, Phase 5 Phase 3 dan keyin, Phase 4 dan oldin bajariladi.

## Phase 0 — Audit va arxitektura 🔄

| Ish | Holat |
|---|---|
| [PHASE0_AUDIT.md](PHASE0_AUDIT.md), §24 hujjatlar to'plami | ✅ |
| [REQUIREMENTS_ALIGNMENT_AUDIT.md](REQUIREMENTS_ALIGNMENT_AUDIT.md) va hujjat tuzatishlari | ✅ |
| `f0-poydevor` uchun pull request (birlashtirilmaydi, D-36) | ✅ |
| [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) — reja (bajarilmagan) | ✅ |
| [F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) — F0 holatining dalillari | ✅ |
| [M0_READINESS.md](M0_READINESS.md) — M0 tayyorgarligi, tarmoq va PR rejasi, himoya choralari | ✅ |
| Compose CI'da: PostgreSQL va Redis ishlaydi; MinIO tasviri yo'q (K-04) | ✅ (qisman) |
| Lokal Docker (Colima) ishga tushirildi; compose lokal sinaldi: xizmatlar va migratsiyalar o'tdi; K-07 tuzatilgach testlar 42/42 | ✅ |
| Supabase lokal tekshiruvi: PostgreSQL 17.12, `uuidv7()` yo'q (K-06, D-38) | ✅ |
| M0–M7 ni bajarishga egasining tasdig'i (D-40); texnik qarorlar D-29–D-32, D-38, D-39 tasdiqlandi | ✅ |
| Migratsiya M0 — tayyorgarlik ([M0_REPORT.md](M0_REPORT.md)); keyingi bosqichlar holati: [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) §9 | ✅ |
| Migratsiya M1 — Supabase lokal va CI muhiti ([M1_REPORT.md](M1_REPORT.md)) | ✅ |
| Migratsiya M2 — hisob, ruxsatlar va audit sxemasi Supabase migratsiyalarida; 82 test ikki muhitda ([M2_REPORT.md](M2_REPORT.md)) | ✅ |
| Migratsiya M3 — test infratuzilmasi va paritet tekshiruvi: eski 42 testdan 36 tasi bog'langan, 2 tasi bekor, 4 tasi M5 da ([M3_REPORT.md](M3_REPORT.md)) | ✅ |
| Migratsiya M4 — RLS siyosatlari, aniq huquqlar, rol testlari (baza darajasida va REST API orqali haqiqiy tokenlar bilan) ([M4_REPORT.md](M4_REPORT.md)) | ✅ |
| Migratsiya M5 — Next.js server qatlami: muhit tekshiruvi, Supabase mijozlari, `/api/health`; paritet to'liq ([M5_REPORT.md](M5_REPORT.md)) | ✅ |
| Migratsiya M6 — AI xizmati skeleti (FastAPI): provayder qatlami, shlyuz, `/ai/health`; jonli API bilan tekshirilmagan ([M6_REPORT.md](M6_REPORT.md)) | ✅ |
| Migratsiya M7 — paritet hisoboti; lokal yo'riqnoma yangi tizimga o'tkazildi ([M7_PARITY_REPORT.md](M7_PARITY_REPORT.md)) | ✅ |
| Egasi texnik qarorlar va ish tartibini Claude'ga topshirdi (D-44) | ✅ |
| Eski kodni olib tashlash (M8) va `main` ga birlashtirish | ⛔ alohida tasdiq ([BLOCKERS.md](../BLOCKERS.md)) |

Tasdiq: D-26, D-27, D-36.

## Phase 1 — Poydevor ⏳

Boshlandi (D-44, 2026-11-30): ish `develop` tarmog'ida, joriy holat [PROGRESS.md](../PROGRESS.md) da. Lokal `phase-1` tarmog'idagi tugallanmagan ish (transliteratsiya, yangi palitra) `develop` ga olib o'tiladi.

| Ish | Docker kerakmi | Holat |
|---|---|---|
| Yangi dizayn tokenlari (to'q ko'k, indigo, oltin) | Yo'q | ✅ bosh sahifada |
| 4 til: uz, uz-Cyrl, ru, en; transliteratsiya | Yo'q | ✅ bosh sahifada; kirill matnini mutaxassis ko'rishi kerak (B-14) |
| 4 rol: umumiy paketdagi ro'yxat | Yo'q | ✅ (M2: `accessV2`) |
| Supabase loyihasi (`supabase/`), migratsiyalar, RLS siyosatlari | Lokal sinov uchun ha | ✅ hisob, rollar va audit uchun (M1, M2, M4); qolgan jadvallar funksiyalar bilan birga |
| RLS testlari (PGlite + CI'da haqiqiy Supabase) | CI'da | ✅ (M3, M4) |
| Kirish: ro'yxatdan o'tish, Admin tasdig'i, username bilan kirish, parol tiklash, Admin/Expert uchun 2FA | Ha | ⏳ |
| Arxitektura migratsiyasi [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) bo'yicha; eski kod saqlanadi, olib tashlash alohida tasdiq bilan | Ha | ✅ M0–M7 ([M7_PARITY_REPORT.md](M7_PARITY_REPORT.md)); M8 — tasdiq kutmoqda |
| `.env.example` va kontent shablonlarini moslash (audit C-03, C-08) | Yo'q | ⏳ |
| Lokal Supabase muhiti (D-37) | — | ✅ ([README.md](../README.md)) |
| Sinov serveri | Server (Q-01) | ⏳ |

Phase 1 yakuni: talaba ro'yxatdan o'tadi, Admin tasdiqlaydi, talaba kiradi va faqat o'z ma'lumotini ko'radi; 4 tilda; RLS testlari CI'da haqiqiy Supabase ustida o'tadi.

## Phase 2 — Asosiy platforma ⏳

Bosh sahifa (yangi dizayn), Student, Expert, Admin, Technical Admin panellari, 5 modul tuzilmasi, kontent boshqaruvi.

## Phase 3 — O'quv funksiyalari ⏳

Ma'ruzalar, testlar va Milliy sertifikat simulyatori, vazifalar va muddatlar, loyihalar, portfolio, sertifikatlar, reyting va gamifikatsiya, bildirishnomalar, chat, yordam markazi.

## Phase 4 — AI ekotizimi ⏳

Provayder qatlami → bitta agentli mentor RAG bilan → Auditor → orkestrator va qolgan agentlar → xotira va adaptiv reja → multimodal (hujjat, rasm) → ovoz → video tahlil → virtual pedagogik laboratoriya.

## Phase 5 — Ilmiy tadqiqot ⏳

Rozilik, ishtirokchilar, tajriba va nazorat guruhlari, ekvivalent shakllar, o'lchov nuqtalari, ta'sir yozuvlari, psevdonimlashtirilgan eksport.

## Phase 6 — To'lov va infratuzilma ⏳

Click, Payme, video saqlash va oqim, monitoring, zaxira, xavfsizlikni kuchaytirish.

## Phase 7 — QA ⏳

To'liq regressiya, xavfsizlik ko'rigi, yuklama sinovi (o'lchangan natija hujjatlanadi), qulaylik, foydalanuvchi sinovi.

## Phase 8 — Deploy ⏳

Ishchi sozlama, deploy, monitoring, zaxirani tiklash sinovi, foydalanuvchi, Admin va texnik hujjatlar.
