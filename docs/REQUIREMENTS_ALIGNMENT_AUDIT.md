# Talablarni moslashtirish auditi

**Sana:** 2026-11-29 · **Tarmoq:** `f0-poydevor` (`e03019e`) · **Holat:** egasi qabul qildi (D-27, D-36); 8-bo'limdagi hujjat tuzatishlari kiritilgan. `main` ga birlashtirish va eski kodni olib tashlash — alohida tasdiq bilan

Bu hisobot "Requirements Alignment & Repository Audit" topshirig'i bo'yicha. Unda kod o'zgartirilmadi va mavjud hujjatlar tahrirlanmadi. Taklif qilingan tuzatishlar 8-bo'limda; ular tasdiqdan keyin kiritiladi.

Belgilar: **CONFIRMED** — egasi tasdiqlagan · **PROPOSED** — taklif · **UNRESOLVED** — qaror yoki tashqi ma'lumot kerak · **CONFLICTING** — tasdiqlangan talabga zid · **NOT IMPLEMENTED** — amalga oshirilmagan · **NOT VERIFIED** — da'vo bor, dalil yo'q · **VERIFIED** — kod va test bilan tasdiqlangan.

---

## 1. Repozitoriy holati

### Tarmoqlar

| Tarmoq | Joyi | Tarkibi |
|---|---|---|
| `main` | GitHub, `ab905be` | **Faqat** 1-versiya hujjatlari (21 fayl). Kod, test, CI yo'q |
| `f0-poydevor` | GitHub, `e03019e` | F0 kodi, CI, 2-versiya hujjatlari (23 ta), Phase 0 auditi; 1-versiya hujjatlari `docs/v1/` ga ko'chirilgan (o'chirilmagan) |
| `phase-1` | Faqat lokal, `2495f84` | To'xtatilgan, tugallanmagan ish: o'zbek kirill va yangi palitra. Yig'ilmaydi. GitHub'ga yuklanmagan |

`main` ga hech narsa birlashtirilmagan: pull request ochilmagan.

### Mavjud kod (`f0-poydevor`)

