# PILLA — vazifalar taxtasi

Faqat koordinator yozadi ([docs/PARALLEL_AGENTS_PLAN.md](docs/PARALLEL_AGENTS_PLAN.md) 10.4). Agentlar holatni o'z holat fayliga yozadi, koordinator shu yerga ko'chiradi.

Holatlar: `TODO` → `IN_PROGRESS` → `READY_FOR_REVIEW` → `IN_REVIEW` → `MERGED`; shuningdek `BLOCKED (sabab)`, `RETURNED (sabab)`.
`MERGED` — merge oldidan tekshiruv o'tgan, `develop` da to'liq testlar yashil, push qilingan va CI yashil (run raqami bilan).

**Oxirgi yangilanish:** 2026-12-01 11:35 — qolgan ishlar bosqichi (egasi-sessiyasi koordinator)

## Yordamchi agentlar vazifalari (17)

| ID | Vazifa | Agent | Holat | Bog'liq | Talab | Branch / merge commit | Testlar · CI |
|---|---|---|---|---|---|---|---|
| DB-01 | Seanslar: ro'yxat, tugatish (o'zi va Admin), audit | DB | MERGED | — | AUTH-09 | merge 0bdb6b5 | PGlite 436 · haqiqiy Supabase 467 · CI: [46488782880](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46488782880) ✅ |
| DB-02 | `security_events`, tanish qurilmalar | DB | MERGED | — | AUTH-10 | merge 0bdb6b5 | PGlite 436 · haqiqiy Supabase 467 · CI: [46488782880](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46488782880) ✅ |
| DB-03 | Muassasalar ma'lumotnomasini Admin yuritishi | DB | MERGED | — | D-47 | merge 0bdb6b5 | PGlite 436 · haqiqiy Supabase 467 · CI: [46488782880](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46488782880) ✅ |
| DB-04 | Email tasdiqlash va tiklash tokenlari | DB | MERGED | — | AUTH-05, AUTH-07 | merge 0bdb6b5 | PGlite 436 · haqiqiy Supabase 467 · CI: [46488782880](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46488782880) ✅ |
| DB-05 | Tech Admin vaqtinchalik to'liq kirishi | DB | MERGED | — | RBAC-04 | merge 0bdb6b5 | PGlite 436 · haqiqiy Supabase 467 · CI: [46488782880](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46488782880) ✅ |
| DB-06 | Sinov tozalagichi ixtiyoriy jadvallarsiz ishlaydi (qo'shimcha, 17 tadan tashqari) | DB | MERGED | — | QA | merge b53f05e | PGlite 439 · CI: [46513687141](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46513687141) ✅ |
| WEB-01 | Parolni tiklash: server, `/recover`, Admin tugmasi, chegara | WEB | MERGED | — | AUTH-07, AUTH-11 | eab9b51 (merge: develop) | veb 213/45 · integration 30 · brauzer 42 · CI: [46485516567](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46485516567) ✅ |
| WEB-02 | 404 sahifa JavaScript'siz (K-13) — fayl o'chirmasdan | WEB | BLOCKED (WEB sessiyasi ruxsat so'rovida — egasi kutishni tanladi, 2026-12-01 11:3x) | — | — | — | — |
| WEB-03 | Seanslar sahifasi | WEB | BLOCKED (WEB sessiyasi ruxsat so'rovida — egasi kutishni tanladi, 2026-12-01 11:3x) | DB-01 | AUTH-09 | — | — |
| WEB-04 | Yangi qurilma ogohlantirishi, xavfsizlik hodisalari | WEB | BLOCKED (WEB sessiyasi ruxsat so'rovida — egasi kutishni tanladi, 2026-12-01 11:3x) | DB-02 | AUTH-10 | — | — |
| WEB-05 | Admin: muassasalar sahifasi | WEB | BLOCKED (WEB sessiyasi ruxsat so'rovida — egasi kutishni tanladi, 2026-12-01 11:3x) | DB-03 | D-47 | — | — |
| WEB-06 | Email tasdiqlash va tiklash sahifalari | WEB | BLOCKED (WEB sessiyasi ruxsat so'rovida — egasi kutishni tanladi, 2026-12-01 11:3x) | DB-04 | AUTH-05, AUTH-07 | — | — |
| WEB-07 | Tech Admin paneli | WEB | BLOCKED (WEB sessiyasi ruxsat so'rovida — egasi kutishni tanladi, 2026-12-01 11:3x) | DB-05 | RBAC-04 | — | — |
| AI-01 | Next.js ↔ AI ichki autentifikatsiyasi (AI tomoni) | AI | MERGED | — | Phase 4 | d0676a9 (develop'ga merge) | — · CI: [46486725914](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46486725914) ✅ |
| AI-02 | Budjet, tezlik chegarasi, taxminiy narx | AI | MERGED | — | Phase 4 | 0bbbf69 (develop'ga merge) | pytest 130 · CI: [46487722033](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46487722033) ✅ |
| AI-03 | Matn yaratish manzili (soxta provayder) | AI | MERGED | — | Phase 4 | 35652fd (develop'ga merge) | pytest 157 · CI: [46489779604](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46489779604) ✅ |
| AI-04 | Vazifalar va promptlar ro'yxati (texnik) | AI | MERGED | — | Phase 4 | d681600 (develop'ga merge) | — · CI: [46505618227](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46505618227) ✅ |
| AI-05 | Shaxsiy ma'lumotni olib tashlash yordamchisi (o'chiq) | AI | MERGED | — | R-03 | 6240679 (develop'ga merge) | — · CI: [46507158915](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46507158915) ✅ |
| AI-06 | Review tuzatmalari: tana hajmi chegarasi, budjetni band qilish, uzilgan oqim (qo'shimcha, 17 tadan tashqari) | AI | MERGED | AI-01…AI-03 | Phase 4 | agent/ai (develop'ga merge) | pytest 208 · CI: [46508623675](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46508623675) ✅ |

Bog'liq WEB vazifalari uchun DB vazifasi `MERGED` bo'lishi va migratsiya lokal bazaga egasining ruxsati bilan qo'llanishi kerak (Q-1).

## Koordinator vazifalari

| ID | Vazifa | Holat |
|---|---|---|
| K-00 | Tayyorgarlik (reja 14-bo'lim, A–H) | DONE (H: uchala agent 22:58 da `START` yozdi) |
| K-01 | Monitoring | IN_PROGRESS (2026-11-30 22:49 dan; 22:57 da qayta ishga tushdi) |
| K-02 | Merge oldidan tekshiruv va birlashtirish | IN_PROGRESS (AI-01) |
| K-03 | Umumiy hujjatlar | doimiy |
| K-04 | Chegaradan tashqari so'rovlar | doimiy |
| K-05 | Egasining boshqa sessiyasi o'zgarishlarini olish | doimiy |
| K-06 | Egasidan ruxsat so'rash (migratsiya, sinov qoldig'i, xavfli amallar) | doimiy |

## Qaytarilgan vazifalar jurnali

| Sana | Vazifa | Sabab | Hal bo'ldi |
|---|---|---|---|
| 2026-11-30 | DB-01 | Tugatilgan seansning kirish tokeni 1 soatgacha RPC/RLS'da ishlaydi (koordinator 23:10) | ha: e6b7db2 — `private.session_active()`, is_active/has_permission seansga bog'landi |
| 2026-11-30 23:10 | DB-01 (5e96ce3) | Seans o'chirilgach kirish JWT'si `jwt_expiry` (1 soat) davomida RLS/RPC'da amal qiladi: `is_active()`/`has_permission()` seans mavjudligini tekshirmaydi; izoh noto'g'ri. So'rov: `private.session_active()` va helper'larga qo'shish | — |

## Qolgan ishlar bosqichi (2026-12-01, docs/REMAINING_WORK_COMPLETION_REPORT.md)

| ID | Vazifa | Agent | Holat | Talab |
|---|---|---|---|---|
| DB-07 | Yopiq video saqlash (ticket 02 qarori): bucket, RLS, yo'l sxemasi | DB | MERGED (merge 5860570; test tuzatmalari 3a5d6df, d361ec6; CI [46586266545](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46586266545) ✅) | P, A modullari uchun asos |
| DB-08 | IP saqlash muddati va hisobni anonimlashtirish mexanizmi (muddat — egasi, B-05) | DB | MERGED (merge 5860570; test tuzatmalari 3a5d6df, d361ec6; CI [46586266545](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46586266545) ✅) | SECURITY_AND_PRIVACY |
| AI-07 | Pedagogik prompt QORALAMALARI (DRAFT; ishchi chaqiruv faqat Expert tasdig'idan keyin) | AI | MERGED (merge 6111cf5, CI [46576577212](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46576577212) ✅) | AI_MULTI_AGENT_ARCHITECTURE |
| AI-08 | Claude/OpenAI/Gemini adapterlari: rasmiy hujjatga muvofiqlik, shartnoma testlari (jonli sinov — B-07) | AI | MERGED (CI [46587310936](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46587310936) ✅) | M6 §7 |
| AI-09 | Manba va iqtibos talabi, retrieval interfeysi (RAG'ning 1-qadami) | AI | MERGED (CI [46589136261](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46589136261) ✅) | RAG_KNOWLEDGE_BASE |
| MOD-* | Beshta modul | — | BLOCKED (egasining ochiq qarorlari: ticket 01, 03–12) | MODULE_SPECIFICATIONS |
| PAY-* | Click/Payme, buyurtma, huquq | — | BLOCKED (B-09; loyiha moduli yo'q) | PAYMENT_ARCHITECTURE |
| RES-* | Tadqiqot: rozilik, psevdonim, guruhlar | — | BLOCKED (B-10, B-05) | SCIENTIFIC_RESEARCH_METHODOLOGY |
| ADMIN-PORTFOLIO | Admin portfoliosi: PDF hujjatlarning rasm ko'rinishi, ochiq yutuqlar sahifasi ([topshiriq](docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md)) | egasi-sessiyasi | READY_FOR_REVIEW (branch `feature/admin-portfolio`; lokal tekshiruvlar yashil; push va CI — egasi terminalidan, Cowork push'ni bloklaydi) | Egasining qarori 2026-12-01 |
| OPS-1 | Lokal bazaga 6 migratsiya | — | BLOCKED (Q-1) | — |
| OPS-2 | 26 ta sinov qoldig'ini o'chirish | — | BLOCKED (egasining ruxsati) | — |
| OPS-3 | `~/pnpm-lock.yaml`, `~/node_modules` tiklash | — | BLOCKED (egasining ruxsati) | — |
