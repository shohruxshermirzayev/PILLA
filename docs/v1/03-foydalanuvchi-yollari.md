> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [FUNCTIONAL_SPECIFICATION.md](../FUNCTIONAL_SPECIFICATION.md), [MODULE_SPECIFICATIONS.md](../MODULE_SPECIFICATIONS.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 03. Foydalanuvchi yo'llari

Har bir yo'lda foydalanuvchi qadamlari va tizim tadqiqot uchun nimani qayd etishi ko'rsatilgan.

## Y1. Ro'yxatdan o'tish va birinchi kirish

| № | Foydalanuvchi | Tizim |
|---|---|---|
| 1 | Bosh sahifada "Ro'yxatdan o'tish" ni bosadi, tilni tanlaydi | Tanlangan til saqlanadi |
| 2 | Shaxsiy ma'lumot: ism, familiya, otasining ismi, telefon | Telefonni me'yoriy ko'rinishga keltiradi, takrorlanishni tekshiradi |
| 3 | O'qish joyi: OTM, fakultet, yo'nalish, kurs, guruh | Ro'yxatdan tanlatadi; "Boshqa" tanlansa Admin navbatiga tushadi |
| 4 | Username va parol | Username bo'shligini darhol tekshiradi; parol kuchini ko'rsatadi |
| 5 | Shartlar va tadqiqot roziligini o'qib, qabul qiladi | Rozilik versiyasi va vaqtini saqlaydi |
| 6 | "Telegram orqali tasdiqlash" ni bosadi | Bir martalik havola yaratadi, botni ochadi |
| 7 | Botda "Raqamni ulashish" ni bosadi | Raqam mos kelsa hisobni faollashtiradi |
| 8 | Saytga qaytadi | Avtomatik kiritadi, tanishtiruv ekranini ko'rsatadi |
| 9 | Boshlang'ich diagnostikani topshiradi | Urinishni boshlang'ich o'lchov sifatida saqlaydi |
| 10 | Boshqaruv panelini ko'radi | Kompetensiya profilini va keyingi qadamni ko'rsatadi |

**Muqobil yo'l.** Telegrami yo'q foydalanuvchi 6-qadamda "Telegramim yo'q" ni tanlaydi. Ariza Admin navbatiga tushadi; Admin telefon orqali shaxsni aniqlab, hisobni faollashtiradi.

**Qayd etiladi:** ro'yxatdan o'tish vaqti, tasdiqlash usuli, rozilik, diagnostika urinishi.

## Y2. Lingvistika darsini o'tish

| № | Foydalanuvchi | Tizim |
|---|---|---|
| 1 | L modulini ochadi | Kurs xaritasini, ochiq va yopiq darslarni ko'rsatadi |
| 2 | Darsni tanlaydi | "Mazmun" qatlamini ochadi |
| 3 | Matnni o'qiydi, audioni tinglaydi | Dars boshlanganini qayd etadi |
| 4 | Mashqlarni bajaradi | Har bir javobni darhol tekshiradi va saqlaydi |
| 5 | Talaffuz mashqida ovoz yozadi | Yozuvni saqlaydi, namuna bilan birga eshittiradi |
| 6 | "Metodika" qatlamiga o'tadi | Shu mavzuni bolalarga o'qitish usullarini ko'rsatadi |
| 7 | Metodik topshiriqni bajaradi | Qo'lda baholanadigan bo'lsa navbatga qo'yadi |
| 8 | Dars testini topshiradi | Natijani ko'rsatadi; o'tish balidan past bo'lsa takrorlashni taklif qiladi |
| 9 | Keyingi darsga o'tadi | Ikkala qatlam bo'yicha o'zlashtirishni yangilaydi |

**Qayd etiladi:** dars ochilishi va tugashi, har bir mashq javobi, sarflangan vaqt, test urinishi.

## Y3. Loyiha yaratish va nashr qilish

| № | Foydalanuvchi | Tizim |
|---|---|---|
| 1 | "Loyiha yaratish" ni bosadi | Qoralama yaratadi, foydalanuvchini egasi qiladi |
| 2 | Nom, tavsif, fanlar, fayllarni kiritadi | Fayl turini va hajmini tekshiradi |
| 3 | Hissadorlarni username bo'yicha taklif qiladi | Taklif yuboradi; qabul qilgach a'zo qiladi |
| 4 | Hissador yangi versiya yuklaydi va o'zgarishni tavsiflaydi | Versiya raqami, muallifi va tavsifini saqlaydi |
| 5 | Egasi tarqatish shartlariga rozi bo'lib, "Tasdiqqa yuborish" ni bosadi | Loyihani Admin navbatiga qo'yadi |
| 6 | Admin ko'rib chiqadi | Tasdiqlaydi, tuzatish so'raydi yoki rad etadi; bepul yoki pullik deb belgilaydi |
| 7 | Loyiha katalogda paydo bo'ladi | Egasi va hissadorlarga bildirishnoma yuboradi |
| 8 | Boshqa foydalanuvchi faylni yuklab oladi | Huquqni tekshiradi, qisqa muddatli havola beradi, yuklab olishni qayd etadi |

**Qayd etiladi:** har bir versiya, hissa, moderatsiya qarori, yuklab olish.

## Y4. Amaliyot va mentor fikri

| № | Foydalanuvchi | Tizim |
|---|---|---|
| 1 | Amaliyot kundaligiga yozuv qo'shadi: sana, joy, faoliyat, mulohaza | Yozuvni saqlaydi |
| 2 | Amaliy topshiriqni ochadi (3-bosqichdan) | Topshiriq sharti va baholash rubrikasini ko'rsatadi |
| 3 | Dars ishlanmasini tuzilgan shaklda to'ldiradi | Avtomatik saqlaydi, versiyalaydi |
| 4 | Ishni yuboradi | Mentor yoki Admin navbatiga qo'yadi |
| 5 | Mentor rubrika bo'yicha baholaydi va fikr yozadi | Bahoni kompetensiyalarga bog'lab saqlaydi |
| 6 | Talaba fikrni o'qiydi, kerak bo'lsa qayta yuboradi | Yangi versiyani saqlaydi |
| 7 | Darsini videoga oladi, yuklaydi va refleksiya yozadi (4-bosqichdan) | Videoni yopiq saqlaydi |
| 8 | Qabul qilingan ishni portfolioga qo'shadi | Dalilni kompetensiyalar bilan bog'laydi |

**Qayd etiladi:** kundalik yozuvlari, topshiriq yuborilishi, rubrika baholari, fikrlar, portfolio dalillari.

## Y5. Bosqichdan o'tish

| № | Foydalanuvchi | Tizim |
|---|---|---|
| 1 | "Mening yo'lim" sahifasini ochadi | Joriy bosqich va keyingisi uchun mezonlar ro'yxatini ko'rsatadi |
| 2 | Qolgan mezonlarni bajaradi | Har bir mezon bajarilishini avtomatik hisoblaydi |
| 3 | Barcha mezonlar bajarildi | 1→2 va 2→3 da darhol o'tkazadi; 3→4 va 4→5 da tasdiq navbatiga qo'yadi |
| 4 | Mentor yoki Admin dalillarni ko'rib tasdiqlaydi | O'tishni dalillar nusxasi bilan saqlaydi |
| 5 | Yangi bosqich haqida xabar oladi | Yangi imkoniyatlarni ochadi, nishon beradi |

**Qayd etiladi:** mezonlar holati, o'tish vaqti, kim tasdiqlagani, dalillar nusxasi.

## Y6. Parolni tiklash

| № | Foydalanuvchi | Tizim |
|---|---|---|
| 1 | "Parolni unutdim" ni bosadi, username yoki telefonni kiritadi | Hisob bor-yo'qligini oshkor qilmaydi |
| 2 | Telegram-botdan kod oladi | Kodni 5 daqiqaga yaratadi |
| 3 | Kodni kiritadi | Urinishlarni sanaydi |
| 4 | Yangi parol o'rnatadi | Barcha seanslarni tugatadi, audit jurnaliga yozadi |

**Muqobil yo'l.** Telegram ulanmagan bo'lsa, foydalanuvchi Admin bilan bog'lanadi. Admin shaxsni aniqlab, bir martalik tiklash kodini yaratadi va foydalanuvchiga aytadi. Kod 30 daqiqa amal qiladi. Admin yangi parolni ko'rmaydi.

## Y7. Adminning kundalik ishi

| № | Admin | Tizim |
|---|---|---|
| 1 | Ikki bosqichli kirish | Seans yaratadi |
| 2 | Bosh panelni ko'radi | Kunlik ko'rsatkichlar va navbatlar sonini ko'rsatadi |
| 3 | "Navbatlar" ni ochadi | Barcha kutayotgan ishlarni turi va yoshi bo'yicha saralaydi |
| 4 | Yangi OTM nomlarini tasdiqlaydi yoki mavjudiga birlashtiradi | Foydalanuvchi profilini yangilaydi |
| 5 | Loyihalarni moderatsiya qiladi | Qarorni saqlaydi, muallifga xabar beradi |
| 6 | Qo'lda baholanadigan javoblarni baholaydi | Natijani yangilaydi |
| 7 | Suhbatlarga javob beradi | Xabarni real vaqtda yetkazadi |
| 8 | Bosqich tasdiqlarini ko'radi | O'tishni saqlaydi |

## Y8. Tadqiqot sikli

| № | Tadqiqotchi (Admin) | Tizim |
|---|---|---|
| 1 | Tadqiqot yaratadi, nomi va tavsifini yozadi | Tadqiqot yozuvini yaratadi |
| 2 | Guruhlarni belgilaydi (universitet, fakultet, kurs, guruh bo'yicha yoki qo'lda) | Guruh a'zolarini hisoblaydi |
| 3 | Boshlang'ich o'lchov nuqtasini ochadi va unga baholash vositasi versiyasini biriktiradi | Belgilangan muddatda vositani guruhlarga ochadi |
| 4 | Topshirish jarayonini kuzatadi | Qamrov foizini ko'rsatadi, topshirmaganlarga eslatma yuboradi |
| 5 | O'qitish davri o'tadi | Faoliyatni voqealar jurnaliga yozadi |
| 6 | Yakuniy o'lchov nuqtasini ochadi (o'sha versiya yoki parallel variant) | Juft natijalarni bog'laydi |
| 7 | Ma'lumot sifatini tekshiradi | Shubhali yozuvlarni belgilaydi |
| 8 | Eksport qiladi | Psevdonimlashtirilgan fayl, kodlar kitobi va nazorat yig'indisini beradi |

