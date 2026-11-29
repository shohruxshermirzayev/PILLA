> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [ROLE_PERMISSION_MATRIX.md](../ROLE_PERMISSION_MATRIX.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 04. Rollar va ruxsatlar

## 1. Model

Ruxsatlar rolga asoslangan (RBAC). **[T]** Tizimda hozir bitta Admin bo'lsa ham, rollar va ruxsatlar alohida jadvallarda saqlanadi, shunda yangi rol kod o'zgartirmasdan qo'shiladi.

Ruxsat uch narsadan iborat:

1. **Rol** — foydalanuvchiga biriktiriladi (`user`, `mentor`, `admin`).
2. **Ruxsat** — bitta amal (`projects.moderate`, `research.export`).
3. **Qamrov** — ruxsat nimaga taalluqli: `own` (o'ziniki), `assigned` (biriktirilganlar), `all` (hammasi).

Bundan tashqari, **bosqich imkoniyatlari** bor: bosqichga yetganda ochiladigan funksiyalar. Ular rol emas, chunki foydalanuvchi ularni o'zi erishadi, Admin biriktirmaydi. **[C]**

## 2. Rollar

| Rol | Kim | Qanday beriladi |
|---|---|---|
| Mehmon | Tizimga kirmagan tashrif buyuruvchi | — |
| Foydalanuvchi (`user`) | Ro'yxatdan o'tgan va tasdiqlangan talaba | Avtomatik |
| Mentor (`mentor`) | Admin tayinlagan o'qituvchi yoki mutaxassis **[C]** | Admin beradi va talabalarni biriktiradi |
| Admin (`admin`) | Asosiy boshqaruvchi **[T]** | O'rnatishda yaratiladi |

Mentor ham oddiy hisobga ega; unga `mentor` roli qo'shiladi. Bitta foydalanuvchida bir nechta rol bo'lishi mumkin.

## 3. Ruxsatlar matritsasi

Belgilar: ✓ — hammasi; **o'** — faqat o'ziniki; **b** — faqat biriktirilganlar; — ruxsat yo'q.

### 3.1. Hisob va profil

| Amal | Mehmon | Foydalanuvchi | Mentor | Admin |
|---|---|---|---|---|
| Ro'yxatdan o'tish, kirish | ✓ | ✓ | ✓ | ✓ |
| O'z profilini ko'rish va tahrirlash | — | o' | o' | o' |
| Boshqa foydalanuvchi profilini ko'rish | — | — | b | ✓ |
| Foydalanuvchini bloklash, faollashtirish | — | — | — | ✓ |
| Parolni tiklash kodini ishga tushirish | — | o' | o' | ✓ |
| Rol va mentor biriktirish | — | — | — | ✓ |

### 3.2. Kontent va baholash

| Amal | Mehmon | Foydalanuvchi | Mentor | Admin |
|---|---|---|---|---|
| Ochiq sahifalarni ko'rish | ✓ | ✓ | ✓ | ✓ |
| Darslarni o'qish, mashq bajarish | — | ✓ | ✓ | ✓ |
| Test topshirish | — | ✓ | — | — |
| O'z natijalarini ko'rish | — | o' | — | ✓ |
| Dars, test, savol yaratish va nashr qilish | — | — | — | ✓ |
| Qo'lda baholanadigan javoblarni baholash | — | — | b | ✓ |
| Kompetensiyalar ramkasini boshqarish | — | — | — | ✓ |

### 3.3. Loyihalar

| Amal | Mehmon | Foydalanuvchi | Mentor | Admin |
|---|---|---|---|---|
| Nashr qilingan loyihalar katalogini ko'rish | ✓ | ✓ | ✓ | ✓ |
| Loyiha yaratish va yuborish **[T]** | — | ✓ | ✓ | ✓ |
| Loyihaga hissador bo'lish **[T]** | — | ✓ | ✓ | ✓ |
| O'z loyihasiga yangi versiya yuklash | — | o' | o' | ✓ |
| Muhokamada izoh yozish | — | ✓ | ✓ | ✓ |
| Fayl yuklab olish | — | huquqi bo'lsa | huquqi bo'lsa | ✓ |
| Loyihani tasdiqlash, rad etish, arxivlash | — | — | — | ✓ |
| Izohni o'chirish | — | o' | o' | ✓ |

### 3.4. Amaliyot

| Amal | Mehmon | Foydalanuvchi | Mentor | Admin |
|---|---|---|---|---|
| Kundalik, portfolio, dars ishlanmasi | — | o' (bosqichga qarab) | — | ✓ ko'radi |
| Amaliy topshiriq yuborish | — | o' (bosqichga qarab) | — | — |
| Talaba ishini ko'rish | — | — | b | ✓ |
| Fikr yozish | — | 5-bosqich: fikr, bahosiz | b | ✓ |
| Baho qo'yish (rubrika) | — | — | b | ✓ |
| Yakuniy kompetensiya baholashi | — | — | b | ✓ |
| Amaliy topshiriq yaratish | — | — | — | ✓ |

### 3.5. Muloqot

| Amal | Mehmon | Foydalanuvchi | Mentor | Admin |
|---|---|---|---|---|
| Admin bilan shaxsiy suhbat | — | o' | o' | ✓ hammasi |
| Suhbatni yopish, qayta ochish | — | — | — | ✓ |
| Foydalanuvchilar o'rtasida shaxsiy xabar | — | — | — | — |
| Ommaviy bildirishnoma yuborish | — | — | — | ✓ |

### 3.6. Boshqaruv va tadqiqot

| Amal | Mehmon | Foydalanuvchi | Mentor | Admin |
|---|---|---|---|---|
| Bosqichni tasdiqlash | — | — | b (3→4) | ✓ |
| Sertifikat berish, bekor qilish | — | — | — | ✓ |
| To'lov hisobotlari | — | — | — | ✓ |
| Tadqiqot guruhlari, ko'rsatkichlar, eksport | — | — | — | ✓ |
| Audit jurnalini ko'rish | — | — | — | ✓ |
| Platforma sozlamalari | — | — | — | ✓ |

## 4. Bosqich imkoniyatlari **[C]**

"Loyiha yuborish" va "hissador bo'lish" barcha foydalanuvchilarga ochiq, chunki bu tasdiqlangan talab. Bosqichlar faqat quyidagilarni ochadi.

| Imkoniyat | Kod | Qaysi bosqichdan |
|---|---|---|
| Diagnostika, asosiy darslar, loyihalar, chat | — | 1 |
| Amaliyot kundaligi | `cap.practice.diary` | 2 |
| Amaliy topshiriqlar, dars ishlanmasi, portfolio | `cap.practice.assignments` | 3 |
| Video kuzatuv va refleksiya | `cap.practice.video` | 4 |
| Yakuniy kompetensiya baholashiga ariza | `cap.final.request` | 4 |
| Quyi bosqichdagilarga fikr berish (bahosiz) | `cap.peer.feedback` | 5 |
| Namuna dars e'lon qilish (Admin tasdig'i bilan) | `cap.sample.lesson` | 5 |

Admin har bir imkoniyatning bosqichini sozlamalardan o'zgartira oladi.

## 5. Ruxsat kodlari

| Kod | Ma'nosi | Admin | Mentor |
|---|---|---|---|
| `users.read` | Foydalanuvchilarni ko'rish | all | assigned |
| `users.manage` | Bloklash, faollashtirish, rol berish | all | — |
| `content.manage` | Dars va resurslarni boshqarish | all | — |
| `assessments.manage` | Test va savollarni boshqarish | all | — |
| `assessments.grade` | Qo'lda baholash | all | assigned |
| `projects.moderate` | Loyihalarni moderatsiya qilish | all | — |
| `practice.review` | Amaliyot ishlarini ko'rish va baholash | all | assigned |
| `stages.decide` | Bosqichni tasdiqlash | all | assigned (3→4) |
| `mentors.assign` | Mentor biriktirish | all | — |
| `messages.admin` | Barcha suhbatlarni yuritish | all | — |
| `notifications.broadcast` | Ommaviy bildirishnoma | all | — |
| `payments.read` | To'lov hisobotlari | all | — |
| `certificates.manage` | Sertifikatlar | all | — |
| `research.manage` | Guruhlar, ko'rsatkichlar | all | — |
| `research.export` | Eksport | all | — |
| `audit.read` | Audit jurnali | all | — |
| `settings.manage` | Sozlamalar | all | — |

## 6. Tekshirish qoidalari

1. Ruxsat **har doim serverda** tekshiriladi. Interfeysda tugmani yashirish himoya emas.
2. Har bir so'rovda uch narsa tekshiriladi: hisob faolmi, ruxsat bormi, obyekt qamrovga kiradimi.
3. Mentor faqat `mentor_assignments` jadvalida faol biriktirilgan talabalarni ko'radi.
4. Ruxsat berilmagan obyekt uchun javob "topilmadi" bo'ladi, shunda obyekt mavjudligi oshkor bo'lmaydi.
5. Rol berish, olib tashlash va Admin amallari audit jurnaliga yoziladi.
6. Admin o'z rolini olib tashlay olmaydi; tizimda kamida bitta faol Admin qoladi.

## 7. Kelajakdagi rollar

Model quyidagi rollarni kod o'zgartirmasdan qo'shishga tayyor.

| Rol | Vazifasi | Qamrov |
|---|---|---|
| OTM koordinatori | O'z universiteti talabalarini ko'radi, ro'yxatni tasdiqlaydi | Bitta `institution_id` |
| Kontent muharriri | Darslar va testlarni tayyorlaydi, nashr qilmaydi | Kontent |
| Moderator | Loyihalar va izohlarni moderatsiya qiladi | Loyihalar |
| Tadqiqot yordamchisi | Faqat psevdonimlashtirilgan eksportni oladi | Tadqiqot |

Buning uchun `user_roles` jadvalida qamrov maydonlari (`scope_type`, `scope_id`) boshidanoq bor.
