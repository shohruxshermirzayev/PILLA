# M2 hisoboti — sxema pariteti

**Sana:** 2026-11-30 · **Tarmoq:** `migration/m2-schema` (asosi: `migration/m1-supabase`) · **Ruxsat:** D-40 · **Qarorlar:** D-29, D-32, D-38, D-39

M2 — 1-versiya baza poydevorini (hisob, ruxsatlar, audit) Supabase migratsiyalariga ko'chirish. Eski server (`apps/api`) va uning Drizzle migratsiyalari o'zgarmagan va ishlashda davom etadi. Hech qaysi fayl o'chirilmagan, `main` ga hech narsa birlashtirilmagan.

## 1. Bajarilgan ishlar

| № | Ish | Fayl |
|---|---|---|
| 1 | Oltita SQL migratsiya | [supabase/migrations/](../supabase/migrations) |
| 2 | 2-versiya rollari va ruxsatlari ro'yxati (manba) | [packages/shared/src/v2/access.ts](../packages/shared/src/v2/access.ts) (`accessV2`); eski ro'yxat saqlangan |
| 3 | Test infratuzilmasi: bitta test to'plami ikki muhitda | [supabase/tests/support/](../supabase/tests/support) |
| 4 | 82 ta baza testi | [supabase/tests/](../supabase/tests) |
| 5 | CI: `check` ishida jarayon ichidagi baza, `supabase` ishida haqiqiy Supabase; ikkalasida test soni himoyasi | [ci.yml](../.github/workflows/ci.yml) |

