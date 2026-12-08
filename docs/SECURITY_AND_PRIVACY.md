# Xavfsizlik va maxfiylik

Holat: talablar CONFIRMED; amalga oshirish Phase 1 dan boshlanadi. Bu hujjat yuridik maslahat emas; muvofiqlik faqat malakali huquqshunos tekshiruvidan keyin aytiladi (Q-02).

## 1. Tamoyillar

1. Parolni hech kim ko'rmaydi (Supabase Auth hashlaydi).
2. Ruxsat serverda va bazada (RLS); interfeysdagi tekshiruv yetarli emas.
3. Maxfiy kalitlar (`service_role`, AI, to'lov) faqat serverda; repozitoriyga tushmaydi. Repozitoriy ochiq (R-02).
4. Har bir nozik amal auditlanadi; audit jurnali faqat qo'shiladi.
5. Kerak bo'lmagan shaxsiy ma'lumot yig'ilmaydi; loglarda parol, kod, token, telefon yo'q.
6. Shaxsiy ma'lumot O'zbekistondagi serverda (D-26).

## 2. Kirish va seanslar

| Chora | Tavsif |
|---|---|
| Parol siyosati | Kamida 10 belgi, ko'pi bilan 72 bayt; keng tarqalgan parollar va oson ketma-ketliklar taqiqlangan; username'ga teng yoki undan yasalgan emas. Qoida: `packages/shared` (`validatePassword`); Supabase Auth ham 10 belgidan qisqasini qabul qilmaydi. Sizib chiqqan parollar bazasi bilan solishtirish yo'q (tashqi xizmat talab qilinadi) |
| Admin tasdig'i | Tasdiqlanmagan hisob hech qanday ma'lumot ko'rmaydi (RLS); faqat o'z ariza holatini ko'radi. Amalga oshirilgan va testlangan (M4) |
| 2FA | TOTP ixtiyoriy (D-67), Admin va Expert'ga tavsiya etiladi. Yoqilgan bo'lsa bazada tekshiriladi: rol ruxsatlari faqat kod bilan tasdiqlangan seansda. Yoqilmagan Admin hisobini faqat parol himoya qiladi |
| Seans | Avtomatik muddat; Admin uchun qisqaroq; masofadan tugatish; parol o'zgarsa barcha seanslar tugaydi. Token imzosi lokal (JWKS) tekshiriladi va foydalanuvchi bazada borligi so'ralmaydi; shuning uchun profil topilmasa, Auth'dan qayta tekshiriladi: tanimasa — «seans eskirgan», qayta kirish taklif qilinadi (`lib/account.ts`, `resolveMissingProfile`) |
| Yangi qurilma | Ogohlantirish (platforma ichida, email bo'lsa) |
| Shubhali faollik | Ko'p muvaffaqiyatsiz kirish, odatiy bo'lmagan joy: `security_events`, Admin'ga signal |
| Urinishlar chegarasi | Kirish, ro'yxat, tiklash, AI, yuklash; universitet tarmog'i uchun IP chegarasi yumshoq, hisob chegarasi qat'iy. Amalda (D-51): kirish — username va manzil juftligi 15 daqiqada 5, hisob 15 daqiqada 20, manzil 15 daqiqada 150 urinish; ro'yxat — manzil soatiga 60; username tekshiruvi — manzil daqiqasiga 60. Hisob bazada, kalit — xesh (username va manzil ochiq saqlanmaydi) |
| Tiklash | Email havola yoki Admin yaratgan bir martalik kod; parolni foydalanuvchi o'zi o'rnatadi |

## 3. Ma'lumot sohalari (alohida saqlanadi)

| Soha | Joyi | Kirish |
|---|---|---|
| Umumiy analitika | Agregat ko'rinishlar | Admin |
| Shaxsiy o'quv yozuvlari | `public` | O'zi, biriktirilgan Expert, Admin |
| AI xotirasi | `learner_memory` | O'zi (ko'radi, tahrirlaydi, o'chiradi) |
| Tadqiqot ma'lumoti | `research` sxemasi | Faqat Admin; eksport psevdonimlashtirilgan |
| To'lov yozuvlari | `orders`, `payment_transactions` | O'zi (tarix), Admin |

## 4. Fayllar va video

- Turi (mazmuni bo'yicha) va hajmi tekshiriladi; virus tekshiruvi; rasmlarning ichki ma'lumoti (joylashuv) olib tashlanadi.
- Yopiq fayllar faqat imzolangan qisqa muddatli havola orqali; cheklanmagan ochiq havola yo'q.
- Voyaga yetmaganlar ko'ringan rasm va videolar uchun ota-ona roziligi; rozilik bo'lmasa yuklash yoki AI'ga yuborish taqiqlanadi.
- Himoyalangan video ekrandan yozib olishni to'liq oldini ololmasligi ochiq aytiladi.
- To'lov cheklari (karta orqali to'lov): yopiq `payment-receipts` ombori, faqat egasi va `payments.read` ruxsatli Admin
  ko'radi; fayl qarordan 180 kun keyin har kungi `receipts-purge` vazifasi bilan o'chiriladi (`purged_at` faqat fayl
  Storage'dan haqiqatan o'chgandan keyin), yozuv va qaror qoladi; hisob
  anonimlashtirilsa faol cheklar bekor qilinadi va barcha chek fayllari darhol o'chirish navbatiga tushadi, Admin
  bildirishnomalarida ism saqlanmaydi, rad etish sababida karta/telefon/email taqiqlangan; OCR matni
  saqlanmaydi; AI'ga faqat fayl, kutilgan summa, buyurtma vaqti va karta oxirgi 4 raqami boradi, tahlil serverning
  o'zida (tashqi AI yo'q). Administrator kartasi faqat server muhitida. [payments/CARD-RECEIPT-PAYMENTS.md](payments/CARD-RECEIPT-PAYMENTS.md) §2, §6.

## 5. AI va chet elga uzatish (R-03)

[AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md) §8. Provayderga identifikatorsiz ma'lumot; voyaga yetmaganlar tasviri roziligisiz yuborilmaydi; qoida huquqshunos xulosasidan keyin yakunlanadi.

## 6. Veb himoyasi

| Tahdid | Chora |
|---|---|
| SQL in'eksiya | Parametrlangan so'rovlar, PostgREST |
| XSS | Ekranlash, muharrir matnini tozalash, qat'iy CSP |
| CSRF | SameSite cookie, server amallarida tekshiruv |
| Clickjacking | `frame-ancestors 'none'` |
| Ruxsatni oshirish | RLS + server tekshiruvi + rol testlari |
| Bazadagi ortiqcha huquqlar | API rollari yangi jadvalga hech qanday huquqni avtomatik olmaydi (Supabase standart holatda TRUNCATE ham beradi); har bir huquq aniq `GRANT` bilan; test har bir jadvalni tekshiradi ([M2_REPORT.md](M2_REPORT.md) §4) |
| To'lov qaytuvini soxtalashtirish | Imzo, summa, takrorlanmaslik ([PAYMENT_ARCHITECTURE.md](PAYMENT_ARCHITECTURE.md)) |
| Bog'liqlik zaifligi | Avtomatik tekshiruv; yangi chiqqan versiya bir kun kutadi (D-22) |
| Maxfiy kalit sizishi | `.gitignore`; CI'da kalit skaneri ([scan-secrets.mjs](../tools/ci/scan-secrets.mjs), M6): hozirgi fayllarni taniqli kalit ko'rinishlari bo'yicha tekshiradi. Tarixni tekshiruvchi maxsus vosita — Phase 1 |

## 7. Huquqiy hujjatlar (qoralama, huquqshunos tekshiradi)

| Hujjat | Faza |
|---|---|
| Foydalanish shartlari | 1 |
| Maxfiylik siyosati | 1 |
| Shaxsiy ma'lumotlarni qayta ishlashga rozilik | 1 |
| Tadqiqotda ixtiyoriy ishtirok roziligi | 5 |
| Voyaga yetmaganlar tasviri uchun ota-ona roziligi | 3 |
| Mualliflik huquqi va kontent topshirish qoidalari | 3 |
| To'lov va pul qaytarish shartlari | 6 |

## 8. Tahdidlar modeli (asosiy)

| Tahdid | Ehtimol | Oqibat | Chora |
|---|---|---|---|
| Admin hisobini egallash | O'rta | Juda yuqori | 2FA, qisqa seans, audit, yangi qurilma signali |
| Boshqa talaba ma'lumotini ko'rish | O'rta | Yuqori | RLS, rol testlari |
| Tech Admin orqali shaxsiy ma'lumot sizishi | Past | Yuqori | Niqoblash, vaqtinchalik ruxsat, audit |
| Maxfiy kalitni ochiq repozitoriyga commit qilish | O'rta | Juda yuqori | Kalit skaneri, kalitni darhol almashtirish tartibi |
| AI orqali shaxsiy ma'lumot chet elga chiqishi | O'rta | Yuqori | §5 |
| Soxta hisoblar | O'rta | O'rta | Admin tasdig'i, yagona telefon |
| Ma'lumot yo'qolishi | Past | Juda yuqori | [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md) |