## Y9. Mentor ishi

| № | Mentor | Tizim |
|---|---|---|
| 1 | Kiradi | Mentor panelini ko'rsatadi |
| 2 | Biriktirilgan talabalar ro'yxatini ko'radi | Har birining bosqichi va kutayotgan ishlari sonini ko'rsatadi |
| 3 | Navbatdagi ishni ochadi | Ish, rubrika va talabaning oldingi ishlarini ko'rsatadi |
| 4 | Baholaydi va fikr yozadi | Saqlaydi, talabaga xabar beradi |
| 5 | 3→4 o'tishni tasdiqlaydi | O'tishni saqlaydi |

## Yo'llardagi nozik nuqtalar

| Nuqta | Xavf | Yechim |
|---|---|---|
| Telegram tasdiqlash | Foydalanuvchi botga o'tib qaytmasligi mumkin | Bot tasdiqdan keyin saytga qaytish tugmasini beradi; sayt holatni o'zi tekshirib turadi |
| Boshlang'ich diagnostika | Foydalanuvchi o'tkazib yuborsa, boshlang'ich ma'lumot yo'qoladi | Diagnostikasiz asosiy darslar ochilmaydi (P-10) |
| Uzun test | Internet uzilsa natija yo'qoladi | Har bir javob darhol saqlanadi, urinish davom ettiriladi |
| Admin navbati | Navbat o'sib ketsa, talabalar kutadi | Navbat yoshi bosh panelda; mentorlar yukni bo'lishadi |
| Video yuklash | Sekin internetda uziladi | Bo'laklab yuklash, davom ettirish; tashqi havola muqobili |
