# Biznes talablari

Barcha bandlar 2-versiya spetsifikatsiyadan (CONFIRMED), boshqacha belgilanmagan bo'lsa.

## 1. Maqsadlar

| ID | Maqsad | O'lchov |
|---|---|---|
| BG-01 | Ona tili o'qitish metodikasini takomillashtirishga xizmat qiluvchi raqamli muhit | Besh modul ishlaydi va foydalaniladi |
| BG-02 | Talabalarning ona tili bilimi va Milliy sertifikatga tayyorgarligi | Ekvivalent boshlang'ich va yakuniy test natijalari |
| BG-03 | Namunali dars tayyorlash va o'tkazish ko'nikmasi | Expert rubrika baholari |
| BG-04 | Dissertatsiya uchun ishonchli, takrorlanadigan ma'lumot | Tajriba va nazorat guruhlari bo'yicha toza eksport |
| BG-05 | Mustaqil loyihalar va tanlovlarga tayyorgarlik | Topshirilgan va tasdiqlangan loyihalar |

Natijalar empirik baholashdan oldin va'da qilinmaydi.

## 2. Manfaatdor tomonlar

| Tomon | Ehtiyoj |
|---|---|
| Talaba | O'qish, mashq, imtihonga tayyorlanish, portfolio, sertifikat |
| Expert | Biriktirilgan ishlarni rubrika bo'yicha baholash, kontent taklif qilish |
| Admin (tadqiqotchi) | To'liq boshqaruv, tadqiqot guruhlari va eksport |
| Technical Administrator | Tizim salomatligi, zaxira, xatolar (shaxsiy ma'lumotsiz) |
| Universitetlar | Talabalar tayyorgarligi |
| Ilmiy kengash | Natijalarning ishonchliligi |

## 3. Biznes qoidalari

### Ro'yxatdan o'tish

| ID | Qoida |
|---|---|
| BR-01 | Majburiy maydonlar: ism, familiya, otasining ismi, telefon, universitet, fakultet, yo'nalish, kurs, guruh, username, parol |
| BR-02 | Ixtiyoriy: tug'ilgan sana, tug'ilgan joy, email |
| BR-03 | Har bir hisobni Admin tasdiqlaydi; Admin rad etishi yoki qo'shimcha ma'lumot so'rashi mumkin |
| BR-04 | Email berilsa, tasdiqlanishi shart. SMS tasdiqlash yo'q |
| BR-05 | Username yagona; telefon me'yorlashtiriladi va yagona |
| BR-06 | Admin hech qachon parolni ko'rmaydi; tiklash email yoki Admin yordamida, parolni foydalanuvchi o'zi o'rnatadi |

### Tadqiqot

| ID | Qoida |
|---|---|
| BR-10 | Har kim ro'yxatdan o'tib platformadan foydalana oladi |
| BR-11 | Tadqiqot ishtirokchisini Admin alohida belgilaydi; ishtirok faqat ixtiyoriy, xabardor qilingan rozilik bilan |
| BR-12 | Rozilik bergan ishtirokchini Admin tajriba yoki nazorat guruhiga biriktiradi |
| BR-13 | Dissertatsiya statistikasiga faqat ruxsat etilgan ishtirokchilar kiradi |
| BR-14 | Reytinglarda tadqiqot guruhi a'zoligi hech qachon ko'rinmaydi |

### Loyihalar katalogi va to'lov

| ID | Qoida |
|---|---|
| BR-20 | Loyiha yuklash va ko'rish bepul |
| BR-21 | Ruxsat etilgan loyihani yuklab olish 10 000 so'm |
| BR-22 | Tushum to'liq platforma (Admin) hisobiga; mualliflarga to'lov yo'q |
| BR-23 | Har bir loyiha nashrdan oldin Admin moderatsiyasidan o'tadi |
| BR-24 | Mualliflik huquqi talabada qoladi; platforma faqat e'lon qilingan shartlar bo'yicha saqlash, ko'rsatish va tarqatish litsenziyasini oladi |
| BR-25 | Ruxsatsiz qayta sotish va hosila foydalanish taqiqlanadi; muallif va versiyalar tarixi saqlanadi |
| BR-26 | Click va Payme merchant ma'lumoti kelgach ulanadi; ishchi muhitda soxta muvaffaqiyatli to'lov bo'lmaydi |
| BR-27 | Karta ma'lumoti saqlanmaydi; to'lov serverda tasdiqlanadi; yuklab olish faqat tasdiqlangan to'lovdan keyin |

### Baholash va sertifikat

| ID | Qoida |
|---|---|
| BR-30 | Baholash: AI dastlabki tahlil → Expert rubrikasi → kerak bo'lsa Admin |
| BR-31 | Har bir modul uchun alohida sertifikat; beshtasi tugagach yakuniy sertifikat |
| BR-32 | Sertifikatda noyob raqam, sana, natija va QR tekshiruv; Admin beradi, bekor qiladi, qayta beradi |
| BR-33 | Platforma sertifikati davlat malaka hujjatidan aniq ajratiladi |
| BR-34 | Gamifikatsiya ballari akademik baho va kompetensiyadan alohida |

### Muloqot

| ID | Qoida |
|---|---|
| BR-40 | Shaxsiy xabar faqat Talaba va Admin o'rtasida |
| BR-41 | Telegram-bot hozircha yo'q |

## 4. Cheklovlar

- Bitta dasturchi (Claude bilan), bitta asosiy Admin.
- Shaxsiy ma'lumot O'zbekistonda saqlanadi (D-26); huquqiy xulosa kutilmoqda (Q-02).
- Pullik tashqi xizmatlar (AI, video, hosting, email) xarajati tasdiqlangandan keyin ulanadi.
- Huquqiy hujjatlar qoralama sifatida tayyorlanadi; muvofiqlik faqat huquqshunos tekshiruvidan keyin aytiladi.

## 5. Qamrovdan tashqari

Alohida mobil ilova yoki PWA; Telegram-bot; SMS; mualliflarga to'lov; 3D avatarlar (asoslanmaguncha).
