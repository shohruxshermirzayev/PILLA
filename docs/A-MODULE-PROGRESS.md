# A — Amaliyot moduli: ish jurnali

Branch: `feat/a-practice-portfolio` (asosi: `fix/textarea-hydration` → P + I + L-1 + L-2 + umumiy `Textarea` tuzatishi).
Spetsifikatsiya: [modules/practice-portfolio/SPEC.md](modules/practice-portfolio/SPEC.md). Ish joyi: `/Users/macbook/Dev/PILLA-KOORDINATOR`.

Qoidalar: `main`/`develop` ga merge yo'q, production yo'q, migratsiya faqat PGlite → sinov steki (`pilla_iso`) → asosiy
baza nusxasida repetitsiya → (egasi ruxsati bilan) asosiy lokal baza. Pulli AI yoqilmaydi, kalit taxmin qilinmaydi.

## Holat

| Bosqich | Holat | Dalil |
|---|---|---|
| 1. Spetsifikatsiya | ✅ | `docs/modules/practice-portfolio/SPEC.md`, `CLAUDE-CODE-PROMPT.md` |
| 2. Baza va RLS | ✅ PGlite, iso, mustaqil xavfsizlik ko‘rigi | `supabase/migrations/20261206100000_practice_portfolio.sql`, rollback, 54 test |
| 3. Server qatlami (web) | ✅ | `apps/web/src/lib/practice/*`, `app/api/practice/*`, `practice/actions.ts` |
| 4. Talaba interfeysi | ✅ | `/practice`, `/practice/[id]` (9 bo'lim), `/practice/[id]/print` |
| 5. Rahbar / Admin interfeysi | ✅ | `/practice/review`, `/practice/manage`, `/practice/manage/periods/[id]`, `/practice/stats` + CSV |
| 6. Tarjimalar (4 til) | ✅ | `Practice` bo'limi, 614 kalit × 4 til, `i18n:check` o'tdi |
| 7. Brauzer testlari, 360 px, axe | ✅ lokal (iso) | `tests/browser/practice.spec.ts` — 1 to'liq oqim, 42 s |
| 8. Lokal preview integratsiyasi | ✅ lokal (push kutilmoqda) | asosiy lokal baza + `preview/p-i-local` (lokal), `localhost:3000` brauzerda |
| 9. CI | ⏳ | — |

## 2. Baza (2026-12-05)

- 17 jadval (`public.pp_*`) + 2 yopiq jadval (`private.pp_settings`, `private.pp_uploads`), yopiq bucket `practice-files`.
- API rollariga faqat `SELECT` (RLS); yozish — 40 ta `pp_*` funksiyasi (SECURITY DEFINER, `search_path=''`), xatolar kod bilan
  (PL001 topilmadi, PL002+hint holat, PL003 o'z ishi, 22023+hint maydon). Hamma yozuvda `revision` (eski oynadan yozib bo'lmaydi).
- Ko'rinish: talaba — faqat o'zi (TOTP yoqilgan bo'lsa aal2); rahbar — biriktirishda belgilangan VA `practice_portfolio`
  bo'yicha biriktirilgan Expert (biriktirish bekor qilinsa darhol yo'qoladi); Admin — `practice.review/all`. Qoralamalar
  faqat talabaga ko'rinadi.
- Fayllar: L-2 ishonch chegarasi (server tekshiradi → `pp_register_upload` faqat service_role → `pp_add_file` talaba nomidan).
  Voyaga yetmaganlar belgisi qo'yilmagan fayl rahbarga ko'rinmaydi; rahbar faylni yopadi, faqat Admin ochadi. Video alohida
  yoqiladi (standart — o'chiq). Yuborilgan ishga biriktirilgan fayl olib tashlanmaydi.
- Baho: 9 mezonli `practice-core` to'plami **AI qoralamasi** sifatida (status `draft`) — Admin ekspert xulosasi (≥ 40 belgi)
  bilan tasdiqlamaguncha ishlatilmaydi. Rahbar baholaydi → yuboradi → Admin tasdiqlaydi yoki sabab bilan qaytaradi.
  Tasdiqlash uchun yakuniy hisobot qabul qilingan bo'lishi shart; tasdiqlangan baho o'zgarmaydi, amaliyot yakunlanadi.
- AI: `pp_ai_feedback` (faqat service_role yozadi, `official = false` CHECK bilan, o'zgarmaydi). AI ulanmagan — modul to'liq ishlaydi.
- Tarix: `pp_events` (faqat qo'shiladi) + `audit_logs` (muhim amallar, eksport).

### Testlar

| To'plam | Natija |
|---|---|
| `supabase/tests/practice-portfolio.test.ts` (PGlite) | 54/54 |
| Supabase to'liq to'plami (PGlite) | 732 o'tdi, 31 o'tkazib yuborildi (avval 677) |
| `rls-defaults`, `test-account-cleanup` | yangilandi (A huquqlari ro'yxati, sinov hisoblarini tozalash + Storage) |
| iso stekiga qo'llash | ✅ (rollback → qayta qo'llash, 79 funksiya) |

CI chegaralari: Supabase PGlite 677 → 732, haqiqiy Supabase 708 → 763.

### Mustaqil xavfsizlik ko'rigi (2026-12-05)

Alohida agent migratsiyani hujumchi ko'zi bilan tekshirdi. Tasdiqlangan topilmalar va yechimlar:

| Topilma | Yechim |
|---|---|
| Talaba tasdiqlanmagan bahoni `pp_events` (foiz) va baho izohlari orqali bilardi | `pp_event_visible`: baho yozuvlari talabaga tasdiqdan keyin; tarixda foiz yo'q; izoh siyosati va `pp_my_export` shu qoidada |
| Rahbar yopiq (voyaga yetmaganlar) fayl nomini tarixdan o'qirdi | tarixda fayl nomi yo'q; fayl yozuvlari faqat `pp_can_see_file` bo'lsa; qoralama yaratish yozuvlari rahbarga ko'rinmaydi |
| Bitta Admin bahoni qo'yib, o'zi tasdiqlay olardi | `pp_confirm_assessment`: baholovchi o'zi tasdiqlamaydi (PL003) |
| Qaytarilgan topshiriq urinishini qayta yuborish/fayl o'zgartirish mumkin edi | qaytarilgan urinish — tarix (`history`), tuzatish faqat yangi urinishda |
| Yopilgan faylni olib tashlab qayta yuklash | shu amaliyotda yopilgan xesh qayta qo'shilmaydi (`hidden`) |
| Qoralama ishlar ilovalari rahbarga ko'rinardi | `pp_attachments` siyosati ish holatini ham tekshiradi (`pp_work_visible`) |
| Yakunlangan biriktirishni qayta ochish | `completed` — yakuniy; arxiv davr o'zgarmaydi |
| Kartochka qoralama davrni ko'rsatardi | kartochka va `pp_enrollments` siyosati `pp_can_see_period` bilan |
| `pp_register_upload` begona amaliyot papkasiga; AI fikri begona ishga; mezonlar qoralamasi har qanday Expert'ga | yo'l egasi tekshiriladi; AI nishoni shu amaliyotdan; qoralama — faqat amaliyot Expert'i va Admin |

Qabul qilingan (o'zgarishsiz): statistikani ko'rish audit qilinmaydi, faqat CSV eksport (`p_export = true`, server marshruti har doim beradi).
Rahbar «voyaga yetmaganlar yo'q» deb belgilangan biriktirilmagan faylni ko'radi — bu talabaning ongli ulashishi.

## Topilgan muammolar va yechimlar

| Muammo | Yechim |
|---|---|
| Storage `delete ... where` SELECT siyosatini ham qo'llaydi: olib tashlangan faylni yuklagan o'chira olmasdi | `practice_files_select` ga `pp_object_deletable` qo'shildi |
| Rollback: `pp_require_writer` jadval qator turini qaytaradi — jadval o'chmasdi | rollback'da funksiya jadvaldan oldin o'chiriladi |
| P testidagi `textarea` gidratatsiya nosozligi (CI run 188, 192, 193) | umumiy `Textarea` (`fix/textarea-hydration`, CI run 194: brauzer 96/96) |
| CI run 194: «Supabase PostgreSQL tekshiruvi» ishidagi eski 42 API testi yiqildi (veb o'zgarishiga aloqasi yo'q, run 193 da o'tgan) | ikkinchi namuna: `feat/project-learning` shu commit bilan qayta ishga tushirildi |

## Keyingi qadamlar

1. Server qatlami: `apps/web/src/lib/practice/*` (seans, xatolar, fayl yuklash/yuklab olish, CSV eksport, shaxsiy eksport).
2. Sahifalar: talaba (bosh sahifa, kundalik, darslar, topshiriqlar, fayllar, portfolio, hisobot), ko'rib chiqish, boshqaruv, statistika.
3. Tarjimalar, brauzer testlari, mustaqil xavfsizlik ko'rigi, CI, lokal preview.

## 3–7. Veb qatlam (2026-12-05)

- Commitlar: `12bf65b` (veb qatlam, tarjimalar, 20 unit test), keyingi commit (brauzer testi va u topgan 3 tuzatish).
- Brauzer testi topgan va tuzatilgan xatolar:
  1. «Saqlash va yuborish» (kundalik): yuborish sharti bajarilmasa ham qoralama yaratilardi → qayta urinishda o'sha kunga
     ikkinchi yozuv. Endi shart saqlashdan oldin tekshiriladi, xato maydon nomi bilan.
  2. Gidratatsiyagacha forma tugmalari va fayl tanlash ishlardi (forma GET bilan ketib matn manzilga tushardi; fayl jim
     yo'qolardi). Endi gidratatsiyagacha o'chiq (umumiy `useHydrated`).
  3. `pp_stats` `stable` edi, eksportda audit yozadi → PostgREST o'qish tranzaksiyasida 25006 (CSV 503). Endi `volatile`;
     PGlite testida tekshiruv qo'shildi. Migratsiya iso stekiga qayta qo'llandi.
- Unit testlar topgan: `task_saved` hodisasi va `task` nishoni tarjimasi yo'q edi — qo'shildi.

| To'plam | Natija |
|---|---|
| Supabase PGlite | 732 o'tdi (31 o'tkazib yuborildi) |
| Veb unit | 418 (+20 `practice.test.ts`: baza bilan moslik, imzo, CSV, xato kodlari, foiz) |
| Veb e2e | 61 |
| Brauzer `practice.spec.ts` (iso) | 1/1 — Admin → talaba → rahbar → Admin, begona, CSV, axe, 360 px × 4 til |

CI chegaralari: veb unit 398 → 418, brauzer 96 → 97.

## 8. Lokal preview (2026-12-05)

- Zaxira: `~/Dev/PILLA-backups/2026-12-05-1638-before-a-merge/pilla.dump` (109 jadval ma'lumoti, o'qiladigan arxiv).
- Repetitsiya (asosiy baza nusxasi iso stekida, `pp/rehearse.sh`): qo'llash xatosiz; RLS 17/17, 17 siyosat; API yozish
  huquqi 0; `anon` funksiyasi 0; bucket yopiq; mezonlar `draft`; video o'chiq; `pp_` dan tashqari qatorlar o'zgarmagan;
  rollback → sxema va qatorlar boshlang'ich bilan bir xil; qayta qo'llash xatosiz.
- Asosiy lokal bazaga (`pilla`, 54322) qo'llandi: 0 xato, `schema_migrations` ga `20261206100000` yozildi. Production — yo'q.
- `preview/p-i-local` ga LOKAL merge: `357f0fb` (+ `b8516fd` auth testi). GitHub'ga push — egasi ruxsati bilan.
- `localhost:3000` brauzer tekshiruvi (`pp/verify-main.mjs`, faqat «FAQAT SINOV» hisoblari va ma'lumotlari): Admin davr
  yaratdi, topshiriq qo'shdi, talabani rahbar bilan biriktirdi, davrni ochdi; talaba kundalik, PDF, hisobot yubordi;
  rahbar navbatda ko'rdi va tasdiqladi; baho bo'limi mezonlar tasdiqlanmagani uchun yopiq (to'g'ri — AI qoralamani
  kafedra tasdiqlaydi); rahbar Admin sahifasiga kira olmaydi; hisob, P, I, L-1, L-2, A sahifalari va Admin paneli
  ochiladi; 360 px × 4 til — gorizontal aylanish yo'q; brauzer konsolida xato yo'q. Skrinshotlar: `pp/main-shots/`.
- CI run 199: bitta mavjud test (`auth.spec.ts`) «Tez orada» belgisini kutgan — A qo'shilgach hamma modul ochiq.
  Test yangilandi (`ee41a80`): beshala modulning «Ochish» havolasi va belgi yo'qligi tekshiriladi.

## Veb qatlam mustaqil xavfsizlik ko'rigi (2026-12-05)

Alohida agent API yo'llari, server amallari va Storage oqimini hujumchi ko'zi bilan tekshirdi. Critical/High/Medium yo'q.
Low topilmalar tuzatildi (`da545ab`):

| Topilma | Yechim |
|---|---|
| `pp_my_export` qoralama davrdagi biriktirishni (nom, joy, murabbiy) talabaga berardi | `p.status <> 'draft'`; PGlite testi |
| Audit yozadigan GET (`/api/practice/export`, CSV) begona saytdan ochilsa soxta «eksport» yozuvi | `Sec-Fetch-Site: cross-site` → 403; unit test |
| Hujjat chegarasi (20 MiB) fayl Storage'ga yozilgandan keyin tekshirilardi; sozlama 50 MiB bucket chegarasidan oshardi | `pp_can_upload(p_size)` yozishdan oldin; sozlama ≤ 50 MiB (jadval va `pp_set_settings`); testlar |
| Katta harfli UUID yo'li yetim obyekt qoldirardi | yo'l kichik harfda |
| Har qanday 22023 «juda katta» deb ko'rsatilardi | hint bo'yicha (`fileName`, `file`) |

Qabul qilingan (ma'lumot uchun): yuklab olishlar auditga yozilmaydi (L-2 dan farqli); Office fayllari faqat ZIP imzosi bilan
tekshiriladi (ilova sifatida `nosniff` bilan beriladi); mp4 uchun Range so'rovi yo'q (Safari'da video o'ynashi mumkin emas).
Asosiy lokal bazaga o'zgargan ta'riflar nuqtali yangilash bilan qo'llandi (`pp/patch-web-review.sql`, migratsiya fayli bilan bir xil).
CI chegarasi: veb unit 419.

## 9. Yakuniy tekshiruv (2026-12-05)

- iso stekida migratsiya veb ko'rigi tuzatishlari bilan qayta qo'llandi (`pp_can_upload(uuid, boolean, bigint)`).
  Brauzer: `practice.spec.ts`, `projects.spec.ts` (L-2), `auth.spec.ts` — 15/15 o'tdi.
- CI run 200 dagi axe `document-title` beqarorligi: sarlavha `refresh()` dan keyin oqim bilan keladi; axe tekshiruvi
  sarlavhani 5 soniyagacha kutadi (`42f420c`). Sarlavha haqiqatan yo'q bo'lsa test baribir yiqiladi.
- `preview/p-i-local` ga LOKAL merge: `3495991`. Asosiy lokal baza migratsiya fayliga mos (`p_size`, `pp_stats` volatile).
  `localhost:3000` da `pp/verify-main.mjs` qayta o'tdi: Admin → talaba (kundalik, PDF, hisobot) → rahbar → talaba;
  P, I, L-1, L-2, A sahifalari; begona saytdan eksport → 403; 360 px × 4 til.
- CI run 201 ✅ (`42f420c`): barcha joblar, jumladan haqiqiy Supabase va brauzer testlari.
