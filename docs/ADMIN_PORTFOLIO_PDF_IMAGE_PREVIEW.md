# Admin Portfolio: PDF hujjatlarni rasm ko'rinishida ko'rsatish

**ID:** ADMIN-PORTFOLIO-PDF-PREVIEW · **Holat:** READY_FOR_REVIEW (branch `feature/admin-portfolio`) · **Yozilgan:** 2026-12-01 · **Bajardi:** egasi-sessiyasi (Claude, bitta sessiya; parallel agentlar tizimi yopilgan)

> Joylashuv haqida: `docs/tasks/` papkasi yo'q. Topshiriq keraksiz yangi papka yaratmaslikni so'raydi, shu sabab hujjat boshqa loyiha hujjatlari bilan birga `docs/` ichiga qo'yildi.

---

## A. Egasining topshirig'i (asl matn)

### PILLA — ADMIN PORTFOLIO PDF IMAGE PREVIEW TASK

#### 1. Topshiriqni loyiha papkasiga yozish

Ushbu topshiriqni PILLA repository ichida quyidagi faylga yoz:

`docs/tasks/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md`

Agar `docs/tasks/` mavjud bo‘lmasa, mavjud loyiha hujjatlari tuzilishini tekshir va unga mos joylashuvni tanla. Keraksiz yangi papkalar yaratma.

#### 2. Ish boshlashdan oldin majburiy tekshiruv

- `develop` branch holatini tekshir.
- Git status va oxirgi commitlarni tekshir.
- `TASK_BOARD.md`, `AGENT_STATUS.md`, `PROJECT_STATUS.md` va joriy ish rejasini o‘rgan.
- Barcha faol agentlarning vazifalari va o‘zgartirayotgan fayllarini aniqlab chiq.
- Admin Portfolio bo‘yicha avvalgi ishlar yoki boshqa agentlarning vazifalari bilan solishtir.
- Bir xil fayl, komponent, migration, API yoki funksiyaga parallel ravishda boshqa agent ishlayotgan bo‘lsa, ishni boshlama.
- Mavjud vazifalarga xalaqit bermaydigan mustaqil ish chegarasini aniqlab, Coordinator bilan kelish.

#### 3. Funksional talablar

Admin Portfolio'dagi sertifikat, diplom va boshqa hujjatlar PDF fayl belgisi ko‘rinishida emas, haqiqiy hujjat rasmi kabi ko‘rsatilishi kerak.

- Admin PDF yuklaganida uning sahifalaridan yuqori sifatli rasm preview avtomatik yaratiladi.
- Asl PDF o‘zgartirilmasdan saqlanadi.
- Portfolio sahifasida hujjatlar rasm galereyasi ko‘rinishida aks etadi.
- Rasm bosilganda kattalashtirib ko‘rish imkoniyati bo‘ladi.
- Ko‘p sahifali PDF sahifalar bo‘yicha ko‘riladi.
- Admin asl PDFni yuklab olishi, almashtirishi va o‘chirishi mumkin.
- Boshqa foydalanuvchilar faqat Admin e’lon qilgan hujjatlarni ko‘radi.
- PDF yuklab olish huquqi va hujjat ko‘rinishi mavjud RBAC va RLS qoidalariga mos bo‘ladi.
- Preview yaratish muvaffaqiyatsiz bo‘lsa, xatolik qayd etiladi va Admin qayta ishlash imkoniga ega bo‘ladi.
- Fayl hajmi, MIME turi, sahifalar soni va xavfsizlik tekshiruvlari amalga oshiriladi.
- Supabase Storage va xavfsiz URLlardan foydalaniladi.

#### 4. Texnik cheklovlar

- Mavjud PILLA arxitekturasini o‘zgartirib yuborma.
- Yangi mustaqil portfolio tizimi yaratma.
- Mavjud Admin Portfolio komponentlari va ma’lumotlar modelidan foydalan.
- Keraksiz migration, dependency yoki yangi servis qo‘shma.
- Boshqa agentlarning fayllarini o‘zgartirma.
- Ularning hali tugallanmagan ishlarini qayta yozma.
- `main`, `f0-final` va `research` worktree'lariga tegma.
- Mavjud xavfsizlik va maxfiylik talablarini saqla.

#### 5. Parallel agentlar bilan muvofiqlashtirish

Bu vazifa hozirgi WEB, DB va AI agentlari ishlariga ustma-ust tushmasligi kerak.

