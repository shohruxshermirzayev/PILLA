# Shaxsga doir ma'lumotlar, AI va transchegaraviy uzatish: texnik tahlil

Holat: 2026-12-07. **Bu huquqiy xulosa emas.** Bu — dasturchi tomonidan tuzilgan ro'yxat: PILLA qaysi ma'lumotni
qayerda saqlaydi, qaysi biri O'zbekistondan tashqariga chiqadi va yurist qaysi savollarga javob berishi kerak.
Qonun matnlari rasmiy manbadan (lex.uz) **tekshirilmagan**: quyidagi qonunchilik bo'limi yuridik firmalar va OAV
sharhlariga tayanadi. Yakuniy qaror — yurist xulosasidan keyin.

## 1. Qonunchilik haqida ma'lum bo'lganlar (ikkilamchi manbalar)

* **«Shaxsga doir ma'lumotlar to'g'risida»gi Qonun (2019), 27¹-modda.** 2021-yil 15-apreldan O'zbekiston
  fuqarolarining axborot texnologiyalari yordamida qayta ishlanadigan shaxsga doir ma'lumotlari O'zbekiston hududidagi
  va davlat reyestrida ro'yxatdan o'tgan bazalarda saqlanishi talab qilingan
  ([Mondaq](https://www.mondaq.com/data-protection/1197754/the-law-on-personal-data-has-been-amended)).
* **2026-yil 26-martdagi 1125-sonli Qonun** bu yondashuvni o'zgartirgan (sharhlar bo'yicha):
  * majburiy lokalizatsiya endi faqat **belgilangan toifalarga** tegishli;
  * qolgan toifalar ro'yxatdagi shartlardan biri bajarilsa (masalan, qabul qiluvchi davlat yetarli himoyani
    ta'minlaydi deb tan olingan bo'lsa) xorijda saqlanishi va qayta ishlanishi mumkin;
  * **biometrik va genetik ma'lumotlar** O'zbekistondagi serverlarda qolishi shart;
  * lokalizatsiya qilinadigan toifalar ro'yxatini Vazirlar Mahkamasi tasdiqlashi kerak. Sharh yozilgan paytda
    ro'yxat hali tasdiqlanmagan edi.

  Manbalar: [Daryo, 2026-03-29](https://daryo.uz/en/2026/03/29/uzbekistan-amends-personal-data-law-for-domestic-storage-and-regulated-foreign-processing/),
  [Kun.uz, 2026-03-28](https://kun.uz/en/news/2026/03/28/uzbekistan-amends-personal-data-law-to-facilitate-global-payment-systems),
  [Legal500](https://www.legal500.com/developments/thought-leadership/personal-data-compliance-in-uzbekistan/).

**Noto'g'ri umumlashtirmaslik kerak:**

* «Barcha ma'lumotlar faqat O'zbekistonda saqlanishi shart» — 2026-yil o'zgarishidan keyin bu umumiy qoida sifatida
  **to'g'ri emas** (sharhlar bo'yicha). Lekin biometrik va genetik ma'lumotlar uchun talab saqlanib qolgan.
* «Endi hamma narsani xorijga uzatish mumkin» — bu ham **to'g'ri emas**: toifalar ro'yxati va uzatish shartlari bor.
* Toifalar ro'yxati tasdiqlanganmi va PILLA ma'lumotlari (talabalar profili, o'quv natijalari) unga kiradimi —
  **noma'lum**. Bu yurist javob berishi kerak bo'lgan asosiy savol.

## 2. Loyiha qarori

[D-26](../DECISIONS.md) (CONFIRMED, 2026-11-29): ma'lumot O'zbekistondagi pullik serverda, o'zimiz o'rnatgan
Supabase'da saqlanadi. Bu ehtiyotkor tanlov: toifalar ro'yxati qanday bo'lmasin, asosiy baza va fayllar mamlakat
ichida qoladi. Quyidagi jadvaldagi **istisnolar** (Gmail, Gemini, ehtimol zaxira joyi) alohida baholanishi kerak.

## 3. PILLA ma'lumotlari xaritasi

| Ma'lumot | Qayerda | O'zbekistondan chiqadimi | Izoh |
|---|---|---|---|
| Profil: ism, telefon, muassasa, guruh, ixtiyoriy tug'ilgan sana/joy va email | PostgreSQL (server, D-26) | Yo'q | — |
| O'quv natijalari, insholar, loyihalar, portfolio, xabarlar | PostgreSQL va Storage (server) | Yo'q | AI'ga yuborilmaydi (4-bo'lim) |
| Yuklangan rasm va hujjatlar | Storage (server) | Yo'q | Rasm va Office metama'lumoti tozalanadi |
| Kuzatuv (P) dars videolari | Storage (server), 2 GB gacha | Yo'q | Darsda bolalar va o'qituvchilar ko'rinishi mumkin; 5-bo'lim |
| Xavfsizlik jurnali: IP, brauzer | PostgreSQL (server) | Yo'q | Saqlash muddati belgilanmagan ([README.md](README.md) §3) |
| Email manzil va tasdiqlash/tiklash kodi | Gmail SMTP orqali yuboriladi | **Ha (Google)** | Faqat email bergan foydalanuvchi uchun; email ixtiyoriy |
| AI mentor savoli matni | Gemini API Free | **Ha (Google)** | Google matnni mahsulotlarini yaxshilashda ishlatishi va inson o'qishi mumkin |
| Shifrlangan zaxira nusxalar | `PILLA_BACKUP_REMOTE` (egasi tanlaydi) | **Joyga bog'liq** | `age` bilan shifrlangan; kalit egasida. O'zbekistondagi joy tavsiya qilinadi ([BACKUP.md](../deploy/BACKUP.md)) |
| Genetik ma'lumot | Yig'ilmaydi | — | — |

## 4. AI: Gemini Free'ga nima ketadi

Batafsil: [AI-GEMINI-FREE.md](../deploy/AI-GEMINI-FREE.md).

* AI xizmatini faqat AI mentor chaqiradi. Unga foydalanuvchi o'zi yozgan savol va daraja ketadi.
* Profil, baholar, insholar, portfolio, kuzatuv hisobotlari va fayllar **yuborilmaydi**: kodda bunday chaqiruv yo'q.
* Email, telefon, pasport raqami va so'rovda berilgan ismlar avtomatik almashtiriladi. Bu **to'liq anonimlashtirish
  emas**: erkin matndagi manzil, maktab nomi yoki boshqa ism topilmasligi mumkin.
* Mentor maydonida, Maxfiylik siyosatida va Foydalanish shartlarida shaxsiy ma'lumot yozmaslik so'raladi.
* Qoida: **talabalarning maxfiy ma'lumotlari Gemini Free'ga yuborilmaydi.** Inshoni tekshirish yoki natijalarni
  tahlil qilish kabi yangi AI funksiyasi Free tarifda qo'shilmaydi. Qo'shishdan oldin bu hujjat qayta ko'rib chiqiladi.
* Gemini shartlari (AI-GEMINI-FREE.md §1): API foydalanuvchisi 18 yoshdan katta bo'lishi kerak va xizmat
  professional maqsadlar uchun. Talabalar orasida 18 yoshga to'lmaganlar bo'lishi mumkin. O'zbekiston Gemini API
  mavjud hududlar ro'yxatidami — **tekshirilmagan**.

## 5. Rasm va video: biometrik ma'lumotmi?

* PILLA yuz tanish, ovoz tanish yoki boshqa biometrik identifikatsiya **qilmaydi**. Rasm va videolar faqat saqlanadi va
  ko'rsatiladi.
* Oddiy foto yoki video O'zbekiston qonunchiligida «biometrik ma'lumot» hisoblanadimi yoki faqat identifikatsiya
  uchun maxsus texnik ishlov berilgandagina shunday bo'ladimi — **aniqlanmagan**. Yurist javob berishi kerak.
* Ehtiyot chorasi sifatida: rasm va videolar faqat O'zbekistondagi serverda saqlanadi (D-26), hech qachon tashqi AI
  xizmatiga yuborilmaydi va zaxira nusxalari ham mamlakat ichida bo'lishi tavsiya qilinadi.
* Kuzatuv videolarida voyaga yetmagan o'quvchilar bo'lishi mumkin. Kuzatuv modulida videoga rozilikni tasdiqlash
  bosqichi bor (video almashtirilsa, rozilik qayta tasdiqlanadi). Ota-ona yoki maktab roziligi qanday rasmiylashtirilishi
  — yurist va maktablar bilan aniqlanadi.

## 6. Yurist uchun ochiq savollar

1. 1125-sonli Qonunning rasmiy matni va Vazirlar Mahkamasi toifalar ro'yxati tasdiqlanganmi? Talaba profili va o'quv
   natijalari lokalizatsiya qilinadigan toifaga kiradimi?
2. Gmail orqali email va bir martalik kod yuborish — transchegaraviy uzatishmi? Qanday shart (rozilik, yetarli himoya)
   bilan ruxsat etiladi? Muqobil: O'zbekistondagi pochta provayderi.
3. Gemini Free'ga savol matnini yuborish (shaxsiy ma'lumot almashtirilgan holda) — ruxsat etiladimi? 18 yoshgacha
   foydalanuvchilar uchun AI mentorni o'chirish kerakmi?
4. Zaxira nusxalar xorijda bo'lishi mumkinmi (shifrlangan, kalit O'zbekistonda)?
5. Dars videolari va fotosuratlar biometrik ma'lumotmi? Voyaga yetmaganlar uchun rozilik shakli.
6. Shaxsga doir ma'lumotlar bazasini davlat reyestrida ro'yxatdan o'tkazish talab qilinadimi va kim operator?
7. Rozilik matni, saqlash muddatlari va foydalanuvchi huquqlari ([README.md](README.md)).

## 7. Egasi uchun xulosa

* Asosiy baza va fayllar uchun D-26 ni saqlang (O'zbekistondagi server).
* Zaxira nusxa joyini iloji bo'lsa O'zbekistonda tanlang.
* Gmail va Gemini Free — vaqtinchalik staging yechimi. Production'dan oldin 6-bo'limdagi 2- va 3-savolga yurist javobi
  kerak.
* Shu javoblar kelguncha Maxfiylik siyosati «loyiha» holatida qoladi.
