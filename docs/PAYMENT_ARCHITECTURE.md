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

## 5. Ishonchlilik

- Takroriy qaytuv: `(provider, provider_txn_id)` yagona; bir xil so'rov bir xil natija beradi.
- `Idempotency-Key`: ikki marta bosish ikki buyurtma yaratmaydi.
- Tungi solishtirish: `pending` buyurtmalar provayderdan qayta so'raladi.
- Admin paneli: tushum, buyurtmalar, farqlar, qo'lda huquq, qaytarish.

## 6. Haqiqiy to'lovni yoqishdan oldin

Merchant shartnomasi (YaTT yoki yuridik shaxs), fiskal chek talablari, ommaviy oferta va qaytarish shartlari (huquqshunos), mualliflar bilan litsenziya shartlari, sinov muhitida haqiqiy kichik to'lov, keyin `payments_enabled`.
