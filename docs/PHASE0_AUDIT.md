# PILLA — Phase 0: repozitoriy auditi va maqsadli arxitektura

**Sana:** 2026-11-29 · **Asos:** "PILLA — Master Project Development Prompt" (2-versiya spetsifikatsiya) · **Holat:** tasdiq kutilmoqda

Belgilar:

- **CONFIRMED** — 2-versiya spetsifikatsiyada aniq yozilgan yoki avval tasdiqlangan va zid kelmaydigan talab.
- **PROPOSED** — mening texnik taklifim.
- **UNRESOLVED** — haqiqiy qaror yoki tashqi ma'lumot (kalit, shartnoma, huquqiy xulosa) kerak.

Bu hujjat tasdiqlanmaguncha yangi funksiya kodi yozilmaydi.

---

## 1. Repozitoriy holati

| Narsa | Holat |
|---|---|
| Joylashuv | `github.com/shohruxshermirzayev/PILLA` — **ochiq (public)** repozitoriy |
| Tarmoqlar | `main`: faqat 1-versiya spetsifikatsiya (1 commit). `f0-poydevor`: F0 ishi (11 commit) |
| Tuzilish | pnpm monorepo: `apps/web`, `apps/api`, `packages/shared`, `tools/content-templates`, `content-templates`, `infra/docker`, `docs`, `.github/workflows` |
| Hajm | Kichik: F0 poydevori. Funksional biznes kodi (kirish, modullar, admin) hali yo'q |
| Hujjatlar | `docs/00–19`: 1-versiya spetsifikatsiya. 2-versiya bilan ko'p joyda zid (3-bo'lim) |

### Bajarilgan tekshiruvlar (haqiqiy natija)

| Tekshiruv | Natija | Qachon |
|---|---|---|
| Yig'ish (`pnpm build`: shared, api, web) | O'tdi | 2026-11-29, F0 baza ishidan keyin |
| Lint, turlar tekshiruvi | O'tdi | Shu |
| Birlik testlari: `@pilla/shared` 73 ta, `@pilla/api` 4 ta | O'tdi | Shu |
| Baza va API testlari: 42 ta, jarayon ichidagi PostgreSQL 19 (PGlite) | O'tdi | Shu |
| Xuddi shu 42 ta test tarmoq orqali `pg` drayveri bilan (TCP server) | O'tdi | Shu |
| Bosh sahifa brauzerda: 3 til, 2 mavzu, 360 px, 44 px tugmalar | Tekshirilgan | Shu |
| GitHub Actions CI, 1-ish: yig'ish, lint, turlar, birlik va baza testlari, sxema mosligi | O'tdi ([run 46253796396](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46253796396)) | 2026-11-29 |
| GitHub Actions CI, 2-ish: baza testlari haqiqiy PostgreSQL 18 serverida, migratsiya ikki marta, server salomatligi | O'tdi (o'sha run) | 2026-11-29 |
| Docker compose fayli | **Ishga tushirilmagan**: kompyuterda Docker yo'q | — |

## 2. Mavjud texnologiyalar

| Qatlam | Hozir | 2-versiya talabi |
|---|---|---|
| Frontend | Next.js 16.4, React 19, TypeScript, Tailwind 4, next-intl | Next.js, React, TS, Tailwind, shadcn/ui, Three.js (asosli joyda) — **mos** |
| Asosiy backend | NestJS 12 (faqat salomatlik manzili) | Aniq ko'rsatilmagan; Supabase + Next.js server tomoni |
| AI backend | Yo'q | Python FastAPI — **yo'q** |
| Baza | PostgreSQL 18+ (o'z serverimizda), Drizzle ORM, 2 migratsiya | Supabase PostgreSQL, RLS — **qisman mos** (PostgreSQL bir xil, Supabase yo'q) |
| Kirish | Yo'q (faqat jadval va qoidalar) | Supabase Auth — **yo'q** |
| Fayllar | MinIO rejalashtirilgan, ishlatilmagan | Supabase Storage + video platforma — **yo'q** |
| Real vaqt | Yo'q | Supabase Realtime — **yo'q** |
| CI | GitHub Actions (2 ish) | Talab qilingan — **mos** |

