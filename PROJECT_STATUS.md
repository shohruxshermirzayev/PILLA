# PILLA — umumiy holat

Faqat koordinator yozadi. **Progress faqat `MERGED` vazifalardan hisoblanadi**: testdan o'tgan, `develop` ga birlashtirilgan, push qilingan va CI yashil. Agent branchidagi yoki ko'rib chiqilayotgan ish hisobga olinmaydi ([docs/PARALLEL_AGENTS_PLAN.md](docs/PARALLEL_AGENTS_PLAN.md) 10.4).

**Oxirgi yangilanish:** 2026-11-30 · **Asos:** `develop` @ `1f08fdb` · **Oxirgi yashil CI:** [46458714864](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46458714864)

## Parallel ish progressi

| Guruh | MERGED | Jami | Progress |
|---|---|---|---|
| DB | 0 | 5 | 0% |
| WEB | 0 | 7 | 0% |
| AI | 0 | 5 | 0% |
| **Hammasi** | **0** | **17** | **0%** |

## Bungacha tayyor bo'lganlar (parallel ishdan oldin)

To'liq ro'yxat: [docs/STATUS_REPORT_2026-11-30.md](docs/STATUS_REPORT_2026-11-30.md). Qisqacha: migratsiya M0–M7; Phase 1 — ro'yxatdan o'tish, kirish, Admin tasdig'i, TOTP, Admin foydalanuvchilar sahifasi, xavfsizlik sarlavhalari; parolni tiklashning baza qismi.

## Talablar holati (parallel vazifalar bilan bog'liqlari)

| Talab | Holat | Vazifalar |
|---|---|---|
| AUTH-05 | ⏳ | DB-04, WEB-06 |
| AUTH-07 | 🔄 baza qismi tayyor (D-56) | WEB-01, DB-04, WEB-06 |
| AUTH-09 | ⏳ | DB-01, WEB-03 |
| AUTH-10 | ⏳ | DB-02, WEB-04 |
| AUTH-11 | 🔄 tiklash qismi qolgan | WEB-01 |
| RBAC-04 | 🔄 niqoblangan ko'rinishlar tayyor | DB-05, WEB-07 |

Talab faqat unga tegishli barcha vazifalar `MERGED` bo'lganda ✅ bo'ladi.

## Asosiy to'siqlar

[BLOCKERS.md](BLOCKERS.md): server (B-04), huquqshunos matni (B-05), email xizmati (B-06), AI kalitlari (B-07), `main` ga birlashtirish (B-03).
