# PILLA — umumiy holat

Faqat koordinator yozadi. **Progress faqat `MERGED` vazifalardan hisoblanadi**: testdan o'tgan, `develop` ga birlashtirilgan, push qilingan va CI yashil. Agent branchidagi yoki ko'rib chiqilayotgan ish hisobga olinmaydi ([docs/PARALLEL_AGENTS_PLAN.md](docs/PARALLEL_AGENTS_PLAN.md) 10.4).

**Oxirgi yangilanish:** 2026-12-01 11:35 · **Asos:** `develop` @ `c13d6c2` · **Oxirgi yashil CI:** [46590128294](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46590128294)

## Parallel ish progressi

| Guruh | MERGED | Jami | Progress |
|---|---|---|---|
| DB (asosiy 17 tadan) | 5 | 5 | 100% |
| WEB (asosiy 17 tadan) | 1 | 7 | 14% |
| AI (asosiy 17 tadan) | 5 | 5 | 100% |
| **Asosiy 17 ta** | **11** | **17** | **65%** |

Qolgan ishlar bosqichida qo'shimcha MERGED (CI yashil): DB-06, DB-07, DB-08, DB-09, DB-10, AI-06, AI-07, AI-08, AI-09.
Bloklangan: WEB-02…WEB-07 (WEB sessiyasi ruxsat so'rovida; egasi kutishni tanladi). Modullar, to'lov, tadqiqot — egasining qarorlari va tashqi bog'liqliklar (B-07, B-09, B-10) — [docs/REMAINING_WORK_COMPLETION_REPORT.md](docs/REMAINING_WORK_COMPLETION_REPORT.md).
Admin portfoliosi (egasining qarori, 2026-12-01): `feature/admin-portfolio` da READY_FOR_REVIEW — MERGED emas, progressga kirmaydi (push va CI kutilmoqda).
AI-07: pedagogik promptlar **DRAFT** — Expert tasdig'isiz ishchi chaqiruvda ishlatilmaydi.

## Bungacha tayyor bo'lganlar (parallel ishdan oldin)

To'liq ro'yxat: [docs/STATUS_REPORT_2026-11-30.md](docs/STATUS_REPORT_2026-11-30.md). Qisqacha: migratsiya M0–M7; Phase 1 — ro'yxatdan o'tish, kirish, Admin tasdig'i, TOTP, Admin foydalanuvchilar sahifasi, xavfsizlik sarlavhalari; parolni tiklashning baza qismi.

## Talablar holati (parallel vazifalar bilan bog'liqlari)

| Talab | Holat | Vazifalar |
|---|---|---|
| AUTH-05 | 🔄 baza qismi MERGED (DB-04); sahifa — WEB-06 bloklangan | DB-04, WEB-06 |
| AUTH-07 | 🔄 Admin kodi bilan tiklash ✅ (WEB-01 MERGED); email orqali — baza ✅, sahifa bloklangan (WEB-06), xat yuborish B-06 | WEB-01, DB-04, WEB-06 |
| AUTH-09 | 🔄 baza ✅ (DB-01, seansga bog'langan ruxsat bilan); sahifa bloklangan (WEB-03) | DB-01, WEB-03 |
| AUTH-10 | 🔄 baza ✅ (DB-02); sahifa bloklangan (WEB-04) | DB-02, WEB-04 |
| AUTH-11 | ✅ kirish, ro'yxat, username, tiklash (WEB-01) | WEB-01 |
| RBAC-04 | 🔄 niqoblangan ko'rinishlar + vaqtinchalik kirish bazasi ✅ (DB-05); panel bloklangan (WEB-07) | DB-05, WEB-07 |

Talab faqat unga tegishli barcha vazifalar `MERGED` bo'lganda ✅ bo'ladi.

## Asosiy to'siqlar

[BLOCKERS.md](BLOCKERS.md): server (B-04), huquqshunos matni (B-05), email xizmati (B-06), AI kalitlari (B-07), `main` ga birlashtirish (B-03).
