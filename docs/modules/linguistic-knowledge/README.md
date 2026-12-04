# L moduli — Lingvistik bilimlarni mustahkamlash

**Holat:** L-1 + L-2 (2026-12-04) — ma'ruza va mashq dvigateli, moslashtirish mashqi, belgili ma'ruza (jadval, ro'yxat, ishlangan misol), sinovlar (mashq, diagnostika, kirish/chiqish; vaqt chegarasi serverda), natija tahlili va Admin statistikasi. Rasmiy Milliy sertifikat formati simulyatori — yo'q (egasining qarori kerak). Branch `feat/l-linguistics` (`feat/portfolio-launch` ustida). Migratsiya faqat sinov stekiga qo'llangan; asosiy bazaga — egasining alohida ruxsati bilan.

## Nima qiladi

| Kim | Imkoniyat |
|---|---|
| Talaba (faol hisob) | **Sinovlar** (`/linguistics/tests`): nashr qilingan sinovni boshlaydi, javoblar avtomatik saqlanadi (sahifani yopib, keyin davom ettirish mumkin), vaqtli sinovda taymer (5 va 1 daqiqa qolganda ekran o'quvchisiga xabar, 0 da o'zi topshiriladi); natija: ball, foiz, bo'limlar kesimida, zaif bo'limlarga tavsiya, har savol bo'yicha to'g'ri javob va izoh. Kirish/chiqish sinovi bir marta topshiriladi. Natija **rasmiy emas** deb ko'rsatiladi |
| Talaba | 8 bo'lim (fonetika, leksikologiya, morfemika, so'z yasalishi, morfologiya, sintaksis, imlo, punktuatsiya); nashr qilingan ma'ruzalarni o'qiydi; mashqqa javob beradi — javobdan keyin to'g'ri javob va izoh; **xatolar daftari** (oxirgi javobi noto'g'ri mashqlar, to'g'ri javobdan keyin chiqadi); bo'lim bo'yicha **o'zlashtirish** (oxirgi javobi to'g'ri mashqlar / nashr qilinganlar) |
| Expert (L moduliga biriktirilgan) | Ma'ruza, mashq va **sinov** qoralamasini yaratadi, tahrirlaydi, hech qachon nashr qilinmagan qoralamani o'chiradi; nashr qila olmaydi (D-62). Sinovga faqat nashr qilingan mashqlar qo'shiladi (bo'limlar bo'yicha tanlash) |
| Admin | Hamma narsa + **nashr**, qoralamaga qaytarish, arxivlash, arxivdan qaytarish yoki qayta nashr; sinov **statistikasi** (topshirganlar, talabalar, o'rtacha foiz, savol bo'yicha to'g'ri javoblar) |

