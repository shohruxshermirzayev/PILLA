# P moduli — testlar hisoboti

Sana: 2026-12-02, yangilangan 2026-12-03. Tarmoq: `feat/p-pedagogical-observation`. Lokal tekshiruvlar alohida sinov Supabase stekida (`pilla_iso`, portlar 55620–55624) bajarildi; asosiy lokal baza va production'ga tegilmagan.

## Natijalar (oxirgi lokal ishga tushirish: 2026-12-03, yakuniy mustahkamlashdan keyin)

| Toʻplam | Buyruq | Natija | Oldingi (2026-12-02) |
|---|---|---|---|
| TypeScript | `tsc --noEmit` (apps/web) | 0 xato | 0 |
| ESLint | `eslint` | 0 xato; 1 ogohlantirish P dan tashqarida (`tests/browser/recover.spec.ts`, tegilmagan) | 0 |
| Tarjimalar | `pnpm i18n:check` | 4 til × 813 kalit, mos | 791 |
| Yigʻish | `pnpm build` | Muvaffaqiyatli; yangi yoʻl `POST /api/observation/answers/[id]` | ✅ |
| Veb birlik testlari | `vitest run` (apps/web) | 282 / 282 | 269 |
| Supabase sxemasi (PGlite) | `vitest run` (supabase) | 586 oʻtdi, 31 oʻtkazildi (haqiqiy Supabase talab qiladi) | 584 |
| Supabase sxemasi va rollar (haqiqiy Supabase) | `vitest run` + muhit | 617 / 617 | 615 |
| Veb integratsiya (haqiqiy Supabase) | `pnpm test:integration` | 31 / 31 | 31 |
| Yigʻilgan server (e2e) | `pnpm test:e2e` | 54 / 54 (+5: avtosaqlash yoʻli — Origin, tur, hajm, shakl, seanssiz) | 49 |
| Brauzer (Playwright, haqiqiy Supabase) | `pnpm test:browser` | 64 oʻtdi, 1 oʻtkazildi (yuklama oʻlchovi, faqat lokal) | 61 |

**Barqarorlik:** P brauzer fayli 10 marta ketma-ket oʻtdi (yangilash poygasi tuzatilishidan oldin taxminan har 3–4 yurgizishdan biri yiqilardi).

**Mutatsion tekshiruvlar (2026-12-03):**
- Q-1 guard (`restoreChecked`) olib tashlansa, «muvaffaqiyatsiz saqlash + Orqaga» stsenariysi yiqiladi (zaxira oʻchadi).
- Yuklash tugmasining `useRef` himoyasi olib tashlansa, bir tsikldagi ikki bosish 2 ta soʻrov beradi va test yiqiladi.
- Avtosaqlash server amali bilan qolganda «chiqishda bazaga yetish» tekshiruvi yiqilgan (tuzatishdan oldingi haqiqiy holat).

CI chegaralari (`.github/workflows/ci.yml`): PGlite 586, haqiqiy Supabase 617, veb birlik 282, e2e 54, brauzer 64.

