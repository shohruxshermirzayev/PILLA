# Beshta modul: ochiq qarorlar va ularning ta'siri

Kim uchun: loyiha egasi. Manba: `.scratch/modullar/` (egasining Wayfinder xaritasi; o'sha fayllar o'zgartirilmagan). Holat: 2026-12-01. 02 — hal qilingan (tadqiqot). Egasi 2026-12-01 da 01, 03–08 bo'yicha yo'nalishni tasdiqladi (D-60–D-66): 01 va 03 — natija yoki mijoz javobi egasining alohida tasdig'ini kutadi; 04–08 — tanlangan variant qabul qilindi. **Ochiq: 09, 10, 11, 12** (01, 04 va boshqalardan keyin).

Bu hujjat qaror qabul qilmaydi. U har bir ochiq savolning qaysi funksiya, baza jadvali va interfeysga ta'sir qilishini ko'rsatadi, hamda qaror kutmasdan nima qilish mumkinligini ajratadi. Jadval nomlari [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) dan; u yerda faqat nomlar bor — ustunlar va qoidalar aynan shu qarorlarga bog'liq.

## 1. Qarorlar zanjiri

```
01 Milliy sertifikat formati (research) ──► 09 Simulyator
02 Video saqlash ✅ ──────────────────────► 08 Kuzatuv videolari
04 Kontent kiritish ──────────────────────► 10 Umumiy yadro
03, 05, 06, 07, 08, 09, 10 ───────────────► 11 Qurish tartibi ──► 12 Modul tugallanishi
```

**Birinchi navbatdagilar** (boshqa hech narsani kutmaydi): 01, 03, 04, 05, 06, 07, 08.

## 2. Har bir qarorning ta'siri

