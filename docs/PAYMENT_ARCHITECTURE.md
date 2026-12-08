# To'lov arxitekturasi

Holat: loyiha (Phase 6). Merchant ma'lumoti yo'q (Q-06): tizim test provayderi bilan quriladi; ishchi muhitda soxta muvaffaqiyatli to'lov bo'lmaydi.

## 1. Qoidalar (CONFIRMED)

| Qoida |
|---|
| Loyiha yuklash va ko'rish bepul |
| Ruxsat etilgan loyihani yuklab olish: 10 000 so'm |
| Tushum to'liq platforma (Admin) hisobiga; mualliflarga to'lov yo'q |
| Karta ma'lumoti PILLA'da saqlanmaydi |
| Yuklab olish faqat serverda tasdiqlangan to'lovdan keyin |
| To'lov tarixi, Admin solishtirish vositalari, pul qaytarish siyosati |

Tavsiya (PROPOSED): bir marta to'lov shu loyihaga doimiy huquq beradi; muallif va hammualliflar o'z loyihasini bepul yuklaydi; Admin sababi bilan qo'lda huquq beradi.

## 2. Model

To'lov va huquq alohida: fayl berishda faqat **huquq** (`entitlements`) tekshiriladi.

| Jadval | Vazifa |
|---|---|
| `orders` | Buyurtma: foydalanuvchi, loyiha, summa, provayder, holat, `idempotency_key` |
| `payment_transactions` | Provayder so'rov va javoblari, imzo natijasi (faqat qo'shiladi) |
| `entitlements` | Yuklab olish huquqi: manba (purchase, owner, admin_grant) |
| `downloads` | Har bir yuklab olish (faqat qo'shiladi) |
| `refunds` | Qaytarishlar va sababi |

Buyurtma holatlari: `created → pending → paid`; `pending → failed / cancelled`; `paid → refunded`. `paid` ga faqat server tomonidagi tasdiq o'tkazadi.

## 3. Oqim

1. Talaba "Yuklab olish" ni bosadi; huquq bo'lsa 6-qadamga.
2. Server buyurtma yaratadi va provayder to'lov sahifasi manzilini qaytaradi.
3. Talaba Click yoki Payme sahifasida to'laydi (karta PILLA'ga kelmaydi).
4. Provayder `/api/payments/callback/:provider` ga so'rov yuboradi.
5. Server: imzo → buyurtma → summa → takrorlanmaslik → `paid` → huquq. Xom so'rov saqlanadi.
6. Server 5 daqiqalik imzolangan yuklab olish havolasini beradi va yuklab olishni yozadi.

Brauzerdan kelgan "to'lov o'tdi" ma'lumotiga ishonilmaydi.

## 4. Provayder qatlami

| Amal | Vazifa |
|---|---|
| `createInvoice` | To'lov manzili |
| `handleCallback` | So'rovni tekshirish va natijaga aylantirish |
| `checkStatus` | Holatni provayderdan so'rash (tungi solishtirish) |
| `refund` | Qaytarish (provayder qo'llasa) |

| Provayder | Holat |
|---|---|
| `test` | Faqat lokal va sinov muhitida; ishchi muhitda yoqib bo'lmaydi |
| `click` | Merchant kelgach |
| `payme` | Merchant kelgach |
| `card` | Karta orqali qo'lda to'lov: foydalanuvchi chek yuklaydi, AI faqat dastlabki tekshiradi, Admin bankda tekshirib tasdiqlaydi ([payments/CARD-RECEIPT-PAYMENTS.md](payments/CARD-RECEIPT-PAYMENTS.md)). Ikki qulf: server muhitidagi karta + bazadagi `card_payments_enabled` |

## 5. Ishonchlilik

- Takroriy qaytuv: `(provider, provider_txn_id)` yagona; bir xil so'rov bir xil natija beradi.
- `Idempotency-Key`: ikki marta bosish ikki buyurtma yaratmaydi.
- Tungi solishtirish: `pending` buyurtmalar provayderdan qayta so'raladi.
- Admin paneli: tushum, buyurtmalar, farqlar, qo'lda huquq, qaytarish.

## 6. Haqiqiy to'lovni yoqishdan oldin

Merchant shartnomasi (YaTT yoki yuridik shaxs), fiskal chek talablari, ommaviy oferta va qaytarish shartlari (huquqshunos), mualliflar bilan litsenziya shartlari, sinov muhitida haqiqiy kichik to'lov, keyin `payments_enabled`.

## 7. Amalga oshirilgan holat (L-2, 2026-12-05)

Batafsil: [modules/project-learning/README.md](modules/project-learning/README.md). Jadval nomlari loyihadagidan farq qiladi:

| Loyihada | Amalda |
|---|---|
| `orders` | `pj_orders` |
| `payment_transactions` | `pj_payment_events` |
| `entitlements` | `pj_entitlements` |
| `downloads` | `pj_downloads` |

Qaytarish alohida jadvalda emas: buyurtmaning `refunded` holati va huquqning `revoked_at` maydoni orqali.

| Qism | Holat |
|---|---|
| Buyurtma, takrorlanish kaliti, bitta ochiq buyurtma, bitta faol huquq, `(provider, provider_txn_id)` yagona, summa va provayder tekshiruvi, rad etilgan urinishlar jurnali | Bor (baza testlari) |
| Yuklab olish faqat huquq bilan (402), har bir yuklab olish yoziladi | Bor |
| Sinov provayderi | Faqat lokal: `PAYMENTS_TEST_MODE=on` + lokal Supabase + bazadagi `payments_test_mode` (faqat `service_role`). Hamma joyda «SINOV REJIMI» deb belgilanadi, haqiqiy daromadga qo'shilmaydi |
| Click, Payme | **Ulanmagan** (B-09). Bazada `pj_payment_confirm` tayyor; hisob-faktura, webhook imzosi va holat so'rash adapterlari kalitlar kelgach yoziladi |
| Admin | To'lov statistikasi (haqiqiy va sinov alohida) va so'nggi buyurtmalar. Qaytarish — faqat server funksiyasi (interfeys yo'q). Tungi solishtirish yo'q |
| 5 daqiqalik imzolangan havola | Ishlatilmagan: fayl har so'rovda huquq tekshirilgandan keyin server orqali oqim sifatida beriladi (havola tarqalib ketmaydi) |

## 8. Karta orqali qo'lda to'lov (2026-12-08, `feat/manual-card-payments`)

Provayder emas, qo'lda tasdiqlash yo'li: PILLA pul yechmaydi va bank hisobiga ulanmaydi. Buyurtma yana `pj_orders` da
(`provider = 'card'`), tasdiq yana `private.pj_apply_payment` orqali — summa, takroriy tranzaksiya va huquq qoidalari
boshqa provayderlar bilan bir xil. Chek `pj_card_receipts` jadvalida va yopiq `payment-receipts` omborida. Yakuniy qaror
faqat `payments.manage` ruxsatli Administratorda; AI chekni faqat «Administrator tekshiruvida» holatiga o'tkaza oladi.
Batafsil: [payments/CARD-RECEIPT-PAYMENTS.md](payments/CARD-RECEIPT-PAYMENTS.md).
