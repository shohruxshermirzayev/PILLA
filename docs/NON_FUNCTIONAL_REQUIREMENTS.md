# Nofunksional talablar

| ID | Soha | Talab | Qanday tekshiriladi |
|---|---|---|---|
| NFR-01 | Hajm | 2 000 talaba; arxitektura 1 000–5 000 ro'yxatdagi foydalanuvchiga. Bir vaqtdagi foydalanuvchilar soni taxmin qilinmaydi, o'lchanadi | Yuklama sinovi (k6), natija hujjatlanadi |
| NFR-02 | Tezlik | API javoblarining 95% i 500 ms dan tez (AI'dan tashqari); asosiy sahifa mobil internetda 2,5 s ichida | Yuklama sinovi, Lighthouse |
| NFR-03 | AI javobi | Birinchi bo'lak 3 s ichida (oqim bilan); har bir so'rovda vaqt chegarasi | AI loglari |
| NFR-04 | Ishlash vaqti | Oyiga 99% dan yuqori | Tashqi kuzatuv |
| NFR-05 | Zaxira | Yo'qotilishi mumkin bo'lgan ma'lumot ≤ 24 soat (maqsad ≤ 1 soat); tiklash ≤ 4 soat | Oylik tiklash sinovi |
| NFR-06 | Xavfsizlik | [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) | Xavfsizlik testlari, RLS testlari |
| NFR-07 | Maxfiylik | Shaxsiy ma'lumot O'zbekistonda; ma'lumot sohalari ajratilgan; eksportlar psevdonimlashtirilgan | Arxitektura ko'rigi, eksport testlari |
| NFR-08 | Qulaylik | WCAG 2.2 AA | axe, klaviatura va ekran o'quvchi sinovi |
| NFR-09 | Tillar | uz-Latn (asosiy), uz-Cyrl, ru, en; interfeysning har bir matni | Tarjima tekshiruvi (yig'ishda) |
| NFR-10 | Qurilmalar | Kompyuter, planshet, telefon; eng kichik kenglik 360 px; telefonda tugmalar ≥ 44 px | Brauzer testlari |
| NFR-11 | Brauzerlar | Chrome, Safari, Firefox, Edge'ning oxirgi ikki versiyasi | E2E testlar |
| NFR-12 | Kuzatuv | Tuzilgan loglar (shaxsiy ma'lumotsiz), xatolar, AI xarajati va kechikishi, to'lov xatolari, zaxira holati, resurslar | Tech Admin paneli |
| NFR-13 | Xarajat | AI uchun foydalanuvchi, vazifa va kun bo'yicha budjet chegarasi | AI xarajat hisoboti |
| NFR-14 | Qo'llab-quvvatlash | Modulli kod, testlar, hujjatlar; yangi dasturchi README bo'yicha loyihani ishga tushira oladi | Kod ko'rigi |
| NFR-15 | Fayllar | Turi va hajmi tekshiriladi; virus tekshiruvi; yopiq fayllar faqat imzolangan qisqa muddatli havola orqali | Xavfsizlik testlari |
| NFR-16 | Video | Moslashuvchan oqim (HLS); himoyalangan kirish. Ekrandan yozib olishni to'liq oldini olib bo'lmasligi ochiq aytiladi | Video testlari |
| NFR-17 | Halollik | Test natijalari, ilmiy dalillar va manbalar to'qib chiqarilmaydi; muvaffaqiyatsizlik jimgina e'tiborsiz qoldirilmaydi | Kod ko'rigi, QA |

Ishchi muhitga tayyorlik faqat [QA_TEST_PLAN.md](QA_TEST_PLAN.md) dagi testlar haqiqatan bajarilgandan keyin aytiladi; muvaffaqiyatli yig'ish tayyorlik belgisi emas.
