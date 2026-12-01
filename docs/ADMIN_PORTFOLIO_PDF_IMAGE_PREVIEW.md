# Admin Portfolio: PDF hujjatlarni rasm ko'rinishida ko'rsatish

**ID:** ADMIN-PORTFOLIO-PDF-PREVIEW · **Holat:** BLOCKED (egasining qarori kerak) · **Yozilgan:** 2026-12-01 · **Agent:** tayinlanmagan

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

## C. Egasidan kutilayotgan qarorlar

1. **Bu qaysi portfolio?** (a) Talabaning amaliyot portfoliosi: PDF dalillarni Admin va Expert ko'rishi uchun rasm preview. (b) Admin yoki platformaning ochiq "hujjatlar" galereyasi: Admin yuklaydi, boshqalar ko'radi.
2. **Portfolio yadrosini qurishga ruxsat bormi?** Ticket 10 qarori yoki shu vazifa uchun alohida minimal jadval va bucket kerak.
3. **PDF rendereri:** brauzerda pdf.js orqali (server dependency'siz, preview saqlanmaydi) yoki server tomonida (Edge Function/worker + kutubxona, preview Storage'da saqlanadi).
4. **Navbat:** WEB-02…07 blokdan chiqqandan keyinmi yoki undan oldin alohida worktree'dami.

### Egasining javobi (2026-12-01 12:20)

- **1-savol — hal bo'ldi:** portfoliodagi yutuqlar bitta alohida ochiq sahifada hammaga ko'rinadi, tahrirlash faqat Admin'ga tegishli. Ya'ni bu (b) variant: Admin boshqaradigan ochiq yutuqlar sahifasi. Talabaning amaliyot portfoliosi emas, shuning uchun T-1 va T-2 shu tarzda yechiladi: yangi, alohida va kichik model kerak bo'ladi.
- **3-savol — javob yo'q, taxmin:** preview'ni Admin brauzerida pdf.js chizadi va rasmlar yopiq bucket'ga saqlanadi. Server servisi qo'shilmaydi, web'ga bitta dependency qo'shiladi. Rasm yaratilmasa, Admin qayta urinadi.
- **4-savol — javob yo'q, taxmin:** ish bitta sessiyada, parallel agentlar tizimi yopilgandan keyin bajariladi (`docs/CLAUDE_DESKTOP_HANDOFF.md`, 13-bo'lim).
- `CLAUDE_DESKTOP_HANDOFF.md` 13-bo'limidagi qo'shimcha shartlar ham amal qiladi: hech narsa to'qilmaydi, pasport ma'lumotlari olinmaydi, Admin e'lon qilmaguncha hech narsa ommaga chiqmaydi.

Qarorlar kelgach, bu hujjat aniq ish rejasi bilan yangilanadi: fayllar ro'yxati, migratsiya, testlar, agent.

## D. Yakuniy hisobot (topshiriq 7-bo'limi)

| Band | Holat |
|---|---|
| Hujjat manzili | `docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md` |
| Bajargan agent | — (vazifa boshlanmadi) |
| O'zgartirilgan fayllar | faqat shu hujjat |
| To'qnashuv | kod o'zgarmadi, to'qnashuv yo'q |
| Testlar / xavfsizlik | — |
| Commit / push / CI | — (koordinator commit qiladi) |
| Bloklangan | T-1…T-5 |
