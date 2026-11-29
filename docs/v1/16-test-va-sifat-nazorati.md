> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [QA_TEST_PLAN.md](../QA_TEST_PLAN.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 16. Test va sifat nazorati

## 1. Yondashuv

Bitta dasturchi bilan qo'lda to'liq tekshirishga vaqt yetmaydi. Shuning uchun asosiy himoya avtomatik testlar; qo'lda tekshiruv faqat inson ko'zi kerak joylarda (dizayn, matn, pedagogik mazmun).

Ustuvorlik xavf bo'yicha: eng ko'p test xato qimmatga tushadigan joylarda.

| Soha | Xato narxi | Test chuqurligi |
|---|---|---|
| Ruxsatlar | Begona ma'lumot oshkor bo'ladi | Juda yuqori |
| Baholash va hisoblash | Tadqiqot natijasi noto'g'ri | Juda yuqori |
| Kirish va tiklash | Hisob egallanadi | Juda yuqori |
| To'lov va huquq | Pul yoki fayl noto'g'ri beriladi | Yuqori |
| Eksport | Shaxsiy ma'lumot chiqib ketadi | Yuqori |
| Chat | Xabar yo'qoladi | O'rta |
| Kontent ko'rsatish | Noqulaylik | O'rta |

## 2. Test turlari

| Tur | Nimani tekshiradi | Vosita | Qachon ishlaydi |
|---|---|---|---|
| Birlik testlari | Alohida funksiyalar: hisoblash, me'yorlashtirish, qoidalar | Vitest | Har o'zgarishda |
| Integratsiya testlari | API va haqiqiy baza birga | Vitest va jarayon ichidagi PostgreSQL (PGlite, D-25); serverda (CI) haqiqiy PostgreSQL ustida ham | Har o'zgarishda |
| Ruxsat testlari | Har rol, har amal, har qamrov | Matritsadan avtomatik yaratiladi | Har o'zgarishda |
| Boshdan oxirigacha | Foydalanuvchi yo'llari brauzerda | Playwright | Har birlashtirishda |
| Ko'rinish testlari | Asosiy sahifalar: 3 til × 2 mavzu × 2 o'lcham | Playwright ekran suratlari | Har birlashtirishda |
| Qulaylik testlari | WCAG qoidalari | axe | Har birlashtirishda |
| Tarjima tekshiruvi | Yo'q kalitlar, qattiq yozilgan matn | Maxsus skript | Har o'zgarishda |
| Yuklama testlari | 300 bir vaqtdagi foydalanuvchi | k6 | Har chiqishdan oldin |
| Xavfsizlik tekshiruvi | Bog'liqliklar zaifligi, asosiy hujumlar | Avtomatik skaner va qo'lda ro'yxat | Har chiqishdan oldin |
| Tiklash sinovi | Zaxiradan tiklash | Skript | Oyda bir |

## 3. Majburiy test ssenariylari

### 3.1. Kirish va tiklash

- Bir xil username turli harf registrida ikkinchi marta ro'yxatdan o'tmaydi.
- Bir xil telefon turli yozilishda (`90 123 45 67`, `+998901234567`) ikkinchi marta o'tmaydi.
- Kod muddati tugagach, 5 marta xato kiritilgach va ishlatilgach ishlamaydi.
- Kirish urinishlari chegaradan oshgach bloklanadi; vaqt o'tgach ochiladi.
- Parol o'zgarganda barcha seanslar tugaydi.
- Tiklash so'rovi mavjud va mavjud bo'lmagan hisob uchun bir xil javob qaytaradi.
- Telegram tasdiqlashda begona kontakt yoki boshqa raqam rad etiladi.
- Parol, kod va token loglarda uchramaydi.
- Admin ikkinchi bosqichsiz kira olmaydi.

### 3.2. Ruxsatlar

[04-hujjat](04-rollar-va-ruxsatlar.md)dagi matritsaning har bir katagi uchun test. Qo'shimcha:

- Foydalanuvchi boshqa foydalanuvchining urinishi, kundaligi, portfoliosi, suhbati, videosini manzilni o'zgartirib ocha olmaydi.
- Mentor biriktirilmagan talabani ko'ra olmaydi; biriktirish tugagach ham.
- Bosqichi yetmagan foydalanuvchi yopiq imkoniyatni API orqali ham ishlata olmaydi.
- Bloklangan foydalanuvchining faol seansi darhol ishlamay qoladi.

### 3.3. Baholash

- Har bir savol turi uchun to'g'ri, noto'g'ri va qisman to'g'ri javoblar.
- `o'`, `oʻ`, `` o` `` variantlari bir xil baholanadi.
- Vaqt tugagach javob qabul qilinmaydi; vaqt mijoz soatiga bog'liq emas.
- Uzilgan urinish o'sha joydan davom etadi; javoblar yo'qolmaydi.
- Nashr qilingan vosita versiyasi o'zgarmaydi; tahrir yangi versiya yaratadi.
- Urinishlar soni chegarasi ishlaydi.
- Bir vaqtda ikki urinish ochilmaydi.

### 3.4. Bosqichlar

- Har bir mezon alohida: bajarilgan va bajarilmagan holat.
- Barcha mezonlar bajarilganda 1→2 avtomatik; 3→4 navbatga tushadi.
- Mezonlar versiyasi o'zgarganda erishilgan bosqich saqlanadi.
- O'tishda dalillar nusxasi saqlanadi.

### 3.5. Loyiha va to'lov

- Tasdiqlanmagan loyiha katalogda ko'rinmaydi.
- Yangi versiya tasdiqlanguncha eski versiya beriladi.
- Huquqsiz foydalanuvchi pullik faylni ololmaydi.
- Yuklab olish havolasi 5 daqiqadan keyin ishlamaydi.
- To'lov so'rovi: noto'g'ri imzo, noto'g'ri summa, noma'lum buyurtma rad etiladi.
- Bir xil to'lov so'rovi ikki marta kelsa, huquq bir marta beriladi.
- `payments_enabled=false` da barcha yuklab olishlar bepul va qayd qilinadi.
- Egasi va hissador o'z loyihasini bepul oladi.

### 3.6. Chat

- Xabar ikkala tomonga real vaqtda yetadi.
- Bir xil `client_id` bilan ikki marta yuborilgan xabar bir marta saqlanadi.
- Uzilishdan keyin o'tkazib yuborilgan xabarlar keladi.
- O'qilmaganlar soni to'g'ri; o'qilgach nolga tushadi.
- Yopilgan suhbat yangi xabar bilan qayta ochiladi.
- Foydalanuvchi faqat o'z suhbatini ko'radi.

### 3.7. Tadqiqot

- Ko'rsatkich hisoblash funksiyalari namuna ma'lumotda kutilgan natijani beradi.
- Bir xil filtr bilan ikki eksport bir xil nazorat yig'indisini beradi.
- Psevdonimlashtirilgan eksportda ism, telefon, username yo'q.
- Rozilikni qaytarib olgan foydalanuvchi yangi eksportda yo'q.
- Test hisoblari standart eksportda yo'q.
- 5 kishidan kam guruh nomi yashiriladi.
- CSV fayli Excel da o'zbek va kirill harflari bilan to'g'ri ochiladi.

## 4. Qo'lda tekshiruv

| Nima | Kim | Qachon |
|---|---|---|
| Dizayn va his | Dasturchi, mijoz | Har fazaning oxirida |
| Uch tildagi matn | Mijoz | Har fazaning oxirida |
| Pedagogik mazmun | Mijoz | Kontent kiritilganda |
| Haqiqiy telefonlarda | Dasturchi | Har chiqishdan oldin; kamida bitta arzon Android va bitta iPhone |
| Sekin internetda | Dasturchi | Har chiqishdan oldin |
| Telegram-bot oqimlari | Dasturchi | Har chiqishdan oldin |

## 5. Qabul sinovi

Har bir fazaning oxirida mijoz sinov muhitida o'sha faza ssenariylarini o'zi bajaradi. Faza faqat mijoz tasdiqlagach yopiladi.

Birinchi chiqishdan oldin **pilot**: bitta guruh (20–30 talaba) platformadan bir-ikki hafta foydalanadi. Kuzatiladi: qayerda qiynalishdi, qaysi xatolar chiqdi, ro'yxatdan o'tishni necha foiz tugatdi.

## 6. Tayyorlik mezonlari

Biror ish quyidagilar bajarilgandagina tugallangan hisoblanadi:

1. Talab bajarilgan va [02-hujjat](02-funksional-talablar.md)dagi raqamiga bog'langan.
2. Avtomatik testlar yozilgan va o'tadi.
3. Ruxsat tekshiruvi serverda bor va testlangan.
4. Matnlar uch tilda.
5. Yorug' va qorong'i mavzuda, telefon va kompyuterda tekshirilgan.
6. Yuklanish, bo'sh va xato holatlari bor.
7. Kerakli voqealar jurnalga, nozik amallar auditga yoziladi.
8. Klaviatura bilan ishlaydi; qulaylik tekshiruvi o'tadi.
9. Hujjat yangilangan (agar xulq o'zgargan bo'lsa).

## 7. Xatolarni boshqarish

| Daraja | Ta'rif | Tuzatish |
|---|---|---|
| Kritik | Ma'lumot yo'qoladi yoki oshkor bo'ladi; kirish ishlamaydi | Darhol |
| Yuqori | Asosiy funksiya ishlamaydi; aylanib o'tish yo'li yo'q | 1–2 kun |
| O'rta | Funksiya qisman ishlaydi; aylanib o'tish yo'li bor | Keyingi chiqishda |
| Past | Ko'rinish, matn | Rejaga qo'shiladi |

Har bir tuzatilgan xato uchun uni qayta ushlaydigan test yoziladi.

## 8. Sinov ma'lumoti

- Sinov muhitida haqiqiy foydalanuvchi ma'lumoti ishlatilmaydi.
- Namuna ma'lumot generatori: universitetlar, 500 foydalanuvchi, darslar, urinishlar, loyihalar. Diagrammalar va eksportlarni haqiqiyga yaqin ko'rish uchun.
- Ishchi muhitdagi sinov hisoblari `is_test_account` bilan belgilanadi.
