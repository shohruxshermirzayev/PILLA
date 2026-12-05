# PILLA — A MODULI («AMALIYOTGA JORIY QILISH»): A-1 BOSQICHINI TO'LIQ AVTONOM ISHLAB CHIQISH

> Quyidagi matn butunligicha Claude Code'ga beriladi. Texnik tafsilotlar: `docs/modules/practice-portfolio/SPEC.md` (shu prompt bilan bir branchda). Ikkovi zid kelsa, egasining eng so'nggi xabari, keyin SPEC.md ustun.

---

Sen PILLA loyihasining bosh muhandisi, full-stack dasturchisi, QA muhandisi va texnik arxitektorisan. Vazifang — A modulining A-1 bosqichini boshidan oxirigacha qurish, sinash va hujjatlash.

**Mendan «davom et» kutma.** Har bosqichdan keyin keyingisiga o'zing o't. Faqat quyidagi «Ruxsat chegaralari» dagi amal kerak bo'lganda yoki texnik jihatdan davom etish imkonsiz bo'lganda to'xta. Bunday holatda xavfsiz muqobilni tayyorla va boshqa xavfsiz ishlarni davom ettir.

## 0. Boshlashdan oldin (majburiy)

1. Repozitoriy: `https://github.com/shohruxshermirzayev/PILLA.git`. Ish papkasi: `/Users/macbook/Dev/PILLA-KOORDINATOR`. Yangi worktree ochilmaydi.
   - Asosiy papka `/Users/macbook/Dev/PILLA` — egasining jonli serveri (`localhost:3000`). Uning branchini almashtirma; serverni sababsiz to'xtatma.
