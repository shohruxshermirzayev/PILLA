> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [FUNCTIONAL_SPECIFICATION.md](../FUNCTIONAL_SPECIFICATION.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 02. Funksional talablar

Har bir talabning raqami, holati va fazasi bor. Fazalar [18-hujjat](18-yol-xaritasi.md)da tushuntirilgan. Modullarning batafsil tavsifi [06-hujjat](06-modullar-spetsifikatsiyasi.md)da.

## 1. Hisob va kirish (AUTH)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| AUTH-01 | Ro'yxatdan o'tishda majburiy: ism, familiya, otasining ismi, telefon, OTM, fakultet, yo'nalish, kurs, guruh, username, parol. Ixtiyoriy: tug'ilgan joy, tug'ilgan sana | [T] | F1 |
| AUTH-02 | Username yagona; katta va kichik harf farqlanmaydi | [T] | F1 |
| AUTH-03 | Telefon raqami yagona va `+998XXXXXXXXX` ko'rinishiga keltiriladi | [T] | F1 |
| AUTH-04 | Kirish username va parol orqali | [T] | F1 |
| AUTH-05 | Parol hashlangan holda saqlanadi; Admin asl parolni ko'ra olmaydi va tiklay olmaydi | [T] | F1 |
| AUTH-06 | Telefon Telegram-bot orqali tasdiqlanadi; tasdiqlangach hisob faollashadi | [C] | F1 |
| AUTH-07 | Telegrami yo'q foydalanuvchini Admin qo'lda faollashtiradi | [C] | F1 |
| AUTH-08 | Parolni tiklash: Telegram-bot bir martalik kod yuboradi | [C] | F1 |
| AUTH-09 | Admin yordamida tiklash: Admin bir martalik tiklash kodini yaratadi, parolni foydalanuvchining o'zi o'rnatadi | [T] | F1 |
| AUTH-10 | SMS adapteri test rejimida mavjud, haqiqiy SMS yuborilmaydi | [T] | F1 |
| AUTH-11 | Kirish, kod so'rash va kod kiritishda urinishlar cheklanadi | [T] | F1 |
| AUTH-12 | Bir martalik kodlarning amal qilish muddati va urinishlar soni cheklangan | [T] | F1 |
| AUTH-13 | Hisobni tiklash va nozik amallar audit jurnaliga yoziladi | [T] | F1 |
| AUTH-14 | Foydalanuvchi faol seanslarini ko'radi va tugatadi; parol o'zgarsa barcha seanslar tugaydi | [C] | F1 |
| AUTH-15 | Admin ikki bosqichli kirishdan foydalanadi | [C] | F1 |
| AUTH-16 | Hisob holatlari: tasdiqlanmagan, faol, bloklangan, o'chirilgan | [C] | F1 |

## 2. Profil va ma'lumotnomalar (PROF)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| PROF-01 | OTM, fakultet va yo'nalish ro'yxatdan tanlanadi. Ro'yxatda yo'q bo'lsa foydalanuvchi "Boshqa" ni tanlab nomini yozadi, Admin uni tasdiqlab ro'yxatga qo'shadi | [C] | F1 |
| PROF-02 | Foydalanuvchi profilini tahrirlaydi; OTM, kurs va guruh o'zgarishlari tarixi saqlanadi | [C] | F1 |
| PROF-03 | Til va mavzu (yorug' yoki qorong'i) tanlovi hisobda saqlanadi | [T] | F1 |
| PROF-04 | Har o'quv yili boshida foydalanuvchidan kursini tasdiqlash so'raladi | [C] | F6 |

## 3. Rozilik (CONS)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| CONS-01 | Ro'yxatdan o'tishda foydalanish shartlari, maxfiylik siyosati va tadqiqotda qatnashish roziligi qabul qilinadi; qabul vaqti va hujjat versiyasi saqlanadi | [C] | F1 |
| CONS-02 | Hujjat matni o'zgarsa, keyingi kirishda qayta rozilik so'raladi | [C] | F1 |
| CONS-03 | Foydalanuvchi tadqiqot roziligini qaytarib olishi mumkin; shundan keyin uning ma'lumoti yangi eksportlarga kirmaydi | [C] | F7 |

## 4. Bosqichlar va kompetensiyalar (STG, CMP)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| STG-01 | Beshta bosqich: O'rganuvchi, Rivojlanayotgan o'rganuvchi, Yaratuvchi, Amaliyotchi, Mentor | [T] | F3 |
| STG-02 | Bosqichdan o'tish kompetensiya, faoliyat, baholash, portfolio va Admin tasdig'iga asoslanadi; faqat ballarga emas | [T] | F6 |
| STG-03 | Mezonlar Admin tomonidan sozlanadi va versiyalanadi | [C] | F6 |
| STG-04 | Foydalanuvchi keyingi bosqich uchun nima qolganini ko'radi | [C] | F3 |
| STG-05 | 1→2 va 2→3 o'tish avtomatik; 3→4 ni mentor yoki Admin, 4→5 ni faqat Admin tasdiqlaydi | [C] | F6 |
| STG-06 | Har bir o'tish dalillar nusxasi bilan saqlanadi | [C] | F6 |
| STG-07 | Admin bosqichni qo'lda o'zgartira oladi; sababini yozishi shart | [T] | F6 |
| CMP-01 | Kompetensiyalar daraxt ko'rinishida; Admin boshqaradi | [C] | F2 |
| CMP-02 | Savollar, topshiriqlar, rubrika mezonlari va portfolio dalillari kompetensiyalarga bog'lanadi | [C] | F2 |
| CMP-03 | Kompetensiyalar ramkasi versiyalanadi | [C] | F2 |

## 5. Kontent (CNT)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| CNT-01 | Tuzilish: modul → kurs → bo'lim → dars | [C] | F2 |
| CNT-02 | Dars bloklardan iborat: matn, rasm, audio, video, fayl, mashq, eslatma | [C] | F2 |
| CNT-03 | Dars qoralama va nashr holatida bo'ladi; har nashr yangi versiya | [C] | F2 |
| CNT-04 | Kontent Admin tomonidan boshqariladi | [T] | F2 |
| CNT-05 | Media kutubxonasi: audio, video, rasm, hujjat; brauzerda audio yozish | [C] | F2 |
| CNT-06 | Kontent maydonlari ko'p tilli: o'zbekcha majburiy, rus va ingliz ixtiyoriy | [C] | F2 |
| CNT-07 | Test savollarini Excel shablonidan ommaviy import qilish | [C] | F2 |
| CNT-08 | Dars matnini tayyor shablondan import qilish | [C] | F3 |
| CNT-09 | Dars o'qilishi, sarflangan vaqt va tugatilishi qayd qilinadi | [T] | F2 |

## 6. Baholash (ASM)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| ASM-01 | Savollar banki; turlari: bitta javob, bir nechta javob, to'g'ri yoki noto'g'ri, moslashtirish, tartiblash, bo'sh joyni to'ldirish, qisqa matn, insho, audio javob, fayl yuklash | [C] | F2 |
| ASM-02 | Baholash vositasi turlari: diagnostik, joriy, oraliq, yakuniy, so'rovnoma | [C] | F2 |
| ASM-03 | Nashr qilingan vosita versiyasi o'zgarmaydi; o'zgartirish yangi versiya yaratadi | [C] | F2 |
| ASM-04 | Sozlamalar: vaqt chegarasi, urinishlar soni, o'tish bali, savollarni aralashtirish | [C] | F2 |
| ASM-05 | Avtomatik baholash; insho, audio va fayl javoblari qo'lda, rubrika bo'yicha | [C] | F2 |
| ASM-06 | Har bir javob, uning vaqti va natijasi alohida saqlanadi | [T] | F2 |
| ASM-07 | Topshiriqlar va baholashlar tarixi foydalanuvchi va Adminga ko'rinadi | [T] | F3 |
| ASM-08 | Uzilgan urinish davom ettiriladi; vaqt serverda hisoblanadi | [C] | F2 |

## 7. P — Pedagogik kuzatuv

| ID | Talab | Holat | Faza |
|---|---|---|---|
| P-01 | Boshlang'ich diagnostik baholash | [T] | F3 |
| P-02 | Pedagogik kompetensiyalarni baholash | [T] | F3 |
| P-03 | Shaxsiy rivojlanish profili | [T] | F3 |
| P-04 | O'quv jarayonini kuzatish | [T] | F3 |
| P-05 | Topshiriq va baholash tarixi | [T] | F3 |
| P-06 | Oldin va keyin taqqoslash | [T] | F3 |
| P-07 | Kompetensiya rivojlanishi ko'rsatkichlari | [T] | F3 |
| P-08 | Shaxsiy va guruh hisobotlari | [T] | F7 |
| P-09 | Tadqiqotga yo'naltirilgan statistik hisobot | [T] | F7 |
| P-10 | Diagnostika topshirilmaguncha asosiy darslar ochilmaydi | [C] | F3 |

## 8. I — Integratsiya

| ID | Talab | Holat | Faza |
|---|---|---|---|
| I-01 | Fanlararo darslar; har bir dars kamida ikki fanga bog'lanadi | [T] | F5 |
| I-02 | Integrallashgan dars ishlanmalari | [T] | F5 |
| I-03 | Fanlararo o'quv faoliyatlari va interaktiv topshiriqlar | [T] | F5 |
| I-04 | O'qitish resurslari kutubxonasi | [T] | F5 |
| I-05 | Fanlararo kompetensiyalarni baholash | [T] | F5 |
| I-06 | Kontentni Admin boshqaradi | [T] | F5 |
| I-07 | Fanlar bo'yicha filtr va qidiruv | [C] | F5 |

## 9. L — Lingvistika

| ID | Talab | Holat | Faza |
|---|---|---|---|
| L-01 | O'n bir bosqichli kurs: alifbo, harfni tanish, talaffuz, bo'g'in va so'z, o'qish, imlo, so'z turkumlari, gap tuzish, grammatika, matnni tushunish va yozish, yakuniy test | [T] | F3 |
| L-02 | Har bir dars ikki qatlamli: mazmun va metodika | [T] | F3 |
| L-03 | Faqat lotin yozuvi | [T] | F3 |
| L-04 | Audio va video materiallar | [T] | F3 |
| L-05 | Interaktiv mashqlar | [T] | F3 |
| L-06 | Talaffuz mashqi: foydalanuvchi ovoz yozadi, namuna bilan solishtiradi; baholash kerak bo'lsa inson baholaydi | [C] | F3 |
| L-07 | Mazmun va metodika bo'yicha o'zlashtirish alohida kuzatiladi | [C] | F3 |
| L-08 | Imlo mashqlarida `o'`, `g'` belgilarining turli yozilishi bir xil qabul qilinadi | [C] | F3 |
| L-09 | Yakuniy test va til darajasini baholash | [T] | F3 |

## 10. L — Loyihalar (PRJ)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| PRJ-01 | Har qanday ro'yxatdan o'tgan foydalanuvchi loyiha yuboradi | [T] | F5 |
| PRJ-02 | Admin loyihani ko'rib chiqadi va tasdiqlaydi; tasdiqsiz nashr qilinmaydi | [T] | F5 |
| PRJ-03 | Foydalanuvchilar hamkorlik qiladi va hissa qo'shadi | [T] | F5 |
| PRJ-04 | Mualliflik va hissadorlar tarixi saqlanadi | [T] | F5 |
| PRJ-05 | Versiyalar va tahrirlar tarixi | [T] | F5 |
| PRJ-06 | Izohlar va muhokama | [C] | F5 |
| PRJ-07 | Kirish huquqlari: qoralama faqat a'zolarga, nashr qilingani hammaga ko'rinadi | [C] | F5 |
| PRJ-08 | Nashr qilingan loyihaning yangi versiyasi qayta tasdiqdan o'tadi; tasdiqlanguncha eski versiya ko'rinadi | [C] | F5 |
| PRJ-09 | Hissador taklif qilish va qo'shilish so'rovi | [C] | F5 |
| PRJ-10 | Izohga shikoyat qilish; Admin o'chiradi | [C] | F5 |
| PRJ-11 | Yuklashda muallif tarqatish shartlariga rozilik beradi | [C] | F5 |

## 11. To'lov va yuklab olish (PAY)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| PAY-01 | Pullik loyiha faylini yuklab olish 10 000 so'm | [T] | F5 |
| PAY-02 | To'lov Admin belgilagan merchant hisobiga tushadi | [T] | K |
| PAY-03 | To'lov serverda tekshiriladi | [T] | F5 |
| PAY-04 | Karta ma'lumotlari PILLA da saqlanmaydi | [T] | F5 |
| PAY-05 | To'lov provayderi almashtiriladigan qatlam orqali ulanadi; hozir test provayderi | [C] | F5 |
| PAY-06 | `payments_enabled` o'chiq bo'lsa barcha yuklab olishlar bepul va qayd qilinadi | [C] | F5 |
| PAY-07 | Loyiha bepul yoki pullik bo'lishi mumkin; Admin belgilaydi | [C] | F5 |
| PAY-08 | Bir marta to'lov doimiy yuklab olish huquqini beradi | [C] | F5 |
| PAY-09 | Muallif va hissadorlar o'z loyihasini bepul yuklaydi | [C] | F5 |
| PAY-10 | Fayl faqat huquqi bor foydalanuvchiga, qisqa muddatli havola orqali beriladi | [C] | F5 |
| PAY-11 | Admin uchun to'lov va yuklab olish hisobotlari | [T] | F5 |
| PAY-12 | Click va Payme bilan haqiqiy integratsiya | [T] | K |

## 12. A — Amaliyot (PRA)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| PRA-01 | Mustaqil amaliy faoliyat | [T] | F6 |
| PRA-02 | Amaliyot kundaligi | [T] | F6 |
| PRA-03 | Portfolio | [T] | F6 |
| PRA-04 | Amaliy topshiriqlar | [T] | F6 |
| PRA-05 | O'quv materiallari | [T] | F6 |
| PRA-06 | Dars ishlanmalari (tuzilgan shaklda, versiyalari bilan) | [T] | F6 |
| PRA-07 | Namuna darslar | [T] | F6 |
| PRA-08 | Video kuzatuv va refleksiya | [T] | F6 |
| PRA-09 | Mentor fikri | [T] | F6 |
| PRA-10 | Yakuniy kompetensiya baholashi | [T] | F6 |
| PRA-11 | Mentor talabaga biriktiriladi; mentor faqat biriktirilganlarni ko'radi | [C] | F6 |
| PRA-12 | Baholash rubrika bo'yicha; rubrika mezonlari kompetensiyalarga bog'langan | [C] | F6 |
| PRA-13 | Video: fayl yuklash (200 MB gacha) yoki tashqi havola | [C] | F6 |
| PRA-14 | 5-bosqich foydalanuvchisining fikri bahoga kirmaydi va alohida belgilanadi | [C] | F6 |

## 13. Shaxsiy chat (MSG)

| ID | Talab | Holat | Faza |
|---|---|---|---|
| MSG-01 | Har bir foydalanuvchi va Admin o'rtasida shaxsiy suhbat | [T] | F4 |
| MSG-02 | Sahifani yangilamasdan real vaqtda xabar almashish | [T] | F4 |
| MSG-03 | Suhbatlar ro'yxati (Admin uchun) | [T] | F4 |
| MSG-04 | O'qilmagan xabarlar soni | [T] | F4 |
| MSG-05 | O'qilganlik belgisi | [T] | F4 |
| MSG-06 | Xabarlar tarixi | [T] | F4 |
| MSG-07 | Yangi xabar haqida bildirishnoma | [T] | F4 |
| MSG-08 | Qidiruv | [T] | F4 |
| MSG-09 | Fayl biriktirish | [C] | F4 |
| MSG-10 | Admin suhbat yonida foydalanuvchi profili va o'zlashtirishini ko'radi | [T] | F4 |
| MSG-11 | Suhbatni yopish va qayta ochish | [T] | F4 |
| MSG-12 | Foydalanuvchilar o'rtasida shaxsiy xabar yo'q | [T] | — |
| MSG-13 | Internet uzilganda xabar yo'qolmaydi va ikki marta yuborilmaydi | [C] | F4 |

## 14. Bildirishnomalar, rag'bat, sertifikatlar

| ID | Talab | Holat | Faza |
|---|---|---|---|
| NTF-01 | Sayt ichida bildirishnomalar markazi | [T] | F4 |
| NTF-02 | Telegram-bot orqali bildirishnoma (foydalanuvchi o'chira oladi) | [C] | F4 |
| NTF-03 | Admin ommaviy bildirishnoma yuboradi (hammaga yoki filtr bo'yicha) | [C] | F4 |
| NTF-04 | Bildirishnoma foydalanuvchi tilida ko'rsatiladi | [T] | F4 |
| GAM-01 | Yutuq nishonlari | [T] | F6 |
| GAM-02 | Rag'bat haqiqiy baholashni almashtirmaydi; ballar bosqichga ta'sir qilmaydi | [T] | F6 |
| GAM-03 | Umumiy reyting jadvali yo'q | [C] | — |
| CRT-01 | Raqamli sertifikat (PDF), tekshirish kodi va QR bilan | [T] | F6 |
| CRT-02 | Sertifikatni ochiq sahifada tekshirish | [C] | F6 |
| CRT-03 | Admin sertifikatni bekor qila oladi | [C] | F6 |

## 15. Admin (ADM)

Batafsil: [07-hujjat](07-admin-paneli.md).

| ID | Talab | Holat | Faza |
|---|---|---|---|
| ADM-01 | Foydalanuvchilarni boshqarish; username va telefon bo'yicha qidiruv | [T] | F1 |
| ADM-02 | Foydalanuvchi profili va faoliyati sharhi | [T] | F3 |
| ADM-03 | Shaxsiy o'zlashtirishni ko'rish | [T] | F3 |
| ADM-04 | Bosqich va yutuqlarni boshqarish | [T] | F6 |
| ADM-05 | Kontent va darslarni boshqarish | [T] | F2 |
| ADM-06 | Test va baholashni boshqarish | [T] | F2 |
| ADM-07 | Loyihalarni moderatsiya qilish | [T] | F5 |
| ADM-08 | Loyiha va yuklab olishlarni boshqarish | [T] | F5 |
| ADM-09 | To'lov hisobotlari | [T] | F5 |
| ADM-10 | Amaliyot va portfolioni kuzatish | [T] | F6 |
| ADM-11 | Shaxsiy suhbatlar | [T] | F4 |
| ADM-12 | Bildirishnomalar | [T] | F4 |
| ADM-13 | Tadqiqot statistikasi | [T] | F7 |
| ADM-14 | Ma'lumot eksporti | [T] | F3 (oddiy), F7 (to'liq) |
| ADM-15 | Audit jurnali | [T] | F1 |
| ADM-16 | Platforma sozlamalari | [T] | F1 |
| ADM-17 | Yagona "Navbatlar" sahifasi: Admin qarorini kutayotgan barcha ishlar | [C] | F1 dan boshlab to'ldiriladi |

## 16. Tadqiqot (RSH)

Batafsil: [15-hujjat](15-tadqiqot-malumotlari-va-analitika.md).

| ID | Talab | Holat | Faza |
|---|---|---|---|
| RSH-01 | Boshlang'ich va yakuniy baholash | [T] | F3 |
| RSH-02 | Oldingi va keyingi test natijalarini taqqoslash | [T] | F7 |
| RSH-03 | Vaqt bo'yicha shaxsiy o'sish | [T] | F3 |
| RSH-04 | Guruhlar va kohortalarni taqqoslash; asosiy o'lcham universitet | [T] | F7 |
| RSH-05 | Pedagogik kompetensiya ko'rsatkichlari | [T] | F7 |
| RSH-06 | O'quv faoliyati tarixi (voqealar jurnali) | [T] | F2 |
| RSH-07 | Tadqiqot ma'lumot to'plamlari | [T] | F7 |
| RSH-08 | CSV va Excel eksport | [T] | F3, F7 |
| RSH-09 | Anonim yoki psevdonimlashtirilgan eksport | [T] | F7 |
| RSH-10 | Ishonchli vaqt belgilari (server vaqti) | [T] | F2 |
| RSH-11 | Ma'lumot sifati nazorati | [T] | F7 |
| RSH-12 | Rozilik va maxfiylikni boshqarish | [T] | F1, F7 |
| RSH-13 | Takrorlanadigan hisob-kitob va hisobotlar | [T] | F7 |
| RSH-14 | Xom voqealar, baholash natijalari, hisoblangan ko'rsatkichlar va hisobotlar alohida saqlanadi | [T] | F2, F7 |
| RSH-15 | Aniq tadqiqot ko'rsatkichlari va statistik usullar | [?] O-01, O-02 | F7 |

## 17. Qidiruv, til, interfeys

| ID | Talab | Holat | Faza |
|---|---|---|---|
| SRCH-01 | Kontent, loyiha va resurslar bo'yicha qidiruv va filtr | [T] | F3, F5 |
| I18N-01 | Interfeys o'zbek, rus va ingliz tillarida; til almashtirgich | [T] | F0 |
| I18N-02 | Tarjima barcha sahifalarni qamraydi: navigatsiya, formalar, xato xabarlari, bildirishnomalar, chat, Admin paneli, hisobotlar, bo'sh holatlar, dialoglar, tizim xabarlari | [T] | Har faza |
| UI-01 | Yorug' va qorong'i mavzu | [T] | F0 |
| UI-02 | Kompyuter, planshet va telefon uchun moslashuvchan interfeys | [T] | Har faza |
| UI-03 | Foydalanuvchi boshqaruv paneli | [T] | F3 |
| UI-04 | Diagramma va grafiklar | [T] | F3, F7 |

## 18. Funksional bo'lmagan talablar (NFR)

| ID | Talab | Holat |
|---|---|---|
| NFR-01 | Tezlik: API javoblarining 95% i 500 ms dan tez; asosiy sahifa mobil internetda 2,5 soniyada ochiladi | [C] |
| NFR-02 | Hajm: 5 000 foydalanuvchi, bir vaqtda 300 | [C], O-03 |
| NFR-03 | Ishlash vaqti: oyiga 99% dan yuqori | [C] |
| NFR-04 | Foydalanish qulayligi: WCAG 2.1 AA darajasi | [C] |
| NFR-05 | Brauzerlar: Chrome, Safari, Firefox, Edge ning oxirgi ikki versiyasi | [C] |
| NFR-06 | Eng kichik ekran kengligi 360 px | [C] |
| NFR-07 | Zaxira: ma'lumot yo'qotilishi 24 soatdan oshmaydi (maqsad 1 soat); tiklash 4 soat ichida | [C] |
| NFR-08 | Sekin internetda ishlash: rasm va audio siqiladi, og'ir kontent kerak bo'lganda yuklanadi | [C] |
| NFR-09 | Xavfsizlik: [13-hujjat](13-autentifikatsiya-va-xavfsizlik.md) talablari | [T] |
| NFR-10 | Fayllar xavfsiz saqlanadi; yopiq fayllar faqat ruxsat bilan beriladi | [T] |
| NFR-11 | Monitoring va xatolarni qayd qilish | [T] |