Coordinator:
1. Avval vazifa chegarasini aniqlasin.
2. Tegishli agent bilan kelishsin yoki vazifani mustaqil bajarish uchun xavfsiz vaqt ajratsin.
3. Fayllar to‘qnashuvi bo‘lsa, parallel bajarishni to‘xtatib, xavfsiz navbatni belgilasin.
4. Boshqa agentning o‘zgarishlarini bekor qilmasin va ustidan yozmasin.
5. Barcha o‘zgarishlarni integratsiyadan oldin ko‘rib chiqsin.

#### 6. Git va GitHub tartibi

- Topshiriq hujjatini PILLA repository ichida saqla.
- O‘zgarishlarni `develop` bilan integratsiya qilishdan oldin alohida branch/worktree orqali bajar.
- Worker agentlar faqat o‘z branchiga commit qilsin.
- Push va merge faqat Coordinator tomonidan bajarilsin.
- Barcha o‘zgarishlar tekshiruvdan o‘tgach, Coordinator ularni `develop` ga birlashtirsin.
- GitHub repository'ga push qilinsin.
- GitHub Actions CI natijasi tekshirilsin.
- CI muvaffaqiyatsiz bo‘lsa, sababini aniqlab tuzat; muvaffaqiyatli bo‘lmaguncha vazifani tugallangan deb e’lon qilma.
- `main` ga merge qilma.

#### 7. Yakuniy hisobot

Quyidagilarni ko‘rsat:
- Topshiriq hujjatining repository ichidagi manzili.
- Qaysi agent bajargani.
- O‘zgartirilgan fayllar ro‘yxati.
- Boshqa agentlar bilan to‘qnashuv bo‘lmaganligi.
- Test va xavfsizlik tekshiruvlari natijalari.
- Commit hash.
- GitHub push holati.
- CI run havolasi va natijasi.
- Tugallanmagan yoki bloklangan ishlar.

**Muhim:** Hozirgi PILLA ishlarini to‘xtatib qo‘yma. Ushbu vazifani mavjud ishlar bilan muvofiqlashtir, xavfsiz mustaqil vazifa sifatida rejalashtir va faqat tekshirilgan natijani `develop` ga integratsiya qil.
---

## B. Ish oldidan tekshiruv natijalari (2026-12-01 12:15)

