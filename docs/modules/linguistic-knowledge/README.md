# L moduli — Lingvistik bilimlarni mustahkamlash

**Holat:** L-1 (birinchi versiya, egasi tanlovi 2026-12-04) — ishlaydigan dvigatel, imtihon simulyatorisiz. Branch `feat/l-linguistics` (`feat/portfolio-launch` ustida). Migratsiya faqat sinov stekiga qo'llangan; asosiy bazaga — egasining alohida ruxsati bilan.

## Nima qiladi

| Kim | Imkoniyat |
|---|---|
| Talaba (faol hisob) | 8 bo'lim (fonetika, leksikologiya, morfemika, so'z yasalishi, morfologiya, sintaksis, imlo, punktuatsiya); nashr qilingan ma'ruzalarni o'qiydi; mashqqa javob beradi — javobdan keyin to'g'ri javob va izoh; **xatolar daftari** (oxirgi javobi noto'g'ri mashqlar, to'g'ri javobdan keyin chiqadi); bo'lim bo'yicha **o'zlashtirish** (oxirgi javobi to'g'ri mashqlar / nashr qilinganlar) |
| Expert (L moduliga biriktirilgan) | Ma'ruza va mashq **qoralamasini** yaratadi, tahrirlaydi, hech qachon nashr qilinmagan qoralamani o'chiradi; nashr qila olmaydi (D-62) |
| Admin | Hamma narsa + **nashr**, qoralamaga qaytarish, arxivlash, arxivdan qaytarish |

Mashq turlari: bitta to'g'ri javob, bir nechta to'g'ri javob, matnli javob (bir nechta qabul qilinadigan javob; katta-kichik harf, ortiqcha bo'shliq va tutuq belgisi farqi hisobga olinmaydi). Qiyinlik 1–3. **Manba belgisi** har mashqda ko'rsatiladi: rasmiy ochiq material, litsenziyali manba (ikkalasida manba havolasi majburiy), ekspert yozgan, AI yaratgan. AI yoki ekspert savoli «rasmiy» deb belgilanmaydi (MODULE_SPECIFICATIONS, L).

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

**Veb:** `/linguistics` (bo'limlar va o'zlashtirish), `/linguistics/[section]` (ma'ruzalar va mashqlar), `/linguistics/lectures/[id]`, `/linguistics/mistakes`, `/linguistics/manage` (+ `/manage/lectures/[id]`, `/manage/exercises/[id]`, `new`). Kod: `apps/web/src/lib/linguistics/`, `src/components/linguistics/`, `src/app/[locale]/(app)/linguistics/`. Talaba sahifasi mashq izohini so'ramaydi — u faqat javobdan keyin keladi.

## Testlar

| To'plam | Fayl | Natija (lokal) |
|---|---|---|
| Baza (PGlite) | `supabase/tests/linguistic-knowledge.test.ts` | 8 / 8 — rollar, nashr, qoralama/o'chirish, reviziya, maydon xatolari, manba belgisi, kalit talabaga yopiq, javob va izoh, xatolar daftari, o'zlashtirish, matn normallash, faol bo'lmagan hisob, tezlik chegarasi, to'g'ridan-to'g'ri yozish taqiqi |
| API huquqlari | `supabase/tests/rls-defaults.test.ts` | L jadvallari va funksiyalari ro'yxatda |
| Veb birlik | `apps/web/tests/unit/linguistics.test.ts` | 11 / 11 — forma tahlili, javob shakli; bo'limlar va manba turlari migratsiyadagi bilan aynan teng |
| Brauzer | `apps/web/tests/browser/linguistics.spec.ts` | 5 / 5 — Admin tayyorlash va nashr (xato maydonda, kiritilganlar saqlanadi), talaba oqimi (ma'ruza, noto'g'ri/to'g'ri javob, xatolar daftari, o'zlashtirish, izoh javobdan oldin sahifada yo'q), biriktirilgan/biriktirilmagan Expert, funksional audit (4 rol × 8 sahifa, havolalar), 360 px × 4 til, axe |

## Ochiq masalalar (egasi)

- **Mijoz kontenti** (ma'ruzalar, mashqlar va ularning manbasi) — D-61, CLIENT_CONTENT_QUESTIONNAIRE.
- **Milliy sertifikatga tayyorlov / imtihon simulyatori** — ticket 09; format tadqiqot asosida egasi tasdiqlaydi (D-60, `docs/research/MILLIY_SERTIFIKAT_ONA_TILI_FORMAT.md`).
- **Adaptiv mashq, shaxsiy tavsiyalar** — 4-faza (AI).
- Ma'ruzadagi jadval va diagrammalar — hozir matn (xatboshilar); boy format kerak bo'lsa alohida qaror.
- **Asosiy bazaga migratsiya** — egasining ruxsati; nomlar (`/linguistics`, `lg_`) — Q-6 doirasida taklif.
