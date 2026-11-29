> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [DECISIONS.md](../DECISIONS.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 00. Qarorlar jurnali

Bu hujjat kashfiyot bosqichida qabul qilingan qarorlarni saqlaydi. Qaror qo'shilsa yoki o'zgarsa, avval shu hujjat, keyin tegishli hujjatlar yangilanadi.

## 1. Qabul qilingan qarorlar

| ID | Qaror | Holat | Sana |
|---|---|---|---|
| D-01 | Auditoriya: O'zbekistondagi turli OTMlarning pedagogika yo'nalishi talabalari | [T] | 2026-11-29 |
| D-02 | Tadqiqot barcha foydalanuvchilarni qamraydi; asosiy guruhlash universitet bo'yicha | [T] | 2026-11-29 |
| D-03 | Lingvistika moduli ikki qatlamli: mazmun va uni o'qitish metodikasi | [T] | 2026-11-29 |
| D-04 | Yozuv: faqat lotin. Tuzilma kirillni keyin qo'shishga imkon beradi | [T] | 2026-11-29 |
| D-05 | Pullik SMS hozircha sotib olinmaydi | [T] | 2026-11-29 |
| D-06 | Telefon Telegram-bot orqali bepul tasdiqlanadi. Telegrami yo'q foydalanuvchini Admin qo'lda tasdiqlaydi. SMS adapteri o'chirilgan holda qoladi | [C] | 2026-11-29 |
| D-07 | Mentorlik: Admin, Admin tayinlagan mentorlar va 5-bosqich foydalanuvchilari fikr beradi. Yakuniy bahoni faqat Admin yoki tayinlangan mentor qo'yadi | [C] | 2026-11-29 |
| D-08 | Platformani bitta dasturchi Claude bilan birga quradi; texnologiyani Claude tanlaydi | [T] | 2026-11-29 |
| D-09 | Texnologiyalar: Next.js, NestJS, PostgreSQL, Redis, Socket.IO, MinIO, Docker Compose, Caddy ([09-hujjat](09-texnik-arxitektura.md)) | [C] | 2026-11-29 |
| D-10 | Hosting: universitet serveri; ruxsat berilmasa O'zbekistondagi pullik VPS | [T] | 2026-11-29 |
| D-11 | Haqiqiy to'lov keyinga qoldiriladi, chunki rasmiy merchant maqomi yo'q | [T] | 2026-11-29 |
| D-12 | To'lov tizimi to'liq loyihalanadi va test rejimida quriladi. Yoqilmaguncha barcha yuklab olishlar bepul, lekin qayd qilinadi | [C] | 2026-11-29 |
| D-13 | To'lov qoidalari: bepul yoki pullikni muallif taklif qiladi, Admin belgilaydi; hissadorlarga ulush yo'q; bir marta to'lov doimiy huquq beradi; muallif va hissadorlar o'z loyihasini bepul yuklaydi | [C] | 2026-11-29 |
| D-14 | Pullik fayl narxi 10 000 so'm, pul Admin merchant hisobiga tushadi | [T] | 2026-11-29 |
| D-15 | O'quv kontenti noldan yoziladi | [T] | 2026-11-29 |
| D-16 | Dars va test muharriri birinchi fazalarga chiqariladi; kontent dasturlash bilan parallel yoziladi | [C] | 2026-11-29 |
| D-17 | Hujjatlar papkasi va PILLA ichida alohida git repozitoriy yaratildi | [T] | 2026-11-29 |
| D-18 | Qat'iy muddat yo'q, sifat birinchi o'rinda. Kontent esa imkon qadar tez tayyorlanishi kerak | [T] | 2026-11-29 |
| D-19 | Spetsifikatsiya tasdiqlandi: A1–A9 savollarning hammasiga "ha". Barcha **[C]** bandlar tasdiqlangan hisoblanadi; dasturlash F0 dan boshlanadi | [T] | 2026-11-29 |
| D-20 | Dizayn F0 da aniqlashtirildi: matn va qorong'i yuzalar tut rangida, shriftlar Literata va Onest, bosh sahifaning asosiy elementi ipak tolasi chizmasi ([11-hujjat](11-dizayn-tizimi.md)). Mijoz bosh sahifani ko'rib tasdiqlashi kerak | [C] | 2026-11-29 |
| D-21 | NestJS generatori skeletga qo'shgan tashqi telemetriya xizmati (`@nestjs/observe`) olib tashlandi: loglar va xatolar chet eldagi serverga yuborilmaydi | [C] | 2026-11-29 |
| D-22 | Paketlar xavfsizligi: bir kundan yangi chiqqan paket versiyasi o'rnatilmaydi; o'rnatish skriptlari faqat `pnpm-workspace.yaml` dagi ro'yxat bo'yicha ishlaydi | [C] | 2026-11-29 |
| D-23 | Baza bilan ishlash kutubxonasi: Drizzle (dastlabki taklifdagi Prisma o'rniga). Sabablar: NestJS 12 ning o'z Drizzle integratsiyasi bor, Prisma uchun yo'q; Prisma'ning joriy "oxirgi" versiyasi hali sinov bosqichida; triggerlar va tahliliy so'rovlar uchun o'zimiz ko'rib chiqadigan SQL migratsiyalar kerak. O-14 yopildi | [C] | 2026-11-29 |
| D-24 | PostgreSQL 18 yoki yangiroq: identifikatorlar bazaning `uuidv7()` funksiyasi bilan yaratiladi | [C] | 2026-11-29 |
| D-25 | Baza testlari jarayon ichidagi PostgreSQL (PGlite) ustida yuradi va Docker talab qilmaydi; mahalliy ishlab chiqish ham Docker'siz mumkin (`pnpm db:dev`). Ishchi serverda haqiqiy PostgreSQL ishlatiladi; avtomatik testlar serverda (CI) haqiqiy PostgreSQL ustida ham yuritilishi kerak | [C] | 2026-11-29 |

**D-18 bo'yicha izoh.** Buyurtmachining "10 juda katta tezlikda tayyorlab topshirishimiz kerak" degan gapi 10-savolga (o'quv kontenti) ishora ekani A9 savolida tasdiqlandi. Kontentni tezlashtirish rejasi [18-hujjat](18-yol-xaritasi.md)ning 4-bo'limida.

## 2. Ochiq savollar

| ID | Savol | Nimaga ta'sir qiladi | Hozirgi ishchi taxmin |
|---|---|---|---|
| O-01 | Dissertatsiya mavzusi, maqsadi, gipotezalari | Tadqiqot ko'rsatkichlari ([15-hujjat](15-tadqiqot-malumotlari-va-analitika.md)) | Ko'rsatkichlar umumiy qoldirilgan |
| O-02 | Eksperiment dizayni: guruhlar va o'lchov nuqtalari | Guruhlar modeli, hisobotlar | Moslashuvchan guruhlar modeli |
| O-03 | Birinchi yildagi foydalanuvchi soni | Server hajmi | 5 000 gacha, bir vaqtda 300 gacha |
| O-04 | Universitet serverga ruxsat beradimi | Hosting, deploy tartibi | Ikkala variantga mos Docker o'rnatmasi |
| O-05 | Domen nomi | HTTPS, bot, havolalar | Hali tanlanmagan |
| O-06 | Kompetensiyalar ro'yxati | P moduli, baholash, bosqichlar | Mijoz beradi; tizim daraxt tuzilishini qo'llaydi |
| O-07 | Rozilik matni va huquqiy tekshiruv (ma'lumotlarni O'zbekistonda saqlash, bazani ro'yxatdan o'tkazish) | Ro'yxatdan o'tish, hosting | Matn qoralamasini Claude tayyorlaydi, huquqshunos tekshiradi |
| O-08 | Merchant maqomi (YaTT yoki yuridik shaxs) | Haqiqiy to'lovni yoqish | To'lov o'chirilgan |
| O-09 | 18 yoshga to'lmagan talabalar uchun tartib | Rozilik, eksport | Tug'ilgan sana kiritilgan bo'lsa belgilanadi, eksportda alohida filtr |
| O-10 | Bosqich mezonlaridagi aniq sonlar | Bosqichdan o'tish | [06-hujjat](06-modullar-spetsifikatsiyasi.md) §8 dagi standart qiymatlar |
| O-11 | Tayinlangan mentorlar kimlar bo'ladi | Amaliyot moduli yuklamasi | Boshida faqat Admin |
| O-12 | Video fayllar uchun disk hajmi | Amaliyot moduli, server | Bitta video 200 MB gacha, tashqi havola ham mumkin |
| O-13 | O'quv kontenti rus va ingliz tillariga tarjima qilinadimi | Kontent hajmi | O'zbekcha majburiy, rus va ingliz ixtiyoriy |

## 3. Tasdiqlangan asosiy takliflar

Quyidagilar Claude tomonidan taklif qilingan va hujjatlarda **[C]** bilan belgilangan. 2026-11-29 da D-19 bilan tasdiqlandi; belgi tarix uchun qoldirilgan.

| Taklif | Qayerda |
|---|---|
| 5 bosqichning mezonlari va har biri ochadigan imkoniyatlar | [06-hujjat](06-modullar-spetsifikatsiyasi.md) §8 |
| Bosqichlarning pilla metaforasiga mosligi (Urug', Qurt, Pilla, G'umbak, Kapalak) | [01-hujjat](01-mahsulot-goyasi-va-qamrov.md) §4 |
| Ruxsatlar matritsasi va mentor roli | [04-hujjat](04-rollar-va-ruxsatlar.md) |
| Umumiy reyting jadvali yo'q; ballar bosqichga ta'sir qilmaydi | [06-hujjat](06-modullar-spetsifikatsiyasi.md) §9 |
| Admin uchun ikki bosqichli kirish | [13-hujjat](13-autentifikatsiya-va-xavfsizlik.md) §5 |
| Loyiha muhokamasi va tengdosh fikri shaxsiy xabar hisoblanmaydi | [19-hujjat](19-korib-chiqish-va-tekshiruv.md) §1 |
| "Faqat test" rejimidagi guruh (nazorat guruhi uchun) | [15-hujjat](15-tadqiqot-malumotlari-va-analitika.md) §4 |
| Ranglar va shriftlar | [11-hujjat](11-dizayn-tizimi.md) |
| Fazalar ketma-ketligi va birinchi chiqish tarkibi | [18-hujjat](18-yol-xaritasi.md) |

## 4. O'zgarishlar tarixi

| Sana | O'zgarish |
|---|---|
| 2026-11-29 | Birinchi versiya: D-01–D-18, O-01–O-13 |
| 2026-11-29 | D-19: spetsifikatsiya tasdiqlandi (A1–A9) |
| 2026-11-29 | F0 boshlandi: D-20–D-22, O-14 |
| 2026-11-29 | Baza asosi: D-23–D-25; O-14 yopildi (Drizzle tanlandi) |
