> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md), [BACKUP_AND_RECOVERY.md](../BACKUP_AND_RECOVERY.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 17. Deploy, zaxira va xizmat ko'rsatish

## 1. Hosting

Hosting hali aniq emas (O-04, D-10). O'rnatma ikkala variantda bir xil ishlaydi.

| | Universitet serveri | Pullik VPS (O'zbekistonda) |
|---|---|---|
| Narx | Bepul | Oylik to'lov |
| Nazorat | Universitet IT bo'limiga bog'liq | To'liq |
| Kirish | VPN yoki ruxsat talab qilishi mumkin | To'g'ridan-to'g'ri SSH |
| Barqarorlik | Elektr va tarmoqqa bog'liq; aniqlash kerak | Provayder kafolati |
| Zaxira | O'zimiz tashkil qilamiz | O'zimiz; ba'zan provayder surati ham bor |
| Xavf | Ruxsat o'zgarishi, mas'ul xodim almashishi | To'lov uzilsa xizmat to'xtaydi |

### Universitetga beriladigan savollar

| № | Savol | Nega kerak |
|---|---|---|
| 1 | Ubuntu LTS serveri va Docker o'rnatishga ruxsat bormi? | Butun tizim Docker da ishlaydi |
| 2 | SSH orqali kirish qanday beriladi? | Deploy va xizmat |
| 3 | Resurslar: kamida 4 yadro, 8 GB xotira, 100 GB SSD bormi? | [09-hujjat](09-texnik-arxitektura.md) §9 |
| 4 | Doimiy tashqi IP va 80, 443 portlar ochiqmi? | Sayt internetdan ochilishi uchun |
| 5 | Domen yoki subdomen beriladimi (masalan `pilla.namdu.uz`)? | HTTPS va havolalar |
| 6 | Serverdan internetga chiqish ochiqmi (Telegram, sertifikat xizmati)? | Bot va HTTPS |
| 7 | Zaxira nusxalarni serverdan tashqariga ko'chirish mumkinmi? | Ma'lumot xavfsizligi |
| 8 | Elektr va internet uzilishi qanchalik tez-tez bo'ladi; kim mas'ul? | Ishlash vaqti |
| 9 | Texnik ishlar oldindan xabar qilinadimi? | Rejalashtirish |
| 10 | Server boshqa tizimlar bilan bo'lishiladimi? | Xavfsizlik va resurs |

1, 2, 4 yoki 7 ga javob "yo'q" bo'lsa, VPS tanlanadi.

## 2. O'rnatma tarkibi

Docker Compose xizmatlari:

| Xizmat | Vazifa | Ma'lumot saqlaydi |
|---|---|---|
| `caddy` | HTTPS, yo'naltirish | Sertifikatlar |
| `web` | Next.js | Yo'q |
| `api` | NestJS API va WebSocket | Yo'q |
| `worker` | Fon vazifalari, Telegram-bot | Yo'q |
| `postgres` | Ma'lumotlar bazasi | **Ha** |
| `redis` | Kesh, navbat | Qisman (yo'qolsa tiklanadi) |
| `minio` | Fayllar | **Ha** |
| `clamav` | Virus tekshiruvi | Yo'q |
| `backup` | Zaxira vazifalari | Yo'q |

Faqat `postgres` va `minio` almashtirib bo'lmaydigan ma'lumot saqlaydi; zaxira shu ikkisiga qaratilgan.

Maxfiy kalitlar (baza paroli, bot tokeni, seans kaliti) serverdagi `.env` faylida, repozitoriyda emas. Fayl nusxasi shifrlangan holda mijoz va dasturchida saqlanadi.

## 3. Deploy jarayoni

```
kod o'zgarishi → avtomatik testlar → Docker tasvirlari → sinov muhiti → mijoz tekshiruvi → ishchi muhit
```

1. Har bir o'zgarish alohida tarmoqda; asosiy tarmoqqa faqat testlar o'tgach qo'shiladi.
2. Asosiy tarmoqdan Docker tasvirlari yig'iladi va versiya belgisi oladi.
3. Tasvir avval sinov muhitiga chiqadi.
4. Mijoz tasdiqlagach, o'sha tasvir ishchi muhitga chiqadi.
5. Ishchi muhitga chiqishdan oldin baza zaxirasi olinadi.
6. Baza migratsiyalari orqaga mos yoziladi; xato bo'lsa oldingi tasvirga qaytiladi.

Universitet serveriga tashqaridan avtomatik kirish bo'lmasa, deploy serverning o'zida bitta buyruq bilan bajariladi (`infra/scripts/deploy.sh`).

Chiqish vaqti: foydalanuvchilar kam bo'lgan payt (kechasi). Faol baholash oynasi paytida chiqish qilinmaydi.

## 4. Zaxira nusxa

Dissertatsiya ma'lumoti qayta to'plab bo'lmaydigan ma'lumot. Shuning uchun zaxira "3-2-1" qoidasi bo'yicha: uch nusxa, ikki xil joyda, bittasi boshqa binoda.

| Nima | Qanday | Qanchalik tez-tez | Qayerda |
|---|---|---|---|
| Baza: to'liq nusxa | `pg_dump`, siqilgan, shifrlangan | Har kecha | Serverda va tashqi joyda |
| Baza: uzluksiz jurnal | WAL arxivi | Uzluksiz | Serverda va tashqi joyda |
| Fayllar | MinIO ko'zgusi | Har kecha | Tashqi joyda |
| Sozlamalar | `.env`, Caddy sozlamasi | O'zgarganda | Shifrlangan, mijoz va dasturchida |

**Tashqi joy** variantlari (biri tanlanadi): O'zbekistondagi ikkinchi server yoki ombor; mijozda saqlanadigan shifrlangan tashqi disk (haftalik qo'lda nusxa). **[?]** O-04 bilan birga hal qilinadi.

**Saqlash muddati:** 7 ta kunlik, 4 ta haftalik, 12 ta oylik nusxa.

**Shifrlash:** barcha zaxiralar shifrlangan; kalit mijoz va dasturchida, serverda emas.

**Maqsadlar:**

| Ko'rsatkich | Maqsad |
|---|---|
| Eng ko'p yo'qotiladigan ma'lumot | 24 soat (uzluksiz jurnal bilan 1 soatgacha) |
| Tiklash vaqti | 4 soat |

## 5. Tiklash

Tekshirilmagan zaxira zaxira emas.

- **Oylik tiklash sinovi:** oxirgi zaxira alohida joyda tiklanadi; baza ochiladi; asosiy jadvallardagi qatorlar soni solishtiriladi. Natija Admin panelidagi "Tizim holati"da ko'rinadi.
- **Tiklash yo'riqnomasi** qadam-baqadam yozilgan va sinovda aynan shu yo'riqnoma ishlatiladi.
- **Yangi serverga to'liq ko'chirish** yo'riqnomasi: server ishdan chiqsa yoki hosting almashsa.

| Hodisa | Harakat |
|---|---|
| Xizmat to'xtadi | Avtomatik qayta ishga tushadi; bo'lmasa qo'lda |
| Noto'g'ri chiqish | Oldingi tasvirga qaytish |
| Ma'lumot buzildi | Uzluksiz jurnal bilan buzilishdan oldingi vaqtga tiklash |
| Server yo'qoldi | Yangi serverda zaxiradan to'liq tiklash |
| Tasodifiy o'chirish | Yumshoq o'chirilganini qaytarish; bo'lmasa zaxiradan |

## 6. Kuzatuv va ogohlantirish

| Nima kuzatiladi | Ogohlantirish |
|---|---|
| Sayt ochilishi | 2 daqiqa ochilmasa |
| Xizmatlar holati | Biror xizmat to'xtasa |
| Disk | 80% dan oshsa |
| Xotira va protsessor | Uzoq vaqt yuqori bo'lsa |
| Zaxira | Muvaffaqiyatsiz bo'lsa yoki 26 soatdan beri bo'lmasa |
| Xatolar | Yangi xato turi yoki keskin o'sish |
| Fon vazifalari | Navbat to'planib qolsa |
| HTTPS sertifikati | Muddati 14 kundan kam qolsa |
| Telegram-bot | Javob bermasa |

Ogohlantirishlar dasturchi va Adminga Telegram orqali boradi. Sayt ochilishini tashqaridan kuzatish uchun serverdan tashqaridagi bepul kuzatuv xizmati yoki ikkinchi server kerak, chunki o'chgan server o'zi haqida xabar bera olmaydi.

## 7. Xizmat ko'rsatish jadvali

| Ish | Qanchalik tez-tez |
|---|---|
| Ogohlantirishlarni ko'rish | Kelganda |
| Xatolar ro'yxatini ko'rish | Haftada |
| Operatsion tizim xavfsizlik yangilanishlari | Haftada (avtomatik) |
| Bog'liqliklar zaifligini tekshirish | Haftada (avtomatik) |
| Bog'liqliklarni yangilash | Oyda |
| Tiklash sinovi | Oyda |
| Disk va baza hajmini ko'rish | Oyda |
| PostgreSQL, Redis, MinIO kichik yangilanishlari | Chorakda |
| Kirish huquqlari va kalitlarni ko'zdan kechirish | Chorakda |
| Katta versiya yangilanishlari | Yilda, rejali |

## 8. Xavfsizlik sozlamalari

- SSH faqat kalit bilan; parol bilan kirish o'chirilgan; `root` bilan to'g'ridan-to'g'ri kirish yo'q.
- Tashqaridan faqat 80, 443 va SSH porti ochiq; baza, Redis va MinIO tashqaridan ko'rinmaydi.
- Takroriy muvaffaqiyatsiz SSH urinishlari bloklanadi.
- Har bir xizmat o'z cheklangan foydalanuvchisi bilan ishlaydi.
- Baza foydalanuvchisi faqat qo'shiladigan jadvallarda yangilash va o'chirish huquqiga ega emas.

## 9. Topshirish hujjatlari

Loyiha bitta dasturchiga bog'lanib qolmasligi uchun quyidagilar yoziladi va yangilab turiladi:

| Hujjat | Mazmuni |
|---|---|
| O'rnatish yo'riqnomasi | Bo'sh serverdan ishlaydigan tizimgacha |
| Deploy yo'riqnomasi | Yangi versiyani chiqarish va orqaga qaytarish |
| Tiklash yo'riqnomasi | Zaxiradan tiklash |
| Hodisalar yo'riqnomasi | Tez-tez uchraydigan nosozliklar va yechimi |
| Admin qo'llanmasi | Panel bilan ishlash (mijoz uchun, o'zbek tilida) |
| Kirishlar ro'yxati | Qaysi hisob va kalit qayerda; kimda bor |

## 10. Xarajat moddalari

Aniq narxlar tanlangan provayderga bog'liq; bu yerda faqat moddalar.

| Modda | Majburiymi | Izoh |
|---|---|---|
| Domen | Ha | Yillik; universitet subdomeni bo'lsa bepul |
| Server | Universitet bermasa | Oylik |
| Tashqi zaxira joyi | Ha | Ikkinchi ombor yoki tashqi disk |
| HTTPS sertifikati | Yo'q | Bepul (avtomatik) |
| Telegram-bot | Yo'q | Bepul |
| SMS | Yo'q | O'chirilgan (D-05) |
| To'lov provayderi | Yo'q | Yoqilganda tranzaksiyadan foiz |
