# Milliy sertifikat: Ona tili va adabiyot imtihoni formati (fakt yig'ish)

**Holat: TADQIQOT NATIJASI — egasi tasdiqlamagan**

- Qaror: 01-A (faqat fakt yig'ish, simulyator dizayni emas)
- Tadqiqot sanasi: 2026-12-01
- Doira: BMBA (Bilim va malakalarni baholash agentligi, avvalgi DTM) o'tkazadigan "Ona tili va adabiyot" (o'zbek tili va adabiyoti) fanidan milliy sertifikat imtihoni
- Qoida: har bir fakt manba bilan berilgan. Topilmagan narsa **topilmadi** deb belgilangan. Imtihon savollari ko'chirilmagan, faqat tuzilma tasvirlangan.

### Manbalarga kirish bo'yicha eslatma

- `uzbmb.uz`, `www.uzbmb.uz`, `dtm.uz` avtomatik so'rovni rad etdi (2026-12-01 kuni "Connection reset by peer"). `bmba.uz` SSL sertifikati domenga mos kelmadi. Shu sababli uzbmb.uz dagi PDF fayllar **Internet Archive (web.archive.org)** dagi aynan nusxalaridan o'qildi. Arxiv sanasi har bir qatorda ko'rsatilgan.
- `gov.uz/oz/uzbmb/...` sahifalari ochiladi, lekin bo'lim mazmuni brauzerda JavaScript orqali yuklanadi. Shuning uchun "Milliy sertifikatlash tizimi" bo'limidagi hujjatlar ro'yxatini avtomatik o'qib bo'lmadi. Spetsifikatsiya PDF ning gov.uz (api-portal.gov.uz) dagi nusxasi to'g'ridan-to'g'ri yuklab olindi.
- `lex.uz` to'liq ochildi (rasmiy huquqiy baza).

---

## 1. Qisqacha xulosa

