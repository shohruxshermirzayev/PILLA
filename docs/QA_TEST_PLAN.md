# QA va test rejasi

Qoida: test faqat haqiqatan bajarilgan bo'lsa "o'tdi" deyiladi. Muvaffaqiyatli yig'ish ishchi muhitga tayyorlik emas.

## 1. Hozirgi testlar (2026-11-30, haqiqiy natija)

| To'plam | Soni | Qayerda | Natija |
|---|---|---|---|
| `@pilla/shared` birlik testlari | 86 (73 eski + 13 `accessV2`) | Lokal, CI | O'tdi |
| `@pilla/api` birlik testlari | 4 | Lokal, CI | O'tdi |
| Eski baza va API testlari (`apps/api/test`) | 42 | Jarayon ichidagi PostgreSQL (lokal, CI); PostgreSQL 18, compose, Supabase PostgreSQL 17.12 (CI); lokal Docker | O'tdi |
| Yangi baza va rol testlari (`supabase/tests`) | 135 | Jarayon ichidagi PostgreSQL (lokal, CI); haqiqiy Supabase (lokal, CI) | O'tdi |
| REST API orqali rol testlari, haqiqiy tokenlar va TOTP bilan (`supabase/tests/api`) | 14 | Haqiqiy Supabase (lokal, CI) | O'tdi |
| Supabase to'plami tekshiruvi (`supabase-stack-check`) | 13 | Lokal, CI | O'tdi |
| Veb-server: birlik testlari (`apps/web/tests/unit`) | 18 | Lokal, CI | O'tdi |
| Veb-server: yig'ilgan ilova haqiqiy server sifatida (`apps/web/tests/e2e`) | 8 | Lokal, CI | O'tdi |
| Salomatlik manzili haqiqiy Supabase bilan (`web-health-check`) | 3 qadam | Lokal, CI | O'tdi |
| AI xizmati (`apps/ai/tests`, pytest): provayder shartnomasi, shlyuz, sozlama, salomatlik | 91 | Lokal, CI | O'tdi (provayderlar o'rnida soxta serverlar; jonli API bilan emas) |
| AI xizmatini ishga tushirish sinovi (`ai-smoke`) | 2 qadam | Lokal, CI | O'tdi |
| Maxfiy kalitlar skaneri | barcha fayllar | Lokal, CI | O'tdi |
| Paritet tekshiruvi: eski testlarning yangi tizimdagi o'rni | 42 ta eski test | CI | O'tdi: 40 bog'langan, 2 bekor qilingan, kutayotgani yo'q |
| Tarjima tekshiruvi (3 til) | — | Yig'ishda | O'tdi |
| Bosh sahifa: 360 px, 44 px tugmalar, mavzu almashtirish | qo'lda skript | Lokal (2026-11-29) | O'tdi |

Eski baza testlari `supabase/tests` ga ko'chirilgan ([M2_REPORT.md](M2_REPORT.md) §3). Eski testlar o'chirilmagan: `apps/api` olib tashlanguncha (M8, alohida tasdiq bilan) CI'da yurishda davom etadi.

### 1a. Baza testlari infratuzilmasi (D-32)