Mashq turlari: bitta to'g'ri javob, bir nechta to'g'ri javob, matnli javob (bir nechta qabul qilinadigan javob; katta-kichik harf, ortiqcha bo'shliq va tutuq belgisi farqi hisobga olinmaydi), **moslashtirish** (2–8 chap band, o'ng ustunda chalg'ituvchilar bilan 2–10 variant; bir variant bir necha bandga mos kelishi mumkin). Mashq «amaliyot» yoki «**faqat sinov**» uchun: faqat sinov mashqi bo'lim sahifasida, xatolar daftarida va o'zlashtirishda ko'rinmaydi.

**Ma'ruza belgilari** (oddiy matn ichida): `## sarlavha`, `- ro'yxat`, `1. tartibli ro'yxat` (algoritm), `| jadval | qatori |`, `> ishlangan misol`. Muharrirda belgilar haqida izoh va «Talaba ko'rinishi» havolasi bor. Diagramma/rasm — yo'q. Qiyinlik 1–3. **Manba belgisi** har mashqda ko'rsatiladi: rasmiy ochiq material, litsenziyali manba (ikkalasida manba havolasi majburiy), ekspert yozgan, AI yaratgan. AI yoki ekspert savoli «rasmiy» deb belgilanmaydi (MODULE_SPECIFICATIONS, L).

**Kontent o'ylab topilmaydi** (B-11): migratsiyada seed yo'q, Admin yoki Expert kiritguncha bo'limlar bo'sh holatni ko'rsatadi. Mijoz kontenti — CLIENT_CONTENT_QUESTIONNAIRE (D-61).

## Arxitektura

**Migratsiya:** `supabase/migrations/20261205100000_linguistic_knowledge.sql` (orqaga qaytarish — `supabase/rollback/20261205100000_linguistic_knowledge.down.sql`).

| Jadval | Mazmun | Ko'rish (RLS) |
|---|---|---|
| `lg_lectures` | bo'lim, nom, matn, tartib, holat, reviziya | nashr qilingan — faol foydalanuvchi; hammasi — tahrirlovchi |
| `lg_exercises` | tur, savol, variantlar, izoh, qiyinlik, manba | xuddi shunday |
| `lg_exercise_keys` | to'g'ri javob | **API rollariga hech qanday huquq yo'q** — faqat funksiyalar |
| `lg_attempts` | talaba javobi, to'g'rimi, tartib raqami (`seq`) | faqat egasi |

Yozish faqat `SECURITY DEFINER` funksiyalar orqali (`search_path = ''`), har biri auditda (`linguistics.*`): `lg_save_lecture`, `lg_set_lecture_status`, `lg_delete_lecture`, `lg_save_exercise`, `lg_set_exercise_status`, `lg_delete_exercise`, `lg_exercise_key` (muharrir uchun), `lg_answer` (javob — natija, to'g'ri javob, izoh; mashqqa daqiqasiga ≤ 20 javob), `lg_progress`, `lg_mistakes`. Xato kodlari: `PL001` topilmadi/ruxsat yo'q, `PL002` holat (hint `stale`, `rate`), `22023` maydon (hint — maydon nomi).

Holatlar: `draft → published → (draft | archived)`, `archived → draft`. Tahrirlash faqat qoralamada; bir marta nashr qilingan kontent o'chirilmaydi (arxivlanadi).

**L-2 migratsiyasi:** `supabase/migrations/20261205110000_linguistic_tests.sql` (orqaga qaytarish — `supabase/rollback/20261205110000_linguistic_tests.down.sql`; moslashtirish yoki «faqat sinov» mashqlari bo'lsa, rollback to'xtaydi).

| Jadval | Mazmun | Ko'rish (RLS) |
|---|---|---|
| `lg_tests` | nom, tavsif, maqsad (`practice`, `diagnostic`, `pre`, `post`), vaqt chegarasi (1–300 daq.), holat, reviziya | nashr qilingan — faol foydalanuvchi; hammasi — tahrirlovchi |
| `lg_test_items` | sinov ↔ mashq, tartib (≤ 100) | sinov ko'rinsa |
| `lg_test_attempts` | urinish: holat, boshlanish, muddat (server), ball | faqat egasi |
| `lg_test_answers` | urinish javoblari; `correct` faqat yakunlangach | faqat egasi |

Funksiyalar: `lg_save_test`, `lg_set_test_status`, `lg_delete_test`, `lg_tests_overview`, `lg_start_test` (davom ettirish; pre/post bir marta; soatiga ≤ 10 urinish), `lg_test_attempt` (to'g'ri javob va izoh faqat yakunlangach), `lg_save_test_answer`, `lg_submit_test` (takroriy chaqiruv xavfsiz), `lg_test_stats` (Admin). Vaqt serverda: muddatdan keyin 15 soniya ichida javob qabul qilinadi, keyin urinish saqlangan javoblar bilan o'zi yakunlanadi (sahifa ochilganda yoki ro'yxat yuklanganda). Ochiq sinovdagi mashqqa amaliyotda javob berish bloklanadi (javob oshkor bo'lmasin); sinovda ishlatilayotgan mashqni nashrdan olib bo'lmaydi; urinishi bor sinov qoralamaga qaytmaydi. Sinov natijasi amaliyot mashqlari uchun xatolar daftari va o'zlashtirishga ham yoziladi. Yangi hintlar: `in_test`, `once`, `expired`, `submitted`, `items`, `attempts`.

**Veb:** `/linguistics` (bo'limlar va o'zlashtirish), `/linguistics/[section]` (ma'ruzalar va mashqlar), `/linguistics/lectures/[id]`, `/linguistics/mistakes`, `/linguistics/tests` (+ `/tests/attempts/[id]` — sinov yoki natija), `/linguistics/manage` (+ `/manage/lectures/[id]`, `/manage/exercises/[id]`, `/manage/tests/[id]`, `new`). Kod: `apps/web/src/lib/linguistics/`, `src/components/linguistics/`, `src/app/[locale]/(app)/linguistics/`. Talaba sahifasi mashq izohini so'ramaydi — u faqat javobdan keyin keladi.

## Testlar

| To'plam | Fayl | Natija (lokal) |
|---|---|---|
| Baza (PGlite), L-2 | `supabase/tests/linguistic-tests.test.ts` | 8 / 8 — moslashtirish tekshiruvi, «faqat sinov» yashirinligi, sinov qoralama/nashr qoidalari, urinish oqimi (avtomatik saqlash, kalit yopiq, `in_test`, natija, xatolar daftari), server muddati va 15 s, pre/post bir marta va tezlik chegarasi, holatlar va statistika, to'g'ridan-to'g'ri yozish taqiqi. Mutatsiya tekshiruvi: `in_test`, muddat, kalitni erta ochish, «bir marta» qoidasi olib tashlanganda testlar yiqiladi |
| Baza (PGlite) | `supabase/tests/linguistic-knowledge.test.ts` | 8 / 8 — rollar, nashr, qoralama/o'chirish, reviziya, maydon xatolari, manba belgisi, kalit talabaga yopiq, javob va izoh, xatolar daftari, o'zlashtirish, matn normallash, faol bo'lmagan hisob, tezlik chegarasi, to'g'ridan-to'g'ri yozish taqiqi |
| API huquqlari | `supabase/tests/rls-defaults.test.ts` | L jadvallari va funksiyalari ro'yxatda |
| Veb birlik | `apps/web/tests/unit/linguistics.test.ts` | 19 / 19 — forma tahlili, javob shakli, moslashtirish, sinov formasi, ma'ruza belgilari, xato hintlari; bo'limlar, turlar, auditoriya va sinov maqsadlari migratsiyadagi bilan aynan teng |
| Brauzer | `apps/web/tests/browser/linguistics.spec.ts` | 8 / 8 — L-2: belgili ma'ruza, moslashtirish va «faqat sinov» mashqlari, sinov tuzish va nashr; talaba sinovi (avtomatik saqlash, davom ettirish, natija va izohlar); taymer tugashi, muddati o'tgan urinish, Admin statistikasi va «urinishi bor sinov qoralamaga qaytmaydi»; L-1: Admin tayyorlash va nashr (xato maydonda, kiritilganlar saqlanadi), talaba oqimi (ma'ruza, noto'g'ri/to'g'ri javob, xatolar daftari, o'zlashtirish, izoh javobdan oldin sahifada yo'q), biriktirilgan/biriktirilmagan Expert, funksional audit (4 rol × 13 sahifa, havolalar), 360 px × 4 til (sinovlar, belgili ma'ruza, natija sahifasi bilan), axe |

## Ochiq masalalar (egasi)

- **Mijoz kontenti** (ma'ruzalar, mashqlar va ularning manbasi) — D-61, CLIENT_CONTENT_QUESTIONNAIRE.
- **Milliy sertifikat formatidagi simulyator** — ticket 09. Sinov dvigateli tayyor (vaqt, bir marta, bo'limlar tahlili), lekin rasmiy format (bo'limlar, ball tizimi, yozma qism) egasi tasdiqlamaguncha qo'shilmaydi (D-60, `docs/research/MILLIY_SERTIFIKAT_ONA_TILI_FORMAT.md`). Natija sahifasi «rasmiy emas» deydi.
- **Yozma javob / insho** (ekspert baholashi) — yo'q; alohida qaror.
- **Tadqiqot eksporti** (kirish/chiqish sinovlarini juftlash, CSV) — R moduli bilan birga hal qilinadi.
- **Adaptiv mashq, shaxsiy tavsiyalar** — 4-faza (AI).
- Ma'ruzada diagramma va rasm — yo'q (jadval, ro'yxat, misol bor); kerak bo'lsa alohida qaror.
- **Asosiy bazaga migratsiya** — egasining ruxsati; nomlar (`/linguistics`, `lg_`) — Q-6 doirasida taklif.