| Qism | Fayllar | Texnologiya |
|---|---|---|
| Veb | [apps/web](../apps/web) | Next.js 16.4, React 19, TypeScript, Tailwind 4, next-intl; 3 til (uz, ru, en) |
| Server | [apps/api](../apps/api) | NestJS 12, Drizzle ORM, PostgreSQL 18+ |
| Migratsiyalar | [apps/api/drizzle](../apps/api/drizzle) | 2 ta: `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs` (+ faqat qo'shiladigan trigger) |
| Umumiy paket | [packages/shared](../packages/shared) | Telefon, username, o'zbek apostroflari, rollar (`user`, `mentor`, `admin`) |
| Shablonlar | [content-templates](../content-templates), [tools/content-templates](../tools/content-templates) | 4 ta Excel, 1 ta Word, yo'riqnoma |
| Muhit namunasi | [.env.example](../.env.example) | PostgreSQL, Redis, MinIO, `TELEGRAM_BOT_TOKEN`, SMS va to'lov o'chirilgan |
| Lokal xizmatlar | [infra/docker/compose.dev.yml](../infra/docker/compose.dev.yml) | PostgreSQL 18, Redis, MinIO. **Ishga tushirib tekshirilmagan** |
| CI | [.github/workflows/ci.yml](../.github/workflows/ci.yml) | 2 ish |

### Tekshiruvlar (2026-11-29, `e03019e` da qayta bajarildi)

| Tekshiruv | Natija |
|---|---|
| `pnpm build` (shared, api, web; tarjima tekshiruvi bilan) | O'tdi |
| `pnpm lint`, `pnpm typecheck` | O'tdi (chiqish kodi 0) |
| Birlik testlari: shared 73, api 4 | O'tdi |
| Baza va API testlari: 42 (jarayon ichidagi PostgreSQL) | O'tdi |
| Sxema va migratsiyalar mosligi (`drizzle-kit check`) | O'tdi |
| GitHub Actions: [46254951584](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46254951584) (`e03019e`), 46253930402, 46253796396 | Hammasi o'tdi; jumladan haqiqiy PostgreSQL 18 ustidagi ish |
| Docker, Supabase CLI | Kompyuterda yo'q (tekshirildi) |

## 2. F0 da'volarini tekshirish (`docs/18-yol-xaritasi.md`)

**Asosiy topilma.** `main` dagi [docs/18-yol-xaritasi.md](https://github.com/shohruxshermirzayev/PILLA/blob/main/docs/18-yol-xaritasi.md) F0 ishlarini "Bajarildi" deb ko'rsatadi, lekin `main` da birorta kod fayli yo'q. Sabab: hujjat commiti `main` ga kodsiz yuklangan, kod esa `f0-poydevor` da. Bu xato hujjatni yuklagan tomonda (Claude), kodda emas.

| Da'vo (`main` dagi matn) | `main` da | `f0-poydevor` da | Dalil |
|---|---|---|---|
| Repozitoriy tuzilishi, testlar, lint, turlar, yig'ish — Bajarildi | NOT VERIFIED | VERIFIED | 1-bo'lim jadvali, CI |
| Kontent shablonlari — Bajarildi | NOT VERIFIED | VERIFIED | `content-templates/*.xlsx`, `*.docx` |
| Dizayn tokenlari, 2 mavzu, almashtirgich — Bajarildi | NOT VERIFIED | VERIFIED, lekin **CONFLICTING** (1-versiya palitrasi) | `apps/web/src/app/globals.css` |
| Uch til, almashtirgich, tarjima tekshiruvi — Bajarildi | NOT VERIFIED | VERIFIED, lekin **CONFLICTING** (uz-Cyrl yo'q) | `apps/web/messages/*.json`, `scripts/i18n-check.mjs` |
| Umumiy qoidalar (testlari bilan) — Bajarildi | NOT VERIFIED | VERIFIED | `packages/shared/src/**`, 73 test |
| Server skeleti, salomatlik — Bajarildi | NOT VERIFIED | VERIFIED, lekin **CONFLICTING** (NestJS) | `apps/api/src/health/*` |
| Asosiy ekranlar — 6 tadan 1 tasi | NOT VERIFIED | VERIFIED (bosh sahifa) | `apps/web/src/app/[locale]/(site)` |
| Baza asosi — Boshlanmagan | Eskirgan | Amalga oshirilgan, lekin **CONFLICTING** (Drizzle, Supabase emas) | `apps/api/drizzle/*.sql`, 42 test |
| Docker muhiti — tekshirilmagan | To'g'ri | To'g'ri: hali ham tekshirilmagan | — |
| CI — Boshlanmagan | Eskirgan | VERIFIED: ishlaydi | 3 ta muvaffaqiyatli run |

`f0-poydevor` dagi nusxa ([docs/v1/18-yol-xaritasi.md](v1/18-yol-xaritasi.md)) kodga mos, faqat CI qatori eskirgan ("GitHub'da hali ishga tushmagan").

## 3. Ziddiyatlar hisoboti

### 3.1. Kod tasdiqlangan talablarga zid joylar

| ID | Joy | Ziddiyat | Holat | Taklif |
|---|---|---|---|---|
| C-01 | [apps/api](../apps/api) (NestJS + Drizzle) | Tasdiqlangan stek: Supabase + Next.js + FastAPI | CONFLICTING | Baza qismini `supabase/migrations` ga ko'chirish, `apps/api` ni olib tashlash (D-28, D-29). **Fayl o'chirish — tasdiq kerak** |
| C-02 | [infra/docker/compose.dev.yml](../infra/docker/compose.dev.yml) | Oddiy PostgreSQL, Redis, MinIO; Supabase emas | CONFLICTING | Supabase CLI (`supabase/config.toml`) bilan almashtirish |
| C-03 | [.env.example](../.env.example) | `TELEGRAM_BOT_TOKEN` bor; Telegram hozircha yo'q | CONFLICTING | Qatorni olib tashlash; Supabase, SMTP, AI o'zgaruvchilarini qo'shish |
| C-04 | [packages/shared/src/access.ts](../packages/shared/src/access.ts) | Rollar `user`, `mentor`, `admin`; kerak: Admin, Student, Expert, Technical Administrator | CONFLICTING | 4 rol va yangi ruxsatlar; migratsiya bilan birga |
| C-05 | [apps/web/messages](../apps/web/messages) | 3 til; o'zbek kirill yo'q | CONFLICTING | uz-Cyrl qo'shish (lokal `phase-1` da boshlangan) |
| C-06 | [apps/web/src/app/globals.css](../apps/web/src/app/globals.css) | Tut va yashil palitra; kerak: to'q ko'k, indigo, ko'k, oltin | CONFLICTING | D-34 tokenlari (lokal `phase-1` da boshlangan) |
| C-07 | Bosh sahifa matni | 1-versiya: besh bosqichli "rivojlanish yo'li", eski modul tavsiflari | CONFLICTING | 2-versiya modul nomlari, P → I → L → L → A yo'li |
| C-08 | [content-templates](../content-templates) | Dars shablonida majburiy "Mazmun/Metodika" ikki qatlami (1-versiya L moduli); savollarda manba turi (rasmiy, litsenziyali, ekspert, AI) va pre/post shakl maydoni yo'q | CONFLICTING (qisman) | Savol shabloniga `manba_turi`, `manba`, `shakl` ustunlari; dars shablonida Metodika ixtiyoriy |
| C-09 | `packages/shared/src/platform.ts` | Besh bosqich (`STAGES`) — 2-versiyada yo'q; 4 kompetensiya darajasi yo'q | CONFLICTING | `COMPETENCY_LEVELS` bilan almashtirish |

### 3.2. Hujjatlardagi ziddiyatlar

| ID | Joy | Ziddiyat | Taklif |
|---|---|---|---|
| D-C01 | `main` dagi 20 ta 1-versiya hujjati | 2-versiya talablariga ko'p joyda zid (4-bo'lim) | `main` ga PR orqali 2-versiya to'plamini kiritish; 1-versiya hujjatlariga "ESKIRGAN" belgisi |
| D-C02 | `main` dagi `docs/18` | Kodsiz "Bajarildi" da'volari | PR bilan hal bo'ladi; aks holda statuslarni NOT VERIFIED ga tuzatish |
| D-C03 | [docs/DECISIONS.md](DECISIONS.md) D-27 | "Audit tasdiqlandi" deyilgan; egasi faqat "A" deb javob bergan | D-27 ni "egasining aniq tasdig'i kutilmoqda" ga o'zgartirish |
| D-C04 | [docs/AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md) | Faqat Auditor boshqalarni tekshiradi; talab: agentlar bir-birini baholaydi va qayta ishlash so'raydi | O'zaro baholash bosqichi qo'shish (§5) |
| D-C05 | Shu hujjat, virtual laboratoriya | O'quvchilarning **yoshi** va **bilim darajasi** parametrlari aytilmagan | Simulyatsiya parametrlariga qo'shish |
| D-C06 | [docs/SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) | Brauzer push (service worker, VAPID kalitlari, rozilik) va email arxitekturasi yo'q | Bildirishnomalar bo'limi qo'shish (§7) |
| D-C07 | [docs/v1/18-yol-xaritasi.md](v1/18-yol-xaritasi.md) | CI qatori eskirgan | "Ishlaydi" ga tuzatish |
| D-C08 | [docs/ROADMAP.md](ROADMAP.md) | Lokal to'xtatilgan Phase 1 ishi aks etmagan | Holatni qo'shish |

## 4. Talablar kuzatuv matritsasi

Ustunlar: 1-versiya joyi (zid bo'lsa) · 2-versiya joyi · talab holati · amalga oshirish · ziddiyat yoki bo'shliq · taklif · faza.

### Platforma va texnologiya

| ID | Talab | 1-versiya | 2-versiya | Talab | Amalga oshirish | Bo'shliq / ziddiyat | Taklif | Faza |
|---|---|---|---|---|---|---|---|---|
| PLT-01 | Kompyuter, planshet, telefon uchun moslashuvchan sayt | v1/11 §9 | [NFR](NON_FUNCTIONAL_REQUIREMENTS.md) NFR-10 | CONFIRMED | Bosh sahifada VERIFIED (360 px) | — | — | 1–2 |
| PLT-02 | Next.js, React, TypeScript | v1/09 | [SYSTEM_ARCHITECTURE](SYSTEM_ARCHITECTURE.md) | CONFIRMED | VERIFIED | — | — | 0 |
| PLT-03 | Supabase PostgreSQL, Auth, Storage, Realtime, RLS | v1/09: NestJS, MinIO — CONFLICTING | SYSTEM_ARCHITECTURE, D-26 | CONFIRMED (self-hosted, O'zbekistonda — egasi "A" ni tanlagan) | NOT IMPLEMENTED | C-01, C-02 | D-28, D-29 | 1 |
| PLT-04 | Python FastAPI (AI, algoritmlar, ilmiy hisob) | yo'q | SYSTEM_ARCHITECTURE | CONFIRMED | NOT IMPLEMENTED | — | `apps/ai` | 4 |
| PLT-05 | Gemini, OpenAI, Claude; provayderdan mustaqil; asosiy va zaxira Admin sozlaydi | yo'q | [AI_MULTI_AGENT](AI_MULTI_AGENT_ARCHITECTURE.md) §2 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |

### Ro'yxatdan o'tish

| ID | Talab | 1-versiya | 2-versiya | Talab | Amalga oshirish | Bo'shliq / ziddiyat | Taklif | Faza |
|---|---|---|---|---|---|---|---|---|
| REG-01 | Majburiy maydonlar (11 ta), tug'ilgan sana va joy ixtiyoriy | v1/02 AUTH-01 | [BUSINESS](BUSINESS_REQUIREMENTS.md) BR-01–02 | CONFIRMED | NOT IMPLEMENTED (qoidalar bor: telefon, username) | — | — | 1 |
| REG-02 | Email ixtiyoriy; berilsa tasdiqlanadi | yo'q | BR-02, BR-04 | CONFIRMED | NOT IMPLEMENTED | — | — | 1 |
| REG-03 | SMS yo'q; Telegram-bot yo'q | v1: Telegram — CONFLICTING | D-35 | CONFIRMED | — | C-03 | — | 1 |
| REG-04 | Har bir ro'yxat Admin tasdig'igacha `pending` | v1/00 D-06 — CONFLICTING | BR-03, D-31 | CONFIRMED | NOT IMPLEMENTED | — | — | 1 |
| REG-05 | Admin ochiq parolni ko'rmaydi | v1/13 | [SECURITY](SECURITY_AND_PRIVACY.md) §1 | CONFIRMED | NOT IMPLEMENTED (Supabase Auth hashlaydi) | — | — | 1 |

### Tadqiqot etikasi

| ID | Talab | 1-versiya | 2-versiya | Talab | Amalga oshirish | Bo'shliq / ziddiyat | Taklif | Faza |
|---|---|---|---|---|---|---|---|---|
| RES-01 | Hamma platformadan foydalanadi; tadqiqot ishtiroki alohida | v1/00 D-02 — CONFLICTING | [RESEARCH](SCIENTIFIC_RESEARCH_METHODOLOGY.md) §2 | CONFIRMED | NOT IMPLEMENTED | — | — | 5 |
| RES-02 | Faqat aniq rozilik bergan va Admin guruhga biriktirganlar statistikaga kiradi | v1/15 — CONFLICTING | RESEARCH §2 | CONFIRMED | NOT IMPLEMENTED | — | — | 5 |
| RES-03 | Tajriba va nazorat guruhlari | v1/15 (ixtiyoriy) | RESEARCH §1, §3 | CONFIRMED | NOT IMPLEMENTED | Nazorat guruhi platformada qanday qatnashadi | Q-08 | 5 |
| RES-04 | Umumiy analitika tadqiqot ma'lumotidan alohida | v1/15 | RESEARCH §5, [DATABASE](DATABASE_SCHEMA.md) §2 (`research` sxemasi) | CONFIRMED | NOT IMPLEMENTED | — | — | 5 |
| RES-05 | Rozilikni qaytarib olish; psevdonimlashtirilgan eksport | v1/15 §6, §8 | RESEARCH §2, §3 | CONFIRMED | NOT IMPLEMENTED | — | — | 5 |
| RES-06 | Mavzu: "Boshlang'ich ta'limda ona tili fanini o'qitish metodikasini takomillashtirish", 13.00.02 | yo'q (v1 O-01) | RESEARCH §1 | CONFIRMED | — | Gipotezalar, vositalar | Q-07 | 5 |

### Tillar va bildirishnomalar

| ID | Talab | 1-versiya | 2-versiya | Talab | Amalga oshirish | Bo'shliq / ziddiyat | Taklif | Faza |
|---|---|---|---|---|---|---|---|---|
| LNG-01 | uz-Latn (asosiy), uz-Cyrl, ru, en; butun interfeys, xatolar, bildirishnomalar, panellar, hisobotlar | v1/12: 3 til — CONFLICTING | [LOCALIZATION](LOCALIZATION_AND_ACCESSIBILITY.md) | CONFIRMED | uz, ru, en VERIFIED; uz-Cyrl NOT IMPLEMENTED (lokal WIP) | C-05 | D-33 | 1 |
| NTF-01 | Platforma ichidagi bildirishnomalar markazi | v1/06 §11 | [FUNCTIONAL](FUNCTIONAL_SPECIFICATION.md) NTF-01 | CONFIRMED | NOT IMPLEMENTED | — | — | 3 |
| NTF-02 | Email (sozlansa) | v1: yo'q | NTF-02, Q-03 | CONFIRMED | NOT IMPLEMENTED | Provayder | Q-03 | 1 (tasdiqlash, tiklash), 3 |
| NTF-03 | Brauzer push (qo'llansa va rozilik bilan) | yo'q | NTF-02 | CONFIRMED | NOT IMPLEMENTED | Arxitekturasi yozilmagan | D-C06 | 3 |
| NTF-04 | Telegram yo'q | v1: Telegram — CONFLICTING | D-35 | CONFIRMED | — | C-03 | — | — |

### AI ekotizimi

| ID | Talab | 2-versiya | Talab | Amalga oshirish | Bo'shliq / ziddiyat | Taklif | Faza |
|---|---|---|---|---|---|---|---|
| AI-01 | Orkestrator + 8 agent (tilshunoslik, metodika, dars rejasi, test, video, tadqiqot, portfolio/loyiha, auditor) | [AI_MULTI_AGENT](AI_MULTI_AGENT_ARCHITECTURE.md) §3–4 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |
| AI-02 | Agentlar tuzilgan natija almashadi, bir-birini baholaydi, ziddiyat topadi, qayta ishlash so'raydi | AI_MULTI_AGENT §4–5 | CONFIRMED | NOT IMPLEMENTED | Faqat Auditor tekshiradi | D-C04 | 4 |
| AI-03 | Tsikldan himoya, vaqt, narx chegarasi, qayta urinish, bekor qilish, log, inson eskalatsiyasi | AI_MULTI_AGENT §3, §5 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |
| KB-01 | Manbalar: darsliklar, maqolalar, dissertatsiyalar, dasturlar, standartlar, BMBA ochiq materiallari, sertifikat spetsifikatsiyalari, ekspert resurslari | [RAG](RAG_KNOWLEDGE_BASE.md) §1 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |
| KB-02 | Taklif: Admin, Expert, Student → AI tekshiruvi → Expert → Admin | RAG §2 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |
| KB-03 | Kuzatiladigan iqtiboslar; manba va sahifa to'qilmaydi | RAG §4 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |
| MM-01 | Matn, ovoz, rasm, PDF, Word, PowerPoint, video | AI_MULTI_AGENT §7, §9 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |
| MM-02 | Shaxsiy xotira: ko'rish, tahrirlash, o'chirish | AI_MULTI_AGENT §7 | CONFIRMED | NOT IMPLEMENTED | — | — | 4 |
| ADL-01 | Doimiy diagnostika, kompetensiya xaritasi, shaxsiy reja, tavsiyalar; rasmiy bahodan alohida | FUNCTIONAL LRN-06–07 | CONFIRMED | NOT IMPLEMENTED | — | — | 3–4 |
| LAB-01 | Virtual sinf: turli yosh, daraja va xulqdagi o'quvchilar; aniqlik, sinfni boshqarish, savol berish, faollik, tabaqalashtirish, maqsadlar baholanadi; avval matn/ovoz | AI_MULTI_AGENT §9, FUNCTIONAL AI-08 | CONFIRMED | NOT IMPLEMENTED | Yosh va daraja parametrlari yo'q | D-C05 | 4 |

### Modullar, to'lov, dizayn, rollar

| ID | Talab | 1-versiya | 2-versiya | Talab | Amalga oshirish | Bo'shliq / ziddiyat | Faza |
|---|---|---|---|---|---|---|---|
| MOD-P | Pedagogik kuzatuv: namunali dars videolari, kuzatuv xaritasi, vaqt belgili izohlar | v1/06 §2: diagnostika — CONFLICTING | [MODULES](MODULE_SPECIFICATIONS.md) P | CONFIRMED | NOT IMPLEMENTED | — | 2–4 |
| MOD-I | Innovatsion va integratsion darslar: AI metodik laboratoriya | v1/06 §3 — CONFLICTING | MODULES I | CONFIRMED | NOT IMPLEMENTED | — | 3–4 |
| MOD-L1 | Lingvistika: fonetika…punktuatsiya; Milliy sertifikatga tayyorlov | v1/06 §4: alifbo — CONFLICTING | MODULES L | CONFIRMED | NOT IMPLEMENTED | Shablonlar (C-08) | 3 |
| MOD-L2 | Loyihalar va tanlovlar | v1/06 §5 | MODULES L | CONFIRMED | NOT IMPLEMENTED | — | 3 |
| MOD-A | Amaliyot portfoliosi, ota-ona roziligi | v1/06 §6 | MODULES A | CONFIRMED | NOT IMPLEMENTED | — | 3 |
| PAY-01 | Yuklash va ko'rish bepul; yuklab olish 10 000 so'm; tushum Admin'ga; mualliflarga to'lov yo'q | v1/14 | [PAYMENT](PAYMENT_ARCHITECTURE.md) §1 | CONFIRMED | NOT IMPLEMENTED | — | 6 |
| PAY-02 | Click, Payme rejalashtirilgan; haqiqiy to'lov merchantgacha o'chiq; test rejimi haqiqiy to'lovdek ko'rinmaydi; serverda tekshiruv, takrorlanmaslik | v1/14 | PAYMENT §3–5 | CONFIRMED | NOT IMPLEMENTED | Merchant | 6 |
| DSN-01 | Milliy-akademik ko'rinish, ipak tolasi va pilla g'oyasi, premium, qulay, moslashuvchan | v1/11: tut palitrasi — CONFLICTING | [UX_UI](UX_UI_DESIGN_SYSTEM.md) | CONFIRMED | Tola chizmasi VERIFIED; palitra CONFLICTING | C-06 | 1 |
| DSN-02 | Admin, Student, Expert, Tech Admin uchun alohida panellar | v1/07 (Admin, mentor) | UX_UI §6, FUNCTIONAL DASH | CONFIRMED | NOT IMPLEMENTED | — | 2 |
| ROL-01 | 4 rol; Expert faqat biriktirilganlar; Tech Admin niqoblangan | v1/04: 3 rol — CONFLICTING | [ROLES](ROLE_PERMISSION_MATRIX.md) | CONFIRMED | 3 rol VERIFIED — CONFLICTING | C-04 | 1 |
| GAM-01 | Reyting, XP, darajalar (bahodan alohida, guruh a'zoligi ko'rinmaydi) | v1: reyting yo'q — CONFLICTING | FUNCTIONAL GAM | CONFIRMED (2-versiya §16) | NOT IMPLEMENTED | — | 3 |
| SUP-01 | Yordam markazi va tiketlar | yo'q | FUNCTIONAL SUP | CONFIRMED (2-versiya §15) | NOT IMPLEMENTED | — | 3 |
| CRT-01 | Modul va yakuniy sertifikat, QR, bekor qilish, qayta berish | v1/06 §10 | FUNCTIONAL CRT | CONFIRMED | NOT IMPLEMENTED | — | 3 |

## 5. Tuzatilgan AI multi-agent arxitekturasi (taklif)

[AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md) asos bo'lib qoladi. Qo'shiladigan qism (D-C04, D-C05):

1. **O'zaro baholash:** muhim natija uchun orkestrator ikkinchi agentni tekshiruvchi sifatida tayinlaydi (masalan, Dars rejasi → Metodika va Tilshunoslik; Test → Tilshunoslik). Tekshiruvchi tuzilgan xulosa qaytaradi: `qabul`, `tuzatish kerak` (sabablar bilan), `rad`.
2. **Qayta ishlash tsikli:** `tuzatish kerak` bo'lsa, natija muallif agentga qaytadi; har bir natija uchun ko'pi bilan 2 ta qayta ishlash. Shundan keyin ham kelishuv bo'lmasa — Auditor; Auditor ham hal qila olmasa — inson navbati.
3. **Ziddiyat qaydi:** agentlar bir-biriga zid xulosa bersa, ikkala versiya va dalillar `agent_messages` da saqlanadi va Auditorga uzatiladi.
4. **Virtual laboratoriya parametrlari:** o'quvchi yoshi (1–4-sinf), bilim darajasi, xulq turi, alohida ehtiyojlar; baholash mezonlari rubrika bilan.

## 6. Tuzatilgan tadqiqot va rozilik arxitekturasi (taklif)

[SCIENTIFIC_RESEARCH_METHODOLOGY.md](SCIENTIFIC_RESEARCH_METHODOLOGY.md) talablarga mos; tuzatish talab qilinmaydi. Ochiq: Q-07 (gipotezalar, vositalar, guruh hajmi), Q-08 (nazorat guruhining platformadagi rejimi).

## 7. Tuzatilgan til va bildirishnoma arxitekturasi (taklif)

- **Tillar:** [LOCALIZATION_AND_ACCESSIBILITY.md](LOCALIZATION_AND_ACCESSIBILITY.md) talablarga mos. uz-Cyrl transliteratsiya bilan yaratiladi va inson ko'rib chiqadi (D-33, PROPOSED).
- **Bildirishnomalar** (D-C06, SYSTEM_ARCHITECTURE ga qo'shiladi):
  - Har bir hodisa bitta `notifications` yozuvi; kanallar `notification_deliveries` da.
  - Platforma ichida: Supabase Realtime orqali darhol.
  - Email: fon vazifasi, SMTP (Q-03); faqat tasdiqlangan email; har bir turni foydalanuvchi o'chira oladi; xavfsizlik xabarlari o'chirilmaydi.
  - Brauzer push: service worker, Web Push (VAPID kalitlari serverda), aniq rozilik so'rovi, obunalar `push_subscriptions` da; qo'llamaydigan brauzerda jim o'tkazib yuboriladi.
  - Matn bazada saqlanmaydi: tur va parametrlar saqlanadi, ko'rsatishda foydalanuvchi tilida.

## 8. Taklif qilinayotgan hujjat tuzatishlari (tasdiqdan keyin)

| № | Fayl | Tuzatish |
|---|---|---|
| 1 | `main` | `f0-poydevor` → `main` pull request (egasi ko'rib chiqib birlashtiradi). Shu bilan kod, 2-versiya hujjatlari va `docs/v1/` `main` ga keladi |
| 2 | `docs/v1/*.md` (20 fayl) | Har birining boshiga: "ESKIRGAN: 2-versiya bilan almashtirilgan; amaldagi hujjat — …" belgisi. Matn o'zgarmaydi |
| 3 | [docs/v1/18-yol-xaritasi.md](v1/18-yol-xaritasi.md) | CI qatori: "Ishlaydi (run 46254951584)"; F0 da'volari 2-bo'limdagi jadvalga havola |
| 4 | [docs/DECISIONS.md](DECISIONS.md) | D-27: "egasining aniq tasdig'i kutilmoqda"; shu auditga havola |
| 5 | [docs/AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md) | 5-bo'limdagi o'zaro baholash, qayta ishlash, ziddiyat qaydi, laboratoriya parametrlari |
| 6 | [docs/SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) | 7-bo'limdagi bildirishnoma arxitekturasi |
| 7 | [docs/ROADMAP.md](ROADMAP.md) | Phase 1: lokal to'xtatilgan ish holati; C-01–C-09 Phase 1 ishlari sifatida |
| 8 | [docs/CHANGELOG.md](CHANGELOG.md) | Ushbu audit |

Kod tuzatishlari (C-01–C-09) hujjat emas: ular Phase 1 ishi va alohida tasdiq bilan bajariladi.

## 9. Egasining tasdig'i kerak bo'lgan qarorlar

| № | Qaror | Nega tasdiq kerak | Taklif |
|---|---|---|---|
| 1 | Ushbu audit va 2-versiya arxitekturasini aniq tasdiqlash (D-27) | Katta ishni boshlash sharti | Tasdiqlash |
| 2 | `f0-poydevor` ni `main` ga birlashtirish | `main` — siz ko'radigan asosiy tarmoq | PR ochib, ko'rib chiqib birlashtirish |
| 3 | `apps/api` (NestJS, Drizzle) va eski `infra/docker` ni olib tashlash, baza qismini `supabase/` ga ko'chirish (D-28, D-29) | Fayl o'chirish; tasdiqlangan stekka o'tish | Tasdiqlash |
| 4 | Yangi palitra qiymatlari (D-34) | Vizual o'ziga xoslik | Skrinshotlarni ko'rib tasdiqlash (Phase 1 da) |
| 5 | Server provayderi va budjeti (Q-01) | Pul majburiyati | — |
| 6 | Huquqshunos xulosasi (Q-02) | Lokalizatsiya, AI'ga uzatish, voyaga yetmaganlar | Phase 1 oxirigacha |
| 7 | Email xizmati (Q-03) | Ro'yxat va tiklash uchun kerak | — |
| 8 | AI kalitlari va oylik budjet (Q-04) | Pul majburiyati | Phase 4 gacha |
| 9 | Video yechimi (Q-05), merchant (Q-06) | Pul va shartnoma | Phase 6 gacha |
| 10 | Tadqiqot vositalari va nazorat guruhi rejimi (Q-07, Q-08) | Ilmiy dizayn | Phase 5 gacha |

Texnik takliflar (D-30 RLS bilan kirish, D-31 username bilan kirish, D-32 testlar, D-33 transliteratsiya) egasi tasdiqlamaguncha qaror hisoblanmaydi. **Yangilanish (2026-11-30):** D-29, D-30, D-31, D-32, D-38 va D-39 ni egasi tasdiqladi; D-33 va D-34 hali taklif.

**Shart:** lokal ishlab chiqish uchun Docker kerak (Supabase); hozir kompyuterda topilmadi.
