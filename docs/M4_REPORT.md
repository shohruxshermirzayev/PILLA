# M4 hisoboti — RLS va rol testlari

**Sana:** 2026-11-30 · **Tarmoq:** `migration/m4-rls` (asosi: `migration/m3-tests`) · **Ruxsat:** D-40 · **Qarorlar:** D-30, D-32; talqinlar: D-42 (PROPOSED)

M4 — hisob, rollar va audit jadvallari uchun qator darajasidagi himoya (RLS), aniq huquqlar va rol testlari. Eski kod o'zgarmagan, hech qaysi fayl o'chirilmagan, `main` ga hech narsa birlashtirilmagan.

## 1. Bajarilgan ishlar

| № | Ish | Fayl |
|---|---|---|
| 1 | Ruxsat tekshiruvchi funksiyalar: `private.is_active()`, `private.has_permission()`; `roles.requires_mfa` | [20261130100000_rls_helpers.sql](../supabase/migrations/20261130100000_rls_helpers.sql) |
| 2 | Siyosatlar, aniq huquqlar, niqoblangan ko'rinishlar | [20261130100100_rls_policies_and_grants.sql](../supabase/migrations/20261130100100_rls_policies_and_grants.sql) |
| 3 | Baza darajasidagi rol testlari (42 ta, ikkala muhitda) | [supabase/tests/rls.test.ts](../supabase/tests/rls.test.ts) |
| 4 | REST API orqali haqiqiy tokenlar bilan testlar (14 ta, haqiqiy Supabase'da) | [supabase/tests/api/rls.api.test.ts](../supabase/tests/api/rls.api.test.ts) |
| 5 | Huquqlar ro'yxatini aniq solishtiruvchi testlar | [supabase/tests/rls-defaults.test.ts](../supabase/tests/rls-defaults.test.ts) |
| 6 | CI: chegaralar 131 (jarayon ichidagi baza) va 145 (haqiqiy Supabase) | [ci.yml](../.github/workflows/ci.yml) |

## 2. Kim nimani ko'radi (amalga oshirilgan holat)

"—" bo'sh natijani bildiradi: so'rov xatosiz bajariladi, lekin hech qanday qator qaytmaydi (obyekt mavjudligi oshkor bo'lmaydi).

| So'rov egasi | `profiles` | `profiles_masked` | `user_roles` | `audit_logs` | `audit_logs_masked` | Rollar ma'lumotnomasi |
|---|---|---|---|---|---|---|
| Anonim (tokensiz) | Yopiq (401) | Yopiq | Yopiq | Yopiq | Yopiq | Yopiq |
| Tasdiqlanmagan (`pending`) | Faqat o'zi (ariza holati) | — | — | — | — | — |
| Bloklangan, rad etilgan | Faqat o'zi | — | — | — | — | — |
| Student | Faqat o'zi; til va mavzuni o'zgartiradi | — | O'ziniki | — | — | O'qiydi |
| Expert | Faqat o'zi (biriktirish hali yo'q, 6-bo'lim) | — | O'ziniki | — | — | O'qiydi |
| Technical Administrator | Faqat o'zi | Hammasi, shaxsiy maydonlarsiz | O'ziniki | — | Hammasi, shaxsiy maydonlarsiz | O'qiydi |
| Admin, TOTP'siz seans | Faqat o'zi | — | O'ziniki | — | — | O'qiydi |
| Admin, TOTP'dan o'tgan seans | Hammasi | Hammasi | Hammasi | Hammasi | Hammasi | O'qiydi |
| Maxfiy kalit (`service_role`) | Yopiq (403) | Yopiq | Yopiq | Yopiq | Yopiq | Yopiq |

API orqali yozish: faqat bitta — faol foydalanuvchi o'z tili va mavzusini o'zgartiradi. Holat, username, telefon, rollar va audit jurnalini API orqali hech kim (Admin ham) o'zgartira olmaydi.

Niqoblangan ko'rinishlardagi ustunlar: `profiles_masked` — `id`, `status`, `is_test_account`, `created_at`, `updated_at`, `deleted_at` (username va telefon yo'q); `audit_logs_masked` — `id`, `actor_id`, `action`, `entity_type`, `entity_id`, `created_at` (IP, brauzer va tafsilot yo'q).

## 3. Himoya qoidalari

| Qoida | Qanday amalga oshirilgan |
|---|---|
| Tasdiqlanmagan hisob hech narsa ko'rmaydi | Barcha siyosatlar `private.is_active()` yoki `private.has_permission()` ga tayanadi; ikkalasi ham `status = 'active'` ni talab qiladi. Istisno: o'z profili (ariza holatini ko'rish uchun) |
| Admin va Expert uchun TOTP majburiy | `roles.requires_mfa`; bunday rolning ruxsatlari faqat `aal2` seansda hisobga olinadi. Parol o'g'irlangan bo'lsa ham TOTP'siz seans Admin ma'lumotiga kira olmaydi |
| Har bir huquq aniq beriladi (D-30) | `authenticated` ga faqat ro'yxatdagi `SELECT` va ikkita ustunga `UPDATE`. `anon` va `service_role` ga hech narsa. Test huquqlar ro'yxatini aniq solishtiradi: ortiqcha huquq testni yiqitadi |
| Foydalanuvchi o'z holatini o'zgartira olmaydi | Ustun darajasidagi huquq: faqat `locale` va `theme`. Sinov: holat ustuniga huquq qo'shilsa, talaba o'zini faollashtira olardi — test buni ushlaydi |
| Technical Administrator shaxsiy ma'lumotni ko'rmaydi | Jadvalga to'g'ridan-to'g'ri kirish yo'q; faqat shaxsiy ustunlari bo'lmagan ko'rinishlar |
| Olib tashlangan rol, bloklangan hisob | Darhol huquqsiz: har bir so'rovda bazadan tekshiriladi, tokenga yozib qo'yilmaydi |
| Qamrovli rol (masalan, bitta guruh doirasida) | Butun platforma bo'yicha huquq bermaydi |
| Ruxsat funksiyalari | `private` sxemasida: API orqali chaqirilmaydi (404), SQL'da to'g'ridan-to'g'ri chaqirib bo'lmaydi |

## 4. Rollar matritsasining qamrovi

| Matritsa qatori ([ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) §2) | Holat |
|---|---|
| Profilni ko'rish va tahrirlash (o'ziniki) | ✅ Ko'rish; tahrirlash — til va mavzu. Boshqa maydonlar Phase 1 da |
| Boshqa foydalanuvchi profilini ko'rish: Admin ✓, Tech Admin n | ✅ |
| Boshqa foydalanuvchi profilini ko'rish: Expert b | ⏳ `expert_assignments` bilan (Phase 1). Hozir Expert hech kimni ko'rmaydi |
| Tech Admin: vaqtinchalik niqobsiz kirish (v) | ⏳ `sensitive_access_grants` bilan |
| Audit jurnali: Admin ✓, Tech Admin n | ✅ |
| Ro'yxat arizalarini tasdiqlash; rol berish, bloklash | ⏳ Amallar Phase 1 da. Hozir: API orqali hech kim o'zgartira olmaydi (testlangan) |
| Qolgan qatorlar (kontent, test, loyiha, to'lov, AI, tadqiqot va boshqalar) | ⏳ Tegishli jadvallar hali yo'q |

## 5. Dalillar

| Qayerda | Natija |
|---|---|
| Lokal, jarayon ichidagi PostgreSQL | 131/131 (API testlari bu muhitda o'tkazib yuboriladi) |
| Lokal, haqiqiy Supabase (2026-11-30) | Sakkizta migratsiya qo'llandi; 145/145, jumladan haqiqiy tokenlar va TOTP bilan 14 ta API testi; testlardan keyin bazada yozuv qolmadi; `supabase-stack-check` 13/13 |
| Testlarning o'zi (lokal) | Qoidalar ataylab buzildi: `aal2` sharti olib tashlandi → 2 test yiqildi; faol hisob sharti → 2 test; profil siyosati hammaga ochildi → 6+ test; holat ustuniga huquq → 4 test. Asl holatda 131/131 |
| Eski tizim | O'zgarmagan: 42/42, umumiy paket 86/86; paritet: bog'langan 36, bekor qilingan 2, kutmoqda 4 |
| CI: run [46353536235](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46353536235) (`eb710f3`) | Oltita ishning barchasi muvaffaqiyatli. Jarayon ichidagi baza: 131/131; haqiqiy Supabase: 145/145 (API testlari bilan); `supabase-stack-check` 13/13 (ikki marta); eski testlar 42/42 to'rtta muhitda |

## 6. Bajarilmagan va ochiq qolgan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| Admin amallari: arizani tasdiqlash yoki rad etish, bloklash, rol berish va olish | Bu ro'yxatdan o'tish funksiyasining qismi; har biri audit bilan, alohida funksiya orqali ochiladi | Phase 1 |
| "Admin o'z rolini olib tashlay olmaydi", "kamida bitta faol Admin qoladi" | Rollarni API orqali o'zgartirish hali ochilmagan, shuning uchun bu qoidani buzish yo'li yo'q. Rol boshqaruvi bilan birga trigger sifatida qo'shiladi | Phase 1 |
| Rol o'zgarishini avtomatik auditga yozish | Yuqoridagi bilan birga | Phase 1 |
| Ekspertga talaba biriktirish (`expert_assignments`) | Jadval va boshqaruv Phase 1 da | Phase 1 |
| Tech Admin uchun vaqtinchalik niqobsiz kirish (`sensitive_access_grants`) | Jadval hali yo'q | Phase 1 |
| Birinchi Admin hisobini yaratish tartibi | Server va joylashtirish bilan bog'liq | Sinov serveri (Q-01) |
| `service_role` huquqlari | Server amallari qurilganda, har biriga kerakli eng kam huquq beriladi | M5 dan keyin, Phase 1 |
| Kirish urinishlari chegarasi, `security_events` | Kirish funksiyasi bilan birga | Phase 1 |
| Pull request ochish | PR'ni egasi ochadi | [`migration/m3-tests` ← `migration/m4-rls`](https://github.com/shohruxshermirzayev/PILLA/compare/migration/m3-tests...migration/m4-rls?expand=1) |

## 7. Talqinlar (D-42, egasining ko'rib chiqishi uchun)

Spetsifikatsiya bu nuqtalarni aniq belgilamagan; quyidagilar Claude talqini bo'lib, shu tarmoqda amalga oshirilgan. Pull request ko'rib chiqilayotganda o'zgartirish mumkin.

| № | Talqin | Asos |
|---|---|---|
| 1 | TOTP talabi bazada tekshiriladi (`aal2`), faqat interfeysda emas | "Admin va Expert uchun TOTP majburiy"; himoya ikki qatlamda bo'lishi kerak |
| 2 | "Niqoblangan" = shaxsiy ustunlar umuman berilmaydi (yulduzcha bilan yashirish emas) | Matritsada: "`masked` (shaxsiy maydonlarsiz)" |
| 3 | Tasdiqlanmagan hisob o'z tili va mavzusini ham o'zgartira olmaydi | "Tasdiqlanmagan hisob hech narsa ko'rmaydi; faqat o'z ariza holatini" |
| 4 | Rollar va ruxsatlar ma'lumotnomasini har bir faol foydalanuvchi o'qiy oladi | Ro'yxat maxfiy emas (ochiq repozitoriyda) |
| 5 | Admin amallari hozircha API orqali ochilmagan | Har bir amal audit bilan birga, o'z funksiyasida ochilishi kerak |

## 8. Keyingi bosqich

M5 — Next.js server qatlami: `/api/health`, Supabase server mijozi, muhit o'zgaruvchilarini tekshirish; salomatlik manzilining 4 ta testi ko'chiriladi va paritet tekshiruvidagi "kutmoqda" holati yopiladi.
