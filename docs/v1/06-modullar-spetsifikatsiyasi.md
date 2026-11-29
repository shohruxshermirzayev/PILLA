> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [MODULE_SPECIFICATIONS.md](../MODULE_SPECIFICATIONS.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 06. Modullar spetsifikatsiyasi

## 1. Umumiy qurilish bloklari

Beshta modul uchta umumiy blokka tayanadi. Ular bir marta quriladi va hamma joyda ishlatiladi.

### 1.1. Kompetensiyalar ramkasi **[C]**

- Kompetensiyalar daraxt ko'rinishida: soha → kompetensiya → ko'rsatkich.
- Ro'yxatni mijoz beradi (O-06); tizim faqat tuzilishni ta'minlaydi.
- Savol, amaliy topshiriq, rubrika mezoni va portfolio dalili bir yoki bir nechta kompetensiyaga bog'lanadi.
- Ramka versiyalanadi. Eski natijalar o'zi hisoblangan versiyaga bog'liq qoladi.
- P modulidagi profil, A modulidagi baholash va bosqich mezonlari shu ramkadan foydalanadi.

### 1.2. Kontent yadrosi **[C]**

Tuzilish: **modul → kurs → bo'lim → dars**.

Dars bloklardan tuziladi:

| Blok | Tavsif |
|---|---|
| Matn | Formatlangan matn: sarlavha, ro'yxat, jadval, ajratilgan misol |
| Rasm | Izoh va muqobil matn bilan |
| Audio | Pleyer; talaffuz namunalari uchun |
| Video | Yuklangan fayl yoki tashqi havola |
| Fayl | Yuklab olinadigan hujjat |
| Mashq | Savollar bankidan olingan interaktiv savol, darhol tekshiriladi |
| Eslatma | Ajratib ko'rsatilgan maslahat yoki ogohlantirish |
| Topshiriq | Qo'lda baholanadigan ish (matn, audio yoki fayl) |

Qoidalar:

- Dars qoralama yoki nashr qilingan holatda bo'ladi. Har nashr yangi versiya yaratadi; foydalanuvchining o'zlashtirishi versiyaga bog'lanadi.
- Har bir matn maydoni uch tilda saqlanishi mumkin: o'zbekcha majburiy, rus va ingliz ixtiyoriy. Tarjima bo'lmasa o'zbekcha ko'rsatiladi.
- Darsga shart qo'yish mumkin: oldingi dars tugatilgan, test topshirilgan yoki bosqichga yetilgan.
- Darsga "asosiy" belgisi qo'yiladi; bosqich mezonlari asosiy darslarni hisoblaydi.

### 1.3. Baholash yadrosi **[C]**

**Savol turlari**

| Tur | Baholash |
|---|---|
| Bitta to'g'ri javob | Avtomatik |
| Bir nechta to'g'ri javob | Avtomatik, qisman ball bilan |
| To'g'ri yoki noto'g'ri | Avtomatik |
| Moslashtirish | Avtomatik |
| Tartiblash | Avtomatik |
| Bo'sh joyni to'ldirish | Avtomatik; yozilish variantlari me'yorlashtiriladi |
| Qisqa matn | Avtomatik (qabul qilinadigan javoblar ro'yxati) yoki qo'lda |
| Insho | Qo'lda, rubrika bo'yicha |
| Audio javob | Qo'lda, rubrika bo'yicha |
| Fayl yuklash | Qo'lda, rubrika bo'yicha |
| Shkala (so'rovnoma uchun) | Baholanmaydi, qiymat saqlanadi |

**Baholash vositasi turlari:** diagnostik, joriy (dars testi), oraliq, yakuniy, so'rovnoma.

**Versiyalash.** Vosita nashr qilinganda savollar to'plami muzlatiladi. Savol matnini tuzatish yangi versiya yaratadi. Shu tufayli boshlang'ich va yakuniy o'lchovda aynan bir xil vosita ishlatilganini isbotlash mumkin.

**Urinish.** Vaqt serverda hisoblanadi. Har bir javob darhol saqlanadi. Internet uzilsa, urinish o'sha joydan davom etadi. Har bir javob uchun sarflangan vaqt saqlanadi.

**Rubrika.** Mezonlar va darajalar jadvali. Har bir mezon kompetensiyaga bog'lanadi. Qo'lda baholashning hammasi rubrika orqali o'tadi, shunda baho izohlanadigan bo'ladi.

## 2. P — Pedagogik kuzatuv

**Vazifasi:** foydalanuvchining pedagogik kompetensiyasini o'lchash va vaqt bo'yicha o'zgarishini ko'rsatish.

### 2.1. Foydalanuvchi uchun

| Sahifa | Tarkibi |
|---|---|
| Diagnostika | Topshirilishi kerak bo'lgan va topshirilgan diagnostik baholashlar |
| Kompetensiya profili | Radar diagramma: har bir kompetensiya bo'yicha joriy daraja; boshlang'ich holat bilan taqqoslash |
| O'sish dinamikasi | Vaqt chizig'i: o'lchov nuqtalaridagi natijalar; oldin va keyin farqi |
| Tarix | Barcha urinishlar, topshiriqlar va baholar; har biriga kirish mumkin |

### 2.2. Qoidalar

- Ro'yxatdan o'tgandan keyin boshlang'ich diagnostika taklif qilinadi. Topshirilmaguncha asosiy darslar ochilmaydi. **[C]** Sabab: boshlang'ich ma'lumotsiz o'sishni o'lchab bo'lmaydi.
- Diagnostika natijasida foydalanuvchiga ball emas, kompetensiyalar bo'yicha profil va tavsiyalar ko'rsatiladi. **[C]**
- Kompetensiya darajasi unga bog'langan barcha baholangan ishlardan hisoblanadi. Hisoblash formulasi versiyalanadi ([15-hujjat](15-tadqiqot-malumotlari-va-analitika.md) §5).
- Guruh hisobotlari va statistik hisobotlar Admin panelida ([07-hujjat](07-admin-paneli.md) §12–13).

### 2.3. Ochiq masalalar

- Diagnostik vositaning mazmuni va kompetensiyalar ro'yxati (O-06).
- Aniq ko'rsatkichlar (O-01).

## 3. I — Integratsiya

**Vazifasi:** fanlararo ta'limni o'rgatish va fanlararo kompetensiyani baholash.

### 3.1. Tuzilish

- **Fanlar ma'lumotnomasi:** ona tili, adabiyot, matematika, tabiiy fanlar, informatika, pedagogika, san'at va boshqalar. Admin boshqaradi.
- **Integratsiya yo'nalishi (kurs):** fanlar juftligi yoki guruhi. Misollar: ona tili va adabiyot; matematika va tabiiy fanlar; IT va pedagogika; san'at va boshlang'ich ta'lim. **[T]**
- **Dars:** kamida ikki fanga bog'langan; umumiy kontent yadrosidan foydalanadi.
- **Resurs:** integrallashgan dars ishlanmasi, ko'rgazmali material, namuna dars videosi, metodik qo'llanma.

### 3.2. Foydalanuvchi uchun

| Sahifa | Tarkibi |
|---|---|
| Yo'nalishlar | Fanlar juftliklari kartochkalari, o'zlashtirish foizi |
| Dars | Kontent, interaktiv topshiriqlar, dars testi |
| Resurslar | Fan, sinf va resurs turi bo'yicha filtrlanadigan kutubxona |

### 3.3. Baholash

Fanlararo kompetensiyalar ramkada alohida soha sifatida turadi. Integratsiya darslaridagi savollar va topshiriqlar shu kompetensiyalarga bog'lanadi; natija P modulidagi profilda ko'rinadi.

Amaliy bog'lanish: foydalanuvchi integrallashgan dars ishlanmasini A modulida yaratadi va unda qaysi fanlar birlashtirilganini ko'rsatadi.

## 4. L — Lingvistika

**Vazifasi:** o'zbek tilini alifbodan boshlab o'rgatish va shu mavzularni bolalarga o'qitish metodikasini berish (D-03).

### 4.1. Kurs tuzilishi **[T]**

| № | Bo'lim | Mazmun qatlami | Metodika qatlami |
|---|---|---|---|
| 1 | Alifbo | Harflar, tartib, bosma va yozma shakl | Alifboni tanishtirish usullari |
| 2 | Harfni tanish | Harf va tovush mosligi | Harf tanitish o'yinlari va mashqlari |
| 3 | Talaffuz | Tovushlar, unli va undoshlar | Talaffuzni to'g'rilash usullari |
| 4 | Bo'g'in va so'z | Bo'g'in turlari, so'z yasash | Bo'g'inlab o'qitish metodikasi |
| 5 | O'qish | Ravon o'qish, urg'u, ohang | O'qish ko'nikmasini shakllantirish |
| 6 | Imlo | Imlo qoidalari | Imlo xatolari ustida ishlash |
| 7 | So'z turkumlari | Ot, sifat, fe'l va boshqalar | So'z turkumlarini tushuntirish usullari |
| 8 | Gap tuzish | Gap bo'laklari, gap turlari | Gap tuzishga o'rgatish |
| 9 | Grammatika | Qo'shimchalar, kelishik, zamon | Grammatikani bosqichma-bosqich o'qitish |
| 10 | Matnni tushunish va yozish | Matn tahlili, bayon, insho | Matn ustida ishlash metodikasi |
| 11 | Yakuniy test | Til darajasini baholash | Metodik tayyorgarlikni baholash |

Bo'limlar nomlari tasdiqlangan; har bir bo'lim ichidagi darslar ro'yxatini mijoz belgilaydi.

### 4.2. Ikki qatlamli dars

Har bir dars sahifasida ikkita yorliq bor: **Mazmun** va **Metodika**.

- O'zlashtirish ikkalasi bo'yicha alohida hisoblanadi.
- Dars to'liq tugatilgan hisoblanishi uchun ikkala qatlam tugatilishi kerak.
- Metodika qatlamidagi topshiriqlar ko'pincha qo'lda baholanadi (masalan, "shu mavzu uchun mashq tuzing").

### 4.3. Mashq turlari **[C]**

| Mashq | Ishlash tartibi |
|---|---|
| Tovushni tinglab harfni tanlash | Audio eshitiladi, harf tanlanadi |
| Harf va rasmni moslashtirish | Sudrab joylashtirish |
| Bo'g'inlardan so'z tuzish | Bo'g'inlar tartiblanadi |
| Diktant | Audio eshitiladi, matn yoziladi |
| Bo'sh joyni to'ldirish | Harf, qo'shimcha yoki so'z qo'yiladi |
| So'zlarni turkumlarga ajratish | Guruhlarga joylashtirish |
| Gapni tartiblash | So'zlar tartiblanadi |
| Matn bo'yicha savollar | O'qib, javob tanlanadi |
| Talaffuz yozuvi | Ovoz yoziladi, namuna bilan solishtiriladi |
| Yozma ish | Matn yoziladi, rubrika bo'yicha baholanadi |

### 4.4. Texnik qoidalar

- **Belgilarni me'yorlashtirish.** `o'`, `oʻ`, `` o` ``, `o’` bir xil qabul qilinadi; `g'` uchun ham shunday. Saqlashda yagona ko'rinishga keltiriladi.
- **Alifbo tartibi.** Ro'yxatlar o'zbek lotin alifbosi tartibida saralanadi (`o'`, `g'`, `sh`, `ch`, `ng` alohida harf sifatida).
- **Audio.** Barcha talaffuz namunalarini mijoz yozadi; Admin panelida brauzerdan yozish imkoni bor.
- **Talaffuzni baholash.** Avtomatik tahlil yo'q. Foydalanuvchi o'z yozuvini namuna bilan solishtiradi; baho kerak bo'lsa, mentor yoki Admin tinglab qo'yadi.

## 5. L — Loyihalar

**Vazifasi:** loyihalar kutubxonasi va hamkorlik muhiti.

### 5.1. Loyiha holatlari

```
qoralama → tasdiqqa yuborilgan → nashr qilingan → arxivlangan
                 ↓        ↑
          tuzatish so'ralgan
                 ↓
             rad etilgan
```

| Holat | Kim ko'radi | Kim o'zgartiradi |
|---|---|---|
| Qoralama | A'zolar | Egasi, hissadorlar |
| Tasdiqqa yuborilgan | A'zolar, Admin | Hech kim (qulflangan) |
| Tuzatish so'ralgan | A'zolar, Admin | Egasi, hissadorlar |
| Nashr qilingan | Hamma | Yangi versiya orqali |
| Rad etilgan | A'zolar, Admin | — |
| Arxivlangan | Admin | Admin |

### 5.2. A'zolik va hissa **[C]**

- **Egasi:** loyihani yaratgan foydalanuvchi. Tasdiqqa faqat egasi yuboradi.
- **Hissador:** egasi taklif qilgan yoki qo'shilish so'rovi qabul qilingan foydalanuvchi. Yangi versiya yuklay oladi.
- Har bir versiyada kim yuklagani va o'zgarish tavsifi saqlanadi. A'zolikdan chiqqan foydalanuvchining hissasi tarixda qoladi.
- Loyiha sahifasida mualliflar va hissadorlar ro'yxati ko'rsatiladi.

### 5.3. Versiyalar

- Har bir fayllar to'plami yangi versiya (1, 2, 3...).
- Eski versiyalar o'chirilmaydi; a'zolar ularni ko'radi.
- Nashr qilingan loyihada yangi versiya qayta tasdiqdan o'tadi. Tasdiqlanguncha katalogda oldingi tasdiqlangan versiya turadi.

### 5.4. Muhokama

- Loyiha sahifasida izohlar, javob berish imkoni bilan.
- Izoh yozish uchun kirish kerak. Izohlar ochiq, shaxsiy xabar emas.
- Foydalanuvchi izohga shikoyat qiladi; Admin o'chiradi.

### 5.5. Fayllar

- Ruxsat etilgan turlar: PDF, DOCX, PPTX, XLSX, rasm, ZIP. Ro'yxat sozlamalardan o'zgaradi.
- Bitta fayl 50 MB gacha. **[C]**
- Fayllar yopiq saqlanadi; yuklab olish [14-hujjat](14-tolov-va-yuklab-olish-huquqi.md)dagi tartibda.

## 6. A — Amaliyot

**Vazifasi:** bilimni real ta'lim vaziyatida qo'llash va buni dalillar bilan qayd etish.

### 6.1. Qismlar

| Qism | Tavsif | Bosqich **[C]** |
|---|---|---|
| Kundalik | Sana, joy (maktab, sinf), faoliyat, mulohaza, ilova | 2 |
| Amaliy topshiriqlar | Admin yaratgan topshiriqlar; rubrika bo'yicha baholanadi | 3 |
| Dars ishlanmalari | Tuzilgan shakl: mavzu, sinf, fanlar, maqsad, dars bosqichlari, resurslar, baholash | 3 |
| O'quv materiallari | Foydalanuvchi tayyorlagan ko'rgazmali va tarqatma materiallar | 3 |
| Portfolio | Qabul qilingan ishlar to'plami, kompetensiyalar bo'yicha | 3 |
| Video kuzatuv | Dars videosi, o'z-o'zini tahlil (refleksiya), mentor fikri | 4 |
| Namuna darslar | Admin joylagan namunalar; 5-bosqich foydalanuvchisi ham taklif qila oladi | Ko'rish: 1 |
| Yakuniy baholash | Rubrika bo'yicha yakuniy kompetensiya baholashi | 4 |

### 6.2. Ish aylanishi

```
qoralama → yuborilgan → baholangan (qabul qilingan)
                ↓
           qaytarilgan → qayta yuborilgan
```

- Yuborilgan ish mentor navbatiga tushadi. Mentor biriktirilmagan bo'lsa, Admin navbatiga.
- Baholash rubrika bo'yicha; har bir mezon bahosi tegishli kompetensiyaga yoziladi.
- Qayta yuborilgan ish yangi versiya sifatida saqlanadi; oldingi versiya va fikr tarixda qoladi.

### 6.3. Fikr turlari **[C]**

| Tur | Kim yozadi | Bahoga ta'siri |
|---|---|---|
| Mentor fikri | Tayinlangan mentor yoki Admin | Rubrika bahosi bilan birga |
| Tengdosh fikri | 5-bosqich foydalanuvchisi | Yo'q; alohida belgilanadi |
| O'z-o'zini tahlil | Ish muallifi | Yo'q |

Tengdosh fikri uchun ish muallifi roziligi kerak: muallif ishini "fikr uchun ochiq" deb belgilaydi.

### 6.4. Video

- Fayl 200 MB gacha yoki tashqi havola (O-12).
- Video yopiq: faqat muallif, uning mentori va Admin ko'radi.
- Videoda o'quvchilar ko'rinsa, muallif suratga olish uchun ruxsat borligini tasdiqlaydi. **[C]**

### 6.5. Portfolio

- Dalil turlari: dars ishlanmasi, o'quv materiali, video, loyiha, amaliy topshiriq, sertifikat, boshqa.
- Dalil holati: shaxsiy → tasdiqqa yuborilgan → tasdiqlangan.
- Bosqich mezonlarida faqat tasdiqlangan dalillar hisoblanadi.
- Foydalanuvchi portfoliosini PDF qilib yuklab oladi. **[C]**

## 7. Shaxsiy chat

**Vazifasi:** har bir foydalanuvchi va Admin o'rtasida shaxsiy aloqa. Tajriba Telegram'ga o'xshash. **[T]**

| Xususiyat | Tavsif |
|---|---|
| Suhbat | Har bir foydalanuvchida Admin bilan bitta suhbat |
| Real vaqt | Xabar sahifani yangilamasdan keladi |
| Holatlar | Yuborilmoqda, yuborildi, o'qildi |
| O'qilmaganlar | Menyuda va suhbatlar ro'yxatida son |
| Tarix | Yuqoriga aylantirganda eski xabarlar yuklanadi |
| Qidiruv | Foydalanuvchi o'z suhbatida, Admin barcha suhbatlarda |
| Biriktirma | Rasm va hujjat, 20 MB gacha **[C]** |
| Yopish | Admin suhbatni yopadi; foydalanuvchi yangi xabar yozsa qayta ochiladi **[C]** |
| Yon panel | Admin uchun: foydalanuvchi profili, bosqichi, o'zlashtirishi, oxirgi faoliyati |
| Bildirishnoma | Sayt ichida va Telegram orqali |

Foydalanuvchilar o'rtasida shaxsiy xabar yo'q. **[T]** Mentor fikri chat emas: u ish sahifasida, ishga bog'langan holda yoziladi.

## 8. Bosqichlar

### 8.1. Mezonlar **[C]**

Quyidagi sonlar standart qiymat; Admin ularni sozlamalardan o'zgartiradi (O-10).

| O'tish | Mezonlar | Kim tasdiqlaydi |
|---|---|---|
| 1 → 2 | Boshlang'ich diagnostika topshirilgan; I va L modullaridagi asosiy darslarning 60% i tugatilgan; shu darslar testlarida o'rtacha 60% | Avtomatik |
| 2 → 3 | I va L asosiy darslari to'liq tugatilgan; oraliq baholashda 70%; kamida 1 ta loyiha Admin tomonidan tasdiqlangan (egasi yoki hissador sifatida); kundalikda kamida 5 ta yozuv | Avtomatik |
| 3 → 4 | Kamida 3 ta amaliy topshiriq qabul qilingan; portfolioda kamida 5 ta tasdiqlangan dalil, shundan kamida 1 tasi dars ishlanmasi | Mentor yoki Admin |
| 4 → 5 | Kamida 1 ta video kuzatuv mentor fikri bilan; yakuniy testda 75%; yakuniy kompetensiya baholashida har bir kompetensiya "yetarli" darajadan past emas; portfolio to'liq tasdiqlangan | Faqat Admin |

2 → 3 avtomatik, chunki uning ichida Admin tasdiqlagan loyiha allaqachon bor.

### 8.2. Qoidalar

- Tizim mezonlarni doimiy hisoblab turadi; foydalanuvchi "Mening yo'lim" sahifasida har bir mezon holatini ko'radi.
- O'tish vaqtida dalillar nusxasi saqlanadi: qaysi mezon qaysi ish bilan bajarilgan.
- Bosqich pasaymaydi. Admin istisno tariqasida qo'lda o'zgartiradi va sababini yozadi.
- Mezonlar to'plami versiyalanadi. Mezon o'zgarsa, erishilgan bosqichlar saqlanadi.
- Ballar va nishonlar mezonlarga kirmaydi. **[T]**

## 9. Rag'bat: nishonlar **[C]**

- **Nishonlar** haqiqiy ish uchun beriladi: birinchi diagnostika, bo'limni tugatish, birinchi tasdiqlangan loyiha, birinchi dars ishlanmasi, bosqichga erishish.
- **Ketma-ketlik** (necha kun uzluksiz o'qigani) ko'rsatiladi, lekin uzilgani uchun hech narsa yo'qotilmaydi.
- **Ballar yo'q.** O'rniga o'zlashtirish foizi va bosqich ko'rsatiladi.
- **Umumiy reyting jadvali yo'q.** Sabab: reyting kuchsizroq talabalarni tushkunlikka soladi va tadqiqot natijasiga begona omil qo'shadi. Buning o'rniga foydalanuvchi o'z natijasini o'tgan oyi bilan taqqoslaydi.

Agar mijoz reyting yoki ballarni xohlasa, ularni keyin qo'shish mumkin; ma'lumot bazasi bunga to'sqinlik qilmaydi.

## 10. Sertifikatlar **[C]**

| Tur | Qachon beriladi |
|---|---|
| Modul sertifikati | Modulning asosiy kursi va yakuniy testi tugatilganda |
| Bosqich sertifikati | 3, 4 va 5-bosqichga erishilganda |
| Yakuniy sertifikat | Yakuniy kompetensiya baholashi o'tilganda |

- PDF; unda F.I.Sh., sertifikat turi, sana, tartib raqami (`PILLA-2027-000123`), tekshirish kodi va QR.
- `/verify/:code` sahifasida har kim sertifikat haqiqiyligini tekshiradi; sahifada faqat F.I.Sh., tur, sana va holat ko'rinadi.
- Admin sertifikatni bekor qiladi; tekshirish sahifasi buni ko'rsatadi.
- Sertifikat o'zbek tilida; ruscha va inglizcha nusxa ixtiyoriy.
- Sertifikat PILLA platformasining hujjati; uning davlat namunasidagi hujjat emasligi matnda aytiladi.

## 11. Bildirishnomalar

| Hodisa | Kimga | Kanal |
|---|---|---|
| Yangi xabar | Foydalanuvchi yoki Admin | Sayt, Telegram |
| Ish baholandi, fikr yozildi | Ish muallifi | Sayt, Telegram |
| Loyiha bo'yicha qaror | Egasi, hissadorlar | Sayt, Telegram |
| Loyihaga taklif | Taklif qilingan | Sayt |
| Bosqich o'zgardi, nishon berildi | Foydalanuvchi | Sayt |
| Baholash oynasi ochildi yoki yopilmoqda | Guruh a'zolari | Sayt, Telegram |
| Ommaviy e'lon | Tanlangan auditoriya | Sayt, Telegram |
| Navbatda yangi ish | Admin, mentor | Sayt |

Foydalanuvchi har bir turni va Telegram kanalini sozlamalardan o'chira oladi. Xavfsizlik xabarlari (parol o'zgardi, yangi qurilmadan kirildi) o'chirilmaydi.
