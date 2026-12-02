# P moduli — Pedagogik kuzatuv

Talaba (boʻlajak boshlangʻich sinf oʻqituvchisi) namuna darsning videosini koʻradi, muhim lahzalarni vaqt belgisi bilan qayd etadi, diagnostik kuzatuv xaritasini toʻldiradi va ishni topshiradi. Admin yoki shu talabaga biriktirilgan ekspert ishni rubrika boʻyicha baholaydi, kuchli tomonlar, yaxshilash kerak boʻlgan jihatlar va tavsiyalarni yozadi yoki ishni tuzatish uchun qaytaradi. Qayta topshirishda oldingi urinishlar tarixda saqlanadi. Sunʼiy intellekt baho qoʻymaydi.

## Holat

| Qism | Holat |
|---|---|
| Baza: jadvallar, RLS, Storage, funksiyalar | Tayyor, testlangan. Migratsiya `supabase/migrations/20261202100000_pedagogical_observation.sql` |
| Xarita va rubrikaning birinchi versiyalari | **Qoralama.** `20261202100100_po_seed_content.sql`. Loyiha egasi yoki ekspert koʻrib chiqib, Admin interfeysda tasdiqlamaguncha dars eʼlon qilinmaydi |
| Talaba interfeysi: bosh sahifa, kutubxona, ish joyi, natijalar | Tayyor, brauzerda testlangan |
| Baholovchi interfeysi: navbat, baholash, qaytarish | Tayyor, brauzerda testlangan |
| Boshqaruv: darslar, video va muqova, rozilik, eʼlon, versiyalar, statistika | Tayyor, brauzerda testlangan |
| 4 til: uz, uz-Cyrl, ru, en | Tayyor (`pnpm i18n:check`) |
| Lokal asosiy bazaga qoʻllash | **Egasining ruxsati kutilmoqda** (Q-1). Hozircha faqat alohida sinov bazasida |
| Production | Qoʻllanmagan (topshiriq boʻyicha) |

## Hujjatlar

- [Metodik asos (qoralama)](docs/pedagogical-methodology.md): xarita va rubrikaning pedagogik asoslanishi, ekspert uchun tekshirish roʻyxati.
- [Texnik arxitektura](docs/technical-architecture.md): maʼlumotlar modeli, ruxsatlar, video oqimi, server amallari, sahifalar.
- [Foydalanuvchi qoʻllanmasi](docs/user-guide.md): talaba, ekspert va Admin uchun qadamlar.
- [Testlar hisoboti](docs/testing-report.md): qaysi testlar yozildi, natijalar, maʼlum cheklovlar.
- [Bajarilgan ishlar hisoboti](docs/implementation-report.md): qarorlar, oʻzgargan fayllar, qolgan ishlar va egasidan kutilayotgan qarorlar.
- Qaror: [DECISIONS.md](../../DECISIONS.md) D-68.

## Tez boshlash (lokal)

1. Migratsiyalarni lokal bazaga qoʻllash (egasining ruxsati bilan): `supabase migration up`.
2. Admin sifatida kiring → **Pedagogik kuzatuv → Xarita va rubrika**: v1 qoralamalarini koʻrib chiqing va tasdiqlang (yoki nusxa olib tahrirlang).
3. **Darslar → Yangi dars**: maʼlumotlarni saqlang, MP4 video va muqovani yuklang, yozma rozilikni tasdiqlang, eʼlon qiling.
4. Talaba hisobidan **Hisob sahifasi → Pedagogik kuzatuv → Ochish**.

Lokal Supabase Storage fayl hajmini 50 MiB bilan cheklaydi (`supabase/config.jsonc`, `storage.file_size_limit`); katta video uchun bu sozlama oshiriladi. Bucket chegarasi 2 GiB.

## Orqaga qaytarish

`supabase/rollback/20261202100000_pedagogical_observation.down.sql` — faqat egasining ruxsati bilan, qoʻlda. Modulning barcha maʼlumotlari oʻchadi; bucket boʻsh boʻlmasa skript toʻxtaydi.
