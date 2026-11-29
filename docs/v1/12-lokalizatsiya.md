> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [LOCALIZATION_AND_ACCESSIBILITY.md](../LOCALIZATION_AND_ACCESSIBILITY.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 12. Lokalizatsiya

## 1. Tillar

| Kod | Til | Yozuv | Holat |
|---|---|---|---|
| `uz` | O'zbek | Lotin | Standart til **[T]** |
| `ru` | Rus | Kirill | **[T]** |
| `en` | Ingliz | Lotin | **[T]** |

O'zbek kirill yozuvi qo'llanmaydi (D-04). Tuzilma keyin `uz-Cyrl` qo'shishga imkon beradi.

## 2. Ikki xil matn

Tarjima qilinadigan matn ikki turga bo'linadi va ular turlicha boshqariladi.

| Tur | Misol | Qayerda saqlanadi | Kim tarjima qiladi |
|---|---|---|---|
| Interfeys matni | Tugmalar, menyu, xatolar, bildirishnoma shablonlari | Kod bilan birga, tarjima fayllarida | Dasturchi (Claude bilan), mijoz tekshiradi |
| Kontent | Darslar, savollar, resurslar, e'lonlar | Ma'lumotlar bazasida, ko'p tilli maydonlarda | Mijoz, Admin panelida |

## 3. Interfeys matni **[T]**

Uch til **har bir** sahifani qamraydi. Tekshiruv ro'yxati:

| Soha | Qamrov |
|---|---|
| Navigatsiya | Menyu, yorliqlar, yo'l ko'rsatkichi |
| Formalar | Yorliqlar, yordamchi matn, namuna matn |
| Tekshiruv xabarlari | Har bir maydon xatosi |
| Xato xabarlari | Server xato kodlari, tarmoq xatolari, "topilmadi" sahifalari |
| Bildirishnomalar | Sayt ichidagi va Telegram xabarlari |
| Chat | Interfeys, holatlar, tizim xabarlari |
| Admin paneli | To'liq |
| Mentor paneli | To'liq |
| Hisobotlar | Sarlavhalar, ustun nomlari, diagramma yozuvlari |
| Bo'sh holatlar | Har bir ro'yxat |
| Dialoglar | Tasdiqlash, ogohlantirish |
| Tizim xabarlari | Telegram-bot, sertifikat, PDF hujjatlar |
| Huquqiy hujjatlar | Shartlar, maxfiylik, rozilik |

### Texnik qoidalar

- Kodda qattiq yozilgan matn bo'lmaydi; buni avtomatik tekshiruv nazorat qiladi.
- Kalitlar nomlar fazosiga bo'lingan: `auth.login.title`, `errors.auth.invalid_credentials`.
- Format: ICU MessageFormat. Sabab: rus tilida ko'plik shakllari uchta ("1 урок", "2 урока", "5 уроков"); o'zbek tilida ko'plik sonda o'zgarmaydi ("5 ta dars").
- Server xato **matnini** emas, **kodini** qaytaradi; matn interfeysda tanlangan tilda ko'rsatiladi.
- Bildirishnomalar bazada tur va parametrlar ko'rinishida saqlanadi va ko'rsatish paytida tarjima qilinadi. Foydalanuvchi tilni o'zgartirsa, eski bildirishnomalar ham yangi tilda ko'rinadi.
- Biror kalit tarjimasi yo'q bo'lsa, yig'ish (build) to'xtaydi. Yarim tarjima qilingan sahifa ishchi muhitga chiqmaydi.

## 4. Kontent **[C]**

- Har bir kontent maydoni ko'p tilli: `{"uz": "...", "ru": "...", "en": "..."}`.
- **O'zbekcha majburiy**, rus va ingliz ixtiyoriy (O-13).
- Tarjima yo'q bo'lsa, o'zbekcha matn ko'rsatiladi va kichik belgi turadi: "Bu material faqat o'zbek tilida".
- Lingvistika moduli o'zbek tilini o'rgatadi, shuning uchun uning **mazmuni** (harflar, so'zlar, matnlar) har doim o'zbekcha. Faqat tushuntirish va ko'rsatmalar tarjima qilinishi mumkin.
- Admin panelida "Tarjima holati" sahifasi qaysi darslarda tarjima yo'qligini ko'rsatadi.
- Foydalanuvchi yozgan matn (loyiha tavsifi, izoh, kundalik) tarjima qilinmaydi.

## 5. Til tanlash

| Holat | Qoida |
|---|---|
| Birinchi tashrif | Brauzer tili; mos kelmasa o'zbek |
| Manzil | Til prefiksi: `/uz/...`, `/ru/...`, `/en/...` |
| Kirgan foydalanuvchi | Hisobdagi til; qurilmalar orasida saqlanadi |
| Til almashtirgich | Har bir sahifada, yuqori panelda; foydalanuvchi o'sha sahifada qoladi |
| Telegram-bot | Hisobdagi til; `/lang` bilan o'zgartiriladi |
| Sertifikat va PDF | O'zbek; ruscha va inglizcha nusxa ixtiyoriy |

## 6. O'zbek lotin yozuvi xususiyatlari

| Masala | Yechim |
|---|---|
| `oʻ` va `gʻ` belgisi | Saqlash va ko'rsatishda yagona belgi (`ʻ`, U+02BB). Kiritishda `'`, `` ` ``, `’`, `ʻ` hammasi qabul qilinadi va me'yorga keltiriladi |
| Tutuq belgisi (`ʼ`) | Alohida belgi (U+02BC); kiritishda oddiy apostrof ham qabul qilinadi |
| Qidiruv | Apostrof turlaridan qat'i nazar topadi; katta va kichik harf farqlanmaydi |
| Saralash | O'zbek lotin alifbosi tartibi: `oʻ`, `gʻ`, `sh`, `ch`, `ng` alohida harf |
| Username | Faqat ASCII; apostrof yo'q |
| Ism-familiya | Apostrof me'yorga keltiriladi, shunda bir odam ikki xil yozilmaydi |
| Imlo mashqlari | Javob me'yorga keltirib solishtiriladi ([06-hujjat](06-modullar-spetsifikatsiyasi.md) §4.4) |

## 7. Formatlar

| Narsa | `uz` | `ru` | `en` |
|---|---|---|---|
| Sana | 29.11.2026 | 29.11.2026 | 29 Nov 2026 |
| Vaqt | 14:30 | 14:30 | 14:30 |
| Son | 12 345,6 | 12 345,6 | 12,345.6 |
| Pul | 10 000 so'm | 10 000 сум | 10,000 UZS |
| Telefon | +998 90 123 45 67 | bir xil | bir xil |
| Hafta boshi | Dushanba | Dushanba | Dushanba |

Vaqt mintaqasi: Toshkent (UTC+5). Bazada UTC saqlanadi.

## 8. Tarjima jarayoni

1. Dasturchi yangi matnni uch tilda birga yozadi; bir tilda yozib, qolganini "keyin" qoldirish taqiqlangan.
2. O'zbek matni asosiy; rus va ingliz undan tarjima qilinadi.
3. Atamalar lug'ati yuritiladi ([01-hujjat](01-mahsulot-goyasi-va-qamrov.md) §11 asosida), shunda bir atama hamma joyda bir xil tarjima qilinadi.
4. Har bir fazaning oxirida mijoz uch tildagi matnni ko'rib chiqadi; pedagogik atamalar uning tasdig'idan o'tadi.
5. Avtomatik tekshiruvlar: yo'q kalitlar, ishlatilmagan kalitlar, parametrlari mos kelmagan tarjimalar.

### Atamalar lug'ati (boshlanishi)

| O'zbek | Rus | Ingliz |
|---|---|---|
| Bosqich | Этап | Stage |
| Kompetensiya | Компетенция | Competency |
| Diagnostika | Диагностика | Diagnostic |
| Urinish | Попытка | Attempt |
| Loyiha | Проект | Project |
| Hissador | Соавтор | Contributor |
| Amaliyot kundaligi | Дневник практики | Practice diary |
| Dars ishlanmasi | Разработка урока | Lesson plan |
| Fikr-mulohaza | Отзыв | Feedback |
| Mening yo'lim | Мой путь | My journey |

## 9. Maket va tarjima

- Rus va ingliz matni o'zbekchadan uzunroq yoki qisqaroq bo'ladi; komponentlar matn uzunligiga moslashadi, qat'iy kenglik berilmaydi.
- Tugma matni ikki qatorga tushishi mumkin; kesilmaydi.
- Sinovda soxta til ishlatiladi (har bir matn 40% uzaytirilgan), shunda sig'may qolgan joylar oldindan topiladi.
- Har bir asosiy sahifa uch tilda va ikki mavzuda ko'zdan kechiriladi.
