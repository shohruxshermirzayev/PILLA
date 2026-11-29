# PILLA — kontent shablonlari

Bu papkadagi fayllar platforma tayyor bo'lishini kutmasdan o'quv kontentini yozishni boshlash uchun. To'ldirilgan fayllar keyin platformaga ommaviy yuklanadi.

## Fayllar

| № | Fayl | Nima yoziladi | Dastur |
|---|---|---|---|
| 01 | `01-kompetensiyalar.xlsx` | O'lchanadigan pedagogik kompetensiyalar ro'yxati | Excel |
| 02 | `02-test-savollari.xlsx` | Mashqlar, dars testlari, diagnostik va yakuniy test savollari | Excel |
| 03 | `03-dars-shabloni.docx` | Bitta dars: mazmun va metodika | Word |
| 04 | `04-amaliy-topshiriq-va-rubrika.xlsx` | Amaliy topshiriqlar va baholash rubrikalari | Excel |
| 05 | `05-audio-royxati.xlsx` | Yoziladigan audio fayllar rejasi | Excel |

Har bir Excel faylining birinchi varag'i ("Yo'riqnoma") o'sha faylni qanday to'ldirishni tushuntiradi.

## Qaysi tartibda yoziladi

| Tartib | Nima | Nega shu o'rinda |
|---|---|---|
| 1 | Kompetensiyalar (01) | Savollar, topshiriqlar va rubrikalar shu kodlarga bog'lanadi |
| 2 | Boshlang'ich diagnostik test (02) | Usiz birinchi foydalanuvchining boshlang'ich natijasi bo'lmaydi |
| 3 | Lingvistika 1–4-bo'limlar: darslar (03), savollar (02), audio (05) | Birinchi chiqish uchun |
| 4 | Lingvistika 5–11-bo'limlar | Birinchi chiqishdan keyin ketma-ket ochiladi |
| 5 | Integratsiya darslari (03, 02) | Ikkinchi chiqish uchun |
| 6 | Amaliy topshiriqlar va rubrikalar (04) | Uchinchi chiqish uchun |
| 7 | Yakuniy test (02) | Yakuniy o'lchovgacha |

Diagnostik va yakuniy testlar tadqiqot vositasi: ularni tadqiqotchining o'zi tuzadi va asoslaydi.

## Kodlash qoidasi

Hamma narsa kod orqali bog'lanadi, shuning uchun kodlar bir xil qoida bo'yicha yoziladi.

| Narsa | Qoida | Misol |
|---|---|---|
| Dars | modul harfi – bo'lim – dars | `L-01-03` (Lingvistika, 1-bo'lim, 3-dars) |
| Savol | dars kodi – Q va raqam | `L-01-03-Q05` |
| Test savoli (darsga bog'lanmagan) | test nomi – Q va raqam | `DIAG-Q12` |
| Rasm | dars kodi _ r va raqam | `L-01-03_r01.jpg` |
| Audio | dars kodi _ a va raqam | `L-01-03_a01.mp3` |
| Video | dars kodi _ v va raqam | `L-01-03_v01.mp4` |
| Hujjat | dars kodi _ f va raqam | `L-01-03_f01.pdf` |
| Kompetensiya | K va raqamlar | `K1`, `K1.2`, `K1.2.3` |
| Amaliy topshiriq | A – raqam | `A-001` |
| Rubrika | R – raqam | `R-001` |

Modul harflari: `P` — Pedagogik kuzatuv, `I` — Integratsiya, `L` — Lingvistika, `A` — Amaliyot.

Kodlarda faqat lotin harflari, raqamlar, chiziqcha va tagchiziq ishlatiladi. Bo'sh joy, apostrof va kirill harflari bo'lmaydi.

## Fayllarni nomlash va yuborish

- Shablonning o'zini o'zgartirmang: nusxa oling va nusxani to'ldiring.
- Nusxani mazmuniga qarab nomlang: `L-01-03-dars.docx`, `L-01-savollar.xlsx`, `DIAG-savollar.xlsx`.
- Bitta dars uchun kerakli hamma narsani bitta papkaga soling:

```
L-01-03/
├── L-01-03-dars.docx
├── L-01-03_r01.jpg
├── L-01-03_a01.mp3
└── L-01-03_a02.mp3
```

- Tayyor papkalarni dasturchiga yuboring.

## Umumiy qoidalar

- Kulrang qatorlar va kvadrat qavs ichidagi kulrang matn namuna. Ularni o'z matningiz bilan almashtiring yoki o'chiring.
- Excel fayllarida ustun sarlavhalari, ustunlar tartibi va varaq nomlari o'zgartirilmaydi.
- Word faylida yashil sarlavhalar o'zgartirilmaydi.
- `o'` va `g'` harflarini oddiy apostrof bilan yozavering.
- Kontent o'zbek tilida yoziladi. Rus va ingliz tarjimasi keyin, platformaning o'zida qo'shiladi.
- Ishlatila boshlangan kodni keyin boshqa ma'noga o'zgartirmang.

## Dasturchi uchun

Shablonlar qo'lda tahrirlanmaydi, skript bilan yaratiladi:

```bash
pnpm templates
```

Skript: `tools/content-templates/`. Ustunlar yoki sarlavhalar o'zgarsa, import kodi (F2) ham shu ta'riflardan foydalanadi.
