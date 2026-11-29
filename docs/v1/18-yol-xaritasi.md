> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [ROADMAP.md](../ROADMAP.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 18. Yo'l xaritasi

## 1. Yondashuv

Qat'iy muddat yo'q; sifat birinchi o'rinda (D-18). Shu bilan birga ish kichik, tugallangan bo'laklarda chiqariladi, shunda mijoz natijani erta ko'radi va kontent yozishni erta boshlaydi.

Qoidalar:

1. Har bir faza ishlaydigan, sinov muhitida ko'rsa bo'ladigan natija bilan tugaydi.
2. Faza mijoz tasdiqlagach yopiladi ([16-hujjat](16-test-va-sifat-nazorati.md) §5).
3. Tadqiqot ma'lumotini to'playdigan qismlar (rozilik, voqealar jurnali, vosita versiyalari) eng boshida quriladi. O'tgan vaqt ma'lumotini keyin tiklab bo'lmaydi.
4. Kontent dasturlash bilan parallel yoziladi (D-16).

Muddatlar **taxminiy**: bitta dasturchi Claude bilan to'liq band ishlagan holda. Har fazadan keyin keyingisi qayta baholanadi.

## 2. Fazalar

### F0 — Poydevor (1–2 hafta)

| Natija |
|---|
| Repozitoriy tuzilishi, Docker muhiti, avtomatik testlar va yig'ish |
| Dizayn: uslub yo'nalishi va oltita asosiy ekran maketi, ikkala mavzuda |
| Dizayn tokenlari va asosiy komponentlar |
| Uch til skeleti, til almashtirgich, mavzu almashtirgich |
| Baza asosi: foydalanuvchilar, rollar, ruxsatlar, audit |
| **Kontent shablonlari:** savollar uchun Excel, dars uchun matn shabloni |

**Mijoz tasdiqlaydi:** maketlar, ranglar, shriftlar.

**Holat (2026-11-29):**

| Ish | Holat |
|---|---|
| Repozitoriy tuzilishi, testlar, lint, turlar tekshiruvi, yig'ish | Bajarildi |
| Kontent shablonlari (4 ta Excel, 1 ta Word, yo'riqnoma) | Bajarildi |
| Dizayn tokenlari, yorug' va qorong'i mavzu, mavzu almashtirgich | Bajarildi |
| Uch til skeleti, til almashtirgich, tarjima tekshiruvi | Bajarildi |
| Umumiy qoidalar: telefon, username, o'zbek apostroflari (testlari bilan) | Bajarildi |
| Server skeleti: salomatlik manzili (testlari bilan) | Bajarildi |
| Asosiy ekranlar | 6 tadan 1 tasi: bosh sahifa |
| Baza asosi: foydalanuvchilar, rollar, ruxsatlar, audit | Bajarildi: 6 jadval, 2 migratsiya, 42 ta baza va API testi (D-23–D-25) |
| Mahalliy baza Docker'siz (`pnpm db:dev`) | Bajarildi va tekshirildi: migratsiya va ilova haqiqiy tarmoq ulanishi orqali ishladi |
| Docker muhiti | Fayl yozilgan, ishga tushirib tekshirilmagan: kompyuterda Docker yo'q |
| Avtomatik testlar serverda (CI) | Ishlaydi: GitHub Actions, masalan run 46254951584 (ikkala ish o'tgan). Da'volar tekshiruvi: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md) §2 |

### F1 — Hisoblar va Admin asosi (2–3 hafta)

| Natija |
|---|
| Ro'yxatdan o'tish, ma'lumotnomalar (OTM, fakultet, yo'nalish) |
| Telegram-bot orqali tasdiqlash; qo'lda faollashtirish |
| Kirish, seanslar, parolni tiklash (Telegram va Admin yordamida) |
| Rozilik hujjatlari va versiyalari |
| Admin: ikki bosqichli kirish, foydalanuvchilar, ma'lumotnomalar, navbatlar, audit, sozlamalar |
| Bosh sahifa va ochiq sahifalar |

**Talablar:** AUTH, PROF, CONS, ADM-01, ADM-15–17.

### F2 — Kontent va baholash yadrosi (3–4 hafta)

| Natija |
|---|
| Kompetensiyalar ramkasi |
| Kurs daraxti, dars muharriri, media kutubxonasi, audio yozish |
| Savollar banki, barcha savol turlari |
| Baholash vositalari, versiyalash, urinishlar, avtomatik va qo'lda baholash, rubrikalar |
| Excel dan savollar importi |
| Voqealar jurnali |

**Talablar:** CMP, CNT, ASM, RSH-06, RSH-10, RSH-14.

Shu fazadan keyin mijoz kontentni to'g'ridan-to'g'ri platformaga kirita boshlaydi.

### F3 — P va L modullari (3–4 hafta)

| Natija |
|---|
| P: diagnostika, kompetensiya profili, o'sish dinamikasi, tarix |
| L: kurs xaritasi, ikki qatlamli dars, mashq turlari, talaffuz yozuvi, yakuniy test |
| Foydalanuvchi boshqaruv paneli, "Mening yo'lim" (1→2 o'tish) |
| Admin: foydalanuvchi o'zlashtirishi, natijalar, oddiy CSV eksport |
| Dars shablonidan import |

**Talablar:** P-01–07, P-10, L, STG-01, STG-04, ADM-02–03, RSH-01, RSH-03.

**→ 1-chiqish.** Oldidan kichik pilot: 20–30 talaba, bir-ikki hafta.

### F4 — Chat va bildirishnomalar (2 hafta)

| Natija |
|---|
| Foydalanuvchi va Admin o'rtasida real vaqtli suhbat |
| O'qilmaganlar, o'qilganlik, qidiruv, biriktirma, yopish va qayta ochish |
| Admin uch ustunli suhbat ko'rinishi |
| Bildirishnomalar markazi, Telegram orqali bildirishnoma, ommaviy e'lon |

**Talablar:** MSG, NTF, ADM-11–12.

### F5 — Integratsiya va Loyihalar (3–4 hafta)

| Natija |
|---|
| I: fanlar, yo'nalishlar, darslar, resurslar kutubxonasi |
| Loyihalar: yaratish, a'zolar, versiyalar, moderatsiya, katalog, muhokama |
| Buyurtma, huquq, yuklab olish; test provayderi |
| Admin: moderatsiya, yuklab olishlar, to'lov hisobotlari |

**Talablar:** I, PRJ, PAY (PAY-02 va PAY-12 dan tashqari), ADM-07–09.

**→ 2-chiqish.**

### F6 — Amaliyot, bosqichlar, mentorlar (3–4 hafta)

| Natija |
|---|
| Kundalik, amaliy topshiriqlar, dars ishlanmalari, portfolio, video kuzatuv |
| Mentor roli, biriktirish, mentor paneli, rubrika bo'yicha baholash |
| Tengdosh fikri (5-bosqich) |
| Yakuniy kompetensiya baholashi |
| Bosqich mexanizmi to'liq: barcha mezonlar, tasdiqlar, dalillar nusxasi |
| Nishonlar va sertifikatlar |

**Talablar:** PRA, STG, GAM, CRT, ADM-04, ADM-10.

### F7 — Tadqiqot va analitika (2–3 hafta)

| Natija |
|---|
| Tadqiqotlar, guruhlar, o'lchov nuqtalari, baholash oynalari |
| Ko'rsatkichlar va hisoblash versiyalari |
| Taqqoslash hisobotlari: oldin va keyin, guruhlar, universitetlar |
| Psevdonimlashtirilgan eksport, kodlar kitobi, eksport qaydi |
| Ma'lumot sifati nazorati; rozilikni qaytarib olish |
| Admin analitikasi |

**Talablar:** RSH, P-08–09, ADM-13–14.

**→ 3-chiqish.** Bu fazadan oldin O-01 va O-02 ga javob kerak.

### F8 — Mustahkamlash (2–3 hafta)

| Natija |
|---|
| Xavfsizlik ko'rigi, yuklama sinovi, qulaylik ko'rigi |
| Zaxira va tiklash sinovi, yangi serverga ko'chirish mashqi |
| Barcha yo'riqnomalar va Admin qo'llanmasi |
| Uch tildagi matnlarning yakuniy ko'rigi |

**→ 1.0 versiya.**

### Jami

| Bosqich | Fazalar | Taxminiy muddat (yig'indi) |
|---|---|---|
| 1-chiqish: hisoblar, Admin, muharrir, P va L | F0–F3 | 9–13 hafta |
| 2-chiqish: chat, Integratsiya, Loyihalar | F4–F5 | 14–19 hafta |
| 3-chiqish: Amaliyot, bosqichlar, tadqiqot | F6–F7 | 19–26 hafta |
| 1.0 | F8 | 21–29 hafta |

## 3. Nega bu tartib

| Qaror | Sabab |
|---|---|
| P va L birinchi | Diagnostika boshlang'ich tadqiqot ma'lumotini beradi; L eng katta kontent hajmiga ega va unga erta boshlash kerak |
| Muharrir F2 da | Kontent noldan yoziladi (D-15); mijoz erta boshlashi kerak |
| Chat 1-chiqishdan keyin | Birinchi chiqishda aloqa Telegram orqali bo'lishi mumkin; chat alohida murakkab qism |
| Loyihalar F5 da | "Yaratuvchi" bosqichi uchun kerak; foydalanuvchilar unga yetguncha vaqt bor |
| Amaliyot F6 da | 3–4-bosqichlar uchun; birinchi foydalanuvchilar unga bir necha oyda yetadi |
| Tadqiqot hisobotlari F7 da | Ma'lumot F1–F2 dan to'planadi; hisobot yakuniy o'lchov yaqinlashganda kerak |

Agar eksperiment jadvali boshqacha talab qilsa (masalan, yakuniy o'lchov erta bo'lsa), F7 oldinga suriladi.

## 4. Kontentni tez tayyorlash rejasi

Kontent — ishga tushirishning eng sekin qismi: besh modul, L moduli ikki qatlamli, hammasi noldan. D-18 bo'yicha u imkon qadar tez tayyorlanishi kerak.

### 4.1. Platformani kutmasdan boshlash

Spetsifikatsiya tasdiqlangach birinchi ish — **kontent shablonlari** (F0):

| Shablon | Format | Mazmuni |
|---|---|---|
| Kompetensiyalar ro'yxati | Excel | Soha, kompetensiya, ko'rsatkich, tavsif |
| Test savollari | Excel | Tur, savol matni, variantlar, to'g'ri javob, izoh, kompetensiya, qiyinlik |
| Dars | Matn hujjati, qat'iy sarlavhalar bilan | Mazmun qatlami, metodika qatlami, mashqlar, media ro'yxati |
| Amaliy topshiriq va rubrika | Excel | Shart, mezonlar, darajalar |
| Audio ro'yxati | Excel | Qaysi harf, so'z yoki matn yozilishi kerak; fayl nomi |

Mijoz shu shablonlarda darhol yozishni boshlaydi. F2 tayyor bo'lganda yozilganlar ommaviy import qilinadi.

### 4.2. Ustuvorlik tartibi

| № | Kontent | Nega shu o'rinda |
|---|---|---|
| 1 | Kompetensiyalar ro'yxati | Hamma narsa unga bog'lanadi |
| 2 | Boshlang'ich diagnostik vosita | Usiz birinchi foydalanuvchining boshlang'ich natijasi bo'lmaydi |
| 3 | Rozilik va huquqiy hujjatlar matni | Ro'yxatdan o'tish uchun |
| 4 | L moduli 1–4-bo'limlar (alifbodan so'zgacha) | 1-chiqish uchun |
| 5 | L moduli 5–11-bo'limlar | 1-chiqishdan keyin ketma-ket ochiladi |
| 6 | I moduli yo'nalishlari | 2-chiqish uchun |
| 7 | Amaliy topshiriqlar va rubrikalar | 3-chiqish uchun |
| 8 | Yakuniy baholash vositalari | Yakuniy o'lchovgacha |

Modul to'liq tayyor bo'lmasa ham ochiladi: tayyor bo'limlar ochiq, qolganlari "tez orada" belgisi bilan.

### 4.3. Claude yordami

| Ish | Claude | Mijoz |
|---|---|---|
| Dars matni | Mijoz rejasi asosida qoralama yozadi | Tekshiradi, tuzatadi, tasdiqlaydi |
| Mashqlar va dars testlari | Dars matnidan variantlar tayyorlaydi | Tanlaydi, tuzatadi |
| Rus va ingliz tarjimasi | Tarjima qiladi | Atamalarni tekshiradi |
| Shablonga keltirish | Tayyor materialni shablon formatiga o'tkazadi | — |
| Diagnostik va yakuniy vositalar | Faqat format va texnik tekshiruv | **To'liq o'zi tuzadi va asoslaydi** |
| Audio | — | O'zi yozadi |

Ikki cheklov:

- **Tadqiqot vositalari** (diagnostik va yakuniy testlar) mijoz tomonidan tuzilishi va ilmiy asoslanishi shart. Ularning ishonchliligi dissertatsiyada himoya qilinadi; sun'iy intellekt yozgan vosita buni zaiflashtiradi.
- **Talaffuz namunalari** inson ovozida yoziladi.

Claude yozgan har bir qoralama mijoz tasdig'idan o'tmaguncha nashr qilinmaydi.

### 4.4. Tezlashtiruvchi vositalar

- Ommaviy import (savollar va darslar).
- Darsni nusxalash: tuzilishi o'xshash darslar uchun.
- Brauzerda audio yozish: alohida dastur kerak emas.
- Qoralama va nashr ajratilgan: yarim tayyor dars foydalanuvchiga ko'rinmaydi.
- "Kontent holati" sahifasi: qaysi dars tayyor, qaysi birida nima yetishmaydi.

## 5. Mijozning ishlari

| Qachon | Ish |
|---|---|
| Hozir | Spetsifikatsiyani ko'rib chiqish; [19-hujjat](19-korib-chiqish-va-tekshiruv.md)dagi savollarga javob |
| Hozir | Universitet bilan server masalasini hal qilish (O-04); domen tanlash (O-05) |
| Hozir | Dissertatsiya mavzusi va dizaynini yozib berish (O-01, O-02) |
| F0 | Maketlarni tasdiqlash; shablonlarda kontent yozishni boshlash |
| F0–F1 | Kompetensiyalar ro'yxati; rozilik matni (huquqshunos bilan); etika ruxsati masalasini aniqlash |
| F1–F2 | Boshlang'ich diagnostik vosita |
| F2–F3 | L moduli 1–4-bo'limlar; audio yozuvlar |
| F3 | Pilot guruhni tashkil qilish |
| F3–F6 | Qolgan kontent |
| F6 | Mentorlarni aniqlash (O-11) |
| Har faza | Sinov muhitida qabul sinovi; uch tildagi matnni tekshirish |

## 6. Xavflar

| Xavf | Ehtimol | Ta'sir | Chora |
|---|---|---|---|
| Kontent kechikadi | Yuqori | Chiqish bo'sh bo'ladi | Shablonlar hozirdan; ustuvorlik tartibi; bo'limlab ochish |
| Dissertatsiya dizayni kech aniqlanadi | O'rta | F7 qayta ishlanadi | Moslashuvchan model; F7 dan oldin javob shart |
| Universitet serveri kechikadi yoki rad etiladi | O'rta | Deploy kechikadi | O'rnatma ikkala variantga tayyor; sinov muhiti dasturchi tomonida |
| Bitta dasturchi | — | Kasallik yoki band bo'lish ishni to'xtatadi | Yo'riqnomalar; toza kod; testlar |
| Bitta Admin | Yuqori | Navbatlar o'sadi | Navbatlar sahifasi; avtomatik o'tishlar; mentorlar |
| Qamrov o'sib ketadi | O'rta | Muddat cho'ziladi | Yangi talab avval qarorlar jurnaliga; fazaga faqat kelishib qo'shiladi |
| Huquqiy masalalar (O-07) | O'rta | Ishga tushirish to'xtaydi | F1 gacha huquqshunos bilan maslahat |

## 7. 1.0 dan keyin

| Yo'nalish | Sharti |
|---|---|
| Haqiqiy to'lov (Click yoki Payme) | Merchant maqomi (O-08) |
| SMS | Provayder sotib olinsa |
| OTM koordinatori roli | Foydalanuvchilar ko'paysa |
| Platformada statistik testlar | Usullar tasdiqlangach |
| Kirill yozuvi | Alohida qaror |
| HEMIS yoki OneID orqali kirish | Tashqi ruxsatlar |
| Mobil ilova | Talab bo'lsa; API tayyor |
| Foydalanuvchilar o'rtasida xabar | Buyurtmachi ruxsati bilan |
| Hissadorlarga daromad ulushi | Haqiqiy to'lovdan keyin, huquqiy asos bilan |
