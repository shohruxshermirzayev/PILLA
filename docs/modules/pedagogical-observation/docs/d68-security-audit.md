# D-68 — videoni server orqali uzatish: xavfsizlik auditi

Sana: 2026-12-02. **Holat: SHARTLI TASDIQLANGAN** (egasi, 2026-12-02; D-70). Shart: TD-1 (katta videoni sekin tarmoqda yuklash) texnik qarz sifatida production oldidan hal qilinadi; quyidagi 8 talab testlar bilan har safar tekshirilib turadi.

Qaror: dars videosi va muqovasi imzolangan havola (D-66) oʻrniga **server orqali, foydalanuvchining oʻz tokeni bilan oqim** sifatida beriladi (`GET /api/observation/lessons/{id}/video|poster`). Egasining sharti: quyidagi talablar tekshirilmaguncha D-68 yakuniy tasdiqlangan deb belgilanmaydi.

Tekshiruv usuli:
- avtomatik testlar (haqiqiy brauzer, yigʻilgan ilova, alohida sinov Supabase stekida);
- kodni koʻrib chiqish;
- lokal resurs oʻlchovi.

Barcha testlar `apps/web/tests/browser/observation.spec.ts` va `supabase/tests/pedagogical-observation.test.ts` da. Ular CI'da ham har safar ishlaydi; yuklama oʻlchovi bundan mustasno, u faqat lokal ishga tushiriladi.

## Natijalar

| # | Talab | Natija | Dalil |
|---|---|---|---|
| 1 | Har bir soʻrovda autentifikatsiya va avtorizatsiya | **Bajarildi** | Yoʻl har soʻrovda tokenni tekshiradi (`getClaims`). Dars yoʻli bazadan foydalanuvchi seansi bilan olinadi (RLS). Faylni Storage foydalanuvchi tokeni bilan RLS orqali beradi (`po_media_readable`). Server maxfiy kalitni ishlatmaydi |
| 2 | Boshqa foydalanuvchi videosiga kirib boʻlmasligi | **Bajarildi** (2026-12-02 da kuchaytirildi, pastda) | Video shaxsiy emas, darsga tegishli. Talabaga faqat quyidagi shartlarning hammasi bajarilganda beriladi: dars eʼlon qilingan (yoki arxivda va unda talabaning ishi bor), rozilik tasdiqlangan, voyaga yetmaganlar koʻrinmasligi belgilangan, hisob faol. Testlangan: qoralama va boshqa fayl yoʻli (baza testi); «voyaga yetmaganlar koʻrinadi» → talabaga 404, kontent tayyorlovchiga 206; bloklangan hisob → 404; kirmagan → 404; talaba boshqaruv sahifalarida «topilmadi» |
| 3 | HTTP Range va Content-Range | **Bajarildi** | Test qilingan holatlar: `bytes=0-99` → 206, `Content-Range: bytes 0-99/<hajm>`, 100 bayt; `bytes=-100` (oxiri) → 206; `bytes=1000-1999` → 206, baytlar faylning oʻsha qismiga aynan teng; fayldan tashqari oraliq → 416; notoʻgʻri sarlavha (`bytes=0-1,5-9`) eʼtiborsiz qoldiriladi → 200, toʻliq fayl. `Accept-Ranges: bytes` |
| 4 | Video uchun toʻgʻri Content-Type | **Bajarildi** | Tur Storage javobidan olinmaydi, saqlash yoʻli kengaytmasidan aniqlanadi: video `video/mp4`, muqova `image/png`, `image/jpeg` yoki `image/webp`. Kengaytmalarni bazadagi cheklov belgilaydi. `X-Content-Type-Options: nosniff` (test) |
| 5 | Maxfiy javoblar uchun Cache-Control | **Bajarildi** | `Cache-Control: private, no-store`, `Vary: Cookie` (test). Avval `private, max-age=300` edi. Oʻzgartirildi: rozilik bekor qilinsa yoki dars yopilsa, brauzer keshida nusxa qolmaydi. Xato javoblar ham `no-store` |
| 6 | Katta videolarda xotira, timeout va resurslar | **Bajarildi, bitta shart bilan** | 43 MB video bilan lokal oʻlchov (pastda): server faylni xotiraga yigʻmaydi, orqa bosim ishlaydi. Mijoz uzilsa Storage soʻrovi ham bekor qilinadi (`request.signal`). **Shart:** `next start` soʻrov tanasini qabul qilishni 300 soniya bilan cheklaydi. Juda katta videoni sekin tarmoqda **yuklash** uzilishi mumkin. Koʻrishga bu taalluqli emas |
| 7 | CSP bilan moslik | **Bajarildi** | `media-src 'self' blob:`; video va muqova bir xil manbadan beriladi. Brauzer testi CSP buzilishlarini yozib boradi: ish joyida va boshqaruv sahifasida (yuklash, video) — 0 ta. Test bitta haqiqiy buzilishni topdi: Zod kutubxonasi `new Function` bilan sinov qilardi (`script-src eval`). U `z.config({ jitless: true })` bilan yopildi. Qoʻshimcha: `Cross-Origin-Resource-Policy: same-origin` — boshqa sayt videoni oʻz sahifasiga joylay olmaydi |
| 8 | Ruxsatsiz va muddati tugagan seanslar | **Bajarildi** | Testlar: soxta cookie → 404. Muddati oʻtgan access token → server refresh token bilan seansni yangilaydi va yangi cookie qaytaradi (206); video uzilmaydi. Chiqilgan (bekor qilingan) seansning muddati oʻtgan nusxasi → yangilanmaydi, 404. Bloklangan hisob → 404 |