| № | Savol (qisqa) | Turi | Ta'sir: funksiya | Ta'sir: baza | Ta'sir: interfeys | Kim javob beradi |
|---|---|---|---|---|---|---|
| 01 | Milliy sertifikat imtihoni tuzilishi (bo'limlar, savol turlari, vaqt, ball, A/A+ chegaralari); BMBA ochiq materiallaridan foydalanish shartlari | research | Milliy sertifikatga tayyorlov, ball hisoblash | `exam_simulations`, `assessment_forms`, `questions.source_type/source_ref` | Imtihon ekrani, natija va daraja ko'rsatkichi | Ochiq manbalar tadqiqoti + egasi tasdig'i; rasmiy savollar o'ylab topilmaydi (B-11) |
| 03 | Qaysi modul uchun qancha kontent tayyor (videolar va rozilik, ma'ruzalar, savollar va manbasi, loyiha va portfolio talablari, dars rejasi shablonlari) | task (mijozdan) | Har bir modulning birinchi versiyasi hajmi | — (kontent hajmiga qarab import) | Modul sahifalarida bo'sh yoki to'la holat | Mijoz, egasi orqali |
| 04 | Kontentni kim kiritadi (Admin, Expert, "kontent muallifi"), qaysi muharrirda, shablondan import, qoralama → ko'rib chiqish → nashr | grilling | Kontent boshqaruvi, versiyalar, nashr jarayoni | `lessons`, `lesson_versions`, `resources`, `question_versions`; ehtimol yangi ruxsat (`content.manage`) | Muharrir, ko'rib chiqish navbati | Egasi |
| 05 | Innovatsion darslar moduli AI'siz (Phase 2–3) qanday bo'ladi: (a) qo'lda dars loyihalash, (b) faqat tuzilma, (c) Phase 4 ga qoldirish | grilling | Dars rejasi yaratish, Expert bahosi | `lab_sessions`, `generated_materials`, `material_versions`, `rubrics` | Dars rejasi muharriri yoki "tez orada" | Egasi |
| 06 | Expert qaysi talabalar ishini ko'radi (muassasa/guruh/modul/topshiriq/umumiy navbat), kim biriktiradi, ikki Expert baholashi, Expert boshqa muassasa talabasining qaysi ma'lumotini ko'radi | grilling | Baholash, fikr-mulohaza, ishlarni taqsimlash | `user_roles.scope_*` (biriktirish), `submissions`, `rubric_scores`, `feedback`; RLS siyosatlari (ROLE_PERMISSION_MATRIX'dagi "b" — biriktirilgan) | Expert paneli va navbati | Egasi |
| 07 | Maktab o'qituvchisi bahosi: (a) talaba fayl yuklaydi, Expert tasdiqlaydi; (b) bir martalik havola orqali forma; (c) yangi rol | grilling | Amaliyotga joriy qilish modulida tashqi baho | `school_evaluations`, `practice_evidence`; (c) bo'lsa — `roles` ga yangi rol va ruxsatlar | Yuklash formasi yoki tashqi forma sahifasi | Egasi |
| 08 | Kuzatuv videolari: qayerda saqlanadi va qanday ko'rsatiladi (02 tadqiqoti asosida), hajm va son chegarasi, talaba o'z darsi videosi ham shu yo'ldanmi, Phase 6 ga o'tish | grilling | Video kutubxona, o'z darsini yuklash va tahlil | `video_assets`, `video_annotations`, `media_assets`; Storage bucket va siyosatlar | Video pleyer, yuklash, vaqt bo'yicha izohlar | Egasi; texnik asos — DB-07 (02 qarori bo'yicha) |
| 09 | Simulyatorning birinchi versiyasi: savol turlari va format, savollar manbasi, vaqtli imtihon, izohlar, ball | grilling | Milliy sertifikatga tayyorlov | `exam_sessions`, `attempts`, `attempt_answers`, `questions` | Imtihon ekrani, taymer, izohlar | Egasi (01 dan keyin) |
| 10 | Umumiy yadro: kontent, baholash, vazifa, kompetensiya va fayllardan qaysi qismi birinchi modulgacha qurilishi shart | grilling | Barcha modullar | "Ta'lim va baholash" bo'limidagi jadvallarning birinchi to'plami | Umumiy komponentlar (dars ko'rinishi, test, topshiriq yuklash) | Egasi (04 dan keyin) |
| 11 | Modullar qaysi tartibda yoki parallel quriladi; har birining birinchi versiyasiga qaysi funksiyalar kiradi | grilling | Phase 2–3 ning butun rejasi | — | — | Egasi (03, 05–10 dan keyin) |
| 12 | Modul qachon tugatilgan hisoblanadi; modul sertifikati kim va qachon beradi; yakuniy sertifikat uchun beshala modul shartmi | grilling | Progress, sertifikat | `certificates`, `competency_states`, progress hisoblash | Progress ko'rsatkichi, sertifikat sahifasi | Egasi (11 dan keyin) |

## 3. Qaror kutmasdan qilinadigan texnik tayyorgarlik

Bular hech qaysi ochiq savolga javob bermaydi. Ular har qanday javobda ham kerak bo'ladigan asoslar:

| Ish | Nega qarorga bog'liq emas | Holat |
|---|---|---|
| Yopiq video saqlash: bucket, RLS, yo'l sxemasi (02 qarori) | Qaror qabul qilingan | DB-07 — bajarilmoqda |
| Server tomonidan imzolangan havola berish (video va fayllar) | 02 qarorida belgilangan; har qanday modulda kerak | DB-07 shartnomasidan keyin — WEB |
| Ma'lumot saqlash muddati va anonimlashtirish mexanizmi | Mexanizm umumiy; muddatni egasi belgilaydi (B-05) | DB-08 — bajarilmoqda |
| AI: prompt qoralamalari, provayder shartnoma testlari, manba ko'rsatish talabi | Ishchi chaqiruv baribir Expert tasdig'i va kalitlarni kutadi | AI-07…AI-09 — bajarilmoqda |

**Qilinmaydigan narsalar** (qaror talab qiladi): modul jadvallarining ustunlari, Expert biriktirish qoidalari, kontent kiritish jarayoni, ball tizimi, savollar manbasi, modul tugallanish va sertifikat shartlari, maktab o'qituvchisi uchun rol, to'lov narxi va jarayoni.

## 4. Modullar bo'yicha qisqa ko'rinish

| Modul | Unga ta'sir qiluvchi qarorlar | Qaror kutmasdan tayyor bo'ladigan asos |
|---|---|---|
| Pedagogik kuzatuv | 03, 06, 08, 10, 11, 12 | Yopiq video saqlash (DB-07) |
| Innovatsion va integratsion amaliy darslar | 03, 04, 05, 06, 10, 11, 12 | AI prompt qoralamalari (AI-07), AI xizmati himoyasi (AI-01) |
| Lingvistik bilimlarni mustahkamlash | 01, 03, 04, 09, 10, 11, 12 | — |
| Loyiha asosida mustaqil ta'lim | 03, 04, 06, 10, 11, 12; to'lov — B-09 | — |
| Amaliyotga joriy qilish | 03, 06, 07, 08, 10, 11, 12; voyaga yetmaganlar roziligi — B-05 | Yopiq video va fayl saqlash (DB-07) |

## 5. Ticket 08: video chegaralari bo'yicha tavsiya (tasdiqlanmagan)

Egasi 500 MB / 10 ta taklifini yakuniy tasdiqlamadi; parametrlar sozlanadigan bo'ladi (D-66). Quyidagi hisob — qaror uchun ma'lumot.

**Taxminlar** (o'lchanmagan, umumiy qabul qilingan qiymatlar; haqiqiy fayllar kelganda tekshiriladi):
- 720p, H.264 ≈ 2,5 Mbit/s → daqiqasiga ≈ 19 MB.
- 45 daqiqalik dars ≈ 850 MB. 15 daqiqalik parcha ≈ 280 MB.
- Sinov serveri taklifi: 300+ GB SSD (Q-01). Undan baza, zaxira va tizim uchun kamida 30–40% qoladi, demak videoga ≈ 180–200 GB.

| Ssenariy | Hisob | Natija |
|---|---|---|
| Namunali dars videolari (Admin yuklaydi) | 50 ta × 850 MB | ≈ 42 GB |
| Talaba o'z darsi videosi: 300 talaba × 2 ta × 280 MB (15 daqiqalik parcha) | | ≈ 168 GB |
| Xuddi shu, lekin 10 ta × 500 MB | 300 × 10 × 0,5 GB | ≈ 1,5 TB — server sig'imidan ancha ko'p |

**Tavsiya:**
1. Uch parametr: bitta fayl hajmi, foydalanuvchiga video soni, foydalanuvchiga umumiy hajm.
2. Boshlang'ich qiymatlar:
   - namunali videolar uchun bitta fayl — 1 GB (to'liq dars);
   - talaba videolari uchun bitta fayl — 300 MB (15 daqiqagacha parcha);
   - talabaga 3 ta video yoki 1 GB umumiy hajm.
3. 70% to'lganda Admin ogohlantiriladi.

Haqiqiy talabalar soni va mijozning video hajmlari (savollar ro'yxati, D-61) kelgach qayta hisoblanadi. **Qiymatlarni egasi tasdiqlaydi.**
