# P moduli — ish jurnali (qarorlar, foyda, xavf, tekshiruv)

Har bir muhim qaror yoki oʻzgarish: nima, nima uchun, foyda va xavf, qanday tekshirildi, natija. Yangilari yuqorida. Qisqa nazoratchi koʻrinishi: [docs/ai-supervisor/](../../../ai-supervisor/CHECKPOINTS.md).

## 2026-12-03 — bekor qilingan video yuklash

### J-22. «Bekor qilish»dan keyin ham fayl darsga biriktirilishi mumkin edi

- **Topilma:** brauzer testlarini qayta yurgizishda D-68 video testi bir marta yiqildi: dars videosi kutilgan sinov fayli emas, TD-1 sinovida **bekor qilingan** 1 MB fayl edi. Sabab: fayl serverga to'liq yetib bo'lgach Admin «Bekor qilish» bosgan bo'lsa, server Storage'ga yuklashni va `po_attach_lesson_media` ni baribir tugatardi; bu keyingi yuklashdan keyin tugasa, eski (bekor qilingan) video yangisining o'rnini egallardi.
- **Yechim (faqat P):** media route mijoz uzilganini (`request.signal`, Next mijoz yopilganda bekor qiladi) kuzatadi: signal Storage'ga yuklashga uzatiladi (`uploadObject(..., signal)` → `aborted`), mijoz uzilgan bo'lsa fayl biriktirilmaydi va Storage'dagi nusxa o'chiriladi. Biriktirish allaqachon tugagan bo'lsa (bekor qilish juda kech) — fayl qoladi, bu cheklov.
- **Isbot:** yangi e2e testi (yig'ilgan ilova + o'z soxta Supabase'i, Storage javobi kechiktiriladi, mijoz tanani to'liq yuborib uziladi): tuzatish bilan — biriktirilmaydi, o'chiriladi; tuzatishsiz (mutatsiya) — test yiqiladi. Nazorat holati (uzilishsiz) — biriktiriladi. Brauzer testiga ham tekshiruv qo'shildi (bekor qilingandan keyin darsda video yo'q).
- **Testlar:** birlik 289 (+3), e2e 56 (+2), brauzer 64, integratsiya 28 (+3 o'tkazildi: `first-admin` sinov stekida faol Admin bor), tsc, ESLint.

## 2026-12-03 — P sahifasi maʼlumot yuklamasdi (lokal muhit)

### J-21. P jadvallari bazada yoʻq: alohida xabar va server jurnali

- **Belgi:** 3000-portdagi dev serverda P sahifalari «Maʼlumotlarni hozir yuklab boʻlmadi. Birozdan keyin sahifani yangilang» deb koʻrsatardi; server jurnalida faqat `GET /uz/observation 200`.
- **Ildiz sabab (isbotlangan):** dev server asosiy lokal stekka ulangan, u yerda P migratsiyalari qoʻllanmagan (Q-1): `po_*` jadvallari 0 ta. PostgREST `po_lessons` uchun `404 PGRST205` («Could not find the table … in the schema cache») qaytaradi. Kod xatosi emas.
- **Kamchilik (kodda):** P yuklovchilari bazadagi xatoni jim yutardi (`{ ok: false }`, jurnalsiz) va doimiy holat uchun ham «birozdan keyin yangilang» xabari chiqardi.
- **Yechim (faqat P):** `server.ts` — `loadFailed(scope, error)`: jurnalga faqat texnik kod (`[pilla-web] observation.load.<yuklovchi> code=<kod>`, xato matni, manzil va maʼlumot yozilmaydi); jadval yoki funksiya topilmasa (`PGRST205`, `PGRST202`, `42P01`, `42883`) — `notInstalled`, boshqasi — `failed`. `unavailableReason(...)` sahifaga sababni beradi; `ObservationUnavailable` `notInstalled` uchun alohida xabar koʻrsatadi (`Observation.errors.notInstalled`, 4 tilda): qayta yuklash yordam bermasligi va administratorga murojaat.
- **Qaytarib boʻlmaydigan amal yoʻq:** migratsiya, Auth va boshqa modullarga tegilmadi. Asosiy lokal baza faqat oʻqib tekshirildi.
- **Tekshiruv:** sinov stekida (`pilla_iso`) P migratsiyasi `psql -1` bilan rollback qilinib, xato aynan takrorlandi (`PGRST205`); brauzerda yangi xabar va jurnaldagi kod koʻrildi; keyin ikkala migratsiya `-1` bilan qayta qoʻllandi va maʼlumotli holat tekshirildi. Birlik testlari +4 (286), e2e 54, P va a11y brauzer testlari 19/19.
- **Xavf (past):** `PGRST202` funksiya parametrlari mos kelmaganda ham chiqadi — u holda ham «ishga tushirilmagan» xabari koʻrinadi; jurnaldagi kod tashxisga yetarli. Jadval yoʻq boʻlsa har sahifa ochilishida 1–3 jurnal qatori yoziladi.
- **Lokal muhit (egasi qarori, B variant):** dev server sinov stekiga ulangan (`.env.local`, zaxira bilan; repoga tushmaydi). Q-1 ochiq qoladi.

## 2026-12-03 — yakuniy mustahkamlash (production-readiness auditi)

### J-20. Qoʻshimcha audit: muvaffaqiyat xabarlari kontrasti (WCAG 1.4.3), Admin sahifalari 360 px va axe

- **Topilma (axe, oldindan mavjud):** P sahifalarida muvaffaqiyat xabari sahifa fonida turadi (dars va versiya yaratildi, topshirildi, baholandi). Yashil matn yashil fon ustida **4,25:1** (talab 4,5:1). Avval axe bu holatlarda yurgizilmagan edi.
- **Yechim:** P uchun `SuccessNotice` (`components/observation/ui.tsx`): matn asosiy rangda, yashil chegara va fon. Umumiy `FormMessage` (`components/forms`, auth moduli bilan umumiy) oʻzgartirilmadi; u yerda ham shu muammo boʻlishi mumkin — **boshqa modul, tegilmadi** (hisobotda qayd etildi).
- **Qoʻshilgan tekshiruvlar:** axe — Admin dars sahifasida (yangi maydon, ogohlantirish, yuklash bloki), topshirilgandan keyingi natijalar sahifasida, baholangandan keyingi navbatda, yetim fayllar blokida; 360 px — Admin boshqaruvi va dars sahifasi 4 tilda.
- **Markdown havolalari:** P va nazoratchi hujjatlarida ichki havolalar tekshirildi — 0 ta buzilgan.

### J-19. TD-7: yetim fayllarni aniqlash va Admin tugmasi bilan tozalash

- **Qachon qoladi:** biriktirish xato berib, oʻchirish ham muvaffaqiyatsiz boʻlganda; eski faylni oʻchirish muvaffaqiyatsiz boʻlganda; server yuklash va biriktirish oraligʻida toʻxtaganda; Expert «voyaga yetmaganlar koʻrinadi» darsiga yuklaganda (oʻchira olmaydi).
- **Aniqlash:** `po_media_orphans()` — faqat Admin, faqat oʻqish; P bucket'idagi, hech bir darsning joriy video yoki muqovasi boʻlmagan va 24 soatdan eski fayllar (yosh fayl — hali biriktirilayotgan boʻlishi mumkin).
- **Tozalash (avtomatik emas):** Admin tugmani bosadi va tasdiqlaydi. `po_record_media_cleanup()` har bir nomni shu paytda qayta tekshiradi va auditga yozadi. Server faqat tasdiqlangan nomlarni Admin'ning oʻz seansi bilan Storage API orqali oʻchiradi. Storage siyosati ham joriy fayllarni oʻchirishga yoʻl qoʻymaydi (ikki qatlam).
- **Xavfsizlik isboti:** baza testi (joriy, yosh, boshqa bucket'dagi va mavjud boʻlmagan nomlar chiqarib tashlanadi; Expert va talaba — PL001; 1000 dan ortiq roʻyxat rad etiladi) va brauzer testi (yetim fayl oʻchadi, darsning joriy video va muqovasi qoladi, audit yozilgan, axe).
- **Ataylab qilinmagan:** davriy avtomatik oʻchirish (cron) — ruxsat kerak. Men hech qanday haqiqiy faylni oʻchirmadim (faqat sinov stekidagi test fayllari).
- **UX tuzatishi (test topgan):** tozalashdan keyin son 0 ga tushganda natija xabari yoʻqolardi — blok bitta doimiy komponentga birlashtirildi.

### J-18. TD-1: mavjud arxitektura doirasidagi yuklash yaxshilanishlari

- **Aniqlangan cheklov:** Node `requestTimeout` = 300 000 ms (Node 24), `next start` uni oʻzgartirmaydi (`next/dist/server/lib/start-server.js` faqat `keepAliveTimeout` ni sozlaydi). Tezlik va hajm: 2 Mbit/s → ~75 MB, 10 Mbit/s → ~375 MB 5 daqiqada.
- **Topilgan xato:** yuklash tugmasi video metadata oʻqilayotganda (20 s gacha) faol qolardi — ikki bosish ikki parallel yuklash boshlardi. Yechim: `useRef` himoyasi (bir tsikldagi ikki bosish ham), tugma tayyorgarlikda ham bloklanadi. **Mutatsiya:** himoya olib tashlansa brauzer testi 2 ta soʻrovni koʻradi va yiqiladi.
- **Qoʻshildi:**
  - qolgan vaqt bahosi («taxminan 8:53 qoldi»);
  - joriy tezlik boʻyicha umumiy vaqt server chegarasining 90 foizidan oshishi kutilsa — oldindan ogohlantirish va maslahat (720p eksport, tezroq tarmoq);
  - 408 yoki chegaraga yaqin uzilish — «vaqt chegarasi» xabari (oddiy tarmoq xatosidan farqli).
- **Ataylab qilinmagan:** resumable (TUS) yuklash va server chegarasini oshirish — infratuzilma va egasining qarori (D-70). Katta fayl (yuzlab MB) bilan haqiqiy sekin tarmoqda sinov yoʻq (TD-6).
- **Tekshiruv:** birlik (+2, `uploadForecast`); brauzer — CDP bilan yuklash tezligi ~1 KB/s va 1 MB lik video (MP4 `free` qutisi bilan): qolgan vaqt va ogohlantirish koʻrinadi, «Toʻxtatish» ishlaydi; bir tsiklda ikki bosish — bitta soʻrov.

### J-17. TD-5: kutilgan dars davomiyligi va Admin ogohlantirishi

- **Nima:** `po_lessons.expected_duration_minutes` (ixtiyoriy, 5–240), `po_save_lesson` ning oxirgi parametri (standart qiymat — mavjud chaqiruvlar buzilmaydi), formada «Dars davomiyligi, daqiqa». `durationMismatch()`: farq kutilgan vaqtning 10 foizidan, kamida 3 daqiqadan katta boʻlsa, Admin sahifasida ogohlantirish chiqadi (4 tilda).
- **Ataylab qilinmagan:** eʼlonni bloklash. Metadata oʻqilmasa yuklash avvalgidek «oʻqib boʻlmadi» deb rad etiladi: brauzer oʻqiy olmagan videoni talaba ham koʻra olmaydi. Endi bu cheksiz kutmaydi (20 s, J-15).
- **Chegara (10 %, kamida 3 daqiqa)** — dizayn qarori. Manba yoʻq, T-1 boʻyicha ekspert yoki egasi oʻzgartirishi mumkin.
- **Sinov steki:** migratsiya oʻzgargani uchun rollback va qayta qoʻllash bajarildi. Birinchi urinishda rollback `-1` (bitta tranzaksiya) bayrogʻisiz yurgizildi: `set local` ishlamadi, skript bucket oʻchirishda toʻxtadi va oldingi 3 ta `drop policy` sinov stekida bajarilib qoldi. Toʻgʻri buyruq bilan (`-1`, skript sarlavhasidagidek) qayta bajarildi, siyosatlar tiklandi. Asosiy bazaga tegilmagan. Saboq: Q-1 runbook'idagi `-1` majburiy (migration-audit §7).
- **Tekshiruv:** PGlite 585, haqiqiy Supabase 616 (+1 baza testi), birlik +3, brauzer (Admin testi: 45 daqiqa va 6 soniyalik video — ogohlantirish koʻrinadi, keyin eʼlon qilinadi). Q-1 xeshlari yangilandi.

### J-16. TD-9: ilova darajasidagi soʻrovlar chegarasi; gateway taklifi

- **Nima:** `lib/observation/rate-limit.ts` — kirgan foydalanuvchi boʻyicha, server xotirasida, sirpanuvchi oyna (joriy va oldingi oyna, vaznli). Barcha P server amallari (`rpc()`), avtosaqlash manzili, video va muqova yoʻli, yuklash yoʻli. Chegaradan oshganda `rateLimited` (429 + `Retry-After`), 4 tilda xabar.
- **Nima uchun xotirada:** bazaga har soʻrovda yozuv avtosaqlash yukini ikki baravar oshiradi; auth cheklagichi maxfiy kalit talab qiladi va boshqa modulga tegishli. Rejalashtirilgan deploy — bitta `web` konteyneri (DEPLOYMENT_GUIDE).
- **Xavf va cheklov:** bir nechta nusxada hisob nusxalar soniga koʻpayadi; kirmagan soʻrovlar oqimi yopilmaydi — gateway kerak ([gateway-proposal.md](gateway-proposal.md), qoʻllanmagan). Kalit — tokendagi `sub` (tekshirilmagan): soxta token bazada rad etiladi.
- **TD-10 boʻyicha topilma:** brauzer Supabase'ga murojaat qilmaydi (CSP `connect-src 'self'`) — Supabase API'ni tashqariga ochmaslik imzolash yoʻlini butunlay yopadi. Taklif; egasining qarori (G-1).
- **Tekshiruv:** birlik (+5: chegara, oyna sirpanishi, kalitlar soni, oddiy avtosaqlash chegaraga urilmasligi, funksiya → qoida); brauzer (+1: 125 soʻrovdan 120 tasi oʻtadi, 5 tasi 429; boshqa foydalanuvchi cheklanmaydi).

### J-15. Q-1: tiklash brauzerda isbotlandi; sahifadan chiqishda saqlanmay qolish xatosi topildi va tuzatildi

- **Tekshiruv natijasi (oldingi xulosa notoʻgʻri edi):** Next 16 Activity dars sahifasini «Orqaga»da **saqlaydi** (DOM belgisi saqlanishi bilan tekshirildi). J-5/Q-1 dagi «bu sozlamada «Orqaga» sahifani qayta oʻrnatadi» degan izoh notoʻgʻri; Q-1 mutatsiyasi oldin yiqilmagani — stsenariy guard muhim boʻlgan holatni qamramagani uchun.
- **Topilgan xato (brauzer testi bilan):** javob yozilib, 1,5 soniya ichida ilova ichidagi boshqa sahifaga oʻtilsa, chiqishdagi saqlash **bajarilmasdi**: server amali yangi sahifa manziliga yuborilardi, u sahifa toʻplamida amal yoʻq — server HTML qaytarardi («An unexpected response was received from the server»). Matn faqat brauzer xotirasida qolardi.
- **Yechim:** avtosaqlash doimiy manzilga koʻchirildi — `POST /api/observation/answers/{id}` (route handler; Origin tekshiruvi, JSON, 450 KB chegarasi, shakl tekshiruvi `parseSaveRequest`). Sahifadan chiqish va oyna yashirilishida `fetch` `keepalive` bilan (≤ 60 KB; oyna yopilganda ham yetib boradi). Saqlash mantigʻi `lib/observation/save.ts` ga koʻchdi; server amali `saveAnswersAction` olib tashlandi.
- **Yangilash poygasi (testda takrorlandi va tuzatildi):** sahifa yangilanganda yangi sahifa oldingi sahifaning saqlashi bazaga yozilishidan **oldin** chizilishi mumkin — keyingi saqlash soxta «stale» olardi. Tuzatish:
  - muvaffaqiyatli saqlashdan keyin brauzerda matnsiz belgi «saqlangan versiya N» qoladi; yangi sahifa oʻzidan yangiroq belgini koʻrsa, bir marta qayta yuklanadi;
  - natijasi nomaʼlum yozuvlar (oxirgi 3 tasi) zaxirada va soʻrovda (`unacknowledged[]`) yuboriladi: bazada shulardan biri tursa — oʻz yozuvi, ziddiyat emas;
  - zaxira bazadagi yangiroq versiya ustidan ham tiklanadi, agar u versiya aynan shu oynaning nomaʼlum yozuvi boʻlsa (seans tugab qayta kirish holati). Boshqa oyna yoki qurilmaning javobi ustidan yozilmaydi.
- **Seans tugashi:** saqlash `signedOut` qaytaradi; ish joyida tushuntirish va «Qayta kirish» havolasi; javoblar shu oynada zaxirada, qayta kirgach tiklanadi va saqlanadi (4 tilda matn).
- **Video davomiyligini oʻqish** (yuklash formasi) cheksiz kutib qolishi mumkin edi (metadata hodisasi kelmasa) — 20 s chegarasi.
- **Testlar:**
  - brauzer: yangi test — «Orqaga» (Activity saqlanishi va chiqishda bazaga yetish), muvaffaqiyatsiz saqlash + «Orqaga» (zaxira saqlanadi), javobi yoʻqolgan saqlash, internet uzilishi (`setOffline`), darhol yangilash, seans tugashi va qayta kirish;
  - mutatsion: `restoreChecked` guard olib tashlansa test yiqiladi (zaxira oʻchadi) — Q-1 endi test bilan isbotlangan;
  - barqarorlik: toʻliq P brauzer fayli 10 marta ketma-ket oʻtdi (tuzatishdan oldin taxminan har 3–4 yurgizishdan biri yiqilardi);
  - birlik (`parseSaveRequest`, `clampPosition`), e2e (yangi manzil: 403, 404/405, 415, 400, 413, seanssiz — `signedOut`).

## 2026-12-02 — 15 soatlik avtonom rejim

### J-14. Uchinchi mustaqil koʻrib chiqish (U-1…U-5)

- **Eng muhimi U-1:** tarmoq javobi yoʻqolgan saqlashdan keyin yozishni davom ettirish soxta ziddiyatga va matn yoʻqolishiga olib kelishi mumkin edi.
- **Yechim:** «tasdiqlanmagan» javoblar serverda bazadagi bilan solishtiriladi. Mos kelsa, bir marta qayta yoziladi. Versiya tekshiruvi saqlanadi, faqat oʻz maʼlumoti.
- **Tekshiruv:**
  - Playwright saqlash soʻrovini serverga yetkazib javobini uzadi (`route.fetch` + `abort`); keyingi saqlash oʻtadi, qayta yuklashda matn joyida;
  - mutatsion tekshiruv: tuzatish oʻchirilganda test yiqildi («Saqlandi» oʻrniga soxta ziddiyat).
- **U-2…U-5:** unumdorlik (Admin huquqi bir marta, qisman indeks), qatʼiy kursor, boʻsh sahifa xabari, `flush` xatosida qotmaslik.

### J-13. Qolgan UX bandlari; TD-4 boʻyicha qaror

- **Bajarildi:**
  - natijalar va baholash sahifasidagi baho blokiga sarlavha (qaror matni `h2`, takrorsiz);
  - P boʻlimi uchun `error.tsx`: kutilmagan render xatosida sabab koʻrsatilmaydi; «Qayta urinish» (Next 16 `retry`) va bosh sahifa; sarlavha fokus oladi.
- **Tekshiruv:**
  - tsc, eslint, i18n, build;
  - `error.tsx` brauzer testida chaqirilmaydi: xatoni sunʼiy kiritish kerak boʻladi, bu ishlab chiqarish kodiga tegish.
- **TD-4 (telefonda boʻlim ichida qayd) bajarilmadi — ataylab.**
  - Egasining talabi: «Yangi funksiya qoʻshishdan oldin uning haqiqiy zaruratini isbotla».
  - Hozir: telefonda qayd paneli xarita ustida; boʻlimdan boshlangan qayd saqlangach shu boʻlimga qaytadi; 360 px testlari oʻtadi.
  - Zarurat dalili (telefon ulushi, foydalanuvchi fikri) yoʻq. Sinov davridan keyin qaror.

### J-12. Bazadagi xarita va rubrika tekshiruvi ilova sxemasi bilan tenglashtirildi

- **Nima:** `po_map_valid`, `po_rubric_valid` + yangi `private.po_text_ok`.
  - Koʻp tilli matnlar: `uz` boʻsh emas, hammasi 3000 belgigacha.
  - Boʻlim `group`.
  - Sonlar: 1–40 boʻlim, ≤ 12 koʻrsatkich, 1–20 mezon, 1–10 natija darajasi.
  - Daraja tavsiflari.
- **Sabab:** mustaqil xavfsizlik tekshiruvi. Toʻgʻridan-toʻgʻri RPC bilan bazadan oʻtib Zod'dan oʻtmagan tuzilma ilovada jimgina tushib qolardi va dars sahifalari buzilardi (faqat kontent tayyorlovchi qila oladi).
- **Xavf:** mavjud v1 mazmun rad etilishi. Tekshirildi: v1 xarita va rubrika qattiq tekshiruvdan oʻtadi (baza testi va sinov steki).
- **Tekshiruv:**
  - 10 ta yangi notoʻgʻri tuzilma holati rad etiladi;
  - PGlite 584, haqiqiy Supabase 615;
  - rollback tranzaksiyada sinaldi.

### J-11. Keyingi vazifa tanlandi va bajarildi: baholovchi navbatida sahifalash (TD-2)

- **Maqsad:** 500 dan ortiq topshirilgan ishda eskilari navbatda jimgina koʻrinmay qolmasin (toʻgʻrilik muammosi).
- **Nega shu vazifa:** P doirasidagi qolgan ishlar ichida maʼlumot koʻrinmay qolishiga olib keladigan yagona band. TD-4 — qulaylik masalasi.
- **Xavf:** SQL oʻzgarishi, ruxsatlar. Yumshatildi: ruxsat oʻzgarmadi (`po_can_review`), `search_path=''`, `SECURITY DEFINER`, API roʻyxati testi yangilandi.
- **Topilgan nozik joy:** testda `node-pg` vaqtni JS `Date` ga aylantirib mikrosoniyalarni kesadi, natijada ikkinchi sahifada takror qator chiqdi. Ilova kursorni PostgREST matnidan oladi, shuning uchun aniq. Test matnga oʻtkazildi; arxitektura hujjatida ogohlantirish.
- **Tekshiruv:**
  - PGlite 584, haqiqiy Supabase 615;
  - birlik 269;
  - brauzer — navbat sahifasi baholash oqimida.

### J-10. Qayta audit: mustaqil koʻrib chiquvchi topilmalari (Q-1…Q-6)

- **Nima:** saqlash navbati (zanjir), bir martalik tiklash, chiqishdagi saqlash navbat orqali, `unstable_rethrow`, yoʻqolgan javobni serverda solishtirish, `sessionStorage`.
- **Foyda:** bitta oynada soxta ziddiyat va «Orqaga» bosilganda takroriy dars yaratish xavfi yoʻqoladi; umumiy kompyuterda matn qolmaydi.
- **Xavf:** `sessionStorage` brauzer yopilsa zaxirani yoʻqotadi. Qabul qilindi: asosiy holat (tarmoq uzilishi va sahifani yangilash) saqlanadi; maxfiylik ustun.
- **Tekshiruv:**
  - birlik 268;
  - brauzer: ikki oyna, tiklash, «Orqaga», 360 px × 4 til.
  - **Mutatsion tekshiruv halol natijasi:** Q-1 tuzatishi olib tashlanganda ham brauzer testi oʻtdi. Bu sozlamada «Orqaga» sahifani qayta oʻrnatadi, shuning uchun Q-1 brauzerda takrorlanmaydi. Tuzatish himoya sifatida qoldirildi va hujjatlashtirildi. **2026-12-03 tuzatish: bu xulosa notoʻgʻri edi** — Activity sahifani saqlaydi; Q-1 endi brauzer testi va mutatsiya bilan isbotlangan (J-15).

### J-9. Rubrika natija tavsiflari tuzatildi (mazmun, qoralama)

- **Nima:** 3 ta oʻzbekcha tavsifda nuqtadan keyin kichik harf; «Boshlangʻich» va «Rivojlanayotgan» tavsiflari yakuniy bahodan keyin ham «qayta topshiring» der edi, ilovada esa yakuniy bahodan keyin qayta topshirib boʻlmaydi.
- **Foyda:** talaba notoʻgʻri koʻrsatma olmaydi.
- **Xavf:** pedagogik mazmunga tegish. Yumshatildi: faqat ilova xatti-harakatiga moslash; ekspert paketidagi «Mazmundagi oʻzgarishlar» jadvaliga yozildi.
- **Tekshiruv:**
  - seed va ekspert hujjatlari JSON dan qayta yaratildi;
  - sinov stekida rollback va qayta qoʻllash;
  - PGlite 583, haqiqiy Supabase 614, birlik 266.

### J-8. Ekspert paketi yuborishga tayyor holga keltirildi

- **Nima:**
  - [open-questions.md](../expert-review/open-questions.md): 26 savol (E-1…E-13, O-1…O-9, H-1, H-2, T-1, T-2), 7 band bilan;
  - [sources-review.md](sources-review.md): normativ va ilmiy manbalar, amaldagi holati va tekshirish darajasi;
  - README'da yuborish roʻyxati, xeshlar, xat qoralamasi;
  - shablonda E-1…E-13.
- **Foyda:** ekspert har bir savolga aniq qaror bera oladi; eskirgan hujjat (VMQ №187) amaldagi standart deb koʻrsatilmaydi.
- **Xavf:** AI toʻplagan manba notoʻgʻri talqin qilinishi. Yumshatildi: har manbada tekshirish darajasi; [AI] va [M] ajratilgan; maqola mazmuni «tekshirilsin» deb belgilangan.
- **Tekshiruv:** manbalar fon agenti tomonidan lex.uz, president.uz, gov.uz, Crossref orqali tekshirilgan; repozitoriyga faqat tekshirilganlik darajasi bilan kiritildi.
- **Qilinmagan (ruxsat talab qiladi):** ekspertga yuborish, ekspert nomi yoki roziligi.

### J-7. Rate limiting — infratuzilma darajasida (TD-9)

- **Nima:** P amallariga soʻrovlar sonini cheklash kodda qoʻshilmadi; texnik qarz sifatida yozildi.
- **Sabab:**
  - loyihadagi cheklagich (`lib/auth/rate-limit.ts`) maxfiy kalit talab qiladi va har urinishni bazaga yozadi: avtosaqlash yuki ikki baravar oshadi;
  - auth moduliga tegish kerak boʻladi;
  - bazada vaqt boʻyicha cheklov testlarda ishonchsiz.
- **Xavf:** production'gacha kirgan foydalanuvchi yuklama hujumi qila oladi (qator oʻsishi chegaralangan).
- **Tavsiya:** gateway yoki proksida cheklash.

### J-6. UX va accessibility tuzatishlari (`3f5fa44`)

- **Nima:**
  - tarmoq xatosida qotib qolmaslik (avtosaqlash, qaydlar, barcha formalar — `resilient.ts`);
  - javoblarni brauzerda zaxiralash;
  - sticky panel sarlavha ostidan chiqarildi;
  - fokus sticky ostida qolmaydi;
  - baholash xatosi tugma yonida va fokus oladi;
  - ekran oʻquvchi xabarlari kamaytirildi;
  - xarita boʻlimlarida `h3`;
  - eʼlon tugmasi tayyor boʻlmaguncha faol emas;
  - JSON tekshiruvi natijasi koʻrinadi;
  - 360 px jadval;
  - tarjimalar.
- **Foyda:** talaba va baholovchi maʼlumotni yoʻqotmaydi; WCAG 2.2 (2.4.11 fokus yashirilmasligi, 4.1.3 holat xabarlari).
- **Xavf:** brauzer zaxirasi umumiy kompyuterda saqlanmagan matnni qoldirishi. Yumshatildi: faqat saqlanmagan qism; muvaffaqiyatli saqlash va topshirishda oʻchiriladi; kalit kuzatuv identifikatori boʻyicha.
- **Tekshiruv:** tsc, eslint, birlik 266 (`resilient`, `forwardableRange` testlari), brauzer 61 (axe, 360 px, 4 til).
- **Tasdiqlanmagan topilma:** L1 (5000 belgi kesilishi): `maxLength` allaqachon bor.

### J-5. Xavfsizlik tuzatishlari S1–S9 (`3f5fa44`)

- **Nima:**
  - S1 — talabaga Storage'da faqat yuklab olish (`storage.operation`);
  - S2 — javoblar reviziyasi;
  - S3 — eʼlon qilingan dars arxivga;
  - S4 — qoralamada muqova rozilikni tozalaydi;
  - S5 — javoblar bazada tekshiriladi;
  - S7 — audit tafsiloti;
  - S8 — 416;
  - S9 — B-05 videosi faqat Admin.
- **Sabab:** mustaqil xavfsizlik tekshiruvi. S1 sinov stekida tasdiqlangan: oddiy foydalanuvchi tokeni bilan 10 yillik imzolangan havola berildi.
- **Rad etilgan alternativalar (S1):**
  - videoni maxfiy kalit bilan oqimlash — D-68 tamoyilini buzadi;
  - rozilik bekor qilinganda faylni koʻchirish — eʼlon davomida berilgan havolalarni yopmaydi.
- **Xavf:** Storage amal nomlari kelajakdagi Storage versiyasida oʻzgarishi. Yumshatildi:
  - `storage.` prefiksli va prefikssiz nomlar qabul qilinadi;
  - sozlama yoʻq boʻlsa rad etiladi (xavfsiz tomonga);
  - brauzer testi haqiqiy Storage bilan yuklab olishni (206) tekshiradi — oʻzgarsa CI darhol koʻrsatadi.
- **Tekshiruv:**
  - rollback → qayta qoʻllash (sinov steki);
  - PGlite 583 (+4), haqiqiy Supabase 614 (+4);
  - brauzer: talaba tokeni bilan imzolash havola bermaydi, yuklab olish 206.

### J-4. Migratsiya faylining oʻzi tahrirlandi (yangi migratsiya emas)

- **Sabab:** `20261202100000` hech bir asosiy bazaga qoʻllanmagan (Q-1). Bitta yaxlit migratsiya auditni soddalashtiradi.
- **Xavf:** fayl allaqachon qoʻllangan muhit bilan nomuvofiqlik. Bunday muhit faqat sinov steki — u rollback va qayta qoʻllash bilan yangilandi. Asosiy baza va production'ga qoʻllanmagan.
- **Tekshiruv:** [migration-audit.md](migration-audit.md) da yangi xeshlar va oʻzgarishlar tarixi.

### J-3. Uzilgan yuklash koʻrish xavfsizligiga taʼsir qilmaydi (D-68, TD-1)

- **Tekshiruv:** sinov stekida 50 MB deb eʼlon qilingan yuklash 5 MB dan keyin uzildi:
  - `storage.objects` da 0 qator;
  - diskda fayl yoʻq;
  - oʻqish rad etildi.
- **Natija:** [d68-security-audit.md](d68-security-audit.md).

### J-2. D-68 shartli tasdiqlangan; resumable upload faqat loyiha

- **Egasining qarori (D-70):** yangi yuklash arxitekturasi qurilmaydi.
- **Natija:** [resumable-upload-design.md](resumable-upload-design.md) — imzolangan TUS yuklash tavsiya etiladi (Supabase hujjati asosida).

### J-1. Holat fayllari (ChatGPT nazoratchisi uchun)

- **Nima:** `docs/ai-supervisor/` dagi 5 ta fayl.
- **Yangilanish:** har bosqich, commit va test toʻplamidan keyin.