## Yuklama oʻlchovi (lokal, 2026-12-02)

Muhit: MacBook, `next start` (yigʻilgan ilova), lokal Supabase. Video sintetik (ffmpeg testsrc2, 43 MB, H.264). Ikki marta ishga tushirildi. Test: `tests/browser/observation-load.spec.ts`, faqat `OBSERVATION_LOAD_FILE` berilganda ishlaydi.

| Oʻlchov | 1-marta | 2-marta |
|---|---|---|
| Yuklash (43 MB, server orqali Storage'ga oqim) | 0,38 s | 0,38 s |
| Ikkinchi yuklashda RSS oʻsishi | +16 MB | +11 MB |
| 1 ta toʻliq yuklab olishda RSS oʻsishi | +12 MB | +4 MB |
| 4 ta parallel toʻliq yuklab olishda RSS oʻsishi | +23 MB | +26 MB |
| Sekin mijoz (1 MB oʻqib, 4 s toʻxtaydi) | 0 MB | 0 MB |

Toʻrtta nusxa xotiraga yigʻilsa, oʻsish kamida 172 MB boʻlardi; oʻlchangani 23–26 MB. Sekin mijoz toʻxtab turganda oʻsish yoʻq, demak server Storage'dan faqat mijoz qabul qilgancha oʻqiydi. Birinchi soʻrovlardagi ~70–100 MB bir martalik isinish: kod yuklanadi va V8 xotirasi oʻsadi.

## Qoldiq xavflar

| Xavf | Darajasi | Izoh va tavsiya |
|---|---|---|
| Juda katta videoni sekin tarmoqda yuklashda 300 s chegarasi | Oʻrta (faqat Admin yuklashi) | Production uchun Storage'ga toʻgʻridan-toʻgʻri, davom ettiriladigan yuklash (TUS) yoki server va proksi vaqt chegaralarini oshirish. Hozircha videoni oʻrtacha hajmda (720p, bir necha yuz MB) saqlash |
| Chiqilgandan keyin access token muddati tugaguncha (1 soat) oʻgʻirlangan token bilan kirish | Past | JWT tabiati. Cookie `HttpOnly`, `SameSite=Lax`, ishchi rejimda `Secure`; chiqishda brauzerdan oʻchiriladi. Muddati oʻtgach yangilanmaydi (test) |
| Har bir koʻrish server orqali oʻtadi (trafik va ulanishlar) | Past–oʻrta | Kesh oʻchirilgani uchun trafik CDN'siz. Koʻp foydalanuvchida HLS yoki imzolangan havolaga oʻtish mumkin, yoʻl tuzilmasi bunga moslangan |
| Bekor qilingan refresh token holatida server jurnaliga Auth xatosi yoziladi | Juda past | Jurnalda faqat xato kodi bor, token yoʻq |
| Admin va modul Experti imzolangan havola yarata oladi | Past (ishonchli xodimlar) | Production'da Storage imzolash yoʻlini gateway'da yopish (TD-10) |

## Qayta tekshiruv va mustaqil topilma (2026-12-02, `3f5fa44`)

Mustaqil kod va xavfsizlik tekshiruvi D-68 dizaynidagi bir boʻshliqni topdi. Sinov stekida tasdiqlandi va tuzatildi.

| Topilma | Tasdiq | Tuzatish | Test |
|---|---|---|---|
| Talaba brauzerdan oʻz tokenini olib, Storage'ning `/object/sign` manzilidan **istalgan muddatli (masalan, 10 yillik) imzolangan havola** ola olardi. Bunday havola loginsiz ishlaydi va rozilik bekor qilingandan, B-05 belgilangandan, dars arxivlangandan yoki hisob bloklangandan keyin ham amal qiladi (Storage imzolangan havolada ruxsatni qayta tekshirmaydi) | Sinov steki: vaqtinchalik bucket va oddiy foydalanuvchi tokeni bilan `POST /object/sign` → 200, havola berildi | Storage siyosati endi Storage amal nomini tekshiradi (`storage.operation`). Talabaga faqat `storage.object.get_authenticated` (oddiy, Range va HEAD yuklab olish) ruxsat etiladi; imzolash, roʻyxat va boshqa amallarda fayl koʻrinmaydi. Amal nomlari sinov stekida oʻlchandi | Baza: imzolash, roʻyxat va maʼlumot amallarida fayl koʻrinmaydi. Brauzer (haqiqiy Storage): talaba tokeni bilan toʻgʻridan-toʻgʻri yuklab olish 206, imzolash (bitta va koʻp) havola bermaydi |
| B-05 «koʻrinadi» deb belgilangan video modul Expertiga ham ochiq edi | Kodni koʻrib chiqish | Bunday videoni faqat Admin oʻqiydi | Baza testi |
| 416 javobida Storage'ning JSON xato matni `video/mp4` deb uzatilardi; `bytes=-` uzatilardi | Kodni koʻrib chiqish | 416 — boʻsh tana, `no-store`; faqat bitta toʻgʻri oraliq uzatiladi | Birlik va brauzer testlari |

**8 talab qayta tekshirildi:** `3f5fa44` bilan sinov stekida barcha D-68 brauzer testlari (javob sarlavhalari, Range, 416, seans holatlari, B-05, CSP) va baza testlari oʻtdi. Natija oʻzgarmadi: 8/8, 6-talab shart bilan.

**Qolgan imkoniyat:** Admin va modul Experti (ishonchli xodimlar, kontent tayyorlovchilar) hali ham imzolangan havola yarata oladi. Production tavsiyasi:
- `/storage/v1/object/sign/observation-media/*` yoʻlini API gateway'da yopish;
- yoki Supabase API'ni faqat serverga ochish.

Bu [tech-debt.md](tech-debt.md) TD-10 da qayd etilgan.

## Yuklash cheklovi koʻrish xavfsizligiga taʼsir qiladimi (2026-12-02)

Egasi talabi: «Bu cheklov video tomosha qilish xavfsizligiga taʼsir qilmasligini tekshir». Natija: **taʼsir qilmaydi**.

| Tekshiruv | Natija | Dalil |
|---|---|---|
| Uzilgan yuklash qisman fayl qoldiradimi? | Yoʻq | Sinov steki: 50 MB deb eʼlon qilingan yuklash 5 MB dan keyin uzildi → `storage.objects` da 0 qator, Storage konteyneri diskida fayl yoʻq, oʻqish rad etildi |
| Uzilgan yuklash mavjud videoni buzadimi? | Yoʻq | Har yuklash yangi yoʻlga (`{kind}-{uuid}.{ext}`, `x-upsert: false`); dars yangi faylga faqat Storage «ok» dan keyin bogʻlanadi (`media/route.ts`) |
| Talabaga tugallanmagan yoki bogʻlanmagan fayl berilishi mumkinmi? | Yoʻq | Koʻrish yoʻli faylni bazadagi dars yozuvidan oladi; Storage siyosati (`po_media_readable`) ham dars holatini tekshiradi |
| 300 s chegarasi koʻrishni uzadimi? | Yoʻq | Node `requestTimeout` soʻrovni **qabul qilish** vaqtini cheklaydi; GET soʻrovi darhol qabul qilinadi, javob oqimi bu chegaraga kirmaydi |
| Eʼlon qilingan darsga yuklash | Rad etiladi, yangi fayl oʻchiriladi | `po_attach_lesson_media` + brauzer testi («eʼlondan keyin video almashtirilmaydi») |

Tajriba skripti sinov stekida ishga tushirildi; asosiy bazaga ulanilmagan. Kelajak yechimi: [resumable-upload-design.md](resumable-upload-design.md), qarz: [tech-debt.md](tech-debt.md) TD-1.

## Xulosa

8 talabdan 8 tasi tekshirildi va bajarildi. 6-talab bitta shart bilan bajarildi: juda katta videoni sekin tarmoqda **yuklash** vaqti (TD-1). Bu shart koʻrish xavfsizligiga taʼsir qilmaydi (yuqoridagi boʻlim).

**Holat (egasining qarori, 2026-12-02):** D-68 **shartli tasdiqlangan**. Shartsiz tasdiq uchun TD-1 boʻyicha production yechimi qabul qilinishi va D-68 ning 6- va 7-talabi qayta tekshirilishi kerak.