## 3. Avvalgi qarorlar va 2-versiya o'rtasidagi ziddiyatlar

2-versiya yangiroq va aniq ko'rsatma bo'lgani uchun quyidagi joylarda u **amal qiladi** (CONFIRMED). Jadval ta'sirni ko'rsatadi.

| Mavzu | Avval | 2-versiya (CONFIRMED) | Mavjud kodga ta'siri |
|---|---|---|---|
| Tadqiqot qamrovi | D-02: barcha foydalanuvchilar | Faqat rozilik bergan va Admin belgilagan ishtirokchilar; tajriba va nazorat guruhlari | Kod yo'q; hujjatlar yangilanadi |
| Dissertatsiya mavzusi | Ochiq (O-01) | "Boshlang'ich ta'limda ona tili fanini o'qitish metodikasini takomillashtirish", 13.00.02 | Tadqiqot qismini aniqlashtiradi |
| Foydalanuvchilar soni | Taxmin 5 000 | Taxminan 2 000 talaba; arxitektura 1 000–5 000 ga | Mos |
| Rollar | user, mentor, admin | Admin, Student, Expert, Technical Administrator | `access.ts` va migratsiya yangilanadi (yangi migratsiya) |
| Ro'yxatdan o'tish | D-06: Telegram orqali avtomatik faollashadi | **Har bir hisobni Admin tasdiqlaydi**; email ixtiyoriy va tasdiqlanadi; SMS yo'q | Kod yo'q |
| Telegram-bot | D-06: tasdiqlash, tiklash, bildirishnoma | **Hozircha qilinmaydi** | Hujjatlar yangilanadi |
| Parolni tiklash | Telegram yoki Admin | Email (bo'lsa) yoki Admin yordamida | — |
| Interfeys tillari | uz (lotin), ru, en | **uz-Latn (asosiy), uz-Cyrl, ru, en** | Tarjima sozlamasiga 4-til qo'shiladi |
| Modullar mazmuni | L: alifbodan matngacha, 11 bosqich, mazmun + metodika | P: namuna darslarni video orqali kuzatish; I: AI metodik laboratoriya; L: fonetikadan punktuatsiyagacha + Milliy sertifikatga tayyorlov; L: loyihalar; A: amaliyot portfoliosi | Kontent shablonlari moslashtiriladi; bosh sahifa matni o'zgaradi |
| Rag'bat | Ball va umumiy reyting yo'q (A5) | **Reytinglar, XP, darajalar, nishonlar, ketma-ketlik** (akademik bahodan alohida) | Kod yo'q |
| Dizayn | D-20: tut rangi, yashil, oltin; Literata + Onest | **To'q ko'k, indigo, ko'k, nozik oltin, shishasimon (glassmorphism)**; ipak tolasi va milliy naqsh | Bosh sahifa ranglari qayta ishlanadi; ipak tolasi g'oyasi saqlanadi |
| Hosting | Universitet serveri yoki O'zbekistondagi VPS | "Professional paid hosting", Supabase | **UNRESOLVED** (4-bo'lim) |
| Kompetensiya darajalari | 4 daraja: yetarli emas … a'lo | Boshlang'ich, Rivojlanayotgan, Yetarli, Yuqori | Rubrika shabloni moslashtiriladi |
| Hujjatlar | `docs/00–19`, o'zbekcha | §24 dagi 23 ta hujjat (inglizcha nomlar) | Yangi to'plam; eskilari tarix sifatida qoladi |

Zid kelmaydigan va saqlanadigan qarorlar: to'lov qoidalari (10 000 so'm, faqat yuklab olish, mualliflarga to'lov yo'q, serverda tekshiruv, karta saqlanmaydi), test rejimidagi to'lov, Admin bilan shaxsiy chat, foydalanuvchilar o'rtasida xabar yo'q, faqat qo'shiladigan audit jurnali, maxfiy kalitlar faqat serverda, tashqi telemetriya yo'q (D-21).

## 4. Hal qilinishi shart bo'lgan asosiy qaror: ma'lumot qayerda saqlanadi

