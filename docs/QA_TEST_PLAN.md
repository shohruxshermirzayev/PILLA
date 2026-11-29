# QA va test rejasi

Qoida: test faqat haqiqatan bajarilgan bo'lsa "o'tdi" deyiladi. Muvaffaqiyatli yig'ish ishchi muhitga tayyorlik emas.

## 1. Hozirgi testlar (2026-11-29, haqiqiy natija)

| To'plam | Soni | Qayerda | Natija |
|---|---|---|---|
| `@pilla/shared` birlik testlari | 73 | Lokal, CI | O'tdi |
| `@pilla/api` birlik testlari | 4 | Lokal, CI | O'tdi |
| Baza va API testlari (PGlite) | 42 | Lokal, CI | O'tdi |
| Xuddi shu testlar haqiqiy PostgreSQL 18 da | 42 | CI | O'tdi |
| Tarjima tekshiruvi (3 til) | — | Yig'ishda | O'tdi |
| Bosh sahifa: 360 px, 44 px tugmalar, mavzu almashtirish | qo'lda skript | Lokal | O'tdi |

`apps/api` olib tashlanganda (D-28) baza testlari `supabase/tests` ga ko'chiriladi.

## 2. Test turlari

| Tur | Vosita | Qachon |
|---|---|---|
| Birlik | Vitest (TS), pytest (FastAPI) | Har o'zgarishda |
| Baza va RLS | Vitest + PGlite lokal; CI'da haqiqiy Supabase | Har o'zgarishda |
| Integratsiya | Next.js server amallari + Supabase | Har o'zgarishda (CI) |
| E2E | Playwright | Har birlashtirishda |
| Ko'rinish | Playwright skrinshotlari: 4 til × 2 mavzu × 3 o'lcham | Har birlashtirishda |
| Qulaylik | axe + qo'lda klaviatura va ekran o'quvchi | Har birlashtirishda; fazalar oxirida qo'lda |
| Yuklama | k6: 1 000–5 000 foydalanuvchi ssenariylari | Phase 7, har chiqishdan oldin |
| Xavfsizlik | Rol va RLS testlari, kalit skaneri, bog'liqlik tekshiruvi, qo'lda ko'rik | Doimiy + Phase 7 |
| Tiklash | Zaxiradan tiklash, deploy orqaga qaytarish, AI provayder ishdan chiqishi | Oylik + Phase 7 |
| AI sifati | Oltin javoblar to'plami (ona tili qoidalari, iqtiboslar); to'qilgan iqtibos testi | Phase 4 dan |

## 3. Majburiy ssenariylar

### Funksional
Ro'yxat → Admin tasdig'i → kirish; 5 modul; AI mentor; multi-agent oqim; bilim bazasi oqimi; chat; bildirishnomalar; to'lov (test provayder); sertifikat va QR tekshiruv; portfolio; tadqiqot boshqaruvi.

### Rollar
Har bir rol uchun [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) dagi har bir katak: ruxsat bor — ishlaydi; yo'q — 404 yoki bo'sh natija.

### Xavfsizlik
- Tasdiqlanmagan hisob hech qanday ma'lumot ololmaydi.
- Talaba boshqa talabaning yozuvini manzilni o'zgartirib ochmaydi.
- Expert biriktirilmagan talabani ko'rmaydi; Tech Admin niqobsiz ma'lumot ko'rmaydi.
- Yopiq fayl havolasi muddati tugagach ishlamaydi.
- To'lov qaytuvi: soxta imzo, noto'g'ri summa, takroriy so'rov.
- Brauzerga `service_role` yoki AI kaliti chiqmaydi.
- Audit jurnalini o'zgartirib bo'lmaydi.

### Tadqiqot
- Rozilik bermagan foydalanuvchi eksportga kirmaydi.
- Eksportda ism, telefon, username yo'q; bir xil filtr bir xil nazorat yig'indisini beradi.
- Reytingda guruh a'zoligi ko'rinmaydi.

### AI
- Provayder ishlamasa aniq xato; zaxiraga o'tish qayd etiladi.
- Chuqurlik, asbob chaqiruvi va budjet chegaralari ishlaydi.
- Tasdiqlanmagan manba qidiruvda chiqmaydi.

## 4. Tayyorlik mezonlari (har bir ish uchun)

1. Talab raqamiga bog'langan.
2. Testlar yozilgan va o'tadi.
3. Ruxsat serverda va RLS'da, testlangan.
4. 4 tilda matn.
5. 2 mavzu, telefon va kompyuterda tekshirilgan.
6. Yuklanish, bo'sh va xato holatlari bor.
7. Nozik amallar auditga yoziladi.
8. Qulaylik tekshiruvi o'tadi.
9. Hujjat yangilangan.

## 5. Xato darajalari

| Daraja | Ta'rif | Tuzatish |
|---|---|---|
| Kritik | Ma'lumot sizishi yoki yo'qolishi, kirish ishlamaydi, to'lov noto'g'ri | Darhol; ishga tushirishdan oldin majburiy |
| Yuqori | Asosiy funksiya ishlamaydi | 1–2 kun |
| O'rta | Aylanib o'tish yo'li bor | Keyingi chiqish |
| Past | Ko'rinish, matn | Rejaga |

Har bir tuzatilgan xato uchun regressiya testi yoziladi.
