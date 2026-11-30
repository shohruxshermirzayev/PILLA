# Qarorlar jurnali (2-versiya)

1-versiya qarorlari (D-01–D-25): [v1/00-qarorlar-jurnali.md](v1/00-qarorlar-jurnali.md). Raqamlash davom etadi.

Holat: **CONFIRMED** — buyurtmachi aytgan yoki tasdiqlagan; **DECIDED** — Claude qabul qilgan texnik qaror, egasi bergan vakolat (D-44) bo'yicha; egasi istalgan payt o'zgartirishi mumkin; **PROPOSED** — Claude taklifi; egasi tasdiqlamaguncha qaror hisoblanmaydi (D-44 dan keyin faqat egasining o'zi hal qiladigan masalalar uchun); **SUPERSEDED** — bekor qilingan.

## Qabul qilingan qarorlar

| ID | Qaror | Holat | Sana |
|---|---|---|---|
| D-26 | Ma'lumot O'zbekistondagi pullik serverda, o'zimiz o'rnatgan (self-hosted) Supabase'da saqlanadi: PostgreSQL, Auth, Storage, Realtime | CONFIRMED | 2026-11-29 |
| D-27 | Egasi talablarni moslashtirish auditini va 2-versiya arxitekturasini qabul qildi: Next.js, Supabase (PostgreSQL, Auth, Storage, Realtime, RLS), Python FastAPI, Multi-Agent AI, Gemini/OpenAI/Claude provayder abstraksiyasi. 2-versiya 1-versiyaga zid joylarda amal qiladi. Asos: [Phase 0 auditi](PHASE0_AUDIT.md), [talablarni moslashtirish auditi](REQUIREMENTS_ALIGNMENT_AUDIT.md), egasining 2026-11-29 dagi "Owner Decision & Next Steps" ko'rsatmasi | CONFIRMED | 2026-11-29 |
| D-28 | Maqsadli arxitekturada NestJS yo'q: biznes amallari Next.js server tomonida (route handlers, server actions); AI va ilmiy hisob-kitob Python FastAPI'da. O'tish bosqichma-bosqich ([ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md)); yangi tizim yaratilib tekshirilmaguncha `apps/api` saqlanadi; uni olib tashlash uchun egasidan alohida tasdiq so'raladi | CONFIRMED (maqsad); olib tashlash — tasdiq kutilmoqda | 2026-11-29 |
| D-29 | Baza sxemasining manbai: `supabase/migrations/` dagi qo'lda ko'rib chiqiladigan SQL migratsiyalar (Supabase CLI formati); turlar `supabase gen types` bilan. Drizzle migratsiyalari yangi tizim tekshirilmaguncha saqlanadi | CONFIRMED (egasi, 2026-11-30) | 2026-11-29 |
| D-30 | Ma'lumotga kirish foydalanuvchi sessiyasi bilan (supabase-js), RLS har doim ishlaydi. Service role kaliti faqat serverda, faqat aniq ro'yxatdagi Admin amallarida va audit bilan | CONFIRMED (egasi, 2026-11-30) | 2026-11-29 |
| D-31 | Username bilan kirish: server username'ni Supabase Auth identifikatoriga moslaydi. Ochiq ro'yxatdan o'tish (Supabase signup) o'chiq; ro'yxat server orqali, profil `pending` holatda yaratiladi; Admin tasdiqlamaguncha RLS hech qanday ma'lumot bermaydi | CONFIRMED (egasi, 2026-11-30) | 2026-11-29 |
| D-32 | SQL va RLS testlari Vitest'da: lokal — jarayon ichidagi PostgreSQL (PGlite) va Supabase `auth` sxemasining test o'rnini bosuvchisi; CI — haqiqiy Supabase (`supabase start`) | CONFIRMED (egasi, 2026-11-30) | 2026-11-29 |
| D-33 | Interfeys tillari: `uz` (lotin, asosiy), `uz-Cyrl`, `ru`, `en`. O'zbek kirill matni lotin matnidan transliteratsiya bilan yaratiladi va inson tomonidan ko'rib chiqiladi | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-29 |
| D-34 | Ranglar 2-versiya bo'yicha: to'q ko'k, indigo, ko'k, nozik oltin; shishasimon effekt cheklangan joylarda. Shriftlar (Literata, Onest) saqlanadi: kirill va `oʻ`/`gʻ` belgilari tekshirilgan | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-29 |
| D-35 | Telegram-bot va SMS hozircha yo'q. Bildirishnoma kanallari: platforma ichida, email (sozlansa), brauzer push (rozilik bilan) | CONFIRMED | 2026-11-29 |
| D-36 | Egasining ish tartibi (2026-11-29, "Owner Decision & Next Steps"): (1) audit qabul qilindi, hujjatlardagi ziddiyatlar tuzatiladi; (2) `f0-poydevor` uchun PR ochiladi, lekin `main` ga hozircha birlashtirilmaydi; (3) NestJS va eski Docker arxitekturasidan bosqichma-bosqich migratsiya rejasi tayyorlanadi — eski fayllar o'chirilmaydi, avval yangi tizim yaratilib tekshiriladi, git tarmog'i va orqaga qaytish imkoni bo'ladi, eski kodni olib tashlash alohida tasdiq bilan; (4) F0 yakuniy holati dalil bilan hisobot qilinadi; Docker bilan tekshirilmagan ish bajarildi deb belgilanmaydi; (5) F1 hozircha boshlanmaydi; kelishilgan talablar o'zboshimchalik bilan o'zgartirilmaydi | CONFIRMED | 2026-11-29 |
| D-38 | Supabase PostgreSQL 17.12 da o'rnatilgan `uuidv7()` yo'q, `pg_uuidv7` kengaytmasi ham yo'q (lokal tekshirildi, 2026-11-30: [M0_READINESS.md](M0_READINESS.md) §1a). Taklif: migratsiyalarga sof SQL `uuidv7()` funksiyasi qo'shish — vaqt bo'yicha tartiblangan identifikatorlar saqlanadi; sinovda mavjud migratsiyalar va testlar shu funksiya bilan ishladi. Farqi: bir millisekund ichidagi tartib kafolatlanmaydi. Muqobil: `gen_random_uuid()` | CONFIRMED (egasi, 2026-11-30) | 2026-11-30 |
| D-39 | `updated_at` ustunini baza soati yuritadi: 2-versiya sxemasida trigger bilan (Supabase'da `moddatetime` mavjud). Sabab: eski sxemada qo'shishda baza soati, yangilashda ilova soati ishlatiladi; soatlar farq qilsa vaqt orqaga ketadi (K-07, [F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) §5a). Eski kodda ham tuzatildi (D-41) | CONFIRMED (egasi, 2026-11-30) | 2026-11-30 |
| D-40 | Egasi migratsiyaning M0–M7 bosqichlarini ketma-ket bajarishga ruxsat berdi: har bir bosqich alohida tarmoqda; CI yashil bo'lsa keyingisiga o'tiladi. **M8 (eski kodni olib tashlash) va `main` ga birlashtirish bu ruxsatga kirmaydi** — ular oldidan to'xtab, alohida tasdiq so'raladi. Eski fayllar o'chirilmaydi (D-36 o'z kuchida) | CONFIRMED (egasi, 2026-11-30) | 2026-11-30 |
| D-48 | Birinchi Admin hisobi server tomonidagi buyruq bilan yaratiladi (maxfiy kalit bilan, bir marta); Admin birinchi kirishda TOTP qo'shadi — TOTP'siz Admin huquqlari ishlamaydi (M4). Interfeys orqali birinchi Adminni yaratish yo'li yo'q | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-30 |
| D-47 | Ro'yxatdan o'tish maydonlari: ism va familiya barcha hisoblar uchun bazada majburiy; o'quv maydonlari (muassasa, fakultet, yo'nalish, kurs, guruh, otasining ismi) ro'yxatdan o'tish formasida majburiy (BR-01), bazada esa majburiy emas — xodim hisoblarida (Admin, Expert, Tech Admin) ular yo'q. Muassasa ma'lumotnomadan tanlanadi yoki "boshqa" deb matn bilan kiritiladi (har qanday OTM talabasi ro'yxatdan o'ta oladi, BR-10); fakultet va yo'nalish hozircha matn. Ma'lumotnomani Admin yuritadi | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-30 |
| D-46 | Imtiyozli yozish amallari (arizani ko'rib chiqish, bloklash, rol berish va olish) bazadagi alohida funksiyalar orqali: har biri chaqiruvchining ruxsatini tekshiradi, o'zgarishni va audit yozuvini bitta tranzaksiyada bajaradi. Jadvallarga bunday ustunlar uchun to'g'ridan-to'g'ri yozish huquqi berilmaydi (M4 dagi 9-qoida). "Admin o'z rolini olib tashlay olmaydi" va "kamida bitta faol Admin" qoidalari shu funksiyalar va trigger bilan | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-30 |
| D-45 | Username bilan kirishning amalga oshirilishi (D-31): har bir hisobning Supabase Auth identifikatori — username'dan hosil qilingan, yuborib bo'lmaydigan texnik manzil (`<username>@users.pilla.invalid`). Kirishda server username'ni shu manzilga aylantiradi: bazadan qidirish yo'q, shuning uchun "bunday username bor-yo'qligi"ni aniqlab bo'lmaydi. Haqiqiy email (ixtiyoriy) profilda alohida saqlanadi va alohida tasdiqlanadi. Ro'yxatdan o'tishda hisobni server maxfiy kalit bilan yaratadi (ochiq ro'yxat o'chiq); profil yaratilmasa, Auth hisobi qaytarib o'chiriladi | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-30 |
| D-44 | Egasining ish tartibi (2026-11-30, "Full Autonomous 24/7 Development Mode"): Claude loyihani egasining doimiy ishtirokisiz olib boradi. **Claude'ga topshirilgan:** texnik va arxitektura qarorlari, vazifalarni rejalashtirish va ketma-ketligi, xatolarni tuzatish; oddiy texnik qarorlar uchun ruxsat so'ralmaydi, qaror qisqa hujjatlanadi. **Ish tartibi:** alohida `develop` tarmog'i, kichik commitlar; holat `PROGRESS.md`, `BLOCKERS.md`, `TEST-STATUS.md` va shu faylda yuritiladi; har bir bosqichda build, lint, typecheck va testlar. **Taqiqlar (alohida tasdiqsiz):** `main` ni buzish, force push, tarmoqni o'chirish, bazani tozalash, qaytarib bo'lmaydigan migratsiya. **Egasini kutish kerak:** kalit yoki maxfiy ma'lumot; hisobga kirish, CAPTCHA, 2FA; pullik xizmat yoki pul sarfi; haqiqiy to'lov, ishchi serverga chiqarish, tashqi foydalanuvchilarga ta'sir; qaytarib bo'lmaydigan ma'lumot o'zgarishi; mavjud talablar bilan hal bo'lmaydigan ilmiy yoki pedagogik qaror. Bunday holat `BLOCKERS.md` ga yoziladi va boshqa mustaqil ish davom etadi. Claude talqini: D-36 dagi "F1 ni hozircha boshlama" shu ko'rsatma bilan bekor bo'ldi; eski kodni olib tashlash (M8) va `main` ga birlashtirish esa avvalgidek alohida tasdiqni talab qiladi | CONFIRMED (egasi, 2026-11-30) | 2026-11-30 |
| D-43 | M6 dagi talqinlar ([M6_REPORT.md](M6_REPORT.md) §8): zaxira provayderga o'tish shartlari (rad javobi va noto'g'ri so'rov — asos emas); oqim boshlangach boshqa modelga o'tilmaydi; Anthropic'ning server tomonidagi "rad etilganda boshqa modelga o'tkazish" imkoniyati yoqilmagan; OpenAI uchun Chat Completions; salomatlik manzili provayderga so'rov yubormaydi; Python paketlari `requirements-lock.txt` bilan qotirilgan (K-12); Claude uchun standart model `claude-opus-5-5`. `migration/m6-fastapi` tarmog'ida amalga oshirilgan; pull request ko'rib chiqilayotganda o'zgartirish mumkin | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-30 |
| D-42 | M4 dagi talqinlar ([M4_REPORT.md](M4_REPORT.md) §7): TOTP talabi bazada tekshiriladi (Admin va Expert ruxsatlari faqat `aal2` seansda); "niqoblangan" — shaxsiy ustunlar umuman berilmaydi; tasdiqlanmagan hisob o'z sozlamalarini ham o'zgartira olmaydi; rollar ma'lumotnomasini faol foydalanuvchilar o'qiydi; Admin amallari hozircha API orqali ochilmagan. `migration/m4-rls` tarmog'ida amalga oshirilgan; pull request ko'rib chiqilayotganda o'zgartirish mumkin | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-30 |
| D-41 | K-07 eski kodda ham tuzatiladi: `updated_at` yangilanishda ham baza soati bilan yoziladi ([identity.ts](../apps/api/src/database/schema/identity.ts), commit `a8121e0`). `f0-final` tegi tuzatilgan holatga qo'yiladi | CONFIRMED (egasi, 2026-11-30) | 2026-11-30 |
| D-37 | Lokal konteyner muhiti sifatida Colima (Homebrew; grafik oynasiz, administrator parolisiz) + Docker CLI + Supabase CLI taklif qilinadi. Egasining "o'zing o'rnata olasanmi" savoliga javoban Colima, Docker CLI va Compose o'rnatildi; VM tasviri va Supabase CLI sekin internet sababli hali yuklanmagan ([F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) §5) | DECIDED (Claude, D-44 bo'yicha, 2026-11-30) | 2026-11-29 |