2-versiya Supabase (PostgreSQL, Auth, Storage, Realtime) ni talab qiladi va "mavjud repozitoriy yoki hujjatlashtirilgan texnik cheklov" bo'lsa asosli muqobilga ruxsat beradi.

**Cheklov.** Mening bilishimcha, O'zbekistonning "Shaxsga doir ma'lumotlar to'g'risida"gi qonuni (27¹-modda, 2021-yildan) O'zbekiston fuqarolarining shaxsiy ma'lumotlarini mamlakat hududidagi bazalarda saqlashni talab qiladi. Supabase Cloud'ning O'zbekistonda serveri yo'q. Bu huquqshunos tomonidan tasdiqlanishi kerak (O-07), lekin arxitekturani hozir belgilaydi.

| Variant | Mazmuni | Afzalligi | Kamchiligi |
|---|---|---|---|
| **A. O'zbekistondagi serverda o'z Supabase'imiz (self-hosted)** — PROPOSED | Supabase'ning ochiq kodli to'plami (PostgreSQL, Auth, Storage, Realtime, Studio) Docker'da, O'zbekistondagi pullik serverda | 2-versiya stekiga mos; Auth (sessiya, 2FA/TOTP, email tasdiqlash, parol tiklash), Storage (imzolangan havolalar), RLS tayyor; ma'lumot mamlakatda | Server boshqaruvi bizda: ~10 konteyner, yangilashlar, zaxira. Kuchliroq server kerak |
| B. O'zbekistondagi serverda oddiy PostgreSQL, Supabase'siz | Hozirgi yo'nalish: o'z kirish tizimimiz, RLS PostgreSQL'ning o'zida, MinIO | Kam qism, hozirgi kod to'liq ishlatiladi | Auth, 2FA, fayl ruxsatlari, real vaqtni o'zimiz yozamiz: Phase 1 ancha uzayadi; 2-versiyadan chetlashish |
| C. Supabase Cloud (chet elda) | Spetsifikatsiyaning so'zma-so'z talqini | Eng kam server ishi | Qonunni buzish xavfi; huquqshunos "mumkin" demaguncha tavsiya qilmayman |

