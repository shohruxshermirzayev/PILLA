# Huquqiy hujjatlar: Maxfiylik siyosati, Foydalanish shartlari, rozilik, saqlash muddatlari

Holat (2026-12-07): **loyiha**. Matnlar yurist tomonidan tekshirilmagan va operatorning rasmiy ma'lumotlari yo'q.
Sahifalarning o'zida ham shunday deyilgan. Bu hujjat — dasturchi va egasi uchun: nima qilingan, nima qolgan.

## 1. Nima bor

| Narsa | Qayerda |
|---|---|
| Maxfiylik siyosati sahifasi | `/{til}/privacy` — matn `apps/web/messages/*.json` → `Legal.privacy` |
| Foydalanish shartlari sahifasi | `/{til}/terms` — `Legal.terms` |
| Versiya | `apps/web/src/lib/legal.ts` → `TERMS_VERSION` (hozir `2026-12-07-draft`) |
| Ro'yxatdan o'tishda rozilik | Majburiy katakcha; server ham tekshiradi (`registration-schema.ts`, `termsAccepted`) |
| Rozilik yozuvi | `profiles.terms_version`, `profiles.terms_accepted_at`; audit: `registrations.submitted` → `metadata.terms_version` (migratsiya `20261212120000_terms_consent.sql`) |
| Havolalar | Sayt pastki qismi (barcha sahifalarda) va ro'yxatdan o'tish formasi |
| AI va shaxsiy ma'lumot tahlili | [AI-PRIVACY-AND-PERSONAL-DATA.md](AI-PRIVACY-AND-PERSONAL-DATA.md) |

Matnlar o'zbek (lotin), rus va ingliz tillarida qo'lda yozilgan. O'zbek kirill matni lotindan avtomatik yaratiladi
(`node apps/web/scripts/i18n-generate-cyrl.mjs`).

Matnda faqat kodda haqiqatan bor narsa yozilgan: yig'iladigan maydonlar, cookie nomlari, Gmail va Gemini Free ga
nima ketishi, zaxira nusxalar muddati. Kod o'zgarsa, matn ham tekshirilishi kerak
(`apps/web/tests/unit/seo-legal.test.ts` faqat tuzilmani tekshiradi, mazmunni emas).

## 2. Versiya va qayta rozilik

* Matn o'zgarsa, `TERMS_VERSION` yangilanadi: `YYYY-MM-DD` yoki `YYYY-MM-DD-belgi` (bazadagi cheklov
  `profiles_terms_version_format`). Yurist tekshiruvidan keyin `-draft` olib tashlanadi.
* **Qilinmagan:** eski versiyaga rozilik bergan foydalanuvchidan yangi versiyaga qayta rozilik so'rash. Hozir
  rozilik faqat ro'yxatdan o'tishda olinadi. Yakuniy matn e'lon qilinishidan oldin egasi qaror qiladi: qayta
  rozilik kerakmi (yurist maslahati bilan). Kerak bo'lsa — kirishdan keyin ko'rsatiladigan alohida sahifa va
  `profiles.terms_version` ni yangilaydigan baza funksiyasi qo'shiladi.
* Admin yaratgan hisoblar va sinov hisoblarida rozilik yozuvi yo'q (`null`).

## 3. Saqlash muddatlari — egasi va yurist qarori kutilmoqda

Matnda «aniq muddatlar hali tasdiqlanmagan» deyilgan. Hozirgi texnik holat va qaror kerak bo'lgan savollar:

| Ma'lumot | Hozir | Qaror kerak |
|---|---|---|
| Hisob va profil | Hisob o'chirilguncha | Bitirgan yoki faol bo'lmagan talaba hisobi qancha saqlanadi? |
| Rad etilgan ariza | Saqlanadi (holat `rejected`) | Qancha vaqtdan keyin o'chiriladi? |
| O'quv natijalari, insholar, fayllar | Hisob bilan birga | Tadqiqot uchun anonimlashtirib saqlash kerakmi? |
| Xavfsizlik jurnali (IP, brauzer) | Muddatsiz | Odatiy amaliyot — cheklangan muddat (masalan, 6–12 oy); yurist bilan aniqlansin |
| Email tasdiqlash kodlari | Qisqa muddatli; ishlatilgan yozuvlar qoladi | Avtomatik tozalash muddati |
| Zaxira nusxalar | 7 kunlik, 4 haftalik, 12 oylik ([BACKUP.md](../deploy/BACKUP.md)) | O'chirilgan ma'lumot 12 oygacha zaxirada qolishi maqbulmi? |
| Veb-server jurnallari | Docker jurnal aylanishi bilan cheklangan (`compose.yml`) | — |

Qaror qabul qilingach: (1) matnning 7-bo'limi yangilanadi, (2) kerak bo'lsa tozalash vazifasi (cron yoki baza
funksiyasi) qo'shiladi, (3) `TERMS_VERSION` yangilanadi.

## 4. E'lon qilishdan oldin egasi bajaradigan ishlar

1. Operatorning rasmiy nomi, manzili va murojaat uchun aloqa ma'lumotlarini matnga kiritish (1-bo'lim).
2. Xosting provayderi va zaxira nusxalar joylashuvini aniqlash va matnga yozish (5-bo'lim). Bu
   [AI-PRIVACY-AND-PERSONAL-DATA.md](AI-PRIVACY-AND-PERSONAL-DATA.md) dagi lokalizatsiya masalasi bilan bog'liq.
3. Saqlash muddatlari (3-bo'lim).
4. Yurist tekshiruvi: ayniqsa transchegaraviy uzatish (Gmail, Gemini), rozilik shakli, foydalanuvchi huquqlari,
   javobgarlik va nizolar bo'limlari.
5. Matnda «Administrator hisoblari ikki bosqichli tasdiqlash bilan himoyalanadi» deyilgan: bu faqat
   `staff_mfa_required` yoqilgandan keyin to'liq rost ([ADMIN-MFA.md](../deploy/ADMIN-MFA.md)). E'londan oldin yoqing.
6. Tadqiqotda ma'lumotdan foydalanish qoidalari — matnda «tasdiqlanmaguncha tadqiqotga berilmaydi» deyilgan.
7. `TERMS_VERSION` dan `-draft` ni olib tashlash va sahifalardagi «loyiha» ogohlantirishini olib tashlash
   (`Legal.draftNotice`).

## 5. SEO bilan bog'liq

* `robots.txt` va `sitemap.xml` (`apps/web/src/app/robots.ts`, `sitemap.ts`): faqat `DEPLOY_ENV=production` bilan
  yig'ilgan sayt indekslanadi. Staging va lokal nusxa — `Disallow: /` va `noindex` meta teg.
* Ochiq sahifalarda kanonik manzil va 4 tildagi `hreflang` muqobillari, Open Graph teglari bor
  (`apps/web/src/lib/seo.ts`).
* `SITE_URL` va `DEPLOY_ENV` web obrazini **yig'ishda** ham beriladi (`compose.yml` → `build.args`), chunki bu sahifalar
  oldindan tayyorlanadi. Domen o'zgarsa, obraz qayta yig'iladi.
