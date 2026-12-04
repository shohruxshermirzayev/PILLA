# CHECKPOINTS — P moduli

Yangilari yuqorida.

## CP-20 — I lokal saytda (3000): preview branch, P va I bitta saytda (2026-12-04)

- **Sabab (diagnostika):** 3000-port P branchidan ishlardi; I kodi alohida branchda edi (birlashtirilmagan) — `/uz/integration` 404. Lokal `feat/i-integration` = GitHub (`4821e9e`).
- **Yechim:** `preview/p-i-local` — PL ← scroll ← kontrast ← admin ← P ← P auditi ← auth ← I (konfliktlar 12.4.5 bo'yicha; `main`/`develop` ga tegilmagan). Topilma: ikkita bir xil «Ochish» havolasi → `aria-label` «Ochish: <modul>» (`c38f517`). Asosiy papka (3000) shu branchda; 3001 to'xtatildi.
- **Testlar:** sinov steki — birlik 325, e2e 56, brauzer 82 (+1), PGlite 620 (+31); CI Run 172 ✅. 3000-portda haqiqiy brauzer — talaba va ekspert, kompyuter (1280) va telefon (360): 15/15 ✓ (P va I bitta saytda, ekspert navbatda talaba ismi va guruhi, izoh bilan qaytarish, 360 px da gorizontal aylanish yo'q).
- **Sinov hisoblari:** yangi hisob yaratilmadi — mavjud FAQAT-SINOV hisoblaridan biriga ekspert roli va I biriktirishi, biriga muassasa berildi; +1 reja. Tozalash skripti yangilandi (`expert_assignments` qo'shildi) — egasida.

## CP-19 — I 3001-portda amaliy sinov; izohsiz tasdiqlash; scroll-behavior (2026-12-04)

- **3001-portda amaliy sinov** (egasi ruxsati bilan, asosiy lokal stek): 2 ta vaqtinchalik FAQAT-SINOV hisobi (Admin, talaba; `is_test_account`), haqiqiy Chrome — reja tuzish, topshirish, qaytarish, tuzatish, tasdiqlash, versiyalar tarixi, filtr, ruxsatlar, saqlanmagan o'zgarishlar himoyasi. 2-urinish 16/17 ✓ (yagona ✗ — skript kutgan son; ekranda to'g'ri «Tasdiqlangan (2)»).
- **Topilma va tuzatish:** izohsiz tasdiqlangan rejada bo'sh «Mutaxassis izohi» oynasi → «Izohsiz tasdiqlangan.» (`4821e9e`, Run 164 ✅).
- **Tozalash bloklandi:** Claude Code avtomatik xavfsizlik tekshiruvi asosiy bazadagi o'chirishni rad etdi. Qoldiq: 4 sinov hisobi, 2 reja, 4 versiya, 10 audit yozuvi. Tayyor skript (nusxada sinalgan — holat namoyishdan oldingiga qaytdi): `~/Dev/PILLA-backups/2026-12-04-test-residue-i/delete-faqat-sinov.sql` — **egasi ishga tushiradi**.
- **`fix/scroll-behavior`** (PL ustida, `b885acc`, Run 165 ✅): `<html data-scroll-behavior="smooth">` — Next.js 16 sahifalar orasida o'tishda silliq aylantirishni o'chiradi (Context7 orqali Next.js 16 hujjati bilan tekshirildi). Birlashtirish mashqida toza.
- **Muhit:** sessiya qayta boshlanganda 3000 (P) va 3001 (I) dev serverlari to'xtagan edi — qayta ishga tushirildi.

## CP-18 — I migratsiyasi asosiy lokal bazaga qo'llandi (2026-12-04, egasi tasdiqladi)

- **Bajarildi:** yangi zaxira `~/Dev/PILLA-backups/2026-12-04-1021-before-i/` (SHA256; sinov stekida tiklanib tekshirildi — 65 jadval, qator sonlari bir xil) → xeshlar mos (`60c90831…`, `b885129b…`) → `20261204100000` va `20261204110000` har biri bitta tranzaksiyada + `schema_migrations` yozuvi.
- **Tekshiruv:** 2 jadval (RLS), 3 siyosat, 1 trigger, 4 public funksiya, `search_path` qat'iy, anon va API yozish huquqi yo'q; mavjud ma'lumot o'zgarmagan; PostgREST yangi jadvallarni ko'radi.
- **Ko'rish (birlashtirishsiz):** `http://localhost:3001/uz/integration` — koordinator papkasidan (`feat/i-integration`) dev server, asosiy stek bilan; `.env.local` o'zgartirilmagan va nusxalanmagan. 3000-port (P) o'zgarmagan. Koordinator papkasi server ishlaguncha I branchida qoladi.
- **Orqaga qaytarish:** `docs/modules/innovative-lessons/migration-plan.md` 6-bo'lim (avval versiyalar, keyin I; yoki zaxiradan).

## CP-17 — I: versiyalar, Expert ko'rinishi tuzatildi, saqlanmagan o'zgarishlar himoyasi (2026-12-04)

- **Spetsifikatsiyadagi bajarilmagan vazifa (3-faza):** «har bir versiya saqlanadi» → `il_lesson_versions` (yangi migratsiya `20261204110000`, trigger, RLS), «Versiyalar tarixi» muallif va ko'rib chiquvchida (`350889b`). Asosiy baza nusxasida ikkala I migratsiyasi bilan repetitsiya — sxema farqi 0.
- **Topilma va tuzatish:** biriktirilgan Expert navbatda va reja sahifasida talabaning **ismini umuman ko'rmasdi** (`profiles` unga yopiq; `assigned_students` orqali o'qish kerak edi) — `2a804a2`; navbatda guruh ham. Diagnostika: haqiqiy Admin tokeni bilan PostgREST to'g'ri; sabab Expert huquqida.
- **Boshqalar:** saqlanmagan o'zgarishlar himoyasi (`2f0b97a`, mutatsiya isboti); bosh sahifada I ning rasmiy nomi va AI va'da qilmaydigan tavsif (`fdff668`); README — spetsifikatsiya holati jadvali (`7cfe1e2`).
- **CI:** Run 159 bekor qilindi (infratuzilma, Supabase ishi); Run 160 (barcha 5 commit) ✅. Lokal: birlik 271, e2e 49, brauzer 60, PGlite 575 (+31).
- **Context7:** plagin o'rnatilgan, lekin bu sessiyada MCP vositalari yuklanmagan (sessiya plagindan oldin boshlangan, interaktiv emas) — egasi qayta ishga tushirib `/mcp` orqali autentifikatsiya qiladi.

## CP-16 — Q-1 qoldirildi; I funksional auditi va Admin boshqaruvi; I migratsiyasi rejasi (2026-12-04)

- **Q-1 bo'yicha keyingi so'rov** (migratsiyani hali qo'llamaslik va hisobot) kelganda Q-1 allaqachon qo'llangan edi (egasining avvalgi tasdig'i bilan). Hisobot berildi: fayllar, uchinchi migratsiya (I — `20261204100000`, faqat I branchida, qo'llanmagan), nishon (`127.0.0.1:54322`), 5 trigger, 10 siyosat, 2 seed qator. Yangi zaxira `~/Dev/PILLA-backups/2026-12-04-0839-after-q1/`; ikkala zaxira (oldin/keyin) tiklanib tekshirildi; joriy baza nusxasida orqaga qaytarish sinovi — sxema farqi 0. **Egasi qarori: Q-1 qoladi.**
- **I auditi** (`feat/i-integration` `ef690c4`): 5 rol × 7 sahifa brauzerda — xato, bo'sh sahifa, singan havola yo'q; ruxsatlar matritsasi. Topilma: «Oxirgi qarorlar» faqat 30 ta — eskilarini topib bo'lmasdi → holatlar soni, filtr va sahifalash; oxirgi sahifadan keyin PostgREST xatosi (PGRST103) → tuzatildi (test ushladi). Biriktirishlarni o'qish xatosi endi yashirilmaydi. Lokal: tsc, ESLint, i18n 532×4, birlik 271, e2e 49, brauzer 59, PGlite 574 (+31), skaner.
- **I migratsiyasi** — asosiy baza nusxasida repetitsiya ✅ (qo'llash, RLS, xulq, orqaga qaytarish — sxema farqi 0). Reja: `docs/modules/innovative-lessons/migration-plan.md` (`d5a3d9c`). **Asosiy bazaga qo'llanmagan — egasining tasdig'i kerak.** I interfeysini ko'rish uchun birlashtirishsiz yo'l: koordinator papkasidan 3001-portda dev server (reja 5-bo'lim).

## CP-15 — Q-1 asosiy lokal bazaga qo'llandi (2026-12-04, egasi tasdiqladi)

- **Bajarildi:** yangi zaxira (`~/Dev/PILLA-backups/2026-12-04-0832-before-q1/`, SHA256 tekshirildi) → xeshlar mos → `supabase migration up` (faqat `20261202100000`, `20261202100100`; nishon `127.0.0.1:54322`) → tekshiruv: repetitsiya bilan aynan bir xil natija (7 jadval RLS bilan, 7 siyosat, 26 funksiya, kontent `draft`), mavjud ma'lumot o'zgarmagan; PostgREST yangi jadvallarni ko'radi (`42501` anonimga, avval `PGRST205`).
- **Egasi tekshiradi:** `localhost:3000/uz/observation` — Admin bilan (`/manage`, `/manage/versions`) va talaba bilan. Claude haqiqiy hisoblar bilan kira olmaydi (parollar yo'q; asosiy bazaga test hisobi qo'shilmadi).
- **Orqaga qaytarish** kerak bo'lsa: OWNER-ACTIONS 2.4.

## CP-14 — P funksional auditi, Q-1 repetitsiyasi asosiy baza nusxasida (2026-12-04)

- **Nega avvalgi avtonom ish to'xtadi:** men P ni asosan yashil CI va mavjud testlarga qarab «tayyor» deb baholadim va «xavfsiz vazifalar tugadi» degan xulosa bilan yakuniy hisobot berdim. Har sahifa va har rol bo'yicha brauzer auditi qilinmagan edi — bu xato; endi bajarildi.
- **«Ishga tushirilmagan» xabari sababi (isbotlangan):** dev server (3000) asosiy lokal stekka (`127.0.0.1:54321`) ulangan; asosiy bazada P migratsiyalari `20261202100000`, `20261202100100` yo'q (`po_` jadvallar 0). Sinov stekida bor. Kod xatosi emas; xabar to'g'ri ishlaydi.
- **Q-1 repetitsiyasi** (asosiy bazaning `pg_dump` nusxasi sinov stekida, vaqtinchalik baza keyin o'chirildi): qo'llash xatosiz; 7 jadval RLS bilan, 7 siyosat, 26 funksiya; mavjud ma'lumot o'zgarmadi; anon va talaba ruxsatlari to'g'ri; orqaga qaytarishdan keyin `public`/`private` sxemasi asosiy baza bilan bir xil (farq 0). Reja, xavflar, tartib — [OWNER-ACTIONS.md](OWNER-ACTIONS.md) 2-bo'lim (`4b21069`). **Asosiy bazaga qo'llanmagan — egasining tasdig'i kutilmoqda.**
- **P auditi** (`fix/p-functional-audit` `6d9aee0`, J-22 ustida): 4 rol × 11 sahifa haqiqiy brauzerda — xato, bo'sh sahifa, singan havola yo'q; ruxsatlar matritsasi testda. Topilma va tuzatish: P ga biriktirilmagan Expert bo'sh navbat ko'rardi → endi sababini ko'radi. Yangi test: biriktirilgan Expert baholaydi (75 %, `reviewer_id` — Expert), biriktirilmagani PL001. Mutatsiya isboti bor. Lokal: tsc, ESLint, i18n 816×4, birlik 289, e2e 56, brauzer 66 (+1), skaner.
- **CI:** Run 145 (CP-13) — «Supabase lokal muhiti» ishi 20 daqiqalik chegaradan oshib bekor qilindi (infratuzilma; boshqa ishlar ✅); keyingi push (`4b21069`) — Run 146 ✅ (Supabase ishi ham o'tdi: vaqtinchalik edi).
- **Asosiy papka:** `fix/p-functional-audit` (eng yangi P kodi).

## CP-13 — avtonom rejim yakuni, nazoratchi fayllari va yakuniy hisobot (2026-12-04)

- **Holat:** 7 ta feature branch, hammasi lokal = remote, ikkala papka toza. Oxirgi CI: Run 144 ✅ (CP-12 commiti `b3d2e0b`). Bu bosqichdagi barcha run'lar ✅: 136, 139, 140, 141, 142, 143, 144.
- **Bajarildi:** DECISIONS (ekspert biriktirish qarorlari), CHATGPT-HANDOFF to'liq yangilandi, FINAL-OVERNIGHT-REPORT 3-qism (12 band).
- **Remote tekshiruvi (`git fetch`):** `develop` `885d22f`, `main` `ab905be` — o'zgarmagan; PR yoki merge yo'q.
- **Keyingi bosqich:** egasining qarorlari (NEXT-TASK).

## CP-12 — ekspert biriktirish interfeysi, I qo'llanmasi, tayyorlik hujjati tuzatildi (2026-12-03, avtonom rejim)

- **Topilma:** P `launch-readiness.md` (4- va 13-band) va I qo'llanmasi Admin → Foydalanuvchilar sahifasida ekspertni modulga biriktirish mumkin deb yozgan — **xato**: interfeys yo'q edi, biriktirish faqat SQL (`public.assign_expert`) orqali. P va I ekspert oqimi shunga tayanadi.
- **Bajarildi:**
  - `feat/admin-expert-assignments` (PL ustida) `b27a121`: faol Expert qatorida biriktirishlar ro'yxati, bekor qilish, yangi biriktirish (modul, muassasa, ixtiyoriy guruh ≤ 40 — baza chegarasi bilan bir xil). Migratsiya yo'q. Brauzer testi: biriktirish, takror rad etiladi (`assignmentFailed`), bekor qilish (yozuv o'chirilmaydi), axe, 360 px. Lokal (sinov steki): tsc, ESLint, birlik 252, e2e 49, brauzer 53, skaner. **CI Run 142 ✅.**
  - `feat/i-integration` `bfbf83a`: foydalanuvchi qo'llanmasi (talaba, Admin, ekspert). **Run 140 ✅** (`ebd2a45` — Run 139 ✅).
  - `feat/p-pedagogical-observation` `8d1f06d`: tayyorlik hujjati tuzatildi. **Run 141 ✅.**
  - `docs/coordinator-audit` `410a857`: 12.4 jadvali, PR tartibi (2a — admin branch P va I'dan oldin), birlashtirish mashqi qayta (`origin` bo'yicha): admin branch toza; I uchun yangi konflikt — `docs/CHANGELOG.md`. **Run 143 ✅.**
  - `fix/form-message-contrast` `436e1c7`: **Run 136 ✅.**
- **Asosiy baza:** tegilmagan. Push faqat feature branch'larga; merge yo'q.

## CP-11 — egasi «barcha vazifalarni o'zing yakunla» (2026-12-03)

- **Bajarildi:** asosiy lokal bazaning to'liq zaxirasi (`pg_dump -Fc`, rollar, Storage 29 fayl) — vaqtinchalik bazaga tiklanib, qator sonlari jonli baza bilan bir xil chiqdi; vaqtinchalik baza o'chirildi. Sinov steki sozlamalari doimiy papkaga ko'chirildi. Egasi uchun tayyor buyruqlar: [OWNER-ACTIONS.md](OWNER-ACTIONS.md).
- **Bloklandi (Claude Code avtomatik xavfsizlik tekshiruvi, «Destructive or Unwanted Actions»):** 26 ta test qoldig'ini o'chirish va Q-1 (`supabase migration up`). Chetlab o'tishga urinilmadi; asosiy baza o'zgarmagan.
- **Bajarilmaydi:** PR/merge (GitHub avtorizatsiyasi yo'q; egasi qoidasi), repo ko'rinishi/tarif (taqiqlangan), ekspert va B-05 (inson qarori).

## CP-10 — J-22 CI, P sahifasi hodisasi, I moduli MVP (2026-12-03, avtonom rejim)

- **J-22** (`fix/p-upload-cancel` `212f3a7`): CI Run 130 ✅.
- **P docs** (`04c3c1a`): CI Run 131 ❌ — faqat «Supabase PostgreSQL tekshiruvi» (eski v1 `apps/api` 42 ta testi Supabase Postgres 17.12 tasvirida; 2–3-qadamlar o'tgan). Commit faqat hujjat; Run 124 da shu job o'tgan → infratuzilma/tasvir bilan bog'liq deb baholandi, loglar avtorizatsiyasiz ko'rinmaydi. Keyingi push bilan qayta tekshiriladi.
- **P sahifasi «hech narsa ko'rinmaydi» (ustuvor):** sabab — men asosiy papkani (dev server shu yerdan) P kodi yo'q `feat/i-integration` ga o'tkazganman; dev log: `GET /uz/observation 404`. Tuzatildi: papka P branchiga qaytarildi (marshrutlar 200). Asosiy bazada P jadvallari 0 (Q-1) — kirgan foydalanuvchi «ishga tushirilmagan» panelini ko'radi; to'liq mazmun Q-1 dan keyin. Qoida: asosiy papka P'dan boshqa branchga o'tkazilmaydi; boshqa modul ishi koordinator papkasida.
- **CI yakuni:** I — Run 132 ✅ (`e711202`, shu jumladan «Supabase PostgreSQL tekshiruvi» — Run 131 yiqilishi vaqtinchalik bo'lgani tasdiqlandi); CP-10 hujjati — Run 133 ✅ (`54cfb54`). Koordinator papkasi `develop` ga qaytarildi.
- **I moduli MVP** (`feat/i-integration`, `feat/portfolio-launch` ustida, P bilan aralashmagan): `724a970` (baza, server, tarjimalar), `e711202` (UI, testlar, hujjat). Lokal: PGlite 574 (+31; I — 19), veb birlik 271 (I — 19), e2e 49, brauzer 56 (I — 4), build, tsc, ESLint, i18n 523×4. Topilgan va tuzatilgan: React 19 `action` xato bo'lsa formani tozalardi; havola kontrasti. I migratsiyasi faqat sinov stekiga qo'llandi. CI — CURRENT-STATE.

## CP-9 — auth barqarorligi, muhitlarni ajratish, test qoldig'i, J-22, P tayyorligi (2026-12-03)

- **Muhit:** `.env.local` asosiy stekka qaytarildi (A variant). Login muammosining sababi — sayt sinov stekiga ulangan edi, hisoblar asosiy bazada (dalil: sinov stekidagi urinishlar hisoblagichi).
- **Auth** (`fix/auth-session-isolation`): `cee8898` «seans eskirgan» holati va qayta kirish tugmasi (Run 126 ✅); `5b07164` `SESSION_COOKIE_SCOPE` + sinov stekining o'z JWT kaliti (Run 127 ✅; isbot: tokenlar steklar orasida rad etiladi, asosiy stek kaliti va seanslari o'zgarmagan); `6054d0c` test bazasi himoyasi (fail-closed; isbot: asosiy port tuzog'i ostida 3/3 + 26 fayl + Playwright ulanishsiz to'xtadi) — Run 128 ❌ maxfiy kalit skaneri (test faylidagi soxta parolli manzillar); `291edf1` tuzatish (Run 129 ✅).
- **26 ta test qoldig'i:** aniqlandi (web 16 kutilmoqda, rc 9, profilsiz 1; 2026-11-30 20:58 UTC), zaxira `~/Dev/PILLA-backups/2026-12-03-test-residue/` (131 qator), tiklash va o'chirish skripti sinov stekida tranzaksiyada sinaldi (ROLLBACK). **O'chirilmagan.**
- **J-22** (`fix/p-upload-cancel` `212f3a7`): brauzer testida topilgan xato — bekor qilingan yuklash darsga biriktirilishi mumkin edi. E2E isbot (mutatsiyada yiqiladi). Run 130 — natija CURRENT-STATE/HANDOFF da.
- **P tayyorligi:** [launch-readiness.md](../modules/pedagogical-observation/docs/launch-readiness.md) — asosiy baza 26/28 migratsiya, bog'liqliklar va xeshlar mos, to'qnashuv yo'q; ro'yxat 6/14.
- **Koordinator:** `docs/coordinator-audit` (`5640870`, Run 125 ✅) — 12.3 loyiha, Q-6 regex'lari.

## CP-8 — P sahifasi maʼlumot yuklamasdi; I nomi tuzatildi (2026-12-03)

- **Ildiz sabab:** dev server asosiy lokal stekka ulangan, u yerda P migratsiyalari qoʻllanmagan (Q-1, `PGRST205`). Kod tuzatishi `7dee940` (J-21): xato kodi jurnalga yoziladi, «modul bazada yoʻq» holati uchun alohida xabar. Testlar: birlik 286, e2e 54, P va a11y brauzer 19/19.
- **Lokal muhit (egasi qarori, B variant):** dev server sinov stekiga (`pilla_iso`) ulandi; `.env.local` zaxirasi bor, repoga tushmaydi. Sinov stekida sunʼiy test Admin hisobi yaratildi (parol repoda va hisobotlarda yoʻq).
- **I modulining nomi — tuzatish:** rasmiy nom «Fanlararo integratsiya (integratsiyalashgan darslar)» (texnik rahbar). CP-7 dagi va `483164d` dagi «Innovatsion va integratsion yondashuv» qaydi bekor qilindi (oʻchirilmadi, tuzatish qaydi qoʻshildi): TEAM-ARCHITECTURE (4.1, N-1), DECISIONS. Kodlar, UI tarjimalari, spetsifikatsiyalar va AI promptlari oʻzgartirilmadi.

## CP-7 — besh modul agenti uchun jamoa arxitekturasi (2026-12-03)

- [TEAM-ARCHITECTURE.md](TEAM-ARCHITECTURE.md) yaratildi (loyiha, egasi tasdiqlamagan): arxitektura, bogʻlanishlar, rollar, modul kodlari va mavjud kod, umumiy komponentlar, i18n, migratsiya qoidalari, fayl egaligi va taqiqlar, git/PR, birlashtirish tartibi, 13 ta noaniqlik.
- Worktree va branch yaratilmadi; boshqa modullar kodiga tegilmadi. Faqat hujjat.
- Egasi I modulining nomini tasdiqladi: «Innovatsion va integratsion yondashuv» → N-1 yopildi (DECISIONS). Kod va UI matni oʻzgartirilmadi. *(Keyin tuzatildi — CP-8: rasmiy nom «Fanlararo integratsiya (integratsiyalashgan darslar)».)*

## CP-6 — yakuniy mustahkamlash va production-readiness auditi (2026-12-03)

- **Commitlar va CI:**
  - `854868e` (Run 114 ✅), `60ff389` (115 ✅), `7c6b08d` (116 ✅);
  - `8665494` (117 ✅), `215e319` (118 ✅), `9c199b3` (119 ✅).
  - Har pushdan keyin CI tekshirildi.
  - Bitta push urinishi GitHub ulanish timeout'i bilan tugadi, ikkinchisi oʻtdi.
- **Topilgan va tuzatilgan:**
  - chiqishda saqlanmaslik (server amali → route handler + `keepalive`);
  - yangilash poygasi (soxta «stale»);
  - seans tugashi;
  - ikki bosish — ikki yuklash;
  - metadata kutishi;
  - kontrast 4,25:1.
- **Yangi:** TD-9 (ilovada chegara), TD-5, TD-1 yumshatish, TD-7 (aniqlash + Admin tugmasi).
- **Isbotlar:**
  - Q-1 va ikki bosish himoyasi mutatsiya bilan tekshirildi;
  - P brauzer fayli 10/10 ketma-ket.
- **Lokal testlar:** birlik 282, e2e 54, integratsiya 31, PGlite 586 (+31), haqiqiy Supabase 617, brauzer 64 (+1), i18n 813×4.
- **Sinov steki:** migratsiya ikki marta qayta qoʻllandi. Bir marta rollback `-1` siz yurgizildi va yarim yoʻlda toʻxtadi; tiklandi (J-17).
- **Asosiy baza:** faqat oʻqib tekshirildi, oʻzgarishsiz.

## CP-5 — yakuniy tungi audit va hisobot (2026-12-03 ~08:20)

- Faqat tekshiruv va hujjat: kod oʻzgartirilmadi.
- Lokal: tsc 0, ESLint 0 xato (1 ogohlantirish P dan tashqarida), i18n 791×4, birlik 269/269, PGlite 584 (+31 oʻtkazildi), haqiqiy Supabase (`pilla_iso`) 615/615.
- CI: Run 112 (`2216f81`) ✅ — eng oxirgi. Run 110 va 111 concurrency sababli bekor qilingan (xato emas).
- Asosiy lokal baza faqat oʻqib tekshirildi: P migratsiyalari 0 ta. Q-1 xeshlari `migration-audit.md` bilan mos.
- Tuzatildi: `implementation-report.md` §8 dagi eskirgan TD-2 qatori.
- Yozildi: `FINAL-OVERNIGHT-REPORT.md`; HANDOFF qayta yozildi; CURRENT-STATE va NEXT-TASK yangilandi.
- Eslatma: CP-2…CP-4 dagi vaqt belgilari taxminiy edi; Git vaqti asosiy (oxirgi commit 2026-12-02 21:08 +0500).

## CP-4 — uchinchi koʻrib chiqish, CI tahlili (2026-12-02 ~22:40)

- **Holat:** HEAD `e745342` (lokal = remote). CI Run 108 (`bfad441`) ✅; Run 109 (`e745342`) ✅.
- **Bajarildi:**
  - P boʻlimi uchun `error.tsx`; baho bloki sarlavhasi; ekspert uchun `proposed-v2-changes.md` (T-1…T-5); E-11 haqiqatga moslandi;
  - uchinchi mustaqil koʻrib chiqish U-1…U-5 tuzatildi.
  - U-1 (javobi yoʻqolgan saqlash) uchun brauzer testi tuzatishsiz yiqilishi mutatsion tekshiruvda isbotlandi.
- **CI tahlili:** Run 105 (`fd6a138`) `supabase start` qadamida yiqilgan. Migratsiya Run 102 dagi bilan bir xil, Run 108 shu qadamni oʻtdi. Infratuzilma nosozligi deb baholandi va hujjatlashtirildi. Run 106/107 tez-tez push sababli bekor qilingan → endi CI tugaguncha push qilinmaydi.
- **Testlar (haqiqiy):** PGlite 584 (+31), haqiqiy Supabase 615, birlik 269, e2e 49, integratsiya 31, brauzer 61 (+1), i18n 791 × 4.
- **Keyingi bosqich:** CI natijasi; yakuniy audit va yakuniy hisobot tayyorlash.

## CP-3 — qayta audit, TD-2, validatsiya (2026-12-02 ~21:45)

- **Holat:** HEAD `dc74ab2` (lokal = remote). Commitlar: `fd6a138` (qayta audit tuzatishlari), `dc74ab2` (TD-2 + validatsiya). CI kuzatilmoqda.
- **Bajarildi:**
  - mustaqil qayta koʻrib chiquvchi: Q-1…Q-6, tuzatildi yoki hujjatlashtirildi;
  - vizual tekshiruv (skrinshotlar): ish joyi, «stale» xabari, sticky panel ekran koʻrinishida;
  - yangi brauzer stsenariylari: ikki oyna, zaxiradan tiklash, «Orqaga», 360 px × 4 til;
  - TD-2: baholovchi navbati kursor bilan sahifalanadi;
  - `po_map_valid` va `po_rubric_valid` Zod bilan tenglashtirildi.
- **Testlar (haqiqiy, sinov steki):** PGlite 584 (+31), haqiqiy Supabase 615, birlik 269, e2e 49, integratsiya 31, brauzer 61 (+1), tsc/eslint 0, i18n 789 × 4.
- **Xatolar va yechimlar:**
  - testda `node-pg` vaqtni millisoniyagacha kesib, sahifalar oʻrtasida takror qator chiqdi → test kursorni matn sifatida oladi (ilova allaqachon toʻgʻri);
  - PGlite `bigint` ni son, Postgres matn qaytaradi → `po_review_counts` `integer` qaytaradi;
  - plpgsql'da `attempt` ustuni nomi toʻqnashuvi → jadval nomi bilan.
- **Halol eslatma:** Q-1 («Orqaga» + Activity) brauzerda takrorlanmadi. Mutatsion tekshiruvda brauzer testi yiqilmadi. Tuzatish himoya sifatida qoldi.
- **Keyingi bosqich:** CI; keyin qolgan audit yoʻnalishlari (accessibility qolgan bandlari, hujjatlar izchilligi, yakuniy regressiya).

## CP-2 — xavfsizlik va UX tuzatishlari, ekspert paketi (2026-12-02 ~20:40)

- **Holat:** `3f5fa44` push qilindi (kod: S1–S9, UX/a11y, tarjimalar, testlar, CI chegaralari). Undan keyingi commit: hujjatlar va rubrika tavsiflari (shu checkpoint bilan).
- **Bajarildi:**
  - S1 — talaba imzolangan havola ololmaydi; S2 — reviziya; S3, S4, S5, S7, S8, S9;
  - UX: tarmoq xatosiga chidamlilik, brauzer zaxirasi, sticky panel, fokus, baholash xatosi, eʼlon tugmasi, 360 px;
  - ekspert paketi: `open-questions.md` (26 savol, 7 band), `sources-review.md`;
  - texnik qarz TD-9 (rate limiting), TD-10 (Editor imzolash).
- **Testlar (haqiqiy, sinov steki):** PGlite 583 (+31 oʻtkazildi), haqiqiy Supabase 614, veb birlik 266, e2e 49, integratsiya 31, brauzer 61 (+1 oʻtkazildi), tsc va eslint 0, i18n 786 × 4.
- **Xatolar va yechimlar:**
  - rollback skripti yangi imzoni kutgani uchun sinov stekida eski versiyani olib tashlamadi (tranzaksiya bekor boʻldi, zarar yoʻq) → eski versiya git'dagi eski rollback bilan olib tashlandi;
  - lint: effekt ichida setState → tiklash `setTimeout` ga koʻchirildi;
  - eski brauzer testi oʻchirilgan eʼlon tugmasini bosishni kutardi → «tugma faol emas va sababi koʻrinadi» deb yangilandi.
- **Keyingi bosqich:** CI natijasi; keyin qayta audit (testlar, xavfsizlik, kod sifati, UX, metodika, hujjatlar).

## CP-1 — tekshiruvlar tugadi, tuzatishlar boshlandi (2026-12-02 19:50)

- **Holat:** HEAD `f62b1b2` (holat fayllari push qilindi). Commit qilinmagan: hujjatlar va S1–S9 SQL tuzatishlari.
- **Bajarildi:**
  - D-68 hujjati shartli tasdiq bilan yangilandi;
  - TD roʻyxati va resumable upload loyihasi yozildi;
  - Q-1 zaxira va rollback rejasi yozildi;
  - kod va UX tekshiruvlari yakunlandi;
  - imzolangan havola muammosi sinov stekida tasdiqlandi va amal nomlari oʻlchandi.
- **Xatolar va yechimlar:**
  - Q-1 rejasidagi `--local` flag CLI 3.4 da yoʻq (lokal standart) → olib tashlandi;
  - `po_storage_download` ga ortiqcha `grant` → olib tashlandi (eng kam ruxsat).
- **Keyingi bosqich:** PGlite testlari → sinov steki → ilova qismi (S2) → UX.

## CP-0 — 15 soatlik avtonom rejim boshlandi (2026-12-02)

- **Holat:** `55fc31d`, lokal = remote, ishchi papka toza, CI Run 99 muvaffaqiyatli.
- **Bajarildi:** repo auditi; uchta mustaqil tekshiruv fonda ishga tushirildi (kod va xavfsizlik, UX va tarjima, pedagogik manbalar); sinov stekida uzilgan yuklash tajribasi (qisman obyekt qolmaydi).
- **Xatolar:** yoʻq.
- **Keyingi bosqich:** hujjatlarni yangilash (NEXT-TASK.md).

## Oldingi bosqichlar (qisqacha, commitlar boʻyicha)

| Commit | Mazmun |
|---|---|
| `7f20268`, `5b09c7a` | Baza: jadvallar, RLS, Storage, funksiyalar; xavfsizlik tekshiruvi tuzatishlari |
| `356b5f6` | Server qatlami, media yoʻllari, v1 xarita va rubrika qoralamalari |
| `6971528` | Talaba, baholovchi, boshqaruv interfeysi (4 tilda) |
| `0ecb218` | Brauzer testlari va topilgan kamchiliklar |
| `6f0dfa5`, `906a068` | Hujjatlar, hisobot |
| `0f87fc0` | Mustaqil tekshiruv topilmalari tuzatildi |
| `76f3910`, `55fc31d` | Egasining qarorlari (D-69): ekspert koʻrigi majburiy, B-05 bloki, D-68 xavfsizlik auditi, Q-1 auditi |
