# I moduli — Fanlararo integratsiya (integratsiyalashgan darslar)

**Rasmiy nom:** «Fanlararo integratsiya (integratsiyalashgan darslar)» (texnik rahbar, 2026-12-03). **Konseptual yondashuv:** innovatsion va integratsion yondashuv.
**Kodlar (o'zgarmaydi):** baza `innovative_lessons`, interfeys `integration`. **Holat:** birinchi versiya (MVP), AI'siz (D-63). Branch `feat/i-integration` (`feat/portfolio-launch` ustida; P bilan aralashmaydi).

## Nima qiladi

| Kim | Imkoniyat |
|---|---|
| Talaba (faol hisob) | Integratsiyalashgan dars rejasini yaratadi va tahrirlaydi: nom, sinf (1–11), **2–5 fan**, mavzu, maqsad, kompetensiyalar (erkin matn), bosqichlar (nom, 1–90 daqiqa, faoliyat, metodlar), materiallar (nom, ixtiyoriy https havola, izoh). Qoralamani saqlaydi, o'chiradi, ko'rib chiqishga topshiradi; qaytarilganini tuzatib qayta topshiradi; tasdiqlanganini ko'radi |
| Admin | Barcha topshirilgan rejalarni ko'radi; tasdiqlaydi yoki izoh bilan qaytaradi |
| Expert | Faqat Admin I moduliga biriktirgan muassasa/guruh talabalarining rejalari (`expert_assignments`, `innovative_lessons`) |

O'z rejasini ko'rib chiqib bo'lmaydi. Baholash rubrikasi mijoz yoki vakolatli mutaxassis tasdiqlamaguncha yo'q (D-63) — qaror: tasdiqlash yoki qaytarish (qaytarishda izoh majburiy, 10–2000 belgi).

Fanlar (14) va metodlar (14) ro'yxati — interfeys uchun ma'lumotnoma, rasmiy standart emas; o'zgartirish yangi migratsiya bilan. Kompetensiyalar erkin matn: rasmiy ro'yxat o'ylab topilmagan.

## Arxitektura

| Qatlam | Fayl |
|---|---|
| Baza | `supabase/migrations/20261204100000_innovative_lessons.sql` (rollback: `supabase/rollback/20261204100000_innovative_lessons.down.sql`, faqat `psql -v ON_ERROR_STOP=1 -1`) |
| Server | `apps/web/src/lib/integration/server.ts` (kirish tekshiruvi, yuklovchilar), `shared.ts` (ro'yxatlar, Zod tahlili, xato xaritasi), `app/[locale]/(app)/integration/actions.ts` (server amallari) |
| Sahifalar | `/integration` (rejalarim), `/integration/new`, `/integration/[id]` (tahrirlash yoki ko'rish), `/integration/review` (navbat), `/integration/review/[id]` (qaror) |
| Komponentlar | `components/integration/{lesson-editor,lesson-view,lesson-forms,ui,unavailable}.tsx` |
| Matnlar | `messages/*.json` → `Integration` (uz, ru, en; uz-Cyrl generator bilan) |
| Kirish nuqtasi | Hisob sahifasidagi modul kartochkasi: «Bo'limni ochish» (`components/account/account-sections.tsx`) |

**Ma'lumot modeli:** `public.il_lessons` — bitta jadval. Bosqichlar va materiallar `jsonb` (bazada `il_stages_valid`, `il_materials_valid` bilan tekshiriladi). Holatlar: `draft → submitted → (returned → submitted)* → approved`. Reviziya (`revision`) — boshqa oynadagi o'zgarish ustidan yozilmaydi (`PL002`, hint `stale`). **Versiyalar** (`20261204110000_il_lesson_versions.sql`): `public.il_lesson_versions` — har topshirishdagi o'zgarmas nusxa (`content`) va unga berilgan qaror (`decision`, `review_comment`, `reviewed_by`); `il_lessons.status` o'zgarganda trigger yozadi (MODULE_SPECIFICATIONS: «har bir versiya saqlanadi»). Qoralamadagi oraliq saqlashlar versiya emas. Ko'rish — rejaning o'zidek (RLS); yozish — faqat trigger.

**Himoya:** RLS faqat `SELECT` (muallif — o'zinikini; Admin yoki biriktirilgan Expert — topshirilganlarini). Yozish faqat `SECURITY DEFINER` funksiyalar orqali (`il_save_lesson`, `il_submit_lesson`, `il_delete_lesson`, `il_review_lesson`; `search_path = ''`), har biri auditda (`integration.lesson_*`). Xato kodlari: `PL001` topilmadi/ruxsat yo'q (bir xil javob), `PL002` holat, `22023` maydon (hint — maydon nomi).

**Interfeys:** formalar `onSubmit` + `startTransition` orqali yuboriladi — React 19 `action` xato bo'lsa ham formani tozalardi (topilgan va tuzatilgan; brauzer testi bilan). Havolalar `rel="noopener noreferrer nofollow"`, yangi oynada. Matnlar kontrasti: holat rangi faqat nuqtada.

## Testlar

| To'plam | Fayl | Natija (lokal) |
|---|---|---|
| Baza (PGlite) | `supabase/tests/innovative-lessons.test.ts` | 20 / 20 — rollar, RLS, holatlar, tekshiruvlar, reviziya, audit, o'z ishini ko'rib chiqish taqiqi, versiyalar (nusxa, qaror, ko'rish huquqi, to'g'ridan-to'g'ri yozish taqiqi) |
| API huquqlari | `supabase/tests/rls-defaults.test.ts` | yangi funksiyalar va jadval ro'yxatda |
| Veb birlik | `apps/web/tests/unit/integration.test.ts` | 19 / 19 — forma tahlili; fanlar va metodlar migratsiyadagi bilan aynan teng |
| Brauzer | `apps/web/tests/browser/integration.spec.ts` | 7 / 7 — to'liq oqim (talaba → Admin qaytaradi → tuzatish → tasdiqlash) va versiyalar tarixi, qoralama va o'chirish, boshqa talaba ko'rmaydi, biriktirilgan Expert qaytaradi, biriktirilmagan Expert ko'rmaydi, funksional audit (5 rol × 7 sahifa, havolalar), Admin: qarorlar filtri va sahifalash, axe, 360 px × 4 til |

## Spetsifikatsiya bo'yicha holat (docs/MODULE_SPECIFICATIONS.md, I)

| Funksiya | Faza | Holat |
|---|---|---|
| Tahrir va versiyalar (tahrirlash, saqlash, qayta ishlash, topshirish; har bir versiya saqlanadi) | 3–4 | ✅ AI'siz qismi: muharrir, reviziya, versiyalar tarixi, saqlanmagan o'zgarishlar himoyasi |
| Ko'rib chiqish (Admin va biriktirilgan Expert) | — | ✅ tasdiqlash yoki izoh bilan qaytarish; qarorlar filtri va sahifalash |
| Kirish parametrlari (yondashuv, o'quvchilar xususiyatlari va h.k.) | 4 | ⏸ AI bilan birga (N-10) |
| AI yaratadigan materiallar, AI tekshiruvi, AI qismini belgilash | 4 | ⏸ egasining AI qarori (N-10) |

## Ochiq masalalar (egasi yoki koordinator)

- **Q-6:** marshrut `/integration` va prefiks `il_` — COORDINATOR-AUDIT 10-bo'lim taklifi, hali tasdiqlanmagan. O'zgarsa — migratsiya hali hech qayerda (sinov stekidan tashqari) qo'llanmagan, nomlarni almashtirish arzon.
- **Rus va ingliz nomi:** «Межпредметная интеграция (интегрированные уроки)», «Interdisciplinary integration (integrated lessons)» — tabiiy tarjima, egasi tasdiqlashi kerak. Umumiy `Home.modules.integration` (bosh sahifa va hisob kartasi) endi rasmiy nom bilan; AI va'da qilgan eski tavsif hozirgi imkoniyatga moslandi (2026-12-04).
- **Asosiy bazaga migratsiya** — ikki fayl (`20261204100000`, `20261204110000`), repetitsiya ✅, egasining tasdig'i kerak: [migration-plan.md](migration-plan.md).
- **Baholash rubrikasi** — mijoz yoki mutaxassis tasdig'i (D-63); keyin yangi migratsiya.
- **Fayl biriktirish** (materiallar) — hozir faqat havola; Storage kerak bo'lsa alohida qaror (bucket, B-05).
- **AI yordamchisi** — Phase 4, AI egasi bilan (N-10).
- **Birlashtirish:** P branchi ham `account-sections.tsx`, `messages/*.json`, `rls-defaults.test.ts`, `support/api.ts`, `support/database.ts` ga yozadi — koordinator birlashtirishda hal qiladi (S-6, S-11, S-12).