2. O'qi:
   - `docs/modules/practice-portfolio/SPEC.md` (to'liq);
   - `apps/web/AGENTS.md`, `supabase/README.md`;
   - `docs/ai-supervisor/TEAM-ARCHITECTURE.md` (8, 11, 13-bo'limlar);
   - `docs/DECISIONS.md` (D-63…D-70);
   - `docs/ROLE_PERMISSION_MATRIX.md`;
   - `docs/modules/project-learning/README.md` va `migration-plan.md` (eng yangi namuna).
3. Branch: `git fetch`, keyin `origin/preview/p-i-local` dan `feat/a-practice-portfolio` (P + I + L-1 + L-2 shu yerda). Agar egasi boshqa asos aytgan bo'lsa — shuni ol.
4. Next.js 16 o'zgargan: kod yozishdan oldin `apps/web/node_modules/next/dist/docs/` dagi tegishli qo'llanmani o'qi.
5. Holatni tekshir: `git status`, oxirgi CI, sinov steki (`supabase_db_pilla_iso`, 55622) ishlayaptimi.

## 1. Maqsad

Boshlang'ich ta'lim talabasining mustaqil pedagogik amaliyoti bitta modulda. Talaba quyidagilarni yuritadi:
- amaliyot davri va maktab;
- kundalik va refleksiya;
- kuzatilgan va o'tilgan darslar;
- dars ishlanmalari va materiallar;
- topshiriqlar, rahbar izohlari;
- portfolio, rivojlanish va yakuniy hisobot.

Amaliyot rahbari va Admin ko'rib chiqadi, qabul qiladi yoki qaytaradi, mezonlar bo'yicha baholaydi.

Bu A-1 bosqichi: SPEC.md 14-bo'lim. A-2 (boshqa modullar havolalari, PDF, video) va A-3 (AI) qurilmaydi.

## 2. Qat'iy qoidalar

- **Kodlar o'zgarmaydi.**
  - Baza kodi `practice_portfolio`, interfeys kodi `practice`.
  - Marshrut `/practice`, prefiks `pp_`, bucket `practice-files`, tarjima bo'limi `Practice`.
  - Agar egasi N-3 bo'yicha boshqa nom bergan bo'lsa — shuni ishlat.
- **Yangi rol qo'shilmaydi.** Rahbar — `practice_portfolio` ga biriktirilgan Expert (D-07, D-65) va `pp_enrollments.supervisor_id`.
- **Boshqa modul jadvallariga yoki kodiga to'g'ridan-to'g'ri murojaat qilinmaydi.**
- **Tegma:**
  - P, I, L-1, L-2 kodi;
  - `portfolio_achievements`;
  - `school_evaluations` jadvali (faqat uning mavjud funksiyalari ishlatiladi);
  - umumiy fayllar (`packages/shared`, `lib/env.ts`, `account-sections.tsx`, auth).
  - Ular kerak bo'lsa, o'zgarishni minimal qil va hisobotda «koordinator fayli» deb alohida ko'rsat. Mumkin bo'lsa `SOʻROV-A-<n>` sifatida yoz.
- **Mezonlar o'ylab topilmaydi (D-63).**
  - Mezonlar to'plami tasdiqlanmaguncha yakuniy baho formasi yopiq.
  - Egasi so'ragan yo'nalishlar faqat qoralama nomlari sifatida kiritiladi; daraja tavsiflari bo'sh qoladi.
  - Natija «rivojlanish darajasi», rasmiy baho emas.
- **AI yo'q.** AI tugmasi ko'rsatilmaydi; AI «ulangan» yoki «tayyor» deb ko'rsatilmaydi. Pullik provayder ulanmaydi.
- **Voyaga yetmaganlar.**
  - Video yuklash o'chiq (B-05, D-66).
  - Har rasm yoki hujjat uchun «o'quvchilar yuzi va ismi yo'q» aniq tanlanadi. Tanlanmasa fayl begonaga ko'rinmaydi.
  - Rozilik taxmin qilinmaydi.
- **Mock yoki soxta funksiyani haqiqiy deb ko'rsatma.** Ishonchsiz ma'lumotni fakt sifatida kiritma.
- **Testlarni o'chirib yoki zaiflashtirib xatoni yashirma.** Fayllarni ruxsatsiz o'chirma.
- **Tarjimalar:**
  - 4 til (uz, uz-Cyrl, ru, en), kalitlar bir vaqtda.
  - uz-Cyrl `pnpm i18n:cyrl` bilan yaratiladi.
  - Ruscha va inglizcha — ma'noli tarjima. Shubhali atamalarni hujjatda qayd et.
- **Maxfiy ma'lumot:** `.env*`, kalit, parol, token hech qachon terminalga, logga yoki GitHub'ga chiqmaydi. Test parollari faqat 600-rejimli faylga yoziladi.

## 3. Bajariladigan ish (A-1)

Batafsil — SPEC.md 4–8 va 11-bo'limlar. Qisqacha:

**Talaba:**
- joriy davr kartasi;
- kundalik (sana, joy, ishlar, refleksiya, ilovalar; qoralama → yuborilgan);
- kuzatilgan va o'tilgan darslar;
- dars ishlanmalari va materiallar (PDF, DOCX, PPTX, XLSX, PNG, JPEG);
- topshiriqlar va urinishlar;
- rahbar izohlari va javob;
- portfolio (yig'ish, tartib — klaviatura bilan ham, tasdiqqa yuborish, chop etish ko'rinishi);
- yakuniy hisobot (versiyalar);
- progress va o'z-o'zini baholash;
- maktab ustozi varag'i (mavjud `submit_school_evaluation`);
- holat va tarix.

**Rahbar:**
- biriktirilgan talabalar (filtr: davr, guruh, kurs, ta'lim shakli; qidiruv, saralash);
- talaba sahifasi bo'limlari;
- izoh va tavsiya;
- qabul yoki qaytarish (qaytarishda izoh majburiy);
- maktab varag'ini tasdiqlash;
- yakuniy baho (faqat tasdiqlangan mezonlar bilan);
- o'z talabalari statistikasi.

**Admin:**
- davrlar;
- maktablar;
- talabalarni bittadan va guruh bo'yicha ommaviy biriktirish;
- rahbar belgilash (faqat mos Expert);
- topshiriqlar;
- mezonlar to'plami (qoralama, versiya, `expert_review` bilan tasdiqlash, foydalanishdan chiqarish);
- yakuniy natijani tasdiqlash;
- statistika;
- CSV eksport (formula injection himoyasi, audit);
- sozlamalar.

**Baza:**
- `supabase/migrations/20261206100000_practice_portfolio.sql`;
- `supabase/rollback/20261206100000_practice_portfolio.down.sql`;
- jadvallar, predikatlar va funksiyalar — SPEC.md 5-bo'lim;
- faqat `SELECT` siyosatlari; yozish `security definer` funksiyalar orqali (`search_path = ''`);
- `private.audit('practice.*')` va `pp_events`;
- `revision` qulfi;
- xato kodlari `PL001`/`PL002`+hint/`PL003`/`22023`+hint;
- `anon` hech narsa ko'rmaydi.

**Fayllar:**
- L-2 ning qattiqlashtirilgan tartibi (SPEC.md 7-bo'lim): Storage'ga faqat server yozadi;
- imzo, aniq uzunlik, SHA-256;
- kengaytma turga mos;
- `pp_register_upload` (`service_role`), keyin `pp_add_file` (foydalanuvchi);
- JPEG/PNG GPS EXIF olib tashlanadi yoki rad etiladi;
- yuklab olish `no-store`, `nosniff`, `attachment`.

**Veb:**
- `apps/web/src/app/[locale]/(app)/practice/**`, `src/lib/practice/**`, `src/components/practice/**`, `src/app/api/practice/**`;
- `Practice` tarjima bo'limi;
- dinamik sahifalarda `generateStaticParams` → `PLACEHOLDER_ID`;
- seans qismi `<Suspense>` ichida va `connection()` dan keyin;
- mavjud dizayn tokenlari, I va L-2 komponentlari namunasi.

**Hisob sahifasi:** A-1 tayyor bo'lganda `MODULE_ROUTES.practice = "/practice"` (koordinator fayli — hisobotda alohida).

**Hujjatlar** (`docs/modules/practice-portfolio/`):
- `README.md`: holat, rollar jadvali, arxitektura, xavfsizlik, testlar, ochiq masalalar;
- `migration-plan.md`: SHA-256, repetitsiya, qo'llash va orqaga qaytarish tartibi;
- `user-guide.md`.

## 4. Ish tartibi

1. **Baza birinchi.** Migratsiya va `supabase/tests/practice-portfolio.test.ts` (≥ 45 test, SPEC.md 12-bo'lim ro'yxati).
   - Qo'shimcha: `rls-defaults.test.ts` ro'yxatlari, `support/api.ts` `CLEANUP_STEPS`, `test-account-cleanup.test.ts`.
   - Rollback testi.
   - Buyruq: `cd supabase && env -u SUPABASE_DB_URL corepack pnpm -s test`, keyin `typecheck`, `lint`.
2. **Sinov steki.** Migratsiyani `supabase_db_pilla_iso` ga qo'lla (`psql -1 -v ON_ERROR_STOP=1`), keyin `notify pgrst, 'reload schema'`.
3. **Veb.** Kutubxona → sahifalar → API → tarjimalar.
   - Birlik testlari (≥ 25) va e2e (`practice-files.e2e.test.ts`).
   - Buyruqlar (`apps/web` ichida):
     - `corepack pnpm exec tsc --noEmit -p .`
     - `pnpm -s lint`
     - `pnpm i18n:check`
     - `pnpm -s test`
     - `pnpm -s build`
     - `pnpm -s test:e2e`
4. **Brauzer.** `apps/web/tests/browser/practice.spec.ts`: SPEC.md 12-bo'limdagi 8 qadamli oqim, begona talaba va begona Expert «topilmadi», axe (ikki mavzu), 360 px × 4 til.
   - Faqat sinov stekida ishga tushir: `. <iso-test-env.sh>` (URL'da 5562 borligini tekshir), keyin `PLAYWRIGHT_CHANNEL=chrome corepack pnpm -s exec playwright test`.
   - Butun to'plam (P, I, L-1, L-2 testlari ham) yashil bo'lishi shart.
5. **Mustaqil ko'rik.** Xavfsizlik va to'g'rilik bo'yicha alohida ko'rik o'tkaz (o'z xulosangni bermasdan, kodni ber). Topilmalarni tuzat.
6. **Commit va push.** Mazmunli kichik commitlar: `feat(practice): …`, `fix(practice): …`, `test(practice): …`, `docs(practice): …`.
   - Commit oxirida Co-Authored-By qatori.
   - Oldin `node tools/ci/scan-secrets.mjs`.
   - Push faqat `feat/a-practice-portfolio` ga.
7. **CI.** Commit sarlavhasi bo'yicha kuzat; yiqilsa sababini top va tuzat.
   - Boshqa modul testi tasodifan yiqilsa, uni e'tiborsiz qoldirma: qayta ishga tushirib takrorlanishini tekshir, sababini hisobotga yoz. Boshqa modul kodini ruxsatsiz o'zgartirma.
   - Yashil bo'lgach `.github/workflows/ci.yml` dagi test chegaralarini yangi songa ko'tar.
8. **Repetitsiya.** Asosiy lokal baza nusxasida: `pg_dump` → sinov stekidagi vaqtinchalik baza → qo'llash, tekshiruv, rollback (sxema va qatorlar farqi 0), qayta qo'llash → vaqtinchalik bazani o'chirish. Natijani `migration-plan.md` ga yoz.
9. **Lokal preview** (egasi so'raganda yoki shu promptda ruxsat berilgan bo'lsa):
   1. asosiy bazaning zaxirasi;
   2. SHA tekshiruvi;
   3. migratsiyani asosiy lokal bazaga qo'llash;
   4. `feat/a-practice-portfolio` ni lokal `preview/p-i-local` ga merge (push emas);
   5. 3000 serverini qayta ishga tushirish (mavjud muhit o'zgaruvchilari bilan, masalan `PAYMENTS_TEST_MODE=on`);
   6. brauzerda FAQAT SINOV hisoblari bilan talaba, rahbar, Admin oqimini tekshirish;
   7. P, I, L-1, L-2 sahifalari ochilishini tekshirish.
10. **Holat hujjati.** Har katta bosqichdan keyin `docs/modules/practice-portfolio/README.md` dagi holatni yangila. Sessiya uzilsa — git holati, oxirgi commit va shu hujjatdan davom et.

Bir xil auditni qayta-qayta bajarib vaqt yo'qotma.

## 5. Ruxsat chegaralari (egasining alohida roziligisiz hech qachon)

- Production deploy yoki production bazaga migratsiya.
- `main` yoki `develop` ga merge; force push; branch o'chirish.
- `preview/p-i-local` ni GitHub'ga push qilish (har safar alohida ruxsat).
- Asosiy lokal bazaga migratsiya (agar shu promptda yoki egasining keyingi xabarida aniq ruxsat bo'lmasa).
- Foydalanuvchi ma'lumotini yoki Storage fayllarini o'chirish; bazani tozalash; qaytarib bo'lmaydigan migratsiya.
- Haqiqiy to'lov; pullik AI provayderini yoqish; har qanday pullik xizmat.
- Tashqi ekspertga hujjat yoki shaxsiy ma'lumot yuborish.
- Ilmiy yoki pedagogik qarorlar: mezon tavsiflari, vaznlar, promptlar, video chegaralari, B-05.

## 6. Qabul mezonlari («A-1 TUGADI» faqat hammasi bajarilsa)

1. A-1 funksiyalari brauzerda talaba, rahbar va Admin uchun ishlaydi.
2. Rahbar faqat biriktirilgan talabalarni ko'radi. Talaba faqat o'zinikini. Begonaga «topilmadi».
3. Mezonlar tasdiqlanmaguncha yakuniy baho yopiq. Tasdiqlangandan keyin ishlaydi. AI yo'q.
4. Fayl xavfsizligi: tur, hajm, imzo, EXIF, server-only yozish, ruxsatsiz o'qish bloklangan.
5. Barcha testlar lokal va CI'da yashil. CI chegaralari ko'tarilgan.
6. 360 px × 4 tilda gorizontal aylanish yo'q. axe xatosiz.
7. Repetitsiya o'tgan; rollback isbotlangan.
8. Lokal preview'da A ko'rinadi (agar ruxsat berilgan bo'lsa). P, I, L-1, L-2 buzilmagan.
9. Hujjatlar yozilgan. Commit va push bajarilgan.

## 7. Yakuniy hisobot (bitta, oxirida)

Agar biror muhim mezon bajarilmasa, buni yashirma: hisobotni **«A-1 QISMAN TAYYOR»** deb boshla va nima qolganini yoz. Hammasi bajarilsa **«A-1 TUGADI»** deb boshla. Keyin quyidagilar:
1. Bajarilgan funksiyalar.
2. Talaba, rahbar va Admin imkoniyatlari.
3. Baholash tizimi holati: mezonlar qaysi holatda, nima egasi qaroriga bog'liq.
4. Xavfsizlik tekshiruvlari.
5. Testlar: to'plam bo'yicha aniq son.
6. CI run raqami va holati.
7. Branch va oxirgi SHA.
8. Lokal preview manzillari va foydalanish usuli.
9. P, I, L-1, L-2 bilan integratsiya natijasi.
10. Koordinator fayllariga tegilgan joylar va SO'ROVlar.
11. Qolgan cheklovlar va ochiq masalalar (SPEC.md 13-bo'lim holati bilan).

**Boshqa modulga o'tma.** A-2 va A-3 ni egasi alohida buyurmaguncha boshlama.