1. **Tuzilma (rasmiy spetsifikatsiya):** jami **45 ta topshiriq**, to'rt turda:
   - **Y-1:** bitta to'g'ri javobli yopiq test, 1–32-topshiriqlar;
   - **Y-2:** moslashtirish talab qiladigan yopiq test, 33–35;
   - **O-1:** qisqa javobli ochiq topshiriq, a va b bandli, 36–44;
   - **O-2:** kengaytirilgan javob (yozma savodxonlik, ya'ni esse), 45.
2. **Vaqt:** 180 daqiqa (3 soat), hammasi uchun umumiy. Esse uchun alohida vaqt belgilanmagan.
3. **Baholash:** natija **Rash modeli** bo'yicha hisoblanadi. Daraja chegaralari Vazirlar Mahkamasining 646-son qarorida (2024-yil 10-yanvardagi 17-son qaror tahririda) belgilangan:
   - A+: 70 balldan yuqori;
   - A: 65–69,9;
   - B+: 60–64,9;
   - B: 55–59,9;
   - C+: 50–54,9;
   - C: 46–49,9.
   Sertifikat **3 yil** muddatga beriladi.
4. **Maksimal ball (sertifikat shkalasi):** rasmiy manbada **topilmadi**. Namunaviy testda (2023-yil arxiv nusxasi) topshiriqlar yonida xom ball og'irliklari bor: 1,1; 1,7; 2,5; esse uchun 24 ball. Ular qo'shilsa 100 bo'ladi (bu bizning hisobimiz). Xom ball Rash balliga qanday aylantirilishi rasmiy e'lon qilinmagan.
5. **Rasmiy materiallar:**
   - spetsifikatsiya: "Ona tili va adabiyot fanidan milliy test tizimi uchun test varianti tafsiloti";
   - namunaviy test topshiriqlari;
   - Rash statistikasi (Rayt xaritalari).
   Havolalar 2-bo'limda.
6. **Foydalanish shartlari:** BMBA materiallarini uchinchi tomon qayta ishlatishiga oid aniq shart, litsenziya yoki iqtibos talabi **topilmadi**.

---

## 2. Topilgan faktlar jadvali

Qisqartmalar:
- **[SPEC-GOV]**: https://api-portal.gov.uz/uploads/165/2025/12/12/4c14ca4d-3a55-dea7-c097-e8b6d073f9b2_media_.pdf (gov.uz portalidagi BMBA PDF; yuklash yo'lidagi sana 2025-12-12; 9 bet).
- **[SPEC-2024]**: https://uzbmb.uz/upload/file/pdf/mtt/spetsifikatsiya/ona_tili_2024.pdf (to'g'ridan-to'g'ri ochilmadi; arxiv nusxasi: https://web.archive.org/web/20260810132748/https://uzbmb.uz/upload/file/pdf/mtt/spetsifikatsiya/ona_tili_2024.pdf, 2026-08-10).
- **[VM-646]**: https://lex.uz/uz/docs/5044726 (Vazirlar Mahkamasining 12.10.2020 yildagi 646-son qarori; lex.uz da eng so'nggi tahrir 30.07.2026).
- **[NAMUNA]**: https://uzbmb.uz/upload/file/pdf/milliytest/ona_tili.pdf (arxiv nusxasi: https://web.archive.org/web/20230924040003/https://uzbmb.uz/upload/file/pdf/milliytest/ona_tili.pdf, 2023-09-24).
- **[RASH-2024]**: https://uzbmb.uz/upload/file/post/statistics/pdf/ona-tili_rash_mart.pdf (arxiv nusxasi: https://web.archive.org/web/20250704113103/https://uzbmb.uz/upload/file/post/statistics/pdf/ona-tili_rash_mart.pdf).

### 2.1. Tuzilma va topshiriq turlari

| Fakt | Qiymat | Manba | Iqtibos (asl) / izoh | Yil | Ishonchlilik |
|---|---|---|---|---|---|
| Spetsifikatsiya nomi | "Ona tili va adabiyot fanidan milliy test tizimi uchun test varianti tafsiloti" | [SPEC-GOV], [SPEC-2024] | Hujjat sarlavhasi | 2024 (fayl nomi), gov.uz nusxasi 2025-12 | rasmiy |
| Spetsifikatsiyaning huquqiy asosi | VM 646-son qarori (12.10.2020) va amaldagi DTS, o'quv dasturlari | [SPEC-GOV] | "Vazirlar Mahkamasining “Umumta’lim fanlarini bilish darajasini baholashning milliy test tizimini joriy etish to‘g‘risida” 2020-yil 12-oktabrdagi 646-son qarori" | 2024–2025 | rasmiy |
| Topshiriq turlari | Y-1, Y-2, O-1, O-2 | [SPEC-GOV] III bo'lim | "Y-1–bitta to‘g‘ri javobga ega bo‘lgan muqobil javobli yopiq test topshirig‘i; Y-2–moslashtirishni talab qiladigan muqobil javobli yopiq test topshirig‘i; O-1–qisqa javobni talab qiladigan (a va b bandlarga bo‘lingan) ochiq test topshirig‘i; O-2–kengaytirilgan javobni talab qiladigan ochiq test topshirig‘i." | 2024–2025 | rasmiy |
| Jami topshiriqlar | 45 | [SPEC-GOV] IV bo'lim | "Jami: 45" | 2024–2025 | rasmiy |
| Bo'limlar va soni (spetsifikatsiya jadvali) | Imlo qoidalari 2 (1–2); Lug'at boyligi 2 (3–4); Til birliklari uslubiyati 2 (5–6); Grammatika "6" (raqamlari 7–11); Punktuatsiya 1 (12); Adabiyot nazariyasi va adabiyot tarixi 5 (13–17); O'qish savodxonligi 15 (18–32); Mavzular doirasida moslashtirish 3 (33–35, Y-2); Lingvistik va badiiy tahlil 9 (36–44, O-1); Yozma savodxonlik 1 (45, O-2) | [SPEC-GOV], [SPEC-2024] IV bo'lim | Jadval qiymatlari. Grammatika bo'yicha ichki nomuvofiqlik bor, 4-bo'limga qarang | 2024–2025 | rasmiy |
| Tur bo'yicha taqsimot | Y-1: 32 ta; Y-2: 3 ta; O-1: 9 ta; O-2: 1 ta | [SPEC-GOV] IV bo'lim (raqamlash bo'yicha sanaldi) | Jadvaldagi raqamlar asosida sanaldi | 2024–2025 | rasmiy (sanash bizniki) |
| Qamrab olingan bo'limlar | Fonetika, Grafika, Orfografiya, Orfoepiya, Leksikologiya, Frazeologiya, Grammatika, Uslubiyat, Adabiyot tarixi, Adabiyot nazariyasi | [SPEC-GOV] II bo'lim | "Davlat ta’lim standarti va o‘quv dasturlari asosida ona tili va adabiyot fanining quyidagi bo‘limlari qamrab olinadi" | 2024–2025 | rasmiy |
| Fan mazmuni (batafsil) | Ona tili: 1.1–1.8 (fonetika-grafika, imlo, punktuatsiya, leksikologiya, uslubiyat, morfologiya, sintaksis, matn ustida ishlash). Adabiyot: 2.1–2.6 (xalq og'zaki ijodi, mumtoz, XX asr va mustaqillik davri, jahon adabiyoti, mustaqil o'qish asarlari, adabiyot nazariyasi) | [SPEC-GOV] V bo'lim | Bo'lim sarlavhalari | 2024–2025 | rasmiy |
| Kognitiv darajalar | "Quyi kognitiv daraja" va "Yuqori kognitiv daraja" | [SPEC-GOV] VI bo'lim | Masalan, yuqori daraja: "matndagi verbal va vizual ma’lumotlar (jadval, diagramma, grafiklar) o‘rtasidagi bog‘liqlikni tushunish va tahlil qilish" | 2024–2025 | rasmiy |
| Tekshiriladigan kompetensiyalar | Lingvistik; Nutqiy (o'qish savodxonligi, yozma savodxonlik); Badiiy asarni tahlil qilish; Adabiy-nutqiy | [SPEC-GOV] VII bo'lim | Bo'lim nomlari | 2024–2025 | rasmiy |
| Mustaqil o'qish uchun asarlar ro'yxati | Ikki ro'yxat: "2026-yil 1-aprelga qadar" (40 band) va "2026-yil 1-apreldan so‘ng" (36 band: romanlar, qissalar, dramalar, hikoyalar, 5 shoir she'rlari) | [SPEC-GOV] 8–9-betlar | "(2026-yil 1-apreldan so‘ng)"; izoh: "she’rlar matnini yod olish shart emas" | 2026 | rasmiy |
| Esse (45-topshiriq) talablari (namunada) | Berilgan vaziyat bo'yicha publitsistik uslubda fikr bildirish. Uch qism (kirish, asosiy qism kamida 3 xatboshi, xulosa). Reja va epigraf qo'yilmaydi | [NAMUNA] 13-bet | "Esse uch tarkibiy qismdan iborat bo‘lishi lozim"; "Esse uchun reja tuzilmaydi, epigraf qo‘yilmaydi." | 2023 (arxiv) | rasmiy (eski nusxa) |
| Ochiq javoblar qayerga yoziladi (namunada) | Javoblar varaqasiga ko'chirib yoziladi | [NAMUNA] 10–13-betlar | "Diqqat! Javobingizni javoblar varaqasiga ko‘chirib yozing." | 2023 (arxiv) | rasmiy (eski nusxa) |
| O'qish savodxonligi bloklari (namunada) | Matn yoki parcha beriladi, keyin unga bir necha topshiriq. Namunada ilmiy-ommabop matn, dramatik parcha va g'azal bor | [NAMUNA] 5–10-betlar | Faqat tuzilma tasviri, matnlar ko'chirilmadi | 2023 (arxiv) | rasmiy (eski nusxa) |
| Esse bo'yicha so'z soni | Qat'iy so'z soni talabi yo'q, mashhur shaxsdan iqtibos majburiy emas | https://talimxabarlari.uz/11303/ (08.10.2024; BMBA ning uzbmb.uz dagi "rasmiy munosabati"ga tayanadi) | "so‘zlar soni xususida qatʼiy talab mavjud emas" | 2024 | ikkilamchi |
| Esseni tekshirish jarayoni | Avtomatlashtirilgan; ayrim esselar ism-familiyasiz tekshiruvchilarga yuboriladi | https://talimxabarlari.uz/11303/ | "Esseni tekshirish jarayoni avtomatlashtirilgan bo‘lib"; "talabgorning ism va familiyasi ko‘rsatilmagan holda yuboriladi" | 2024 | ikkilamchi |
| Imtihon yozuvi | Lotin alifbosida (amaldagi alifbo) | https://infoedu.uz/sertifikat-imtihoni-savollari-amaldagi-alifboda (faqat qidiruv parchasi, sahifa o'qilmadi) | — | 2026 (?) | ikkilamchi, tasdiqlanmagan |

### 2.2. Vaqt

| Fakt | Qiymat | Manba | Iqtibos | Yil | Ishonchlilik |
|---|---|---|---|---|---|
| Umumiy vaqt | 180 daqiqa | [SPEC-GOV], [SPEC-2024] IV bo'lim | "Test topshiriqlarini bajarish uchun ajratilgan umumiy vaqt – 180 daqiqa." | 2024–2025 | rasmiy |
| Vaqt yopiq, ochiq topshiriqlar va esse uchun umumiy | Ha, 3 soat birgalikda | https://oliygoh.uz/post/ona-tili-va-adabiyot-fanidan-milliy-sertifikat-imtihoni-uchun-ajratiladigan-vaqt-boyicha-sorovnoma | "yopiq turdagi test topshiriqlari, ochiq turdagi test topshiriqlari, hamda yozma ish (esse) uchun birgalikda 3 soat" | sana aniqlanmadi | ikkilamchi |
| Vaqtni ajratish bo'yicha so'rovnoma | BMBA esse uchun alohida vaqt ajratish bo'yicha so'rovnoma o'tkazgan. Natijasi va qaror **topilmadi** | o'sha oliygoh.uz sahifasi (qidiruv parchasi) | — | sana aniqlanmadi | ikkilamchi |

### 2.3. Baholash, darajalar, muddat

| Fakt | Qiymat | Manba | Iqtibos | Yil | Ishonchlilik |
|---|---|---|---|---|---|
| Hisoblash usuli | Rash modeli | [VM-646] 1-ilova, 2-band; [SPEC-GOV] VIII bo'lim | "Тест натижалари халқаро методика — Раш модели асосида ҳисобланади." / "Test natijalari xalqaro baholash metodikasi – Rash modeli asosida hisoblanadi." | 2024-yil 10-yanvar tahriri; amalda 2026 | rasmiy |
| Yozma savodxonlik baholash mezoni | Alohida mezon ishlab chiqilishi aytilgan, matni **topilmadi** | [SPEC-GOV] VIII bo'lim | "Yozma savodxonlik uchun alohida baholash mezoni ishlab chiqiladi." | 2024–2025 | rasmiy |
| Darajalar | A+, A, B+, B, C+, C | [VM-646] 2-band | "А+, А, B+, B, C+, C, даражали сертификатлар берилади." | 2024 tahriri | rasmiy |
| A+ | 70 balldan yuqori | [VM-646] 2-band | "70 баллдан юқори балл олган талабгорга А+ даража" | 2024 tahriri | rasmiy |
| A | 65–69,9 | [VM-646] | "65 — 69,9 балл олган талабгорга А даража" | 2024 tahriri | rasmiy |
| B+ | 60–64,9 | [VM-646] | "60 — 64,9 балл ... B+ даража" | 2024 tahriri | rasmiy |
| B | 55–59,9 | [VM-646] | "55 — 59,9 балл ... B даража" | 2024 tahriri | rasmiy |
| C+ | 50–54,9 | [VM-646] | "50 — 54,9 балл ... C+ даража" | 2024 tahriri | rasmiy |
| C (eng past sertifikat) | 46–49,9 | [VM-646] | "46 — 49,9 балл олган талабгорга C даражали сертификат берилади." | 2024 tahriri | rasmiy |
| 46 balldan past | Sertifikat berilmaydi (C ning quyi chegarasidan kelib chiqadi; aniq jumla qaror matnida yo'q) | [VM-646] (xulosa); infoedu.uz (ikkilamchi) | — | 2024 tahriri | rasmiy (bilvosita) |
| Amal qilish muddati | 3 yil | [VM-646] 2-band | "Сертификат 3 йил муддатга берилади." | 2024 tahriri | rasmiy |
| Muddat tugashi haqida xabar | Muddat tugashiga 10 kun qolganda shaxsiy kabinet va SMS orqali xabar beriladi | [VM-646] 27-band | "Амал қилиш муддати тугашига 10 кун қолган сертификат эгаларига ... «SMS-хабарнома» юборилади." | 2024 tahriri | rasmiy |
| OTMga qabulda foydalanish | A+, A: shu fan bo'yicha maksimal ball. B+…C: sertifikatdagi ballga nisbatan proporsional ball. Milliy sertifikat egasiga majburiy fanlar bo'yicha eng yuqori ball | [VM-646] 2-band | "А+, А даражали сертификат олган абитуриентларга ... ушбу фандан белгиланган максимал балл берилади"; "Миллий сертификатга эга бўлган абитуриентга тегишли мажбурий фанлар бўйича белгиланган энг юқори балл берилади." | 2024 tahriri | rasmiy |
| Sertifikat shakli va berilish muddati | Elektron; natija e'lon qilingandan keyin bir hafta ichida; shaxsiy kabinetdan yuklab olinadi | [VM-646] 2- va 26-bandlar | "сертификат электрон шаклда берилади"; "бир ҳафта мобайнида ... электрон шаклда берилади" | 2024 tahriri | rasmiy |
| To'lov | Ariza kunidagi BHM ning 1,5 baravari | [VM-646] 2-band | "базавий ҳисоблаш миқдорининг 1,5 баравари миқдорида тўлов ундирилади" | 2024 tahriri | rasmiy |
| Format kim tomonidan tasdiqlanadi | BMBA tasdiqlaydi va rasmiy veb-saytiga joylaydi | [VM-646] 5-band | "тест топшириқлари формати (фан мазмуни таркиби, саволлар сони, топшириқлар тури, вақт меъёри), баҳолаш мезонлари ... Агентлик томонидан тасдиқланади ва унинг расмий веб-сайтига жойлаштирилади." | 2024 tahriri | rasmiy |
| Ona tili bo'yicha sertifikatlash boshlangan sana | 2020-yil 1-dekabr | [VM-646] 2-band (asosiy qaror) | "2020 йил 1 декабрда она тили ва адабиёт (ўзбек тили ва адабиёти, рус тили ва адабиёти, қорақалпоқ тили ва адабиёти) ҳамда математика фанлари бўйича" | 2020 | rasmiy |
| Namunadagi xom ball og'irliklari | Har bir topshiriq yonida: 1,1 / 1,7 / 2,5 ball; O-1 bandlari 0,8+0,9 yoki 1,2+1,3; esse 24 ball. Jami 100 (bizning hisob) | [NAMUNA] | Masalan "[1,1 ball]", "[2,5 ball]", "[24 ball]" | 2023 (arxiv) | rasmiy (eski nusxa; hozir amalda ekani tasdiqlanmagan) |
| Rash statistikasi e'lon qilinadi | 17.03.2024 dagi test bo'yicha Rayt xaritalari, test xarakteristikasi va ma'lumot chiziqlari (1- va 2-variant) | [RASH-2024] | "2024-yilning 17-mart kuni ona tili va adabiyot fanidan milliy sertifikat uchun talabgorlar oʻrtasida test sinovlari o‘tkazildi." | 2024 | rasmiy |
| 2026 yilgi statistika fayli | `.../statistics/pdf/2026/saytga_ms_ona_tili_rash.pdf` mavjudligi qidiruvda ko'rindi, lekin sayt ham, arxiv ham ochilmadi | https://uzbmb.uz/upload/file/post/statistics/pdf/2026/saytga_ms_ona_tili_rash.pdf | mazmuni **topilmadi** | 2026 | rasmiy (o'qilmagan) |

### 2.4. Nashr etilgan materiallar (spetsifikatsiya, namuna)

| Material | Sarlavha | URL | Sana/versiya | Ishonchlilik |
|---|---|---|---|---|
| Spetsifikatsiya (gov.uz nusxasi) | "Ona tili va adabiyot fanidan milliy test tizimi uchun test varianti tafsiloti" | [SPEC-GOV] | Yuklash yo'li 2025-12-12; ichida "2026-yil 1-apreldan so‘ng" ro'yxati bor | rasmiy |
| Spetsifikatsiya (uzbmb.uz, fayl nomi "2024") | Xuddi shu sarlavha | [SPEC-2024] | Arxiv 2026-08-10; faqat bitta (eski) o'qish ro'yxati | rasmiy |
| Namunaviy test topshiriqlari | "Ona tili va adabiyot fanidan namunaviy test topshiriqlari" | [NAMUNA] | Arxiv 2023-09-24; 45 topshiriq + qoralama varaq; 14 bet | rasmiy |
| Rash statistikasi | "Milliy sertifikat uchun ona tili va adabiyot fanidan oʻtkazilgan test sinovi natijalarining Rayt xaritalari, test xarakteristikasi va test ma’lumoti chiziqlari" | [RASH-2024] | 17.03.2024 testi | rasmiy |
| Demo / onlayn sinov versiyasi | **topilmadi** (rasmiy) | — | — | — |

---

## 3. Topilmagan ma'lumotlar ro'yxati

1. **Sertifikat shkalasining maksimal balli** (masalan, 75 yoki 100) — rasmiy manbada **topilmadi**. VM-646 faqat quyi chegaralarni beradi ("70 dan yuqori" = A+), yuqori chegarani bermaydi.
2. **Xom balldan Rash balliga o'tkazish qoidasi** (formula, jadval) — **topilmadi**.
3. **Esse (yozma savodxonlik) baholash mezoni**ning matni — spetsifikatsiyada "alohida ishlab chiqiladi" deyilgan, lekin hujjatning o'zi **topilmadi**. gov.uz dagi "Baholash mezoni" bo'limida (https://gov.uz/oz/uzbmb/sections/view/49531) faqat chet tillari mezonlari bor.
4. **Joriy (2026) namunaviy test** — faqat 2023-yilgi arxiv nusxasi o'qildi. Undan keyin yangilangan namuna bormi, **topilmadi** (uzbmb.uz ochilmadi).
5. **Rasmiy demo / onlayn sinov (mock) versiyasi** — **topilmadi**.
6. **Topshiriq turlari bo'yicha rasmiy ball qoidasi** (Y-1, Y-2, O-1, O-2 ga necha ball, qisman ball bormi) — spetsifikatsiyada **topilmadi**. Faqat namunadagi og'irliklar ma'lum.
7. **BMBA materiallaridan foydalanish shartlari, litsenziya, iqtibos talabi** — **topilmadi**, 5-bo'limga qarang.
8. **Spetsifikatsiyaning rasmiy tasdiqlangan sanasi va buyruq raqami** — hujjat ichida **topilmadi**. Faqat fayl nomi ("2024") va yuklash yo'li (2025-12-12) bor.
9. **Esse uchun alohida vaqt bo'yicha so'rovnoma natijasi** — **topilmadi**.
10. **gov.uz "Milliy sertifikatlash tizimi" bo'limidagi hujjatlar ro'yxati** — sahifa mazmuni JavaScript bilan yuklangani uchun avtomatik o'qib **bo'lmadi**.

---

## 4. Manbalar orasidagi ziddiyatlar va nomuvofiqliklar

1. **Grammatika bo'limi soni (spetsifikatsiya ichida).** Jadvalda "Grammatika — 6" deyilgan, lekin unga faqat 7–11-raqamlar (5 ta) berilgan. Bo'limlar soni qo'shilsa 2+2+2+6+1+5+15+3+9+1 = **46**, "Jami" esa **45**. Raqamlash (1–45) va 2023-yilgi namuna (grammatika 7–11, punktuatsiya 12) 5 tani ko'rsatadi. Bu nomuvofiqlik ikkala nusxada ham bor: [SPEC-GOV] va [SPEC-2024].
2. **O-1 ta'rifi va namuna.** Spetsifikatsiya O-1 ni "(a va b bandlarga bo‘lingan)" deb ta'riflaydi. 2023 namunasida esa 36–39-topshiriqlar bandsiz, faqat 40–44 a/b bandli.
3. **Spetsifikatsiyaning ikki nusxasi.** Format bir xil (45 topshiriq, 180 daqiqa). Farq o'qish ro'yxatida:
   - gov.uz nusxasi (2025-12) ikki ro'yxatni beradi: 2026-yil 1-aprelgacha va undan keyin;
   - uzbmb.uz dagi "ona_tili_2024.pdf" (arxiv 2026-08-10) faqat eski ro'yxatni beradi.
   Qaysi biri hozir "joriy" ekanini egasi/BMBA bilan tekshirish kerak.
4. **Qamrab olingan bo'limlar.** II bo'limda 10 ta bo'lim sanalgan (morfologiya, sintaksis alohida yo'q, "Grammatika" ichida). V bo'limda esa "Morfologiya", "Sintaksis", "Matn ustida ishlash" alohida bandlar sifatida bor. Bu atama farqi, mazmun ziddiyati emas.
5. **Maksimal ball (ikkilamchi manbalar).** Bitta ikkilamchi sayt (5ball.uz, qidiruv parchasi, tekshirilmagan) "75 ballik Rash shkalasi"ni aytadi. Rasmiy manbada bunday raqam yo'q. infoedu.uz sahifasida maksimal ball ko'rsatilmagan. Namunadagi xom ballar yig'indisi 100. Bu ikki xil shkala (xom va Rash) bo'lishi mumkin, lekin rasmiy izoh **topilmadi**.
6. **Rash xaritasidagi elementlar soni.** [RASH-2024] Rayt xaritasida elementlar 01 dan 49 gacha raqamlangan, test esa 45 topshiriqli. Bu farq rasmiy izohlanmagan. Ehtimol a/b bandlar alohida sanalgan, lekin bu taxmin, tasdiqlanmagan.
7. **Agentlik bo'ysunuvi.** VM-646 (2024 tahriri) BMBA ni "Олий таълим, фан ва инновациялар вазирлиги ҳузуридаги" deb ataydi. gov.uz sahifasi sarlavhasida esa "Ta'lim va ilm fan vazirligi huzuridagi" deyilgan. Bu faqat nom/tuzilma o'zgarishi, imtihon formatiga ta'sir qilmaydi.

---

## 5. Foydalanish shartlari bo'yicha topilgan narsa

- **BMBA materiallari (spetsifikatsiya, namunaviy test, statistika) uchun aniq foydalanish sharti, litsenziya yoki iqtibos talabi: topilmadi.**
  - Spetsifikatsiya va namuna PDF larida mualliflik huquqi belgisi (©) yoki qayta foydalanish haqida jumla yo'q (o'qilgan nusxalarda).
  - gov.uz/uzbmb dagi "Saytdan foydalanish bo'yicha qo'llanma va terminlarning mazmuni" sahifasida (https://gov.uz/oz/uzbmb/pages/saytdan-foydalanish-bo-yicha-qo-llanma-va-terminlarning-mazmuni) mualliflik huquqi yoki qayta foydalanish haqida bayonot topilmadi.
  - uzbmb.uz saytidagi shartlar sahifasi tekshirilmadi, chunki sayt avtomatik kirishni rad etdi.
- **Umumiy huquqiy ma'lumot (faqat ma'lumot uchun, xulosa emas):** "Mualliflik huquqi va turdosh huquqlar to'g'risida"gi Qonun (20.07.2006, O'RQ-42), 8-modda: https://lex.uz/uz/docs/1022944
  - Iqtibos: "Қуйидагилар муаллифлик ҳуқуқи объектлари бўлмайди: расмий ҳужжатлар (қонунлар, қарорлар, тўхтамлар ва шу кабилар), шунингдек уларнинг расмий таржималари".
  - Bu modda BMBA spetsifikatsiyasi yoki namunaviy test topshiriqlariga tatbiq etiladimi, **aniqlanmagan**. Bu yuridik baho talab qiladi, biz bu yerda xulosa chiqarmaymiz.
- **Amaliy holat:** bir nechta xususiy saytlar (infoedu.uz, oliygoh.uz, 5ball.uz va boshqalar) namunaviy test PDF larini qayta joylagan. Bu ularning ruxsat olganini yoki ruxsat kerak emasligini **isbotlamaydi**.

---

## 6. Egasi tasdiqlashi kerak bo'lgan savollar

1. **Joriy spetsifikatsiya qaysi?** gov.uz dagi 2025-12 nusxani (o'qish ro'yxati 2026-04-01 dan keyingi variant bilan) asosiy manba deb qabul qilamizmi? Yoki BMBA dan rasmiy tasdiq kutamizmi?
2. **Grammatika bo'limi nomuvofiqligi (6 yoki 5).** Simulyatorda raqamlashga (5 ta) amal qilamizmi? Yoki BMBA ga rasmiy murojaat qilamizmi?
3. **Ball shkalasi.** Maksimal ball va xom→Rash konversiya rasmiy e'lon qilinmagan. Simulyatorda "taxminiy ball" ko'rsatish rasmiy daraja bilan adashtirib yuborilmasligi uchun qanday ogohlantirish berilishi kerak? (Bu dizayn qarori, egasi hal qiladi.)
4. **Namunaviy testlardan foydalanish huquqi.** Rasmiy shart topilmadi. BMBA ga yozma so'rov yuborib ruxsat/shartlarni so'raymizmi? Yoki faqat o'zimiz yaratgan topshiriqlar bilan ishlaymizmi? Yuridik maslahat kerakmi?
5. **Esse baholash mezoni.** Rasmiy mezon topilmadi. BMBA (ishonch telefoni 1195 yoki murojaat.gov.uz) orqali so'rash kerakmi?
6. **uzbmb.uz ga qo'lda kirish.** Avtomatik so'rov rad etildi. Egasi (yoki inson) brauzer orqali uzbmb.uz dagi "Fanlar spetsifikatsiyasi" va "Namunaviy test topshiriqlari" sahifalarini ochib, eng so'nggi fayllar sanasini tasdiqlay oladimi?
7. **Til doirasi.** Faqat "o'zbek tili va adabiyoti" kerakmi, yoki rus/qoraqalpoq tili va adabiyoti (VM-646 da "она тили ва адабиёт" tarkibida sanalgan) ham kerakmi?
