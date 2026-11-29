> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md), [BUSINESS_REQUIREMENTS.md](../BUSINESS_REQUIREMENTS.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 01. Mahsulot g'oyasi va qamrov

## 1. PILLA nima

PILLA — bo'lajak pedagogning rivojlanishini dalillar asosida kuzatadigan va shu rivojlanishni ilmiy o'lchash imkonini beradigan ta'lim va tadqiqot platformasi. **[T]**

- **Shior:** From Learner to Educator (O'rganuvchidan o'rgatuvchiga). **[T]**
- **Metafora:** ipak qurti → pilla → kapalak. **[T]**
- **Buyurtmachi:** Namangan davlat universiteti Boshlang'ich ta'lim kafedrasi bilan bog'liq tadqiqotchi (PhD). Platforma keyingi doktorlik dissertatsiyasi tadqiqotida ishlatiladi. **[T]**

Platformaning ikki vazifasi bor va ikkalasi teng muhim:

1. **Ta'limiy:** o'qitish, amaliyot, loyiha ishi, mentorlik.
2. **Tadqiqot:** ishonchli, takrorlanadigan va himoya qilsa bo'ladigan ma'lumot to'plash.

PILLA oddiy LMS emas. LMS kurs va baholarni boshqaradi; PILLA esa shaxsning "bilim oluvchi"dan "bilim yaratuvchi" va "o'rgatuvchi"ga aylanishini dalillar bilan qayd etadi.

## 2. Besh modul

| Harf | Modul | Vazifasi |
|---|---|---|
| **P** | Pedagogik kuzatuv | Diagnostika, kompetensiya profili, o'sish dinamikasi, oldin va keyin taqqoslash |
| **I** | Integratsiya | Fanlararo darslar, resurslar, fanlararo kompetensiyani baholash |
| **L** | Lingvistika | O'zbek tili alifbodan matn yozishgacha; har bir mavzuda mazmun va uni o'qitish metodikasi |
| **L** | Loyihalar | Loyiha kutubxonasi, hamkorlik, versiyalar, moderatsiya, yuklab olish |
| **A** | Amaliyot | Kundalik, portfolio, amaliy topshiriqlar, video kuzatuv, mentor fikri, yakuniy baholash |

Modullar ustida umumiy qatlamlar ishlaydi: hisoblar, bosqichlar, kompetensiyalar ramkasi, baholash yadrosi, Admin paneli, Admin bilan shaxsiy chat, bildirishnomalar, sertifikatlar, tadqiqot ma'lumotlari.

## 3. Foydalanuvchilar va manfaatdor tomonlar

| Kim | Tavsif | Asosiy ehtiyoj |
|---|---|---|
| Talaba (foydalanuvchi) | O'zbekistondagi OTMlarning pedagogika yo'nalishi talabasi **[T]** | O'rganish, o'z o'sishini ko'rish, portfolio yig'ish |
| Admin | Yagona asosiy boshqaruvchi: mijoz-tadqiqotchi **[T]** | Kontent, foydalanuvchilar, moderatsiya, tadqiqot ma'lumoti |
| Mentor | Admin tayinlagan o'qituvchi yoki mutaxassis **[C]** | Biriktirilgan talabalarning ishini ko'rish va baholash |
| Dasturchi | Platformani quradi va qo'llab-quvvatlaydi **[T]** | Aniq spetsifikatsiya, barqaror arxitektura |
| Ilmiy jamoatchilik | Dissertatsiya natijalarini baholaydi | Ma'lumotning ishonchliligi va takrorlanuvchanligi |

## 4. Rivojlanish yo'li

Foydalanuvchi besh bosqichdan o'tadi. **[T]** Bosqichlarning pilla metaforasiga mosligi taklif. **[C]**

| № | Bosqich | Metafora | Mazmuni |
|---|---|---|---|
| 1 | O'rganuvchi (Learner) | Urug' | Diagnostikadan o'tadi, asosiy darslarni boshlaydi |
| 2 | Rivojlanayotgan o'rganuvchi | Qurt | Bilim to'playdi, mashq qiladi, kundalik yuritadi |
| 3 | Yaratuvchi (Creator) | Pilla | O'z mahsulotini yaratadi: loyiha, dars ishlanmasi |
| 4 | Amaliyotchi (Practitioner) | G'umbak | Bilimni real ta'lim vaziyatida qo'llaydi, o'zgaradi |
| 5 | Mentor / O'rgatuvchi (Educator) | Kapalak | Boshqalarga fikr beradi, tajriba ulashadi |

Bosqichdan o'tish ballarga emas, kompetensiya, bajarilgan faoliyat, baholash natijalari, portfolio dalillari va kerakli joyda Admin tasdig'iga asoslanadi. **[T]** Aniq mezonlar [06-hujjat](06-modullar-spetsifikatsiyasi.md) §8 da.

## 5. Mahsulot tamoyillari

1. **Dalil ballardan ustun.** Har bir yutuq ortida tekshirsa bo'ladigan ish turadi.
2. **Tadqiqot ma'lumoti birinchi kundan to'planadi.** Voqealar jurnali, test versiyalari va rozilik birinchi fazalarda quriladi, chunki o'tgan vaqt ma'lumotini keyin tiklab bo'lmaydi.
3. **Bitta Admin uddalay oladigan tizim.** Qo'lda bajariladigan har bir ish navbatga tushadi, takrorlanadigan ishlar avtomatlashtiriladi.
4. **Uch til hamma joyda.** Interfeysning har bir matni o'zbek, rus va ingliz tillarida. **[T]**
5. **Pullik tashqi xizmatlarga bog'lanmaslik.** Tizim o'z serverida to'liq ishlaydi.
6. **Jiddiy va sokin ko'rinish.** Akademik ishonch uyg'otadigan, bolalarcha bo'lmagan dizayn. **[T]**

## 6. Qamrov: nima quriladi

- Ro'yxatdan o'tish, Telegram orqali tasdiqlash, kirish, parolni tiklash.
- Beshta modul to'liq funksiyalari bilan.
- Besh bosqichli rivojlanish yo'li va mezonlar mexanizmi.
- Dars va test muharriri, savollar banki, media kutubxonasi.
- Admin paneli: foydalanuvchilar, kontent, baholash, moderatsiya, amaliyot, chat, tadqiqot, audit, sozlamalar.
- Foydalanuvchi va Admin o'rtasida real vaqtli shaxsiy chat.
- Bildirishnomalar (sayt ichida va Telegram orqali).
- Yutuq nishonlari va raqamli sertifikatlar.
- Tadqiqot qatlami: o'lchov nuqtalari, guruhlar, ko'rsatkichlar, psevdonimlashtirilgan CSV va Excel eksport.
- Yorug' va qorong'i mavzu, uch til, kompyuter, planshet va telefon uchun moslashuvchan interfeys.
- To'lov va yuklab olish huquqi tizimi (test rejimida).

## 7. Qamrovdan tashqari (hozircha)

| Nima | Sabab | Qachon qaytiladi |
|---|---|---|
| Haqiqiy Click va Payme to'lovi | Merchant maqomi yo'q (D-11) | Maqom olingach |
| Haqiqiy SMS | Sotib olinmaydi (D-05) | Provayder tanlangach |
| Foydalanuvchilar o'rtasida shaxsiy xabar | Buyurtmachi ruxsat bermagan | Alohida qaror bilan |
| Mobil ilova | Veb-sayt telefonda to'liq ishlaydi | 1.0 dan keyin |
| Nutqni avtomatik baholash | O'zbek tili uchun ishonchli emas va qimmat | Texnologiya yetilganda |
| Hissadorlarga daromad ulushi | Huquqiy va hisob-kitob murakkabligi | Haqiqiy to'lovdan keyin |
| HEMIS va OneID integratsiyasi | Tashqi ruxsatlar kerak | 1.0 dan keyin |
| OTM koordinatori roli | Boshida bitta Admin yetarli | Foydalanuvchi ko'payganda |
| Kirill yozuvi | D-04 | Alohida qaror bilan |

## 8. Cheklovlar

- Bitta dasturchi (Claude bilan birga), bitta Admin.
- Kontent noldan yoziladi; uni mijoz tayyorlaydi.
- Pullik tashqi xizmatlar ishlatilmaydi.
- Shaxsiy ma'lumotlar O'zbekiston hududidagi serverda saqlanishi kerak deb hisoblanadi (O-07, huquqshunos tasdiqlashi kerak).
- Hosting hali aniq emas (O-04).

## 9. Taxminlar

- Birinchi yilda 5 000 gacha foydalanuvchi, bir vaqtda 300 gacha (O-03).
- Foydalanuvchilarning ko'pchiligida Telegram bor.
- Foydalanuvchilarning ko'pchiligi telefondan, mobil internet orqali kiradi.
- Mijoz kontentni Admin panelidagi muharrir yoki tayyor shablonlar orqali kiritadi.

## 10. Muvaffaqiyat mezonlari **[C]**

| Mezon | O'lchov |
|---|---|
| Tadqiqot ma'lumoti to'liq | Boshlang'ich diagnostikani topshirganlar ulushi; boshlang'ich va yakuniy o'lchovda juft natijasi borlar soni |
| Platforma o'qitadi | Dars tugatish ulushi; 1-bosqichdan 2-bosqichga o'tganlar ulushi |
| Admin uddalaydi | Navbatdagi ishlarning o'rtacha kutish vaqti |
| Tizim barqaror | Ishlash vaqti 99% dan yuqori; ma'lumot yo'qotilishi nol |
| Eksport ishonchli | Bir xil filtr bilan qayta eksport bir xil natija beradi |

## 11. Lug'at

| Atama | Ma'nosi |
|---|---|
| Bosqich | Rivojlanish yo'lidagi beshta darajadan biri |
| Kompetensiya | O'lchanadigan pedagogik qobiliyat; daraxt shaklida tuziladi |
| Baholash vositasi | Test, so'rovnoma yoki rubrika; versiyalanadi |
| Urinish | Foydalanuvchining bitta baholash vositasini bir marta topshirishi |
| O'lchov nuqtasi | Tadqiqotdagi o'lchov vaqti: boshlang'ich, oraliq, yakuniy |
| Tadqiqot guruhi | Taqqoslash uchun ajratilgan foydalanuvchilar to'plami |
| Hissador | Loyihaga hissa qo'shgan, lekin egasi bo'lmagan foydalanuvchi |
| Yuklab olish huquqi | Foydalanuvchining loyiha faylini yuklab olish ruxsati |
| Psevdonim | Eksportda ism o'rniga ishlatiladigan tasodifiy kod |
| Voqealar jurnali | Foydalanuvchi harakatlarining o'zgartirilmaydigan ro'yxati |
| Navbat | Admin yoki mentor qarorini kutayotgan ishlar ro'yxati |
