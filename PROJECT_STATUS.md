# PILLA — umumiy holat

Faqat koordinator yozadi. **Progress faqat `MERGED` vazifalardan hisoblanadi**: testdan o'tgan, `develop` ga birlashtirilgan, push qilingan va CI yashil. Agent branchidagi yoki ko'rib chiqilayotgan ish hisobga olinmaydi ([docs/PARALLEL_AGENTS_PLAN.md](docs/PARALLEL_AGENTS_PLAN.md) 10.4).

**Oxirgi yangilanish:** 2026-12-01 02:05 · **Asos:** `develop` @ `2c1ae2a` · **Oxirgi yashil CI:** [46510092737](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46510092737)

## Parallel ish progressi

| Guruh | MERGED | Jami | Progress |
|---|---|---|---|
| DB | 5 | 5 | 100% |
| WEB | 1 | 7 | 14% |
| AI | 5 | 5 | 100% |
| **Hammasi** | **11** | **17** | **65%** |

Qo'shimcha (17 tadan tashqari, review'dan chiqqan): AI-06 — MERGED.
Bloklangan: WEB-02 (WEB sessiyasida egasining ruxsat so'rovi), WEB-03…WEB-07 (lokal bazaga migratsiya — Q-1, egasi ruxsat bermagan).
AI-04: texnik tuzilma birlashtirilgan; **pedagogik prompt matnlari joy egallovchi** (tasdiqlanmagan, ishchi chaqiruvda ishlatib bo'lmaydi) — matnlarni Expert/egasi beradi.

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