Qaysi variant tanlansa ham, AI provayderlari (Gemini, OpenAI, Claude) chet elda: ularga yuboriladigan talaba ma'lumoti bo'yicha alohida qoida kerak (7-bo'lim, R-03).

## 5. Bajarilgan va bajarilmagan funksiyalar

### Bajarilgan va qayta ishlatiladigan (F0)

| Narsa | 2-versiyada qayta ishlatiladimi |
|---|---|
| Monorepo, CI, lint, testlar, tarjima tekshiruvi | Ha |
| Telefon, username, o'zbek apostroflari qoidalari (73 test) | Ha |
| Faqat qo'shiladigan audit jurnali (trigger) | Ha: SQL Supabase PostgreSQL'da ham ishlaydi |
| `users`, rollar, ruxsatlar jadvallari | Qisman: Supabase'da `auth.users` + `profiles`; rollar 4 taga kengayadi |
| Bosh sahifa (3 til, 2 mavzu, ipak tolasi chizmasi) | Tuzilishi ha; ranglar, matn va 4-til qayta ishlanadi |
| Kontent shablonlari (5 ta) | Qisman: manba turi, qiyinlik, pre/post shakli maydonlari qo'shiladi |
| NestJS server skeleti | A yoki C variantda kerak emas (biznes mantiq Next.js server tomoni, Supabase RLS va FastAPI'da). Yo'qotish kichik: faqat salomatlik va baza moduli |

### Bajarilmagan (2-versiya bo'yicha)

Kirish va Admin tasdig'i; 4 rol va RLS; 5 modulning hech biri; Student, Expert, Admin, Technical Admin panellari; AI provayder qatlami; multi-agent tizim va Auditor-agent; RAG va bilim bazasi; multimodal mentor va ovoz; shaxsiy xotira; adaptiv o'qitish; virtual pedagogik laboratoriya; Milliy sertifikat imtihon simulyatori; video saqlash va oqim; chat va bildirishnomalar (email, brauzer push); yordam markazi va tiketlar; reytinglar va gamifikatsiya; sertifikatlar; tadqiqot boshqaruvi (rozilik, guruhlar, eksport); to'lov; huquqiy hujjatlar qoralamasi; zaxira va monitoring; §24 hujjatlari.

## 6. Kritik xavflar

| ID | Xavf | Daraja | Chora | Holat |
|---|---|---|---|---|
| R-01 | Shaxsiy ma'lumotni chet eldagi bulutda saqlash qonunga zid bo'lishi mumkin | Juda yuqori | 4-bo'lim, A varianti; huquqshunos xulosasi | UNRESOLVED |
| R-02 | Repozitoriy ochiq: kelajakda maxfiy kalit, tadqiqot ma'lumoti yoki talaba fayli tasodifan commit qilinsa, darhol ommaga chiqadi | Yuqori | `.gitignore`, CI'da maxfiy kalit skaneri, haqiqiy ma'lumot hech qachon repozitoriyga kirmaydi. Hozircha tarixda maxfiy narsa yo'q (tekshirilgan) | PROPOSED |
| R-03 | Talaba matnlari, rasmlari va **voyaga yetmagan o'quvchilar ko'ringan dars videolari** chet eldagi AI provayderlariga yuboriladi | Juda yuqori | Rozilik (ota-ona roziligi alohida); yuborishdan oldin ism va telefonni olib tashlash; voyaga yetmaganlar ko'ringan videoni rozilik bo'lmasa AI'ga yubormaslik; provayderning "ma'lumotdan o'qitishga ishlatmaslik" sozlamalari | UNRESOLVED (huquqiy) |
| R-04 | AI xarajati nazoratsiz o'sishi | Yuqori | Har bir talaba, vazifa va kun uchun budjet; keshlash; arzon modelni oddiy vazifalarga; Admin panelida xarajat | PROPOSED |
| R-05 | AI noto'g'ri faktni ishonchli ko'rinishda beradi (ona tili qoidalari, sertifikat savollari) | Yuqori | RAG faqat tasdiqlangan manbalardan, iqtibos majburiy, Auditor-agent, inson tekshiruvi; AI savollari "AI tomonidan yaratilgan" deb belgilanadi | PROPOSED |
| R-06 | 2 000 talabani bitta Admin qo'lda tasdiqlaydi | O'rta | Ommaviy tasdiqlash (guruh, universitet bo'yicha filtr), universitet ro'yxati bilan solishtirish | PROPOSED |
| R-07 | Email bo'lmagan talaba parolni faqat Admin orqali tiklaydi | O'rta | Ro'yxatda emailni tavsiya qilish; Admin tiklash oqimi (parolni ko'rmasdan) | PROPOSED |
| R-08 | Reyting va gamifikatsiya tadqiqot natijasiga begona omil qo'shadi | O'rta | Reytingda guruh a'zoligi ko'rinmaydi (CONFIRMED); tajriba guruhida gamifikatsiya ta'siri eksportda alohida qayd etiladi | PROPOSED |
| R-09 | Supabase Auth faqat email yoki telefon bilan ishlaydi, 2-versiya esa username bilan kirishni talab qiladi | O'rta | Username → ichki identifikatorga moslash (server tomonda), parol Supabase Auth'da | PROPOSED, prototipda tekshiriladi |
| R-10 | Hajm: bitta dasturchi uchun spetsifikatsiya juda katta | Yuqori | Fazalar; har faza oxirida ishlaydigan natija; Phase 4 (AI) ni kichik, o'lchanadigan bosqichlarda | PROPOSED |
| R-11 | Video oqim xizmatlari asosan chet elda (R-01 bilan bog'liq) | Yuqori | Videoni O'zbekistondagi serverda HLS ga o'girib, o'z omborimizdan berish; yoki huquqshunos ruxsati bilan tashqi xizmat | UNRESOLVED |
| R-12 | Docker compose va haqiqiy serverdagi sozlama sinovdan o'tmagan | O'rta | PostgreSQL 18 ustidagi ishlash CI'da tasdiqlangan; compose fayli va deploy server tanlangach sinaladi | Qisman yopilgan |

## 7. Maqsadli arxitektura (PROPOSED, A varianti bo'yicha)

```mermaid
flowchart LR
  U[Brauzer: Student, Expert, Admin, Tech Admin]
  subgraph UZ[O'zbekistondagi server]
    N[Next.js: interfeys + server tomoni biznes API]
    F[FastAPI: AI orkestrator, agentlar, RAG, hisob-kitoblar]
    W[Fon vazifalari: hujjat ishlash, video, eksport, email]
    subgraph S[Supabase self-hosted]
      PG[(PostgreSQL + RLS + pgvector)]
      AU[Auth]
      ST[Storage]
      RT[Realtime]
    end
  end
  AI[AI provayderlari: Gemini, OpenAI, Claude]
  PAY[Click, Payme]
  MAIL[Email xizmati]
  U --> N
  N --> AU
  N --> PG
  N --> ST
  N --> F
  U -. real vaqt .-> RT
  F --> PG
  F --> AI
  W --> PG
  W --> ST
  PAY --> N
  W --> MAIL
```

| Qism | Vazifa | Asos |
|---|---|---|
| Next.js | Interfeys, server tomoni biznes amallari (route handlers), ruxsat tekshiruvi | CONFIRMED stek; NestJS'ni olib tashlash bitta til va kamroq qism beradi — PROPOSED |
| PostgreSQL + RLS | Barcha ma'lumot; har bir maxfiy jadvalda RLS siyosati | CONFIRMED |
| pgvector | RAG uchun vektor qidiruv, alohida vektor bazasisiz | PROPOSED |
| FastAPI | AI orkestrator, agentlar, RAG, OCR, statistik hisob | CONFIRMED |
| Fon vazifalari | Hujjat ingest, video transkod, eksport, email, eslatmalar | CONFIRMED; navbat sifatida PostgreSQL asosidagi navbat (alohida Redis'siz) — PROPOSED |
| Migratsiyalar | Oddiy SQL migratsiyalar (Drizzle yoki Supabase CLI) repozitoriyda | CONFIRMED |
| Kuzatuv | O'z serverimizdagi log va xato yig'ish, AI xarajati paneli | CONFIRMED; tashqi telemetriya yo'q (D-21) |

## 8. Baza va ruxsatlar arxitekturasi (PROPOSED)

### Ma'lumot sohalari (2-versiya §18 bo'yicha alohida)

| Soha | Asosiy jadvallar | Kim ko'radi |
|---|---|---|
| Hisob va profil | `profiles`, `institutions`, `faculties`, `specializations`, `registration_requests` | O'zi, Admin; Expert faqat biriktirilganni |
| Ruxsatlar | `roles`, `permissions`, `role_permissions`, `user_roles`, `expert_assignments`, `sensitive_access_grants` | Admin |
| Ta'lim | `modules`, `courses`, `lessons`, `lesson_versions`, `resources`, `media_assets` | Hamma (nashr qilingan), Admin/Expert tahrir |
| Baholash | `questions` (+ `source_type`: official, licensed, expert, ai_generated), `question_versions`, `assessments`, `assessment_forms` (pre/post ekvivalent shakllar), `attempts`, `attempt_answers`, `rubrics`, `rubric_scores` | O'zi; Expert biriktirilgan; Admin |
| Kompetensiya va reja | `competencies`, `competency_levels` (4 daraja), `learning_plans`, `error_notebook` | O'zi, biriktirilgan Expert |
| Loyiha va to'lov | `projects`, `project_versions`, `project_license_consents`, `orders`, `payment_transactions`, `entitlements`, `downloads` | Ochiq katalog; to'lov — O'zi va Admin |
| Amaliyot | `portfolio_items`, `practice_submissions`, `guardian_consents`, `video_assets`, `video_annotations` | O'zi, Expert, Admin |
| AI | `ai_providers`, `ai_runs`, `agent_tasks`, `agent_messages`, `ai_usage` (token, narx, kechikish) | Admin; O'z so'rovlari — o'zi |
| AI xotira | `learner_memory` (talaba ko'radi, tahrirlaydi, o'chiradi) | Faqat o'zi va AI; tadqiqotdan alohida |
| Bilim bazasi | `kb_sources` (holat: taklif → AI tekshiruvi → Expert → Admin), `kb_documents`, `kb_chunks` (vektor), `kb_citations` | Tasdiqlangani — hamma; qolgani — Expert, Admin |
| Muloqot | `conversations`, `messages`, `notifications`, `support_tickets` | Talaba va Admin |
| Rag'bat | `xp_events`, `badges`, `user_badges`, `ranking_snapshots` | Reytinglarda faqat ruxsat etilgan maydonlar |
| Sertifikat | `certificates` (raqam, QR kodi, bekor qilish) | O'zi, ochiq tekshiruv sahifasi |
| Tadqiqot | `research_studies`, `research_participants` (rozilik, psevdonim), `cohorts` (tajriba/nazorat), `measurement_points`, `intervention_exposure`, `research_exports` | Faqat Admin (tadqiqotchi); boshqa sxemada |
| Audit | `audit_logs` (faqat qo'shiladi), `security_events` | Admin; Tech Admin — niqoblangan |

### Rollar (CONFIRMED) va asosiy qoidalar

| Rol | Asosiy chegaralar |
|---|---|
| Admin | Hammasi; har bir maxfiy amal auditda; 2FA majburiy |
| Student | Faqat o'z ma'lumoti; o'z suhbati; nashr qilingan kontent |
| Expert | Faqat biriktirilgan talabalar va vazifalar; tadqiqot ma'lumotiga kirmaydi; 2FA majburiy |
| Technical Administrator | Infratuzilma, xatolar, zaxira holati; shaxsiy ma'lumot niqoblangan; maxfiy ma'lumotga faqat Admin bergan vaqtinchalik, auditlanadigan ruxsat bilan |

Ruxsat ikki qatlamda tekshiriladi: server kodida va bazada (RLS). RLS siyosatlari har bir rol uchun avtomatik testlanadi.

## 9. AI multi-agent arxitekturasi (PROPOSED)

| Qism | Tavsif |
|---|---|
| Provayder qatlami | Gemini, OpenAI, Claude uchun bitta interfeys; vazifa turiga qarab model; asosiy va zaxira provayder Admin panelidan; vaqt chegarasi, qayta urinish, tezlik chegarasi; har bir chaqiruvda token, narx, kechikish, xato yoziladi |
| Orkestrator | So'rovni tushunadi, rejaga bo'ladi, agentlarni tanlaydi, natijalarni yig'adi. Cheklovlar: chuqurlik ≤ 3, bitta vazifada asbob chaqiruvlari ≤ 20, vaqt va narx budjeti, bekor qilish |
| Agentlar | Tilshunoslik, Metodika, Dars rejasi, Test, Video tahlil, Ilmiy tadqiqot, Portfolio va loyiha, Auditor. Har biri — aniq vazifali tizim ko'rsatmasi, ruxsat etilgan asboblar ro'yxati va tuzilgan (JSON sxemali) javob |
| Agentlararo aloqa | Erkin suhbat emas: tuzilgan xabarlar (`agent_messages`) va vazifa holati (`agent_tasks`); har bir xabar loglanadi |
| Auditor-agent | Muhim natijalarni mustaqil tekshiradi: manba bormi, iqtibos haqiqiymi, agentlar zid emasmi. Ishonch darajasi foiz emas, izohli toifa: "manba bilan tasdiqlangan", "qisman", "manbasiz" |
| Inson nazorati | AI hech qachon rasmiy baho, sertifikat yoki tadqiqot xulosasi chiqarmaydi: AI dastlabki tahlil → Expert → kerak bo'lsa Admin |
| RAG | Ingest (PDF, DOCX, PPTX, OCR) → bo'laklash → embedding → pgvector + to'liq matnli qidiruv → faqat tasdiqlangan manbalar → iqtibos (sarlavha, muallif, sahifa) |
| Xotira | Talaba ko'radigan va boshqaradigan xotira; tadqiqot ma'lumotidan alohida |
| Bosqichlar | Avval: provayder qatlami, bitta agentli mentor RAG bilan, Auditor. Keyin: orkestrator va qolgan agentlar. Oxirida: ovoz, video tahlil, virtual laboratoriya |

## 10. Rivojlanish fazalari va murakkablik

2-versiyadagi fazalar saqlanadi. Taxminiy muddatlar bitta dasturchi Claude bilan to'liq band ishlagan holat uchun; har faza oxirida qayta baholanadi.

| Faza | Mazmuni | Taxminiy muddat | Bog'liqlik |
|---|---|---|---|
| 0 | Audit, arxitektura (shu hujjat), §24 hujjatlari | 1 hafta | Tasdiq |
| 1 | Poydevor: Supabase, kirish va Admin tasdig'i, 4 rol, RLS, dizayn tizimi (yangi ranglar), 4 til | 4–6 hafta | 4-bo'limdagi qaror, server |
| 2 | Bosh sahifa, 4 panel, 5 modul tuzilmasi, kontent boshqaruvi | 5–7 hafta | — |
| 3 | Ma'ruzalar, testlar, imtihon simulyatori, vazifalar, loyihalar, portfolio, sertifikat, reyting, bildirishnomalar, yordam markazi | 8–12 hafta | Kontent |
| 4 | AI: provayderlar, orkestrator, agentlar, Auditor, RAG, xotira, adaptiv reja, virtual laboratoriya | 10–14 hafta | AI kalitlari va budjet |
| 5 | Tadqiqot: rozilik, guruhlar, diagnostika, eksport | 3–4 hafta | Tadqiqot vositalari |
| 6 | To'lov, video, monitoring, zaxira, xavfsizlik | 4–6 hafta | Merchant, video yechimi |
| 7 | To'liq QA, yuklama, xavfsizlik, qulaylik, foydalanuvchi sinovi | 4–6 hafta | — |
| 8 | Deploy va hujjatlar | 2–3 hafta | Server |
| **Jami** | | **≈ 41–59 hafta (10–14 oy)** | |

Tadqiqot jadvali bosim qilsa, Phase 5 (tadqiqot) Phase 3 dan keyin, AI'dan oldin bajarilishi mumkin: boshlang'ich diagnostika qancha erta boshlansa, shuncha yaxshi.

### Kerak bo'ladigan tashqi xizmatlar va xarajatlar

| Xizmat | Kerakligi | Xarajat turi | Holat |
|---|---|---|---|
| O'zbekistondagi server (A varianti uchun taxminan 8 vCPU, 16–32 GB RAM, 300+ GB SSD) | Majburiy | Oylik | UNRESOLVED |
| Zaxira uchun alohida joy | Majburiy | Oylik | UNRESOLVED |
| Domen va SSL | Majburiy | Yillik / bepul | UNRESOLVED |
| Email yuborish (SMTP) | Phase 1 | Kichik oylik yoki bepul limit | UNRESOLVED |
| AI provayderlari (Gemini, OpenAI, Claude) | Phase 4 | Foydalanishga qarab; budjet chegarasi bilan | UNRESOLVED: kalitlar va oylik limit |
| Video saqlash va oqim | Phase 6 | O'z serverimizda bo'lsa disk; tashqi bo'lsa oylik | UNRESOLVED (R-11) |
| Click, Payme | Phase 6 | Tranzaksiyadan foiz | UNRESOLVED: merchant |
| Huquqshunos | Phase 1 dan oldin | Bir martalik | UNRESOLVED |
| Brauzer push | — | Bepul | — |

## 11. Hozir kerak bo'lgan qaror

**4-bo'lim: ma'lumot qayerda saqlanadi (A, B yoki C).** Phase 1 ning butun tuzilishi shunga bog'liq. Qolgan UNRESOLVED bandlar o'z fazasigacha kutishi mumkin.

Tasdiqdan keyin birinchi ishlar:

1. §24 hujjatlar to'plami (eski `docs/00–19` tarix sifatida qoladi).
2. Tanlangan variant bo'yicha Phase 1.
3. `main` ga F0 ni pull request orqali birlashtirish.
