> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [FUNCTIONAL_SPECIFICATION.md](../FUNCTIONAL_SPECIFICATION.md), [ROLE_PERMISSION_MATRIX.md](../ROLE_PERMISSION_MATRIX.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 07. Admin paneli

Admin paneli bitta odam butun platformani boshqara oladigan qilib loyihalanadi. Asosiy g'oya: Admin ish qidirmaydi, ish uning oldiga navbat bo'lib keladi.

## 1. Bosh panel

| Vidjet | Ko'rsatadi |
|---|---|
| Navbatlar | Har bir navbatdagi ishlar soni va eng eskisining yoshi |
| Foydalanuvchilar | Jami, bugun va shu hafta qo'shilganlar, faollar |
| Universitetlar | Universitetlar bo'yicha foydalanuvchilar soni (D-02) |
| Bosqichlar | Har bir bosqichdagi foydalanuvchilar soni |
| Diagnostika qamrovi | Boshlang'ich diagnostikani topshirganlar ulushi |
| Faollik | Kunlik faol foydalanuvchilar, 30 kunlik chiziq |
| O'qilmagan suhbatlar | Soni va eng eski javobsiz xabar |
| Tizim holati | Oxirgi zaxira vaqti, xatolar soni, disk to'lishi |

Har bir vidjet tegishli sahifaga olib boradi.

## 2. Navbatlar **[C]**

Admin qarorini kutayotgan barcha ishlar bitta sahifada.

| Navbat | Nima kutmoqda | Amal |
|---|---|---|
| Qo'lda faollashtirish | Telegramsiz ro'yxatdan o'tganlar | Faollashtirish, rad etish |
| Yangi ma'lumotnoma yozuvlari | "Boshqa" deb kiritilgan OTM, fakultet, yo'nalish | Tasdiqlash, mavjudiga birlashtirish |
| Loyiha moderatsiyasi | Tasdiqqa yuborilgan loyihalar va versiyalar | Tasdiqlash, tuzatish so'rash, rad etish |
| Qo'lda baholash | Insho, audio va fayl javoblari | Rubrika bo'yicha baholash |
| Amaliyot ishlari | Mentori yo'q talabalarning ishlari | Baholash, mentorga yo'naltirish |
| Portfolio dalillari | Tasdiqqa yuborilgan dalillar | Tasdiqlash, qaytarish |
| Bosqich tasdiqlari | 3→4 va 4→5 o'tishlar | Tasdiqlash, qaytarish |
| Shikoyatlar | Shikoyat qilingan izohlar | O'chirish, rad etish |
| Parolni tiklash so'rovlari | Admin yordamini so'raganlar | Tiklash kodini yaratish |

Har bir navbat yoshi bo'yicha saralanadi. Ko'p tanlab, bir yo'la qaror qilish mumkin.

## 3. Foydalanuvchilar

**Ro'yxat.** Qidiruv: username, telefon, F.I.Sh. **[T]** Filtrlar: universitet, fakultet, yo'nalish, kurs, guruh, bosqich, holat, ro'yxatdan o'tgan sana, test hisobi.

**Foydalanuvchi sahifasi** yorliqlari:

| Yorliq | Tarkibi |
|---|---|
| Umumiy | Profil, holat, bosqich, rollar, Telegram ulanganligi, oxirgi kirish |
| O'zlashtirish | Modullar bo'yicha foiz, kompetensiya profili, o'sish chizig'i |
| Baholashlar | Barcha urinishlar va natijalar |
| Loyihalar | Egasi va hissador bo'lgan loyihalar |
| Amaliyot | Kundalik, topshiriqlar, portfolio, videolar |
| Faoliyat | Voqealar jurnalidan vaqt chizig'i |
| Suhbat | Shu foydalanuvchi bilan suhbat |
| Xavfsizlik | Seanslar, tiklash tarixi, audit yozuvlari |

**Amallar:** bloklash va blokdan chiqarish (sababi bilan), qo'lda faollashtirish, tiklash kodini yaratish, rol berish, mentor biriktirish, bosqichni qo'lda o'zgartirish, test hisobi deb belgilash, seanslarni tugatish.

Admin qila olmaydi: parolni ko'rish, parolni o'zi o'rnatish, foydalanuvchi nomidan kirish.

## 4. Ma'lumotnomalar va mentorlar

- **Ma'lumotnomalar:** OTM → fakultet → yo'nalish. Nomlar uch tilda. Ikki yozuvni birlashtirish (foydalanuvchilari bilan birga).
- **Mentorlar:** mentor rolini berish; talabalarni yakka yoki ommaviy biriktirish (filtr bo'yicha: universitet, guruh); har bir mentorning yuklamasi va navbati.

## 5. Kontent

| Bo'lim | Imkoniyatlar |
|---|---|
| Kurslar daraxti | Modul → kurs → bo'lim → dars; sudrab tartiblash |
| Dars muharriri | Bloklar; uch til yorliqlari; oldindan ko'rish (telefon va kompyuter); qoralama va nashr; versiyalar tarixi |
| L darslari | Ikki qatlam: Mazmun va Metodika alohida tahrirlanadi |
| Resurslar | Fan, sinf, tur bo'yicha; fayl yoki havola |
| Media | Yuklash, brauzerda audio yozish, qayerda ishlatilganini ko'rish |
| Import | Savollar uchun Excel shabloni; dars matni uchun shablon; xatolar hisoboti bilan |
| Tarjima holati | Qaysi darslarda rus va ingliz tarjimasi yo'qligi |

Muharrir avtomatik saqlaydi. Nashr qilishdan oldin tekshiruv: bo'sh majburiy maydonlar, yo'q media, javobsiz savollar.

## 6. Baholash

| Bo'lim | Imkoniyatlar |
|---|---|
| Savollar banki | Qidiruv; filtrlar: tur, kompetensiya, modul, qiyinlik; ishlatilish statistikasi |
| Vosita muharriri | Savollarni tanlash, tartib, vazn, vaqt, urinishlar, o'tish bali |
| Versiyalar | Nashr qilingan versiyalar ro'yxati; farqlarni ko'rish |
| Baholash oynalari | Vositani ma'lum muddatga, ma'lum guruhlarga ochish |
| Natijalar | Urinishlar ro'yxati; savol bo'yicha tahlil: to'g'ri javoblar ulushi |
| Qo'lda baholash | Navbat; rubrika; javobni muallif ismisiz ko'rsatish rejimi **[C]** |
| Kompetensiyalar | Daraxtni tahrirlash; versiya yaratish |
| Rubrikalar | Mezonlar, darajalar, kompetensiyaga bog'lash |

## 7. Bosqichlar

- Mezonlar to'plamini tahrirlash; yangi versiya nashr qilish.
- Har bir imkoniyat qaysi bosqichda ochilishini sozlash.
- O'tishlar tarixi: kim, qachon, qaysi dalillar bilan, kim tasdiqlagan.
- Bosqichlar bo'yicha taqsimot va o'tish vaqtlari.

## 8. Loyihalar, yuklab olishlar, to'lovlar

| Bo'lim | Imkoniyatlar |
|---|---|
| Moderatsiya | Loyiha tafsiloti, fayllarni ko'rish, versiyalar farqi, qaror va izoh, bepul yoki pullik belgisi |
| Loyihalar | Barcha loyihalar; holat, muallif, universitet, fan bo'yicha filtr; arxivlash |
| Yuklab olishlar | Kim, qachon, qaysi faylni; loyiha bo'yicha jami |
| Buyurtmalar | Holat, summa, provayder, vaqt; provayder javoblari tarixi |
| Hisobot | Davr bo'yicha tushum; loyihalar bo'yicha; CSV eksport |
| Huquq berish | Foydalanuvchiga qo'lda yuklab olish huquqini berish yoki olib tashlash (sababi bilan) |

`payments_enabled` o'chiq paytida to'lov bo'limlari "test rejimi" belgisi bilan ko'rsatiladi.

## 9. Amaliyot

- Amaliy topshiriqlarni yaratish: shart, rubrika, kompetensiyalar, eng past bosqich.
- Yuborilgan ishlar: holat, mentor, kutish vaqti bo'yicha.
- Portfoliolar: foydalanuvchi portfoliosini ko'rish, dalilni tasdiqlash.
- Videolar: ko'rish, fikr yozish.
- Yakuniy baholashlar: arizalar, rubrika, qaror.
- Namuna darslar: Admin joylaydi; 5-bosqich foydalanuvchilari taklif qilganini tasdiqlaydi.

## 10. Suhbatlar

Uch ustunli ko'rinish:

| Ustun | Tarkibi |
|---|---|
| Chap | Suhbatlar ro'yxati: o'qilmaganlar yuqorida; filtr: ochiq, yopiq, javobsiz; qidiruv |
| O'rta | Xabarlar oqimi, yozish maydoni, biriktirma |
| O'ng | Foydalanuvchi kartochkasi: profil, bosqich, o'zlashtirish, oxirgi faoliyat, to'liq sahifaga havola |

Amallar: yopish, qayta ochish, o'qilmagan deb belgilash, tayyor javoblardan foydalanish. **[C]**

## 11. Bildirishnomalar

- Ommaviy bildirishnoma: matn uch tilda; auditoriya filtri (universitet, kurs, bosqich, guruh); kanal (sayt, Telegram); rejalashtirish.
- Yuborilganlar tarixi va yetkazilish statistikasi.

## 12. Tadqiqot

Batafsil: [15-hujjat](15-tadqiqot-malumotlari-va-analitika.md).

| Bo'lim | Imkoniyatlar |
|---|---|
| Tadqiqotlar | Yaratish; guruhlar; o'lchov nuqtalari; qamrov |
| Guruhlar | Qoida bo'yicha (universitet, fakultet, kurs, guruh) yoki qo'lda; "faqat test" rejimi |
| Ko'rsatkichlar | Ta'riflar, hisoblash versiyasi, qayta hisoblash |
| Taqqoslash | Oldin va keyin; guruhlararo; universitetlararo |
| Ma'lumot sifati | Belgilangan yozuvlar; test hisoblari; juda tez urinishlar; juftligi yo'q natijalar |
| Eksport | Ma'lumot to'plamini tanlash, filtrlar, psevdonimlashtirish, CSV yoki Excel; eksportlar tarixi |

## 13. Analitika

Tadqiqotdan farqli, bu kundalik boshqaruv uchun.

- Ro'yxatdan o'tish va faollik dinamikasi.
- Universitetlar bo'yicha taqsimot va faollik.
- Modullar bo'yicha o'zlashtirish.
- Eng ko'p va eng kam tugatilgan darslar.
- Eng qiyin savollar.
- Loyihalar va yuklab olishlar.
- Admin va mentorlar navbatining o'rtacha kutish vaqti.

Har bir diagramma davr va universitet bo'yicha filtrlanadi va CSV ga eksport qilinadi.

## 14. Sertifikatlar va nishonlar

- Sertifikat shablonlari; berilgan sertifikatlar; bekor qilish; qo'lda berish.
- Nishonlar ro'yxati va shartlari.

## 15. Audit jurnali

Qidiruv va filtr: kim, qaysi amal, qaysi obyekt, qachon. Yozuvlar o'zgartirilmaydi va o'chirilmaydi.

Yoziladigan amallar: kirish va chiqish, muvaffaqiyatsiz kirishlar, parol o'zgarishi va tiklanishi, rol va bosqich o'zgarishi, bloklash, moderatsiya qarorlari, baholar o'zgarishi, eksportlar, sozlamalar o'zgarishi, huquq berish va olib tashlash.

## 16. Sozlamalar

| Guruh | Sozlamalar |
|---|---|
| Umumiy | Platforma nomi, aloqa ma'lumoti, standart til |
| Ro'yxatdan o'tish | Ochiq yoki yopiq; qo'lda faollashtirishga ruxsat |
| Xavfsizlik | Urinishlar chegaralari, seans muddati, parol talablari |
| To'lov | `payments_enabled`, narx, provayder (hozir: test) |
| Fayllar | Ruxsat etilgan turlar, hajm chegaralari |
| Bosqichlar | Imkoniyatlar va bosqichlar mosligi |
| Telegram | Bot holati, bildirishnomalar |
| SMS | O'chirilgan; provayder ulanganda yoqiladi |
| Huquqiy hujjatlar | Shartlar, maxfiylik, tadqiqot roziligi: versiyalar va matn uch tilda |

## 17. Tizim holati

- Oxirgi zaxira nusxa vaqti va hajmi; oxirgi tiklash sinovi.
- Fon vazifalari navbati: kutayotgan, bajarilgan, xato bergan.
- Xatolar ro'yxati.
- Disk, xotira va ma'lumotlar bazasi hajmi.
- Telegram-bot holati.