**Keyingi tuzatish (J-22, 2026-12-03, bekor qilingan yuklash):** veb birlik 289 (+3), e2e 56 (+2: uzilishsiz yuklash biriktiriladi; mijoz uzilsa biriktirilmaydi va nusxa o'chiriladi — mutatsiyada yiqiladi), brauzer 64 o'tdi (1 o'tkazildi), build, tsc, ESLint 0 xato.

**Keyingi tuzatish (J-21, 2026-12-03, P jadvallari bazada yoʻq holati):** tsc va ESLint 0 xato; tarjimalar 814 × 4; veb birlik **286 / 286** (+4: `PGRST205`/`PGRST202` → `notInstalled`, boshqa xato va boʻsh javob → `failed`, jurnalda faqat kod; `unavailableReason`; xabar 4 tilda); yigʻish va e2e 54 / 54; P va a11y brauzer testlari 19 / 19 (sinov steki). Qoʻlda: sinov stekida P migratsiyasi rollback qilinib, sahifa yangi xabarni koʻrsatgani va jurnalga kod yozilgani brauzerda tekshirildi (vaqtinchalik test, saqlanmagan), keyin migratsiyalar qayta qoʻllandi. «Jadval yoʻq» holati uchun doimiy brauzer testi yoʻq: CI'da bunday baza yoʻq. CI chegarasi (veb birlik 282) oʻzgartirilmadi — `ci.yml` umumiy fayl.

Migratsiya ikki marta oʻzgardi (TD-5, TD-7): sinov stekida rollback (`psql -1`) va ikkala migratsiyani qayta qoʻllash bajarildi. Birinchi urinishda `-1` qoʻyilmagani sababli rollback yarim yoʻlda toʻxtadi (J-17); toʻgʻri buyruq bilan tiklandi.

## CI natijalari (GitHub Actions)

| Ishga tushirish | Commit | Natija |
|---|---|---|
| Run 99 | `55fc31d` — Q-1 auditi, D-68 auditi, ekspert paketi, D-69 | ✅ Muvaffaqiyatli. Barcha ishlar, jumladan `username-available` e2e testi, haqiqiy Supabase va brauzer testlari |
| Run 98 | `906a068` | ✅ Muvaffaqiyatli |
| Run 100, 101 | `f62b1b2`, `89b69cb` (hujjatlar) | ✅ Muvaffaqiyatli |
| Run 102 | `3f5fa44` — xavfsizlik (S1–S9) va UX tuzatishlari, yangi CI chegaralari (PGlite 583, haqiqiy Supabase 614, birlik 266, brauzer 61) | ✅ Muvaffaqiyatli |
| Run 103, 104 | `242ba32`, `6486e55` (hujjatlar) | ✅ Muvaffaqiyatli |
| Run 105 | `fd6a138` — qayta audit tuzatishlari | ❌ **Yiqildi** — «Supabase lokal muhiti» ishida `supabase start` qadamida; keyingi qadamlar oʻtkazib yuborildi. Qolgan ishlar (birlik 268, PGlite 583, e2e 49 va boshqalar) oʻtdi. **Baho: infratuzilmadagi bir martalik nosozlik.** `fd6a138` migratsiyani oʻzgartirmagan (Run 102 dagi bilan bir xil fayl). Keyingi Run 108 shu qadamni muvaffaqiyatli oʻtdi. Run loglari avtorizatsiyasiz koʻrinmaydi va qayta ishga tushirish GitHub avtorizatsiyasini talab qiladi |
| Run 106, 107 | `dc74ab2`, `880a5ba` | Bekor qilingan (yangi push, CI navbati) |
| Run 108 | `bfad441` — TD-2, validatsiya, xato sahifasi (barcha oldingi oʻzgarishlar bilan) | ✅ Muvaffaqiyatli |
| Run 109 | `e745342` — uchinchi koʻrib chiqish (U-1…U-5), yangi CI chegaralari (PGlite 584, haqiqiy Supabase 615, birlik 269, brauzer 61) | ✅ Muvaffaqiyatli |
| Run 110, 111 | `0054908`, `97d25e7` (hujjatlar) | ⚪ Bekor qilingan (yangi push, CI navbati) — xato emas |
| Run 112 | `2216f81` (hujjatlar) | ✅ Muvaffaqiyatli |
| Run 113 | `beb3ca5` — yakuniy tungi hisobot (hujjat) | ✅ Muvaffaqiyatli |
| Run 114 | `854868e` — chiqishda saqlash xatosi, Q-1 isboti, seans tugashi (birlik 272, e2e 54, brauzer 62) | ✅ Muvaffaqiyatli |
| Run 115 | `60ff389` — TD-9 chegarasi (birlik 277, brauzer 63) | ✅ Muvaffaqiyatli |
| Run 116 | `7c6b08d` — TD-5 (PGlite 585, haqiqiy Supabase 616, birlik 280) | ✅ Muvaffaqiyatli |
| Run 117 | `8665494` — TD-1 (birlik 282) | ✅ Muvaffaqiyatli |
| Run 118 | `215e319` — TD-7 (PGlite 586, haqiqiy Supabase 617, brauzer 64) | ✅ Muvaffaqiyatli |
| Run 119 | `9c199b3` — kontrast, 360 px, axe | ✅ |

**`username-available` testi CI'da muvaffaqiyatli** (Run 98 va 99). CI'da `apps/web/.env.local` yoʻq, shuning uchun bu test u yerda hech qachon muhitga bogʻliq boʻlmagan. Lokal kompyuterda ham tuzatishdan keyin oʻtadi (pastda, «Maʼlum cheklovlar»).

## CI va lokal muhit farqlari

Maxfiy qiymatlar keltirilmaydi; faqat qayerdan olinishi.

| Jihat | CI (GitHub Actions) | Lokal (shu hisobotdagi natijalar) |
|---|---|---|
| Supabase | Har ishda yangi `supabase start` (CLI 3.4.0, versiya va nazorat yigʻindisi `.github/actions/setup-supabase-cli` da), keyin `supabase db reset` | Alohida sinov steki `pilla_iso` (portlar 55620–55624). Asosiy lokal stek (`supabase_db_pilla`) ishlatilmaydi. CLI ham 3.4.0, Storage `v1.98.8` |
| Migratsiyalar | Har ishda boshidan qoʻllanadi | Sinov stekida rollback va qayta qoʻllash bilan yangilanadi |
| Kalitlar va manzillar | `supabase status -o env` dan, vaqtinchalik faylga yoziladi, shu zahoti oʻchiriladi, logga chiqmaydi | Sinov stekining `supabase status` qiymatlari (lokal demo kalitlar), jarayon muhitiga beriladi |
| `apps/web/.env.local` | Yoʻq | Bor (egasining lokal fayli; **oʻqilmagan**). Next.js berilmagan oʻzgaruvchilarni undan toʻldiradi. Testlar barcha kerakli oʻzgaruvchilarni jarayon muhitida aniq beradi, shuning uchun fayldagi qiymatlar ishlatilmaydi |
| Brauzer | Playwright Chromium | Oʻrnatilgan Chrome (`PLAYWRIGHT_CHANNEL=chrome`) |
| Server porti | 3210 | 3210. 3000-portdagi dev serverga tegilmaydi |
| Yuklama oʻlchovi | Ishlamaydi | Faqat `OBSERVATION_LOAD_FILE` berilsa |
| OT | Ubuntu (GitHub runner) | macOS |

## Nima tekshiriladi

**Baza (PGlite va haqiqiy Supabase):** v1 qoralamalar migratsiyada, qoralama holatida va tuzilma tekshiruvidan oʻtadi; versiyalash va tasdiqlash (faqat Admin, tasdiqlangan oʻzgarmaydi); biriktirilmagan Expert, talaba va TOTP'ni chetlab oʻtgan seans kontent yarata olmaydi; notoʻgʻri tuzilmalar (takror kod, vaznlar ≠ 100, kasr vazn, bandlar tartibi, NULL orqali chetlab oʻtish); eʼlon shartlari va rozilik qoidalari; Storage (kim, qaysi yoʻlga yuklaydi va kim oʻqiydi); kuzatuv, qaydlar, toʻliqlik va topshirish; talabalar bir-birining ishini koʻrmaydi; foiz va natija darajasi hisobi; qaytarish → qayta topshirish → tarix; biriktirilgan Expert baholaydi, boshqasi — yoʻq; Admin oʻz ishini baholay olmaydi; foydalanishdan chiqarilgan versiya oʻz topshirishi bor talabaga koʻrinadi, boshqasiga — yoʻq; «bosqich darsda boʻlmadi» belgisi (faqat kuzatuv boʻlimida, ≥ 40 belgili asoslash bilan); topshirish egasining ismi faqat baholay oladiganga beriladi; RLS va funksiya ruxsatlari roʻyxati.

**Veb birlik:** v1 kontent fayllari Zod sxemasidan oʻtadi (13 boʻlim, 7 mezon, vaznlar 100); javoblarni tozalash; boʻlim toʻliqligi (bazadagi qoida bilan bir xil); foiz va band (bazadagi hisob bilan bir xil); vaqt formati; 4 tilda matn tanlash; dars maydonlari; fayl imzosi tekshiruvi (MP4, PNG, notoʻgʻri imzo, eʼlon qilinganidan katta tana, juda kichik fayl).

**Brauzer (haqiqiy oqim):**
1. Admin xarita va rubrikani tasdiqlaydi, dars yaratadi, MP4 va muqova yuklaydi (davomiylik brauzerda oʻqiladi), rozilikni tasdiqlaydi, eʼlon qiladi; eʼlondan keyin video almashtirilmaydi.
2. Talaba kutubxonada qidiradi, darsni boshlaydi; video server orqali yuklanadi, ±10 soniya va tezlik ishlaydi; qayd qoʻshadi (boʻlimga dalil), tahrirlaydi (vaqt saqlanadi), ikkinchisini oʻchiradi; xaritani toʻldiradi, avtosaqlash, sahifa yangilangach javoblar va qaydlar joyida; axe (WCAG 2.2 AA) xatosiz; topshiradi.
3. Admin qaytaradi → talaba izohni koʻradi, tuzatib qayta topshiradi → Admin baholaydi → talaba 90% va «Yuqori daraja», izoh, urinishlar tarixini koʻradi; axe xatosiz.
4. Kirish nazorati: talaba boshqaruv va baholash sahifalarida «topilmadi» koʻradi; video kirgan talabaga `Range` bilan `206` qaytaradi; kirmagan foydalanuvchiga `404`, sahifadan kirishga yoʻnaltiriladi.
5. Telefon (360 px): bosh sahifa, dars va natijalar gorizontal aylanmaydi.
6. Modul ru, en va uz-Cyrl tillarida ochiladi.
7. **D-68 (video javobi):** Range (boshi, oxiri, oʻrtasi — baytlar faylga aynan teng), 416, notoʻgʻri sarlavha → toʻliq fayl; `Content-Type`, `Cache-Control: private, no-store`, `Cross-Origin-Resource-Policy`, `nosniff`.
8. **D-68 (seans):** soxta cookie → 404; muddati oʻtgan access token → yangilanadi (206, yangi cookie); chiqilgan seansning nusxasi → 404; bloklangan hisob → 404.
9. **B-05:** eʼlon voyaga yetmaganlar belgilanmaguncha rad etiladi; «koʻrinadi» → dars yopiladi, talabaga 404, Admin uchun 206, talabaning natijasi saqlanadi.
10. **CSP:** ish joyi va boshqaruv sahifasida (yuklash, video) CSP buzilishi 0 ta.

**Yuklama oʻlchovi** (`observation-load.spec.ts`, faqat `OBSERVATION_LOAD_FILE` bilan): 43 MB video, server xotirasi va vaqt — natijalar [D-68 auditida](d68-security-audit.md).

Video — sintetik sinov tasviri (VP9 MP4, 6 soniya, 43 KB): Playwright'ning Chromium brauzeri H.264 ni oʻynatmaydi, VP9 ni oʻynatadi. Haqiqiy odam tasviri ishlatilmagan. Testlar oʻz maʼlumotlarini oxirida oʻchiradi (fayllar Storage API orqali, qatorlar sinov hisoblari bilan); tekshirildi — qoldiq yoʻq.

**Regressiya:** login, roʻyxatdan oʻtish, parol tiklash, Admin boʻlimi, hisob sahifasi (parol almashtirish), Portfolio, qulaylik (ikki mavzu), 360 px, JavaScript'siz rejim — barcha mavjud brauzer testlari (52) oʻtdi.

## Testlar topgan va tuzatilgan kamchiliklar

| Kamchilik | Qanday topildi | Tuzatish |
|---|---|---|
| Qaydni tahrirlaganda vaqt joriy video vaqti bilan almashib qolardi | Skrinshotni koʻrib chiqish | Dastur bergan fokus vaqtni almashtirmaydi; testga tekshiruv qoʻshildi |
| Holat yorliqlari (yashil, toʻq sariq) yorugʻ mavzuda kontrast 4,5:1 ga yetmasdi | axe | Matn asosiy rangda, holat rangi — fon va nuqtada |
| Baholash sahifasida daraja kartalari tor, soʻz qoʻshni kartaga chiqardi | Skrinshot | 2 ustunli joylashuv |
| Dinamik sahifalar yigʻishda toʻxtardi (sarlavhadagi til almashtirgich) | `pnpm build` | Namunaviy parametr (`generateStaticParams`) |
| Foydalanishdan chiqarilgan xarita/rubrika bilan eski natija mezon nomlarisiz ochilardi | Kodni koʻrib chiqish | RLS: oʻz topshirishida ishlatilgan versiya oʻqiladi (+ test) |
| Sinov hisoblarini oʻchirishda P jadvallari tashqi kalit xatosiga olib kelardi | Tahlil | Tozalash qadamlari (+ test) |
| Server xato qaytarsa baholash izohlari va dars formasi maydonlari tozalanib ketardi | Mustaqil tekshiruv (ikkala agent) | Izohlar holatda; dars formasi kiritilgan qiymatlar bilan qayta chiziladi; «Yaxshilash kerak» brauzerda oldindan tekshiriladi |
| Izoh chegarasi ilovada 4000, bazada 3000 belgi edi | Mustaqil tekshiruv | 3000 ga tenglashtirildi |
| Ilova ichida sahifadan chiqilganda oxirgi 1,5 soniyadagi javob saqlanmasdi; topshirish paytida xarita tahrirlanardi | Mustaqil tekshiruv | Chiqishda saqlanadi; topshirish paytida xarita va qaydlar qulflanadi |
| Oldinga-orqaga oʻtish joy saqlash soʻrovlari bilan navbatni toʻldirardi | Mustaqil tekshiruv | Ijro paytida ~15 soniyada bir marta (devor soati), oʻtish paytida — yoʻq |
| Ctrl/Cmd+Enter takrorlanib ikki qayd yaratishi mumkin edi; saqlash paytida yozilgan matn yoʻqolardi | Mustaqil tekshiruv | Bir vaqtda bitta saqlash; saqlash paytida maydon faqat oʻqiladi |
| Notoʻgʻri fayl turi yuklanganda JSON oʻrniga 500 qaytardi; 416 javobi 404 ga aylanardi | Mustaqil tekshiruv | 415 `type`; 416 brauzerga uzatiladi |
| Baholash sahifasi 500 qatorli navbatga tayanardi; javoblar hajmi belgilarda, baza chegarasi baytlarda | Mustaqil tekshiruv | `po_submission_student` funksiyasi; bayt hisobi |
| Mos boʻlmagan bosqich uchun ham dalil talab qilinardi (talabani dalil toʻqishga undardi) | Pedagogik tekshiruv | «Bu bosqich darsda boʻlmadi» belgisi (baza va brauzerda bir xil qoida) |
| Baholovchi dalilni videoda tez tekshira olmasdi; oldingi talab koʻrinmasdi | Pedagogik tekshiruv | Vaqt belgilari videoni shu soniyaga olib boradi; dars maʼlumoti va oldingi «Yaxshilash kerak» koʻrsatiladi |
| Mazmun: kuchli tomonlar baholanmasdi; tushunganlikni tekshirish, mustahkamlash, yozuv gigiyenasi koʻrsatkichi yoʻq edi; kuzatib boʻlmaydigan va takrorlanuvchi koʻrsatkichlar; maqsad koʻrinib turgani uchun «maqsadni oʻz soʻzingiz bilan yozing» maʼnosiz edi | Pedagogik tekshiruv | Rubrika va xarita tuzatildi (37 koʻrsatkich), metodika hujjati amalga oshirilgan narsaga moslashtirildi, tasdiqlanmagan daʼvolar belgilandi |
| ru/en: sonlar bilan grammatik moslik, atamalar birligi, tugma nomlari | Pedagogik tekshiruv | ICU koʻplik shakllari, «boʻlim», «qayd», «Bahoni qoʻyish» (+ tasdiqlash) |
| **Talaba oʻz tokeni bilan Storage'dan muddatsiz imzolangan havola olardi** (rozilik va B-05 chetlab oʻtilardi) | Mustaqil xavfsizlik tekshiruvi (2026-12-02), sinov stekida tasdiqlangan | Storage siyosati amal nomini tekshiradi; talabaga faqat yuklab olish (+ baza va brauzer testlari) |
| Ikki oyna yoki qurilma: eski nusxa yangi javoblarni oʻchirardi | Mustaqil tekshiruv | `answers_revision`; eski nusxa saqlanmaydi, foydalanuvchiga tushuntiriladi (+ test) |
| Rozilik yoki B-05 belgisidan keyin eʼlon qilingan dars qoralamaga qaytardi | Mustaqil tekshiruv | Arxivga oʻtadi (+ test) |
| Qoralamada muqova almashsa rozilik qayta soʻralmasdi | Mustaqil tekshiruv | Rozilik va B-05 belgisi tozalanadi (+ test) |
| Javoblar bazada tekshirilmasdi (toʻgʻridan-toʻgʻri API) | Mustaqil tekshiruv | Boʻlim, shakl, baho, uzunlik bazada (+ test) |
| B-05 «koʻrinadi» videosi modul Expertiga ochiq edi | Mustaqil tekshiruv | Faqat Admin (+ test) |
| 416 javobida JSON matni `video/mp4` deb uzatilardi | Mustaqil tekshiruv | Boʻsh tana (+ birlik va brauzer testi) |
| Tarmoq xatosida avtosaqlash «Saqlanmoqda…» da, qayd maydoni «faqat oʻqish»da qotib qolardi | UX tekshiruvi | Xato ushlanadi, «Qayta urinish» ishlaydi |
| Saqlanmagan javoblar faqat xotirada edi | UX tekshiruvi | Shu brauzerda zaxira, keyingi ochilishda tiklanadi (faqat reviziya mos kelsa) |
| Saqlash paneli va «Qayta urinish» sayt sarlavhasi ostida qolardi | UX tekshiruvi | Panel sarlavhadan pastda qotiriladi; fokus sticky elementlar ostida qolmaydi |
| Baholovchi xatoda izohlarini yoʻqotishi mumkin edi; xato forma tepasida koʻrinmasdi | UX tekshiruvi | Amal xatosi formada qoladi; xabar tugmalar yonida va fokus oladi |
| Eʼlon roʻyxati toʻliq boʻlmasa ham «Eʼlon qilish» faol edi | UX tekshiruvi | Tugma faol emas, sababi yozilgan (brauzer testi yangilandi) |
| 360 px da ru/en mezonlar jadvali kengayib ketishi mumkin edi | UX tekshiruvi | Telefonda chiziqlar yashiriladi, matn qatorga oʻtadi |
| Xarita boʻlimlarida sarlavha yoʻq edi; tasdiqlash bosqichida fokus yoʻqolardi; vaqt maydoni telefonda «:» ni bermasdi | UX tekshiruvi | `h3`, fokus boshqaruvi, `inputMode="text"` |

### Qayta audit (mustaqil koʻrib chiquvchi, `55fc31d..3f5fa44`)

| № | Topilma | Daraja | Holat |
|---|---|---|---|
| Q-1 | Next sahifani yashirib saqlaganda («Orqaga», Activity) tiklash qayta ishlab, bitta oynada soxta «stale» berishi mumkin | Yuqori | Tuzatildi: tiklash bir marta va joriy versiya bilan; chiqishdagi saqlash navbat orqali. ~~Brauzerda takrorlanmadi~~ — **2026-12-03: isbotlandi** (J-15): Activity sahifani saqlaydi; muvaffaqiyatsiz saqlash + «Orqaga» stsenariysida guard olib tashlansa brauzer testi yiqiladi (zaxira oʻchadi) |
| Q-2 | Ikki saqlash bir vaqtda kutsa, bir xil versiya bilan ketib soxta «stale» beradi | Yuqori | Tuzatildi: zanjirlangan navbat, versiya va javoblar navbatda olinadi |
| Q-3 | `resilient()` muvaffaqiyatli amaldan keyingi redirectni «Amal bajarilmadi» deb koʻrsatardi («Orqaga» bosilsa takroriy dars yaratish xavfi) | Oʻrta | Tuzatildi: `unstable_rethrow` (+ birlik testi) |
| Q-4 | Saqlash bazaga yozilib, javobi yoʻqolsa, keyingi saqlash doimiy soxta «stale» olardi | Past–oʻrta | Tuzatildi: server bazadagi javoblarni yuborilgani bilan solishtiradi (`canonicalJson`, + birlik testi) |
| Q-5 | Zaxira `localStorage` da chiqishdan keyin ham qolardi (umumiy kompyuter) | Past | Tuzatildi: `sessionStorage` |
| Q-6 | Expert «voyaga yetmaganlar koʻrinadi» darsiga yuklasa va biriktirish xato bersa, faylni oʻchira olmaydi (yetim fayl) | Past | Qabul qilindi, TD-7 |

### Uchinchi koʻrib chiqish (`fd6a138..bfad441`)

| № | Topilma | Daraja | Holat |
|---|---|---|---|
| U-1 | Javobi yoʻqolgan saqlashdan keyin yozishda davom etilsa, soxta «stale» chiqib, keyingi matn yoʻqolishi mumkin edi | Oʻrta | Tuzatildi: brauzer tasdiqlanmagan javoblarni eslab qoladi, server ularni bazada topsa qayta yozadi. **Brauzer testi** (soʻrov serverga yetadi, javob uziladi) va **mutatsion tekshiruv**: tuzatishsiz test yiqiladi |
| U-2 | Navbat har qatorda ruxsat funksiyasini chaqirardi; holat indeksi yoʻq | Past–oʻrta (unumdorlik) | Tuzatildi: Admin huquqi bir marta, qisman indeks; qoida oʻzgarmadi (baza testlari) |
| U-3 | Buzilgan kursor (`Date.parse` yumshoq) sahifani «mavjud emas» qilardi | Past | Tuzatildi: qatʼiy ISO (+ birlik testi) |
| U-4 | Kursor oxiridan keyin sanoq bilan zid boʻsh xabar | Past | Tuzatildi: «Bu sahifada ish qolmadi» |
| U-5 | `flush` tashlasa topshirish tasdiqlash bosqichida qotishi mumkin edi | Past | Tuzatildi: `.catch(() => false)` |

Yangi brauzer stsenariylari (talaba oqimi ichida):
- ikki oyna (eski oyna yozmaydi, topshirish bloklanadi, bazada yangi javob);
- javobi yoʻqolgan saqlashdan keyin yozishni davom ettirish;
- zaxiradan tiklash;
- yozib chiqib, «Orqaga» qaytish;
- natijalar 360 px da 4 tilda.

**Qolgan UX bandlari (2026-12-02):** baho blokiga sarlavha; P boʻlimi uchun `error.tsx` (faqat build va tip tekshiruvi bilan tasdiqlangan — brauzerda xato sunʼiy chaqirilmaydi).

**Tasdiqlanmagan topilma:** «5000 belgidan uzun tahlil jimgina kesiladi» (mustaqil tekshiruv, L1). Tahlil maydonida `maxLength={ANALYSIS_MAX}` allaqachon bor (`map-form.tsx`), brauzer uzunroq matn kiritishga yoʻl qoʻymaydi.

## Maʼlum cheklovlar

- **e2e: `username-available` — tuzatildi.**
  - **Sabab:** test «maxfiy kalit sozlanmagan» serverni tekshiradi, lekin kalitni bermaydi. Next.js berilmagan oʻzgaruvchini `apps/web/.env.local` dan toʻldiradi (`@next/env`: faqat `typeof process.env[key] === 'undefined'` boʻlsa). Shuning uchun lokal kompyuterda kalit oʻrnatilib qolardi. Fayl oʻqilmadi; sabab Next.js manba kodi va tajriba bilan aniqlandi.
  - **Rad etilgan yechim:** `NODE_ENV=test` hujjatlashtirilgan (`.env.local` yuklanmaydi), lekin yigʻilgan serverda React'ning ishlab chiqish versiyasini yuklaydi.
  - **Qoʻllangan yechim:** test kalitni aniq boʻsh beradi (`SUPABASE_SECRET_KEY: ""`), shunda Next uni fayldan toʻldirmaydi. Ilovada boʻsh qiymat «berilmagan» deb hisoblanadi (`env.ts`, birlik testi bilan). Bu production uchun ham toʻgʻri xatti-harakat: `KEY=` yozilgan joylash fayli — sozlanmagan kalit.
  - **Natija:** lokal 49/49, CI'da ham.
- Brauzer testi H.264 kodekini Chromium'da tekshira olmaydi (yuqoriga qarang); haqiqiy darslar uchun MP4/H.264 tavsiya etiladi — Chrome, Edge, Safari va Firefox uni oʻynatadi.
- Katta video (yuzlab MB) yuklash lokal Storage chegarasi (50 MiB) sababli lokal testlanmagan; oqim bilan uzatish kichik faylda tekshirilgan.
- **Juda katta video yuklash vaqti:** `next start` soʻrovni qabul qilishni 300 soniya bilan cheklaydi (Node.js standarti). Sekin tarmoqda gigabaytli video shu vaqtga sigʻmasligi mumkin. Production uchun tavsiya: Storage'ga toʻgʻridan-toʻgʻri, davom ettiriladigan yuklash (TUS yoki imzolangan yuklash havolasi) yoki server va proksi vaqt chegaralarini oshirish. Hozircha video hajmini oʻrtacha (masalan, 720p, bir necha yuz MB) saqlash tavsiya etiladi.
