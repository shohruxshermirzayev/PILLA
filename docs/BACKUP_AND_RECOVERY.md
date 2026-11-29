# Zaxira va tiklash

Holat: **rejalashtirilgan.** Server tanlangach (Q-01) sozlanadi va birinchi tiklash sinovi bajariladi. Dissertatsiya ma'lumoti qayta to'planmaydi, shuning uchun bu qism ishga tushirishdan oldin majburiy.

## 1. Maqsadlar

| Ko'rsatkich | Maqsad |
|---|---|
| Yo'qotilishi mumkin bo'lgan ma'lumot (RPO) | ≤ 24 soat; muhim ma'lumot uchun ≤ 1 soat |
| Tiklash vaqti (RTO) | ≤ 4 soat |

## 2. Nima, qanday, qachon ("3-2-1": 3 nusxa, 2 xil joy, 1 tasi boshqa binoda)

| Nima | Qanday | Qachon | Qayerda |
|---|---|---|---|
| PostgreSQL to'liq nusxa | `pg_dump`, siqilgan, shifrlangan | Har kecha | Serverda + alohida joyda |
| PostgreSQL uzluksiz jurnal (WAL) | WAL arxivi | Uzluksiz | Alohida joyda |
| Storage fayllari | Ko'zgu nusxa | Har kecha | Alohida joyda |
| Sozlamalar (`.env`, compose) | Shifrlangan nusxa | O'zgarganda | Admin va dasturchida |

Saqlash: 7 kunlik, 4 haftalik, 12 oylik. Shifrlash kaliti serverda emas.

Alohida joy O'zbekiston hududida bo'lishi kerak (D-26).

## 3. Tiklash sinovi

- **Oylik:** oxirgi zaxira alohida joyda tiklanadi; asosiy jadvallardagi qatorlar soni va bir nechta fayl solishtiriladi; natija Tech Admin panelida.
- **Choraklik:** yangi serverga to'liq ko'chirish mashqi.
- Sinov aynan yozma yo'riqnoma bo'yicha bajariladi; yo'riqnoma natijaga qarab tuzatiladi.

## 4. Hodisalar

| Hodisa | Harakat |
|---|---|
| Xizmat to'xtadi | Avtomatik qayta ishga tushish; bo'lmasa qo'lda |
| Noto'g'ri deploy | Oldingi tasvirga qaytish |
| Ma'lumot buzildi | WAL bilan buzilishdan oldingi vaqtga tiklash |
| Server yo'qoldi | Yangi serverda to'liq tiklash |
| AI provayder ishlamaydi | Zaxira provayder; ikkalasi ham ishlamasa aniq xabar |

## 5. Kuzatuv

Zaxira muvaffaqiyatsiz bo'lsa yoki 26 soatdan beri bo'lmasa, disk 80% dan oshsa — Admin va Tech Admin'ga signal.
