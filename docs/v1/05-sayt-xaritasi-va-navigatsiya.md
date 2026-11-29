> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [UX_UI_DESIGN_SYSTEM.md](../UX_UI_DESIGN_SYSTEM.md), [FUNCTIONAL_SPECIFICATION.md](../FUNCTIONAL_SPECIFICATION.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 05. Sayt xaritasi va navigatsiya

Barcha manzillar til prefiksi bilan boshlanadi: `/uz/...`, `/ru/...`, `/en/...`. Quyida prefiks tushirib qoldirilgan.

## 1. Hududlar

| Hudud | Manzil | Kim kiradi |
|---|---|---|
| Ochiq sayt | `/` | Hamma |
| Foydalanuvchi ilovasi | `/app` | Faol foydalanuvchi |
| Mentor paneli | `/mentor` | `mentor` roli |
| Admin paneli | `/admin` | `admin` roli |

## 2. Ochiq sayt

```
/                       Bosh sahifa: g'oya, modullar, rivojlanish yo'li
/about                  Platforma va tadqiqot haqida
/modules                Besh modul tavsifi
/projects               Nashr qilingan loyihalar katalogi
/projects/:slug         Loyiha sahifasi (yuklab olish uchun kirish kerak)
/verify/:code           Sertifikatni tekshirish
/login                  Kirish
/register               Ro'yxatdan o'tish (bosqichli forma)
/register/verify        Telegram orqali tasdiqlash
/recover                Parolni tiklash
/legal/terms            Foydalanish shartlari
/legal/privacy          Maxfiylik siyosati
/legal/research         Tadqiqotda qatnashish roziligi
```

## 3. Foydalanuvchi ilovasi

```
/app                          Boshqaruv paneli
/app/journey                  Mening yo'lim: bosqichlar va mezonlar

/app/p                        Pedagogik kuzatuv
/app/p/diagnostics            Diagnostik baholashlar
/app/p/profile                Kompetensiya profili
/app/p/progress               O'sish dinamikasi, oldin va keyin
/app/p/history                Topshiriq va baholash tarixi

/app/i                        Integratsiya
/app/i/courses/:id            Kurs
/app/i/lessons/:id            Dars
/app/i/resources              Resurslar kutubxonasi

/app/l                        Lingvistika: kurs xaritasi
/app/l/lessons/:id            Dars (Mazmun | Metodika)
/app/l/final                  Yakuniy test

/app/projects                 Kutubxona
/app/projects/mine            Mening loyihalarim
/app/projects/new             Yangi loyiha
/app/projects/:id             Loyiha: tavsif, fayllar, versiyalar, a'zolar, muhokama
/app/projects/:id/edit        Tahrirlash
/app/projects/downloads       Yuklab olganlarim

/app/practice                 Amaliyot
/app/practice/diary           Kundalik
/app/practice/assignments     Amaliy topshiriqlar
/app/practice/lesson-plans    Dars ishlanmalarim
/app/practice/videos          Video kuzatuv va refleksiya
/app/practice/portfolio       Portfolio
/app/practice/feedback        Olingan fikrlar
/app/practice/final           Yakuniy kompetensiya baholashi
/app/practice/peers           Fikr berish (5-bosqich)

/app/assessments/:id          Test topshirish
/app/assessments/attempts/:id Urinish natijasi

/app/messages                 Admin bilan suhbat
/app/notifications            Bildirishnomalar
/app/achievements             Nishonlar
/app/certificates             Sertifikatlar
/app/profile                  Profil
/app/settings                 Sozlamalar: til, mavzu, parol, seanslar, Telegram, bildirishnomalar, rozilik
```

## 4. Mentor paneli

```
/mentor                 Panel: biriktirilgan talabalar, navbat
/mentor/students        Talabalar ro'yxati
/mentor/students/:id    Talaba: bosqich, ishlar, portfolio
/mentor/queue           Baholashni kutayotgan ishlar
/mentor/reviews/:id     Ishni baholash
```

## 5. Admin paneli

```
/admin                          Bosh panel
/admin/queues                   Navbatlar

/admin/users                    Foydalanuvchilar
/admin/users/:id                Foydalanuvchi: profil, faoliyat, o'zlashtirish, bosqich, suhbat
/admin/reference                Ma'lumotnomalar: OTM, fakultet, yo'nalish
/admin/mentors                  Mentorlar va biriktirishlar

/admin/content                  Kurslar va darslar
/admin/content/lessons/:id      Dars muharriri
/admin/content/resources        Resurslar
/admin/content/media            Media kutubxonasi
/admin/content/import           Import

/admin/assessments              Baholash vositalari
/admin/assessments/:id          Vosita muharriri va versiyalari
/admin/questions                Savollar banki
/admin/grading                  Qo'lda baholash navbati
/admin/competencies             Kompetensiyalar ramkasi
/admin/rubrics                  Rubrikalar

/admin/stages                   Bosqich mezonlari
/admin/stages/transitions       O'tishlar tarixi va tasdiqlar

/admin/projects                 Loyihalar
/admin/projects/moderation      Moderatsiya navbati
/admin/projects/:id             Loyiha tafsiloti
/admin/downloads                Yuklab olishlar
/admin/payments                 Buyurtmalar va to'lov hisobotlari

/admin/practice                 Amaliyot: topshiriqlar, yuborilgan ishlar
/admin/practice/portfolios      Portfoliolar
/admin/practice/finals          Yakuniy baholashlar

/admin/messages                 Suhbatlar
/admin/notifications            Ommaviy bildirishnomalar

/admin/research                 Tadqiqotlar
/admin/research/:id             Tadqiqot: guruhlar, o'lchov nuqtalari, qamrov
/admin/research/indicators      Ko'rsatkichlar
/admin/research/quality         Ma'lumot sifati
/admin/research/exports         Eksportlar

/admin/analytics                Umumiy analitika
/admin/certificates             Sertifikatlar
/admin/achievements             Nishonlar
/admin/audit                    Audit jurnali
/admin/settings                 Sozlamalar
/admin/settings/legal           Huquqiy hujjatlar va rozilik versiyalari
/admin/system                   Tizim holati: zaxira, navbatlar, xatolar
```

## 6. Navigatsiya tuzilishi

### 6.1. Foydalanuvchi ilovasi

**Kompyuter va planshet:** chapda doimiy yon panel.

| Tartib | Band |
|---|---|
| 1 | Boshqaruv paneli |
| 2 | Mening yo'lim |
| 3 | **P** Pedagogik kuzatuv |
| 4 | **I** Integratsiya |
| 5 | **L** Lingvistika |
| 6 | **L** Loyihalar |
| 7 | **A** Amaliyot |
| 8 | Xabarlar (o'qilmaganlar soni bilan) |

Yuqori panel: qidiruv, bildirishnomalar, til, mavzu, profil menyusi.

**Telefon:** pastda beshta tugma: Bosh sahifa, Modullar, Yo'lim, Xabarlar, Profil. "Modullar" beshta modul ro'yxatini ochadi. Yon panel yo'q.

Besh modulning harflari yon panelda P-I-L-L-A so'zini tashkil qiladi. Bu brendning bir qismi.

### 6.2. Admin paneli

Yon panel guruhlarga bo'lingan.

| Guruh | Bandlar |
|---|---|
| Ish | Bosh panel, Navbatlar, Suhbatlar |
| Odamlar | Foydalanuvchilar, Mentorlar, Ma'lumotnomalar |
| Ta'lim | Kontent, Baholash, Kompetensiyalar, Bosqichlar |
| Faoliyat | Loyihalar, Amaliyot, To'lovlar |
| Tadqiqot | Tadqiqotlar, Analitika, Eksport |
| Tizim | Bildirishnomalar, Sertifikatlar, Audit, Sozlamalar, Tizim holati |

Admin paneli telefonda ham ishlaydi, lekin muharrir va tadqiqot sahifalari kompyuter uchun mo'ljallangan.

## 7. Umumiy navigatsiya qoidalari

1. Har bir sahifada "non uvoqlari" (yo'l ko'rsatkichi) bor, bosh panel bundan mustasno.
2. Til almashganda foydalanuvchi o'sha sahifada qoladi.
3. Ruxsati yo'q sahifa "topilmadi" ko'rinishida ochiladi.
4. Yopiq (bosqich yetmagan) bo'limlar yashirilmaydi: qulf belgisi va ochilish sharti bilan ko'rsatiladi.
5. Har bir ro'yxatda bo'sh holat matni va keyingi amal tugmasi bor.
6. Orqaga tugmasi har doim kutilgan joyga qaytaradi; filtrlar manzilda saqlanadi.
