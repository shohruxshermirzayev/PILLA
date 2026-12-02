# P moduli — testlar hisoboti

Sana: 2026-12-02. Tarmoq: `feat/p-pedagogical-observation`. Lokal tekshiruvlar alohida sinov Supabase stekida (`pilla_iso`, portlar 55620–55624) bajarildi; asosiy lokal baza va production'ga tegilmagan.

## Natijalar

| Toʻplam | Buyruq | Natija | P moduli ulushi |
|---|---|---|---|
| TypeScript | `tsc --noEmit` (apps/web) | 0 xato | — |
| ESLint | `eslint` (P fayllari va testlar) | 0 xato, 0 ogohlantirish | — |
| Tarjimalar | `pnpm i18n:check` | 4 til × 766 kalit, mos | 380 kalit (`Observation` 379 + hisob kartasi 1) |
| Yigʻish | `pnpm build` | Muvaffaqiyatli | 9 sahifa, 2 API yoʻli |
| Veb birlik testlari | `vitest run` (apps/web) | 264 / 264 | 12 (`tests/unit/observation.test.ts`) |
| Supabase sxemasi (PGlite) | `vitest run` (supabase) | 578 oʻtdi, 31 oʻtkazildi (haqiqiy Supabase talab qiladi) | 22 (`pedagogical-observation.test.ts`) + 1 tozalash + RLS roʻyxati |
| Supabase sxemasi va rollar (haqiqiy Supabase) | `vitest run` + muhit | 609 / 609 | yuqoridagilar + Storage siyosatlari |
| Veb integratsiya (haqiqiy Supabase) | `pnpm test:integration` | 31 / 31 | regressiya |
| Yigʻilgan server (e2e) | `pnpm test:e2e` | 48 / 49 lokal — pastga qarang | CSP `media-src` tekshiruvi |
| Brauzer (Playwright, haqiqiy Supabase) | `pnpm test:browser` | 58 / 58 | 6 (`tests/browser/observation.spec.ts`) |

CI chegaralari (`.github/workflows/ci.yml`) shu sonlarga koʻtarildi: PGlite 578, haqiqiy Supabase 609, veb birlik 264, brauzer 58.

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

## Maʼlum cheklovlar

- **e2e: `username-available` testi lokal ravishda yiqiladi** («maxfiy kalit sozlanmagan server» holati). Sabab muhitda: lokal `next start` `apps/web/.env.local` faylini yuklab, kalitni oʻrnatadi (fayl oʻqilmadi). Test P moduliga aloqador emas; CI'da bu fayl yoʻq.
- Brauzer testi H.264 kodekini Chromium'da tekshira olmaydi (yuqoriga qarang); haqiqiy darslar uchun MP4/H.264 tavsiya etiladi — Chrome, Edge, Safari va Firefox uni oʻynatadi.
- Katta video (yuzlab MB) yuklash lokal Storage chegarasi (50 MiB) sababli lokal testlanmagan; oqim bilan uzatish kichik faylda tekshirilgan.
- **Juda katta video yuklash vaqti:** `next start` soʻrovni qabul qilishni 300 soniya bilan cheklaydi (Node.js standarti). Sekin tarmoqda gigabaytli video shu vaqtga sigʻmasligi mumkin. Production uchun tavsiya: Storage'ga toʻgʻridan-toʻgʻri, davom ettiriladigan yuklash (TUS yoki imzolangan yuklash havolasi) yoki server va proksi vaqt chegaralarini oshirish. Hozircha video hajmini oʻrtacha (masalan, 720p, bir necha yuz MB) saqlash tavsiya etiladi.