| Migratsiya | Mazmuni |
|---|---|
| `…090000_api_default_privileges` | API rollaridan avtomatik huquqlar olib tashlanadi (K-11, 4-bo'lim) |
| `…090100_private_helpers` | `private` sxemasi; `private.uuidv7()` (D-38), `private.set_updated_at()` (D-39), `private.forbid_mutation()` |
| `…090200_identity_access_audit` | `profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs`; cheklovlar, indekslar, triggerlar; har bir jadvalda RLS yoqilgan |
| `…090300_access_seed` | 1-versiya rollari va ruxsatlarining aynan o'zi (eski fayl bilan qatorma-qator solishtirish uchun) |
| `…090400_v2_enum_values` | Yangi holatlar (`rejected`, `info_requested`) va niqoblangan qamrov (`masked`) |
| `…090500_v2_roles_and_permissions` | 4 rol: `student`, `expert`, `tech_admin`, `admin`; ruxsatlar 2-versiyaga moslangan; `uz-Cyrl` tili |

## 2. Eski sxemadan farqlar

| Eski (`apps/api/drizzle`) | Yangi (`supabase/migrations`) | Sabab |
|---|---|---|
| `users` jadvali, kalit `uuidv7()` | `profiles`, kalit `auth.users.id` bilan bir xil | Hisob va parol Supabase Auth'da (D-26, D-27) |
| `password_hash`, `verified_at`, `last_login_at` | Yo'q | Parol, email tasdig'i va oxirgi kirish vaqti Supabase Auth'da saqlanadi |
| `stage_number` (1–5) | Yo'q | 2-versiyada bosqich tushunchasi yo'q ([DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) §3) |
| `updated_at` ni ilova yozadi | Baza triggeri yozadi; ilova yuborgan qiymat hisobga olinmaydi | D-39, K-07 |
| O'rnatilgan `uuidv7()` (PostgreSQL 18) | `private.uuidv7()` | Supabase'da PostgreSQL 17 (D-38) |
| `pilla_forbid_mutation()` `public` sxemasida | `private.forbid_mutation()` | Yordamchi funksiyalar API orqali ochilmaydi |
| RLS yo'q | Har bir jadvalda RLS yoqilgan; siyosatlar M4 da | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) §1 |
| Rollar: `user`, `mentor`, `admin` | `student`, `expert`, `tech_admin`, `admin` | Tasdiqlangan talab: 4 rol |
| Ruxsatlar: 17 ta | 18 ta: `stages.decide` olib tashlangan, `mentors.assign` → `experts.assign`, `registrations.review` va `infrastructure.read` qo'shilgan | [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) §5 |
| Qamrov: `own`, `assigned`, `all` | + `masked` (shaxsiy maydonlarsiz) | Technical Administrator |
| Holat: `pending`, `active`, `blocked`, `deleted` | + `rejected`, `info_requested` | Ro'yxat arizasini ko'rib chiqish |
| Til: `uz`, `ru`, `en` | + `uz-Cyrl` | Tasdiqlangan talab: 4 til |

O'zgarmagan qoidalar: username va telefon formati, ularning yagonaligi, o'chirilmagan hisobda telefon majburiyligi, mavzu qiymatlari, rol biriktirish tarixi va yagonaligi, qamrov juftligi, audit jurnalining faqat qo'shilishi, amal nomi formati, audit izi bor profilni o'chirib bo'lmasligi.

**Bu bosqichga kirmagan:** ro'yxatdan o'tish maydonlari (ism, familiya, muassasa, fakultet va boshqalar), `registration_reviews`, `expert_assignments`, `sensitive_access_grants`, `security_events` jadvallari. Ular Phase 1 funksiyalari bilan birga qo'shiladi.

## 3. Eski testlarning yangi tizimdagi o'rni

Eski: [apps/api/test/database.e2e-spec.ts](../apps/api/test/database.e2e-spec.ts) — 38 ta test. Yangi: [supabase/tests/](../supabase/tests) — 82 ta test. Eski testlar o'chirilmagan va CI'da yurishda davom etadi.

| № | Eski test | Yangi test (fayl: nom) |
|---|---|---|
| 1 | standart qiymatlar: tasdiqlanmagan, 1-bosqich, o'zbek tili, tizim mavzusi | `profiles`: standart qiymatlar (bosqichsiz) |
| 2 | identifikator vaqt bo'yicha tartiblangan UUID (v7) | `helpers`: `private.uuidv7()` — 5 ta test; `access`: rol biriktirish identifikatori v7; `audit-logs`: yozuv identifikatori v7; `profiles`: profil kaliti Auth kaliti bilan bir xil |
| 3 | bir xil username ikkinchi marta qabul qilinmaydi | `profiles`: xuddi shu |
| 4 | bir xil telefon ikkinchi marta qabul qilinmaydi | `profiles`: xuddi shu |
| 5–10 | qoidaga mos kelmaydigan username rad etiladi (6 ta) | `profiles`: xuddi shu 6 ta; qo'shimcha: mos username qabul qilinadi (5 ta) |
| 11–15 | me'yoriy bo'lmagan telefon rad etiladi (5 ta) | `profiles`: xuddi shu 5 ta |
| 16–17 | bosqich 1 dan 5 gacha: 0 va 6 rad etiladi | **Bekor qilingan:** 2-versiyada bosqich yo'q. O'rniga holat tekshiruvi: noma'lum holat rad etiladi; 5 ta holat qabul qilinadi |
| 18 | noma'lum til va mavzu rad etiladi | `profiles`: xuddi shu; qo'shimcha: 4 til qabul qilinadi |
| 19 | faol hisobda telefon va parol bo'sh bo'lishi mumkin emas | `profiles`: o'chirilmagan hisobda telefon bo'sh bo'lmaydi. Parol: Supabase Auth — [supabase-stack-check.mjs](../tools/ci/supabase-stack-check.mjs) (qisqa parol rad etiladi) |
| 20 | o'chirilgan hisobda telefon bo'shaydi va raqam qayta ishlatiladi | `profiles`: xuddi shu |
| 21 | yozuv o'zgarganda updated_at yangilanadi | `profiles`: `updated_at` — 2 ta test (baza vaqtiga yangilanadi; ilova yuborgan qiymat hisobga olinmaydi) |
| 22–24 | bazadagi rollar, ruxsatlar va rol ruxsatlari umumiy paketdagi bilan bir xil (3 ta) | `access`: xuddi shu 3 ta (2-versiya ro'yxati bilan); qo'shimcha: qamrov turlari, tavsiflar |
| 25 | ro'yxatda yo'q rolni berib bo'lmaydi | `access`: xuddi shu; qo'shimcha: 1-versiya kodlari (`user`, `mentor`) endi berilmaydi |
| 26 | bir rol bir vaqtda faqat bir marta faol | `access`: xuddi shu |
| 27 | olib tashlangan rolni qayta berish mumkin, tarix saqlanadi | `access`: xuddi shu |
| 28 | bir nechta turli rol bo'lishi mumkin | `access`: xuddi shu |
| 29 | qamrov turi va identifikatori faqat birga beriladi | `access`: xuddi shu |
| 30 | yozuv qo'shiladi; tizim amalida bajaruvchi bo'sh | `audit-logs`: xuddi shu |
| 31–33 | yozuvni o'zgartirib, o'chirib, jadvalni tozalab bo'lmaydi (3 ta) | `audit-logs`: xuddi shu 3 ta |
| 34–37 | amal nomi "soha.amal" ko'rinishida (4 ta) | `audit-logs`: xuddi shu 4 ta; qo'shimcha: to'g'ri nomlar qabul qilinadi (3 ta) |
| 38 | auditda izi bor foydalanuvchini o'chirib bo'lmaydi | `audit-logs`: xuddi shu |

Eski tizimda bo'lmagan yangi testlar: muhit shartnomasi (`environment`, 6 ta), standart himoya (`rls-defaults`, 7 ta), Auth bilan bog'lanish (`profiles`, 3 ta), rol biriktirish qoidalari (`access`, 4 ta).

Salomatlik manzilining 4 ta testi (`health.e2e-spec.ts`) M5 da ko'chiriladi.

## 4. Topilma K-11: API rollarining ortiqcha huquqlari

| | |
|---|---|
| Nima topildi | Supabase `public` sxemasidagi har bir yangi jadvalga `anon`, `authenticated` va `service_role` rollari uchun standart huquqlar beradi. `auto_expose_new_tables: false` sozlamasi ulardan faqat o'qish va yozishni olib tashlaydi; **TRUNCATE, REFERENCES, TRIGGER va MAINTAIN qoladi** |
| Nima uchun muhim | TRUNCATE RLS'ga bo'ysunmaydi. Sinovda `anon` roli `user_roles` jadvalini tozalay oldi (tranzaksiya bekor qilindi, ma'lumot yo'qolmadi). REST API TRUNCATE buyrug'ini bermaydi, shuning uchun to'g'ridan-to'g'ri foydalanish yo'li yo'q edi; lekin bu "faqat aniq berilgan huquq" qoidasiga (D-30) zid |
| Qanday aniqlandi | Faqat haqiqiy Supabase'da: jarayon ichidagi bazada standart huquqlar yo'q. Bu ikki muhitda test yuritish (D-32) zarurligini ko'rsatadi |
| Tuzatish | Birinchi migratsiya standart huquqlarni to'liq olib tashlaydi. Kerakli huquq har bir jadvalga aniq `GRANT` bilan beriladi (M4) |
| Nazorat | `rls-defaults` testlari `public` sxemasidagi **har bir** jadval va ketma-ketlik uchun API rollarida hech qanday huquq yo'qligini tekshiradi; yangi jadval qo'shilganda ham ishlaydi. `anon` va `authenticated` TRUNCATE qila olmasligi alohida sinaladi |
| Cheklov | Tuzatish migratsiyalarni qo'llaydigan `postgres` roli uchun. `supabase_admin` roli yaratgan obyektlarning standart huquqlari o'zgarmagan; migratsiyalar bu roldan foydalanmaydi, test esa har qanday jadvalni ushlaydi |

## 5. Dalillar

| Qayerda | Natija |
|---|---|
| Lokal, jarayon ichidagi PostgreSQL 19 (PGlite), 2026-11-30 | 82/82 |
| Lokal, haqiqiy Supabase PostgreSQL 17.12 (`supabase db reset` dan keyin), 2026-11-30 | Oltita migratsiya qo'llandi; 82/82; `supabase-stack-check` 13/13 |
| Eski tizim, lokal | O'zgarmagan: baza va API testlari 42/42, umumiy paket 86/86 (73 eski + 13 yangi), server birlik testlari 4/4, `drizzle-kit check` toza |
| Lokal: build, lint, typecheck (barcha paketlar) | Chiqish kodi 0 |
| CI: run [46350237693](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46350237693) (`efe9525`) | Oltita ishning barchasi muvaffaqiyatli. Yangi testlar: jarayon ichidagi bazada 82/82, haqiqiy Supabase'da 82/82; `supabase-stack-check` 13/13 (ikki marta). Eski testlar: 42/42 to'rtta muhitda (PGlite, PostgreSQL 18, compose, Supabase PostgreSQL 17.12); umumiy paket 86/86 |

## 6. Qabul sharti

| Shart | Holat |
|---|---|
| Paritet ro'yxatidagi har bir qoida uchun test haqiqiy Supabase'da o'tadi ([ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) §4) | Bajarildi (run 46350237693, `Supabase lokal muhiti` ishi: 82/82) |
| Avval 1:1 ko'chirish, keyin alohida migratsiya bilan 4 rol | Bajarildi (`…090300` va `…090400`–`…090500`) |
| Eski testlar o'tadi, hech qaysi fayl o'chirilmagan | Bajarildi (run 46350237693: test soni himoyalari va `guard` ishi) |

## 7. Bajarilmagan va ochiq qolgan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| RLS siyosatlari va API rollariga aniq huquqlar | Alohida bosqich | M4 |
| Rol testlari (Admin, Student, Expert, Tech Admin nima ko'radi) | RLS siyosatlari bilan birga | M4 |
| Salomatlik manzili va uning 4 ta testi | Next.js server qatlami | M5 |
| Ro'yxatdan o'tish maydonlari va jadvallari | Phase 1 funksiyasi; Phase 1 hali boshlanmagan (D-36) | Phase 1 |
| Matritsaning qolgan kataklari uchun ruxsat kodlari | Kodlar tegishli funksiya bilan birga qo'shiladi | Tegishli faza |
| Ishchi serverda migratsiyalarni qo'llash tartibi | Server tanlanmagan (Q-01) | Sinov serveri |
| Pull request ochish | PR'ni egasi ochadi | [`migration/m1-supabase` ← `migration/m2-schema`](https://github.com/shohruxshermirzayev/PILLA/compare/migration/m1-supabase...migration/m2-schema?expand=1) |

## 8. Keyingi bosqich

M3 — test infratuzilmasi: ikki muhitdagi testlar hujjatlanadi, eski 42 testning to'liq moslik jadvali va himoyalar yakunlanadi. Test infratuzilmasining asosiy qismi shu bosqichda (M2) qurildi, chunki sxemani testsiz ko'chirib bo'lmas edi; M3 da qolgan qismi bajariladi.