## 2-versiya bilan bekor qilingan 1-versiya qarorlari

| 1-versiya | Nima edi | Endi |
|---|---|---|
| D-02 | Tadqiqot barcha foydalanuvchilarni qamraydi | Faqat rozilik bergan va Admin belgilagan ishtirokchilar; tajriba va nazorat guruhlari |
| D-03 | L moduli: alifbodan matngacha, mazmun + metodika | L: fonetikadan punktuatsiyagacha + Milliy sertifikatga tayyorlov |
| D-04 | Faqat lotin yozuvi | Interfeysda o'zbek kirill ham (D-33) |
| D-06 | Telegram orqali tasdiqlash va tiklash | Admin tasdig'i; email (ixtiyoriy) yoki Admin yordamida tiklash |
| D-07 | Mentor roli | Expert roli; Technical Administrator qo'shildi |
| D-09 | NestJS, Drizzle, MinIO, Redis | D-26, D-28, D-29 |
| D-10 | Universitet serveri yoki VPS | O'zbekistondagi pullik server (D-26) |
| D-20 | Tut rangi va yashil palitra | D-34 |
| D-23, D-24 | Drizzle; PostgreSQL 18 | D-29; PostgreSQL versiyasi Supabase tasviri bilan belgilanadi |
| D-25 | PGlite testlari va `pnpm db:dev` | D-32 (PGlite qoladi, CI haqiqiy Supabase'da) |
| 1-versiya A5 | Ball va reyting yo'q | Reyting, XP, darajalar (akademik bahodan alohida) |

Saqlanadigan 1-versiya qarorlari: D-08 (bitta dasturchi Claude bilan), D-11–D-14 (to'lov qoidalari va test rejimi), D-15–D-16 (kontent noldan, muharrir erta), D-21 (tashqi telemetriya yo'q), D-22 (paketlar xavfsizligi).

## Ochiq savollar

| ID | Savol | Qachongacha | Ishchi taxmin |
|---|---|---|---|
| Q-01 | Server: provayder, quvvat, narx | Phase 1 oxiri (sinov muhiti) | 8 vCPU, 16–32 GB RAM, 300+ GB SSD |
| Q-02 | Huquqshunos xulosasi: ma'lumot lokalizatsiyasi, AI provayderlariga uzatish, voyaga yetmaganlar | Phase 1 oxiri | Eng qat'iy talqin bo'yicha quriladi |
| Q-03 | Email yuborish xizmati | Phase 1 (parol tiklash) | SMTP sozlamasi; ishlab chiqishda lokal pochta tutqich |
| Q-04 | AI provayderlari kalitlari va oylik budjet | Phase 4 | Budjet chegarasi majburiy |
| Q-05 | Video saqlash va oqim yechimi | Phase 6 | O'z serverimizda HLS |
| Q-06 | Click/Payme merchant | Phase 6 | To'lov test rejimida |
| Q-07 | Tadqiqot gipotezalari, vositalari, guruh hajmlari | Phase 5 | Platforma statistik xulosa chiqarmaydi, eksport qiladi |
| Q-08 | Nazorat guruhi platformada qanday ishtirok etadi | Phase 5 | Faqat diagnostika topshiradi ("assessment only") |
| Q-09 | Domen | Phase 1 oxiri | — |

Hal qilingan savollar: Q-10 (M0 ni boshlash) → D-40; Q-11 (K-07 ni eski kodda tuzatish) → D-41.