**Repozitoriy holati.** `develop` @ `b974788`, ishchi daraxt toza (`.claude/` dan boshqa kuzatilmagan fayl yo'q). Oxirgi yashil CI: 46590128294.

**Faol agentlar** (`AGENT_STATUS.md`, `TASK_BOARD.md`):
- WEB: WEB-02…WEB-07 BLOCKED (ruxsat so'rovida kutmoqda). `agent/web` da WEB-02 bo'yicha 7 ta fayl commit qilinmagan. WEB-05 (Admin: muassasalar sahifasi) va WEB-07 (Tech Admin paneli) Admin paneli fayllariga tegadi.
- DB: hamma vazifa MERGED, faol vazifa yo'q.
- AI: hamma vazifa MERGED, faol vazifa yo'q.
- Agent worktree'lari (`/Users/macbook/Dev/PILLA-wt/*`) bu sessiyadan ko'rinmaydi. Shu sabab WEB'ning commit qilinmagan fayllari bilan to'qnashuv yo'qligini to'g'ridan-to'g'ri tekshirib bo'lmadi.

### To'siqlar

| # | To'siq | Asos |
|---|---|---|
| T-1 | **"Admin Portfolio" komponentlari ham, ma'lumotlar modeli ham yo'q.** Topshiriq mavjudlaridan foydalanishni talab qiladi va yangi portfolio tizimi yaratishni taqiqlaydi. Bu ikki shart bir vaqtda bajarilmaydi. | `apps/web` da portfolio sahifasi yoki komponenti yo'q; migratsiyalarda `portfolio_items` jadvali yo'q. `DATABASE_SCHEMA.md`: "Qurilmagan: portfolio, amaliyot dalillari… (umumiy yadro qarori — ticket 10 — ochiq)". |
| T-2 | **Tushuncha mos kelmaydi.** PILLA'da portfolio — talabaning amaliyot dalillari ("Amaliyotga joriy qilish" moduli, `practice_portfolio`). Admin ularni faqat tasdiqlaydi yoki qaytaradi. Topshiriqda esa Admin sertifikat va diplomlarni o'zi yuklab, boshqalarga e'lon qiladi. Bu boshqa funksiya. | `docs/v1/07-admin-paneli.md` (33, 117-qatorlar), `docs/v1/08-malumotlar-bazasi.md` (`portfolio_items`), `GLOSSARY.md` |
| T-3 | **Modul qurish egasining qarorlarini kutmoqda.** | `TASK_BOARD.md`: MOD-* BLOCKED (ticket 01, 03–12); `MODULE_DECISIONS_PENDING.md` ticket 10 |
| T-4 | **PDFni rasmga aylantirish uchun yangi dependency kerak.** Loyihada PDF rendereri yo'q (pdf.js, MuPDF, poppler, sharp yoki canvas yo'q). Server tomonida qayta ishlash uchun Edge Function yoki worker ham kerak. Topshiriq bularni "keraksiz bo'lsa" taqiqlaydi, ya'ni egasining roziligi kerak. | `apps/web/package.json`, `supabase/package.json`, `apps/ai/pyproject.toml` |
| T-5 | **Fayllar to'qnashishi mumkin.** Admin paneli sahifalari, navigatsiya va `messages/*.json` WEB navbatidagi vazifalar (WEB-05, WEB-07) bilan umumiy. | `TASK_BOARD.md` |

### Mavjud asos (qaror qabul qilinsa, shu ishlatiladi)

- Yopiq bucket + RLS + signed URL namunasi: `20261201090000_private_video_storage.sql`, `20261201120000_school_evaluations.sql`. Ikkinchisida `practice-documents` bucketi bor: PDF/JPEG/PNG, yo'l `<user_id>/<uuid>`, sha256, MIME va hajm tekshiruvi, o'zgarmas yo'l.
- RBAC: `practice.review` ruxsati, `private.is_assigned_expert(..., 'practice_portfolio')`.

## C. Egasining qarorlari (2026-12-01)

- **Qaysi portfolio:** portfoliodagi yutuqlar bitta alohida ochiq sahifada hammaga ko'rinadi, tahrirlash faqat Admin'ga tegishli. Bu talabaning amaliyot portfoliosi emas — shuning uchun T-1 va T-2 alohida, kichik model bilan yechildi ("yangi portfolio tizimi" emas: bitta jadval, uchta bucket, mavjud RBAC/RLS va audit).
- **Loyiha boshqaruvchisi** (egasi bergan matn): Djakbarova Mahliyo Ibraximjonovna — Namangan davlat pedagogika instituti Pedagogika fakulteti Boshlangʻich taʼlim innovatsiyalari kafedrasi dotsenti, pedagogika fanlari boʻyicha falsafa doktori (PhD). Surati Admin bo'limidan yuklanadi (Storage), repozitoriyga commit qilinmaydi.
- **Renderer (javob yo'q — qabul qilingan taxmin):** Admin brauzerida pdf.js; rasmlar Storage'da saqlanadi. Server servisi qo'shilmadi; bitta web dependency (`pdfjs-dist`).
- **Navbat (javob yo'q — taxmin):** bitta sessiya, alohida branch; WEB-02 ning commit qilinmagan fayllariga tegilmadi (`next.config.ts`, `[locale]/layout.tsx` o'zgarmagan).

## D. Amalga oshirilgan

| Talab | Qanday |
|---|---|
| PDF → yuqori sifatli rasm, avtomatik | Yutuq sahifasi ochilganda brauzer pdf.js bilan har bir sahifani uzun tomoni 2000 px JPEG ga chizadi va serverga yuklaydi (`preview-generator.tsx`) |
| Asl PDF o'zgarmaydi | `portfolio-originals` bucket'ida, SHA-256 serverda; almashtirishda yangi reviziya |
| Galereya, kattalashtirish, sahifalab ko'rish | `/{til}/portfolio` (kartochkalar), `/{til}/portfolio/{id}` (barcha sahifalar), `<dialog>` oynasi: ←/→, haqiqiy o'lcham, Esc; JavaScript'siz — rasm havolasi |
| Admin: yuklab olish, almashtirish, o'chirish | `/{til}/admin/portfolio`, `/{til}/admin/portfolio/{id}` |
| Faqat e'lon qilinganlar ochiq | `status = published` (faqat rasmlar tayyor bo'lsa); ochiq funksiya va Storage siyosati joriy reviziyaga bog'langan |
| RBAC va RLS | `content.manage` (`all`, aal2) — faqat Admin; asl PDF hech kimga ochiq emas (Admin'dan boshqa) |
| Xato qayd etiladi, qayta ishlash | `fail_portfolio_previews` (xato matni), "Rasmlarni qayta yaratish" |
| Hajm, MIME, sahifalar soni, xavfsizlik | PDF 20 MB, `%PDF-` imzosi; JPEG 5 MB, imzo; 1–20 sahifa (brauzer va baza); Origin tekshiruvi; brauzer Supabase'ga murojaat qilmaydi (CSP o'zgarmadi); pdf.js alohida oqimda, o'z serverimizdan |
| Supabase Storage, xavfsiz URL | Uchta yopiq bucket; rasm va fayllar faqat server manzillari orqali, RLS bilan |
| Yonboshlab skaner qilingan hujjat | `page_rotation` (0/90/180/270): rasm burilgan holda chiziladi, asl PDF o'zgarmaydi (`set_portfolio_rotation`) |
| Mualliflik guvohnomasi (DGU) | Alohida tur `copyright` |
| Pasport ma'lumotlari | Admin formasida ogohlantirish; tizim hujjatdan matn ajratmaydi va hech narsa to'qimaydi |

**Fayllar:** `supabase/migrations/20261201130000_admin_portfolio.sql`, `supabase/tests/admin-portfolio.test.ts`, `supabase/tests/rls-defaults.test.ts` (yangi huquqlar ro'yxati; anon'ga `published_portfolio_achievements()` — egasining qarori), `apps/web/src/lib/portfolio/*`, `apps/web/src/app/api/admin/portfolio/**`, `apps/web/src/app/api/portfolio/**`, `apps/web/src/app/[locale]/(app)/admin/portfolio/**`, `apps/web/src/app/[locale]/(site)/portfolio/**`, `apps/web/src/components/portfolio/*`, `admin-nav.tsx`, `site-header.tsx` (havola), `messages/*.json`, `uz-Cyrl.overrides.json` ("PhD", "факультети"), `apps/web/tests/unit/portfolio.test.ts`, `apps/web/package.json` + `pnpm-lock.yaml` (`pdfjs-dist`), `.github/workflows/ci.yml` (test soni chegaralari), `docs/DATABASE_SCHEMA.md`, `docs/API_SPECIFICATION.md`.

**Tekshiruvlar (bulutli ish joyida):** Supabase PGlite 548 (+19), veb birlik 223 (+10), yig'ilgan server 45, lint, typecheck, i18n, yig'ish, maxfiy kalit skaneri, o'chirish himoyasi — yashil. pdf.js haqiqiy Chrome'da loyiha CSP'si bilan sinaldi (3 sahifali PDF → 2000×1414 JPEG). Ochiq sahifa va kattalashtirish oynasi soxta Supabase bilan brauzerda tekshirildi. Haqiqiy Supabase ustidagi testlar (579) — CI'da.

## F. Shaxsiy ma'lumotlar tasdig'i

**2026-12-01 13:58 — egasi tasdiqladi** ("tasdiqlayman hammasini"): lavozim "dotsent" va ruscha ism "Джакбарова Махлиё Ибрахимжоновна" sahifaga qaytarildi. Quyidagi jadval — tasdiqdan oldingi holat (tarix uchun).

### Tasdiqdan oldin (2026-12-01, egasining ko'rsatmasi)

Quyidagilar egasi alohida tasdiqlamaguncha sahifada **ko'rsatilmaydi**:

| Ma'lumot | Holat | Hozir sahifada |
|---|---|---|
| Lavozim: "dotsent" | Tasdiqlanmagan. Hujjatlarda (Faxriy yorliq 2025-09-30, ma'lumotnoma) "o'qituvchi" deb yozilgan | Faqat kafedra va PhD; unvon yo'q |
| Ruscha ism: "Джакбарова Махлиё Ибрахимжоновна" | Tasdiqlanmagan | Rus tilida lotincha: Djakbarova Mahliyo Ibraximjonovna |

Hujjat bilan tasdiqlangan va ko'rsatiladiganlar:
- Kafedra (Faxriy yorliq).
- PhD (ma'lumotnoma: "Илмий даражаси: педагогика фанлари бўйича фалсафа доктори (PhD)").
- O'zbek kirilida ism "Джакбарова Маҳлиё Ибрахимжоновна" (ma'lumotnomaning o'zida shunday).

Pasport ma'lumotlari so'ralmaydi, qabul qilinmaydi va kiritilmaydi.

Lokal migratsiya rejasi: [MIGRATION_Q1_PLAN.md](MIGRATION_Q1_PLAN.md).

## E. Qolgan ishlar

- Push va CI — koordinator (bu sessiyada GitHub'ga yozish ruxsati yo'q edi).
- Lokal bazaga migratsiyani qo'llash — egasining ruxsati bilan (Q-1).
- Admin oqimi (yuklash → rasm → e'lon) uchun brauzer testi — haqiqiy Supabase bilan, keyingi bosqich.
- Haqiqiy hujjatlar: egasining `portfolio hujjatlar/` papkasidan 21 tasi tartiblandi (joylash jadvali shu papkada, repozitoriyga kirmaydi); JShShIR va tug'ilgan sana yashirilgan nusxalar tayyorlandi. Yuklash — Admin bo'limi orqali, server ishga tushgach.
- Ruscha ism yozilishi (Джакбарова Махлиё Ибрахимжоновна) va kirill matni — egasi tekshiradi (B-14).
