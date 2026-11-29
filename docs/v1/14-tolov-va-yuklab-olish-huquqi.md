> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [PAYMENT_ARCHITECTURE.md](../PAYMENT_ARCHITECTURE.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 14. To'lov va yuklab olish huquqi

## 1. Hozirgi holat

Haqiqiy to'lov o'chirilgan, chunki rasmiy merchant maqomi yo'q (D-11). Tizim to'liq loyihalanadi va **test provayderi** bilan quriladi (D-12). Maqom olingach, Click yoki Payme adapteri qo'shiladi va sozlamadan yoqiladi; qolgan kod o'zgarmaydi.

| Sozlama | Hozirgi qiymat | Ma'nosi |
|---|---|---|
| `payments_enabled` | `false` | Barcha yuklab olishlar bepul, lekin qayd qilinadi |
| `payments_provider` | `test` | Haqiqiy pul harakati yo'q |
| `project_price_uzs` | `10000` | Pullik fayl narxi **[T]** |

## 2. Ikki alohida tushuncha

Tizim **to'lov** va **huquq**ni ajratadi.

- **Buyurtma va to'lov** — pul qanday o'tgani.
- **Yuklab olish huquqi** — foydalanuvchi faylni olishi mumkinmi.

Fayl berishda faqat huquq tekshiriladi. Huquq qayerdan kelgani (to'lov, mualliflik, Admin bergani) farq qilmaydi. Shu ajratish tufayli to'lov o'chiq paytida ham, yoqilganda ham bir xil kod ishlaydi.

## 3. Biznes qoidalari

| № | Qoida | Holat |
|---|---|---|
| 1 | Pullik loyiha faylini yuklab olish 10 000 so'm | [T] |
| 2 | Pul Admin merchant hisobiga tushadi | [T] |
| 3 | Loyiha bepul yoki pullik bo'ladi. Muallif taklif qiladi, Admin tasdiqlashda yakuniy belgilaydi | [C] |
| 4 | Narx barcha pullik loyihalar uchun bir xil; Admin sozlamadan o'zgartiradi. O'zgarish eski buyurtmalarga ta'sir qilmaydi | [C] |
| 5 | To'lov bir loyiha uchun; uning barcha fayllari va keyingi versiyalarini qamraydi | [C] |
| 6 | Bir marta to'lov doimiy huquq beradi | [C] |
| 7 | Egasi va hissadorlar o'z loyihasini bepul yuklaydi | [C] |
| 8 | Hissadorlarga daromad ulushi yo'q | [C] |
| 9 | Loyiha tavsifi va fayllar ro'yxati hammaga bepul ko'rinadi | [C] |
| 10 | O'quv kontenti (darslar, testlar, resurslar) har doim bepul; faqat loyiha fayllari pullik bo'lishi mumkin | [C] |
| 11 | Raqamli mahsulot uchun pul qaytarilmaydi; istisno: ikki marta yechilgan to'lov yoki texnik nosozlik. Qaytarishni Admin qo'lda bajaradi | [C] |
| 12 | Admin istalgan foydalanuvchiga qo'lda huquq bera oladi yoki olib tashlay oladi (sababi bilan) | [C] |

10-qoida muhim: tadqiqot ishtirokchilarining o'qishi pulga bog'liq bo'lmasligi kerak, aks holda to'lay olmaganlar natijasi buziladi.

## 4. Huquq manbalari

| Manba (`source`) | Qachon beriladi |
|---|---|
| `owner` | Loyiha egasiga avtomatik |
| `contributor` | Hissadorga a'zo bo'lganda |
| `free` | Bepul loyihani birinchi marta yuklaganda |
| `free_period` | `payments_enabled` o'chiq paytida pullik loyihani yuklaganda |
| `purchase` | To'lov tasdiqlanganda |
| `admin_grant` | Admin qo'lda berganda |

`free_period` huquqi to'lov yoqilgandan keyin ham saqlanadi: foydalanuvchi olgan narsasidan mahrum qilinmaydi. **[C]**

## 5. Buyurtma holatlari

```
created → pending → paid
             ↓        ↓
          failed   refunded
             ↓
         cancelled
```

| Holat | Ma'nosi |
|---|---|
| `created` | Buyurtma yaratildi, foydalanuvchi hali provayderga o'tmadi |
| `pending` | Provayder to'lovni boshladi |
| `paid` | To'lov tasdiqlandi; huquq berildi |
| `failed` | To'lov o'tmadi |
| `cancelled` | Foydalanuvchi yoki muddat bekor qildi |
| `refunded` | Pul qaytarildi; huquq olib tashlandi |

Holat faqat ruxsat etilgan yo'nalishda o'zgaradi. `paid` holatiga faqat server tomonidagi tasdiq o'tkazadi.

## 6. To'lov oqimi

1. Foydalanuvchi pullik loyihada "Yuklab olish" ni bosadi.
2. Server tekshiradi: huquq bormi. Bo'lsa, 8-qadamga o'tadi.
3. Server buyurtma yaratadi (`created`) va provayderning to'lov sahifasi manzilini qaytaradi.
4. Foydalanuvchi provayder sahifasida to'laydi. **Karta ma'lumoti PILLA ga kelmaydi.** **[T]**
5. Provayder serverga so'rov yuboradi (`/webhooks/payments/:provider`).
6. Server imzoni, buyurtmani va summani tekshiradi; holatni `paid` qiladi; huquq beradi. **[T]**
7. Foydalanuvchi saytga qaytadi; sahifa buyurtma holatini serverdan so'raydi.
8. Server 5 daqiqalik yuklab olish havolasini beradi va yuklab olishni qayd etadi.

Foydalanuvchi brauzeridan kelgan "to'lov o'tdi" degan ma'lumotga hech qachon ishonilmaydi.

## 7. Server tomonidagi tekshiruvlar

| Tekshiruv | Maqsad |
|---|---|
| Imzo yoki avtorizatsiya | So'rov haqiqatan provayderdan |
| Buyurtma mavjud va holati mos | Noma'lum yoki yopilgan buyurtma rad etiladi |
| Summa buyurtmadagi bilan teng | Kam to'lab huquq olishning oldi olinadi |
| Takrorlanmaslik | Bir tranzaksiya ikki marta ishlanmaydi |
| Xom so'rovni saqlash | Nizo bo'lsa isbot bor |
| Solishtirish vazifasi | Har kecha `pending` buyurtmalar provayderdan qayta so'raladi |

## 8. Provayder qatlami

Barcha provayderlar bitta interfeysni bajaradi:

| Amal | Vazifa |
|---|---|
| `createInvoice` | To'lov manzilini yaratish |
| `handleCallback` | Provayder so'rovini tekshirish va natijaga aylantirish |
| `checkStatus` | Buyurtma holatini provayderdan so'rash |
| `refund` | Pulni qaytarish (provayder qo'llasa) |

| Provayder | Holat | Izoh |
|---|---|---|
| `test` | F5 da quriladi | To'lov sahifasini taqlid qiladi; "muvaffaqiyatli", "xato", "bekor" tugmalari; faqat sinov muhitida va `payments_provider=test` bo'lganda |
| `payme` | K | Merchant API; summa tiyinda |
| `click` | K | Tayyorlash va yakunlash ikki bosqichi; imzo tekshiruvi |

Test provayderi ishchi muhitda haqiqiy huquq bera olmaydi: `payments_enabled=true` va `payments_provider=test` birga bo'lishi taqiqlanadi.

## 9. Fayl berish

1. So'rov: `POST /projects/:id/files/:fileId/download`.
2. Tekshiruv: hisob faol; loyiha nashr qilingan; faol huquq bor.
3. Huquq yo'q va loyiha bepul yoki to'lov o'chiq bo'lsa: huquq yaratiladi (`free` yoki `free_period`).
4. Huquq yo'q va loyiha pullik bo'lsa: buyurtma oqimi boshlanadi.
5. `downloads` ga yozuv qo'shiladi.
6. 5 daqiqalik imzolangan manzil qaytariladi.

Havola boshqa odamga berilsa, 5 daqiqadan keyin ishlamaydi. Yuklab olish havolasini so'rash daqiqasiga 10 marta bilan cheklangan.

## 10. Admin hisobotlari

| Hisobot | Tarkibi |
|---|---|
| Buyurtmalar | Holat, summa, provayder, foydalanuvchi, loyiha, vaqt |
| Tushum | Davr bo'yicha jami; loyihalar bo'yicha |
| Yuklab olishlar | Loyiha, fayl, foydalanuvchi, vaqt, huquq manbai |
| Solishtirish | Provayder ma'lumoti bilan farq qilgan buyurtmalar |

To'lov o'chiq paytida "Yuklab olishlar" hisoboti to'liq ishlaydi: qaysi loyihaga qancha qiziqish borligini ko'rsatadi.

## 11. Haqiqiy to'lovni yoqishdan oldin **[?]** O-08

| № | Ish | Kim |
|---|---|---|
| 1 | YaTT yoki yuridik shaxs maqomini olish | Mijoz |
| 2 | Click yoki Payme bilan merchant shartnomasi | Mijoz |
| 3 | Fiskal chek talablarini provayderdan aniqlash (xizmat kodi va h.k.) | Mijoz, dasturchi |
| 4 | Ommaviy oferta va pul qaytarish qoidalari matni | Mijoz, huquqshunos |
| 5 | Loyiha mualliflari bilan tarqatish shartlarini yakunlash | Mijoz, huquqshunos |
| 6 | Provayder adapterini yozish va sinov muhitida tekshirish | Dasturchi |
| 7 | Kichik summada haqiqiy sinov to'lovi | Dasturchi, mijoz |
| 8 | `payments_enabled` ni yoqish | Admin |

## 12. Xavflar

| Xavf | Izoh | Chora |
|---|---|---|
| Mualliflik huquqi | Talaba ishini sotish uchun uning aniq roziligi kerak | Yuklashda tarqatish shartlariga rozilik; hissadorlar ham rozi bo'lishi kerak |
| Tadqiqot etikasi | Ishtirokchilardan pul olish natijaga ta'sir qilishi mumkin | O'quv kontenti doim bepul (10-qoida) |
| Soliq va hisobot | Tushum rasmiy daromad | Mijoz hisobchisi bilan |
| Nizolar | "To'ladim, ololmadim" | Xom so'rovlar saqlanadi; Admin qo'lda huquq beradi |