| Narsa | Qanday ishlaydi |
|---|---|
| Bitta to'plam, ikki muhit | `SUPABASE_DB_URL` berilmasa — jarayon ichidagi PostgreSQL (PGlite), Docker kerak emas; berilsa — ishlab turgan Supabase. Ikkalasida bir xil test fayllari yuradi ([supabase/README.md](../supabase/README.md)) |
| Supabase o'rnini bosuvchi | Jarayon ichidagi bazada Supabase yo'q; kerakli qismi (API rollari, `auth` sxemasi, `auth.uid()`) [supabase-shim.sql](../supabase/tests/support/supabase-shim.sql) bilan yaratiladi. Haqiqiy muhitga mosligini `environment` testlari ikkala muhitda tekshiradi |
| Izolyatsiya | Har bir test tranzaksiya ichida ishlaydi va oxirida bekor qilinadi; bazada iz qolmaydi (test bilan tasdiqlangan) |
| Kutilgan xatolar | `expectFailure()` amalni saqlash nuqtasi ichida bajaradi va PostgreSQL xato kodini qaytaradi; test shu tranzaksiyada davom etadi |
| Rol nomidan so'rov | `asRole()` rolni almashtiradi va so'rov egasini `request.jwt.claims` ga yozadi — REST API har bir so'rovda qiladigan ishning o'zi. RLS testlari (M4) shunga tayanadi |
| Nega ikkala muhit ham kerak | Ba'zi narsalar faqat haqiqiy Supabase'da ko'rinadi: masalan, K-11 (API rollarining standart huquqlari) jarayon ichidagi bazada yo'q edi. CI har doim ikkalasini yuritadi |

### 1b. Regressiyadan himoya (CI)

| Himoya | Nimani ushlaydi |
|---|---|
| Test soni chegarasi ([assert-test-count.mjs](../tools/ci/assert-test-count.mjs)) | Test o'chirilsa, o'tkazib yuborilsa yoki yiqilsa: umumiy paket 86, eski baza va API 42, yangi baza va rol testlari 135 (jarayon ichidagi baza) va 149 (haqiqiy Supabase), veb-server 18 va 8, AI xizmati 91 |
| Paritet ro'yxati ([parity-manifest.json](../tools/ci/parity-manifest.json), [check-parity.mjs](../tools/ci/check-parity.mjs)) | Eski test qo'shilsa, o'chirilsa yoki nomi o'zgarsa; unga bog'langan yangi test yo'qolsa yoki yiqilsa |
| Eski fayllar ([guard-deletions.sh](../tools/ci/guard-deletions.sh)) | `f0-final` tegidagi birorta fayl o'chirilsa |
| Standart himoya testlari (`rls-defaults`) | Yangi jadvalda RLS yoqilmagan bo'lsa yoki API roliga ro'yxatdan tashqari huquq berilgan bo'lsa (huquqlar ro'yxati aniq solishtiriladi) |
| Rol testlari (`rls`, `api/rls.api`) | Siyosat bo'shashsa: tasdiqlanmagan hisob, talaba, ekspert, texnik administrator yoki TOTP'siz Admin ortiqcha narsa ko'rsa. Testlarning o'zi qoidalarni ataylab buzish bilan sinalgan ([M4_REPORT.md](M4_REPORT.md) §5) |

## 2. Test turlari

| Tur | Vosita | Qachon |
|---|---|---|
| Birlik | Vitest (TS), pytest (FastAPI) | Har o'zgarishda |
| Baza va RLS | Vitest + PGlite lokal; CI'da haqiqiy Supabase | Har o'zgarishda |
| Integratsiya | Next.js server amallari + Supabase | Har o'zgarishda (CI) |
| E2E | Playwright (`apps/web/tests/browser`, `pnpm --filter @pilla/web test:browser`): yig'ilgan ilova + haqiqiy Supabase; CI'dagi `supabase` ishida har yuklashda. Hozir: ro'yxatdan o'tish, kirish, chiqish, ariza holatlari | Har yuklashda |
| Ko'rinish | Playwright skrinshotlari: 4 til × 2 mavzu × 3 o'lcham | Har birlashtirishda |
| Qulaylik | axe (WCAG 2.2 A/AA, yorug' va qorong'i mavzu; hozir: bosh sahifa, ro'yxatdan o'tish, kirish, hisob sahifasi) + telefon ekrani (360 px, 4 til: gorizontal aylanish yo'q, bosiladigan maydonlar ≥ 44 px) + qo'lda klaviatura va ekran o'quvchi | Avtomatik qismi har yuklashda; qo'lda — fazalar oxirida |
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
