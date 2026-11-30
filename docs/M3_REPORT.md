# M3 hisoboti — test infratuzilmasi

**Sana:** 2026-11-30 · **Tarmoq:** `migration/m3-tests` (asosi: `migration/m2-schema`) · **Ruxsat:** D-40 · **Qaror:** D-32

M3 — yangi tizim testlarining infratuzilmasi va eski testlar bilan bog'lanishi. Ilova kodi o'zgarmagan, hech qaysi fayl o'chirilmagan, `main` ga hech narsa birlashtirilmagan.

Infratuzilmaning asosiy qismi (ikki muhitda yuradigan test to'plami) M2 da qurilgan edi, chunki sxemani testsiz ko'chirib bo'lmasdi. M3 da u yakunlandi va eski testlar bilan bog'lanish avtomatik tekshiriladigan bo'ldi.

## 1. Bajarilgan ishlar

| № | Ish | Fayl |
|---|---|---|
| 1 | Paritet ro'yxati: eski 42 testning har biri uchun yangi tizimdagi o'rni | [tools/ci/parity-manifest.json](../tools/ci/parity-manifest.json) |
| 2 | Paritet tekshiruvchisi (CI'da har bir push'da) | [tools/ci/check-parity.mjs](../tools/ci/check-parity.mjs) |
| 3 | `asRole()`: so'rovni API roli va so'rov egasi nomidan bajarish (M4 dagi RLS testlari uchun) | [supabase/tests/support/database.ts](../supabase/tests/support/database.ts) |
| 4 | Yordamchilar va izolyatsiya uchun 7 ta yangi test (jami 89) | [supabase/tests/environment.test.ts](../supabase/tests/environment.test.ts) |
| 5 | Test soni chegaralari ko'tarildi: umumiy paket 86, yangi baza testlari 89 | [ci.yml](../.github/workflows/ci.yml) |
| 6 | Test rejasi yangilandi: haqiqiy sonlar, infratuzilma, himoyalar | [QA_TEST_PLAN.md](QA_TEST_PLAN.md) §1, §1a, §1b |

## 2. Paritet: eski 42 testning holati

| Holat | Soni | Izoh |
|---|---|---|
| Yangi testlarga bog'langan | 36 | Har biri uchun yangi test(lar) mavjud va o'tadi |
| Bekor qilingan | 2 | "bosqich 1 dan 5 gacha" (0 va 6): 2-versiyada bosqich tushunchasi yo'q. O'rniga holat (`status`) tekshiruvlari |
| Kutmoqda | 4 | Salomatlik manzili testlari — M5 (Next.js server qatlami) |

To'liq jadval: [M2_REPORT.md](M2_REPORT.md) §3. Tekshiruvchi quyidagilarni ushlaydi (har biri sinab ko'rilgan):

| Holat | Natija |
|---|---|
| Hammasi joyida | O'tadi: "bog'langan 36, bekor qilingan 2, kutmoqda 4" |
| Bog'langan yangi test yo'qolgan yoki yiqilgan | Yiqiladi |
| Eski testlarga ro'yxatda yo'q test qo'shilgan, yoki eski test o'chirilgan yoki nomi o'zgargan | Yiqiladi |
| "Kutmoqda" holatidagi test, ruxsat bayrog'isiz | Yiqiladi. M5 da bayroq olib tashlanadi: shundan keyin ko'chirilmagan test qolsa CI o'tmaydi |

## 3. Ikki muhit

| | Tez yo'l | To'liq yo'l |
|---|---|---|
| Baza | Jarayon ichidagi PostgreSQL 19 (PGlite) | Supabase PostgreSQL 17.12 |
| Supabase qismlari | O'rnini bosuvchi (`supabase-shim.sql`) | Haqiqiy (Auth, API rollari, standart huquqlar) |
| Docker | Kerak emas | Kerak |
| Qayerda | Lokal, CI (`check` ishi) | Lokal (`supabase start`), CI (`supabase` ishi) |
| Davomiyligi | ~5 soniya | ~5 soniya (+ to'plamni ishga tushirish ~20 soniya) |

O'rnini bosuvchining haqiqiy muhitga mosligi: `environment` testlari (rollar, `auth.users`, `auth.uid()`, sxema huquqlari) ikkala muhitda bir xil o'tadi.

## 4. Dalillar

| Qayerda | Natija |
|---|---|
| Lokal, jarayon ichidagi PostgreSQL | 89/89 |
| Lokal, haqiqiy Supabase PostgreSQL 17.12 | 89/89; testlardan keyin `profiles`, `user_roles`, `audit_logs` va `auth.users` da 0 ta yozuv |
| Paritet tekshiruvi, lokal | O'tdi; buzilgan hisobotlarda kutilganidek yiqildi (2-bo'lim) |
| CI: run [46352200794](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46352200794) (`5a88a7a`) | Oltita ishning barchasi muvaffaqiyatli. Yangi testlar 89/89 ikkala muhitda; paritet: "bog'langan 36, bekor qilingan 2, kutmoqda 4"; eski testlar 42/42 to'rtta muhitda; umumiy paket 86/86 |

## 5. Qabul sharti

| Shart ([ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) M3) | Holat |
|---|---|
| Ikkala yo'l ham o'tadi | Bajarildi (run 46352200794: `check` ishida tez yo'l, `supabase` ishida to'liq yo'l) |
| 42 ta eski baza testining har biriga mos yangi test | **38 tadan 36 tasi bog'langan, 2 tasi asosli bekor qilingan.** Qolgan 4 tasi baza testi emas (salomatlik manzili) va M5 da ko'chiriladi |

## 6. Bajarilmagan va ochiq qolgan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| Salomatlik manzilining 4 ta testi | Next.js server qatlami kerak | M5 |
| RLS va rol testlari | Siyosatlar hali yo'q | M4 |
| REST API orqali (haqiqiy JWT bilan) rol testlari | Siyosatlar bilan birga; hozir faqat anonim so'rov tekshiriladi | M4 |
| Brauzer testlari (Playwright), ko'rinish va qulaylik testlari | Yangi interfeys hali yo'q | Phase 1 dan |
| Pull request ochish | PR'ni egasi ochadi | [`migration/m2-schema` ← `migration/m3-tests`](https://github.com/shohruxshermirzayev/PILLA/compare/migration/m2-schema...migration/m3-tests?expand=1) |

## 7. Keyingi bosqich

M4 — RLS: `profiles`, `user_roles`, `audit_logs` va ma'lumotnoma jadvallari uchun siyosatlar va aniq huquqlar; tasdiqlanmagan hisob hech narsa ko'rmaydi; Admin, Student, Expert, Technical Administrator uchun testlar.
