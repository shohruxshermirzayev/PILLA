> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [PHASE0_AUDIT.md](../PHASE0_AUDIT.md), [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 19. Ko'rib chiqish va tekshiruv

Bu hujjat spetsifikatsiyaning o'z-o'zini tekshiruvi: ziddiyatlar, yetishmayotgan narsalar, xavflar va tasdiqlash uchun savollar.

## 1. Topilgan ziddiyatlar va ularning yechimi

| № | Ziddiyat | Yechim | Tasdiq kerakmi |
|---|---|---|---|
| 1 | "Hamma foydalanuvchi loyiha yuboradi" va "bosqich yangi huquqlar beradi" | Bosqichlar loyiha yuborish va hissadorlikni cheklamaydi; faqat Amaliyot qismlarini va tengdosh fikrini ochadi | Ha |
| 2 | "Foydalanuvchilar o'rtasida xabar yo'q" va "loyiha muhokamasi", "5-bosqich fikr beradi" | Muhokama va fikr **ochiq va ishga bog'langan** izohlar, shaxsiy xabar emas. Shaxsiy yozishma faqat Admin bilan | **Ha** |
| 3 | "Tadqiqot barcha foydalanuvchilarni qamraydi" va "rozilik boshqaruvi" | Rozilik ro'yxatdan o'tishda olinadi; qaytarib olish mumkin, shunda foydalanuvchi yangi eksportlarga kirmaydi | Ha |
| 4 | "Pul Admin hisobiga tushadi" va merchant maqomi yo'q | To'lov o'chiq; tizim test rejimida quriladi | Hal qilingan (D-11) |
| 5 | "SMS orqali tiklash" va SMS sotib olinmaydi | Telegram-bot va Admin yordami; SMS adapteri o'chirilgan holda | Hal qilingan (D-05) |
| 6 | "Bitta Admin" va respublika miqyosi | Avtomatik faollashtirish, navbatlar, avtomatik 1→2 va 2→3 o'tish, mentorlar; kelajakda OTM koordinatori | Ha |
| 7 | "Uch til hamma joyda" va kontent noldan | Interfeys to'liq uch tilda; kontentda o'zbekcha majburiy, qolgani ixtiyoriy | Ha (O-13) |
| 8 | "Nafis animatsiyalar" va sekin telefonlar, qulaylik | Animatsiyalar qisqa; "harakatni kamaytirish" sozlamasi hurmat qilinadi | Yo'q |
| 9 | "Video kuzatuv" va server diski | 200 MB chegara; tashqi havola muqobili | Ha (O-12) |
| 10 | "Gamifikatsiya" va tadqiqot ishonchliligi | Ballar va umumiy reyting yo'q; nishonlar faqat haqiqiy ish uchun | Ha |
| 11 | "Pullik yuklab olish" va tadqiqot etikasi | O'quv kontenti doim bepul; faqat loyiha fayllari pullik bo'lishi mumkin | Ha |
| 12 | "Sifat birinchi" va "tez topshirish" | Fazali chiqishlar; kontent shablonlari hozirdan | Ha |
| 13 | "Diagnostikasiz darslar ochilmaydi" va foydalanuvchini to'siqsiz kiritish | Tadqiqot uchun boshlang'ich ma'lumot muhimroq; diagnostika qisqa bo'lishi tavsiya etiladi | Ha |
| 14 | "Talabaning loyihasini sotish" va mualliflik huquqi | Yuklashda tarqatish shartlariga rozilik; huquqshunos matnni tasdiqlaydi | Ha |

## 2. Yetishmayotgan narsalar

Bular bo'lmasa tegishli faza boshlanmaydi yoki yakunlanmaydi.

| № | Nima | Kim beradi | Qaysi fazagacha |
|---|---|---|---|
| 1 | Kompetensiyalar ro'yxati (O-06) | Mijoz | F2 |
| 2 | Boshlang'ich diagnostik vosita | Mijoz | F3 |
| 3 | Rozilik, shartlar va maxfiylik matni (O-07) | Mijoz, huquqshunos | F1 |
| 4 | Huquqiy maslahat: ma'lumotni saqlash, baza ro'yxati, etika ruxsati | Mijoz | F1 |
| 5 | Server (O-04) | Mijoz, universitet | F1 (sinov muhiti), F3 (ishchi) |
| 6 | Domen (O-05) | Mijoz | F1 |
| 7 | Telegram-bot nomi va hisobi | Mijoz, dasturchi | F1 |
| 8 | OTMlar va pedagogika yo'nalishlarining boshlang'ich ro'yxati | Mijoz, dasturchi | F1 |
| 9 | L moduli darslari ro'yxati va audio | Mijoz | F3 |
| 10 | Dissertatsiya mavzusi va dizayni (O-01, O-02) | Mijoz | F7 |
| 11 | Mentorlar (O-11) | Mijoz | F6 |
| 12 | Tashqi zaxira joyi | Mijoz, dasturchi | F3 |
| 13 | Logotip yoki uni yaratishga ruxsat | Mijoz | F0 |

## 3. Xavfsizlik va maxfiylik tekshiruvi

| Savol | Javob | Qayerda |
|---|---|---|
| Parolni kimdir ko'ra oladimi? | Yo'q; faqat hash | 13 §2 |
| Admin hisobi egallansa nima bo'ladi? | Ikki bosqichli kirish, qisqa seans, audit; lekin xavf to'liq yo'qolmaydi | 13 §5 |
| Foydalanuvchi begona ma'lumotni ko'ra oladimi? | Har so'rovda qamrov tekshiriladi; matritsa bo'yicha avtomatik testlar | 04 §6, 16 §3.2 |
| Eksport fayli tarqalsa? | Standart holatda psevdonim; 90 kunda o'chadi; har eksport qayd etiladi | 15 §6 |
| Zaxira o'g'irlansa? | Shifrlangan; kalit serverda emas | 17 §4 |
| Soxta hisoblar tadqiqotni buzadimi? | Telegram tasdiqlash, yagona telefon, sifat belgilari | 15 §7 |
| Videodagi bolalar? | Video yopiq; muallif ruxsatni tasdiqlaydi | 06 §6.4 |
| Shaxsiy ma'lumot chet elga chiqadimi? | Yo'q; hamma narsa o'z serverimizda. Telegram orqali faqat qisqa xabar va kod o'tadi | 09 |

**Qolgan xavflar** (to'liq yopilmagan):

1. Admin yagona va uning hisobi eng katta nishon. Ikki bosqichli kirish majburiy bo'lishi shart.
2. Telegram tashqi xizmat: u ishlamasa, yangi ro'yxatdan o'tish va tiklash faqat Admin orqali bo'ladi.
3. Universitet serverida jismoniy xavfsizlik va boshqa ma'murlarning kirishi nazoratimizda emas.
4. Huquqiy talablar hali huquqshunos tomonidan tasdiqlanmagan (O-07).

## 4. Ma'lumotlar bazasi talablarni qamraydimi

[08-hujjat](08-malumotlar-bazasi.md) §16 dagi moslik jadvali bo'yicha har bir talablar guruhi uchun jadvallar bor. Alohida tekshirilgan nozik holatlar:

| Holat | Qo'llanadimi | Qanday |
|---|---|---|
| Talaba kursini o'zgartirdi; eski natija qaysi kursga tegishli? | Ha | `attempts` da o'qish joyi nusxasi; `user_profile_history` |
| Test savoli tuzatildi; eski natijalar buzilmaydimi? | Ha | `question_versions`, `assessment_versions` |
| Mezon o'zgardi; erishilgan bosqichlar saqlanadimi? | Ha | `stage_requirement_sets.version`, `stage_transitions.evidence` |
| Hissador loyihadan chiqdi; hissasi qoladimi? | Ha | `project_members.left_at`, `project_versions.created_by` |
| To'lov ikki marta keldi | Ha | `orders` da yagonalik cheklovlari |
| Xabar ikki marta yuborildi | Ha | `messages.client_id` yagona |
| Foydalanuvchi hisobini o'chirdi; tadqiqot ma'lumoti? | Qisman | Shaxsiy maydonlar tozalanadi; natijalar psevdonim ostida qoladi. Huquqiy tasdiq kerak (O-07) |
| Bir foydalanuvchi bir nechta tadqiqotda | Ha | `cohort_members`, `pseudonyms` tadqiqot bo'yicha |
| Yangi rol qo'shish | Ha | `roles`, `permissions`, `user_roles.scope_*` |
| Kirill yozuvini qo'shish | Ha | Ko'p tilli maydonlarga yangi kalit |

## 5. Arxitektura o'sishni ko'taradimi

| O'sish | Baho |
|---|---|
| 5 000 foydalanuvchi, 300 bir vaqtda | Bitta server yetarli |
| 20 000–50 000 foydalanuvchi | Baza va fayllarni alohida serverga ko'chirish, `api` nusxalarini ko'paytirish; kod o'zgarmaydi |
| Bir nechta universitet o'zini boshqaradi | OTM koordinatori roli; model tayyor |
| Mobil ilova | API alohida; tayyor |
| Yangi modul | Modulli tuzilish; umumiy yadrolardan foydalanadi |
| Yangi to'lov provayderi | Provayder qatlami |

Zaif joy: fayllar (ayniqsa video) diskni tez to'ldiradi. Bu kuzatuvda turadi va chegaralar sozlanadi.

## 6. Tadqiqot imkoniyatlari mazmunlimi

**Kuchli tomonlar:**

- Xom ma'lumot o'zgarmaydi; hamma narsa versiyalangan; eksport takrorlanadi.
- Boshlang'ich diagnostika har bir foydalanuvchida bor.
- O'qish joyi har urinishda saqlanadi.
- Psevdonim va rozilik boshidan o'rnatilgan.

**Zaif tomonlar va ochiq savollar:**

| Masala | Izoh |
|---|---|
| Ko'rsatkichlar umumiy | Mavzu va gipotezalarsiz (O-01) aniq ko'rsatkich yozib bo'lmaydi. Hozirgi ro'yxat har qanday dizaynga kerak bo'ladigan asos |
| Nazorat guruhi | "Hamma foydalanuvchi qamraladi" qarori bilan platformadan foydalanmaydigan guruh yo'q. Agar dizayn nazorat guruhini talab qilsa, `assessment_only` rejimi kerak bo'ladi |
| Universitetlararo taqqoslash | Universitetlar boshlang'ich daraja, til va sharoit bo'yicha farq qiladi; bu taqqoslash sababiy xulosa bermaydi |
| O'z-o'zini tanlash | Ixtiyoriy ro'yxatdan o'tganlar umumiy talabalar to'plamini ifodalamaydi |
| Vosita ishonchliligi | Diagnostik vositaning ishonchliligi va haqqoniyligi tadqiqotchi tomonidan asoslanishi kerak; platforma faqat ma'lumot beradi |
| Onlayn test sharoiti | Nazoratsiz topshirish natijaga ta'sir qiladi |

Bular platforma kamchiligi emas, tadqiqot dizayni masalalari. Ularni ilmiy maslahatchi bilan muhokama qilish tavsiya etiladi; javoblar F7 ni aniqlashtiradi.

## 7. Keyinga qoldirilgan funksiyalar

| Funksiya | Sabab |
|---|---|
| Haqiqiy to'lov | Merchant maqomi yo'q |
| SMS | Sotib olinmaydi |
| Platformada statistik testlar | Usullar tasdiqlanmagan |
| Nutqni avtomatik baholash | Ishonchsiz va qimmat |
| OTM koordinatori roli | Boshida kerak emas |
| Mobil ilova | Sayt telefonda to'liq ishlaydi |
| Foydalanuvchilar o'rtasida shaxsiy xabar | Ruxsat berilmagan |
| Hissadorlarga daromad ulushi | Huquqiy murakkablik |
| HEMIS, OneID | Tashqi ruxsatlar |
| Kirill yozuvi | D-04 |
| Ballar va reyting | Tadqiqotga ta'siri; xohlansa qo'shiladi |

## 8. Hujjatlar o'zaro mosligi

| Tekshiruv | Natija |
|---|---|
| Rollar 04, 05, 07, 10 da bir xil | Ha: mehmon, foydalanuvchi, mentor, Admin |
| Bosqich mezonlari 04, 06, 16 da bir xil | Ha |
| Jadval nomlari 08, 10, 14, 15 da bir xil | Ha |
| Fazalar 02 va 18 da bir xil | Ha |
| To'lov qoidalari 00, 02, 14 da bir xil | Ha |
| Til qoidalari 06, 10, 12 da bir xil | Ha |
| Qarorlar raqamlari barcha hujjatlarda 00 ga mos | Ha |

## 9. Tasdiqlash uchun savollar

Quyidagilarga javob bersangiz, spetsifikatsiya yakunlanadi. Har biriga "ha" yoki o'zgartirish yozish kifoya.

### A. Majburiy (dasturlash boshlanishidan oldin)

**Holat:** 2026-11-29 da A1–A9 ning hammasiga "ha" deb javob berildi (D-19).

| № | Savol | Taklif |
|---|---|---|
| A1 | Loyiha muhokamasi (ochiq izohlar) va 5-bosqich foydalanuvchisining fikri "foydalanuvchilar o'rtasidagi xabar" hisoblanmaydi va ruxsat etiladimi? | Ha |
| A2 | Ro'yxatdan o'tishda tadqiqot roziligi majburiy bo'ladimi? | Ha |
| A3 | Boshlang'ich diagnostika topshirilmaguncha asosiy darslar yopiq turadimi? | Ha |
| A4 | Bosqich mezonlari va ochiladigan imkoniyatlar ([06](06-modullar-spetsifikatsiyasi.md) §8, [04](04-rollar-va-ruxsatlar.md) §4) ma'qulmi? | Ha; sonlar keyin sozlanadi |
| A5 | Ballar va umumiy reyting bo'lmasligi ma'qulmi? | Ha |
| A6 | Telegram-bot orqali tasdiqlash va tiklash ma'qulmi? | Ha |
| A7 | Texnologiyalar to'plami ([09](09-texnik-arxitektura.md) §4) ma'qulmi? | Ha |
| A8 | Fazalar tartibi va 1-chiqish tarkibi ([18](18-yol-xaritasi.md) §2) ma'qulmi? | Ha |
| A9 | "D-18" to'g'ri tushunilganmi: tez tayyorlanishi kerak bo'lgan narsa o'quv kontentimi? | — |

### B. Keyinroq javob bersa bo'ladi

| № | Savol | Qachongacha |
|---|---|---|
| B1 | Dissertatsiya mavzusi, maqsadi, gipotezalari (O-01) | F7 gacha; ertaroq bo'lsa yaxshi |
| B2 | Eksperiment dizayni; nazorat guruhi bormi (O-02) | F7 gacha |
| B3 | Universitet serveri javobi (O-04) | F1 gacha |
| B4 | Domen (O-05) | F1 gacha |
| B5 | Kontent rus va ingliz tillariga tarjima qilinadimi (O-13) | F2 gacha |
| B6 | Video uchun chegaralar (O-12) | F6 gacha |
| B7 | Mentorlar kimlar (O-11) | F6 gacha |
| B8 | Ranglar va shriftlar | F0 da, maket bilan |

Tasdiqdan keyin birinchi ish: F0, shu jumladan kontent shablonlari.
