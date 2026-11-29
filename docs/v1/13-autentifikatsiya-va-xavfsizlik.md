> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [SECURITY_AND_PRIVACY.md](../SECURITY_AND_PRIVACY.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 13. Autentifikatsiya va xavfsizlik

## 1. Tamoyillar

1. Parolni hech kim ko'rmaydi: na Admin, na dasturchi, na loglar.
2. Har bir ruxsat serverda tekshiriladi.
3. Nozik amal iz qoldiradi (audit).
4. Kerak bo'lmagan shaxsiy ma'lumot yig'ilmaydi.
5. Tashqi xizmatning maxfiy kalitlari kodda saqlanmaydi.

## 2. Ro'yxatdan o'tish va tasdiqlash

### 2.1. Maydon qoidalari

| Maydon | Qoida |
|---|---|
| Username | 3–30 belgi; lotin harflari, raqam, `_`, `.`; harf bilan boshlanadi; harf farqsiz yagona; band nomlar (`admin`, `pilla`, `support` va h.k.) taqiqlangan |
| Parol | Kamida 8 belgi; eng ko'p tarqalgan parollar ro'yxatida bo'lmasligi kerak; username bilan bir xil bo'lmasligi kerak. Harf va belgi turi bo'yicha majburiy talab yo'q: uzunlik muhimroq **[C]** |
| Telefon | `+998` va 9 raqam; bo'shliq va chiziqlar olib tashlanadi; yagona |
| F.I.Sh. | Harflar, apostrof, chiziqcha; ortiqcha bo'shliqlar olib tashlanadi |

Parol `argon2id` bilan hashlanadi. **[C]**

### 2.2. Telegram orqali tasdiqlash **[C]**

1. Foydalanuvchi ro'yxatdan o'tadi; hisob `pending` holatida yaratiladi.
2. Sayt bir martalik token bilan havola beradi: `t.me/<bot>?start=<token>`. Token 15 daqiqa amal qiladi.
3. Foydalanuvchi botda "Raqamni ulashish" ni bosadi.
4. Bot tekshiradi: kontakt yuboruvchining o'ziga tegishlimi va raqam ro'yxatdagi raqamga tengmi.
5. Mos kelsa: hisob `active` bo'ladi, Telegram hisobi bog'lanadi.
6. Mos kelmasa: bot sababini aytadi; foydalanuvchi saytda raqamni tuzatadi.

Bir Telegram hisobi faqat bitta PILLA hisobiga bog'lanadi.

### 2.3. Qo'lda faollashtirish

Telegrami yo'q foydalanuvchi so'rov qoldiradi. Admin telefon orqali shaxsni aniqlab faollashtiradi. Amal audit jurnaliga yoziladi. Bu yo'l sozlamalardan o'chirilishi mumkin.

### 2.4. SMS

SMS adapteri kodda bor, lekin o'chirilgan va test rejimida (D-05). Test rejimida kod hech qayerga yuborilmaydi, faqat ishlab chiqish logida ko'rinadi. Provayder ulanganda kanal sozlamadan yoqiladi.

## 3. Kirish va seanslar

| Parametr | Qiymat **[C]** |
|---|---|
| Seans tokeni | Tasodifiy 256 bit; bazada faqat hashi |
| Cookie | `HttpOnly`, `Secure`, `SameSite=Lax` |
| Foydalanuvchi seansi | Faoliyatsiz 30 kun; eng ko'pi 90 kun |
| Admin seansi | Faoliyatsiz 2 soat; eng ko'pi 12 soat |
| Parol o'zgarsa | Barcha seanslar tugatiladi |
| Bloklansa | Barcha seanslar darhol tugatiladi |

Kirishda xato xabari umumiy: "Username yoki parol noto'g'ri". Qaysi biri xato ekani aytilmaydi.

Foydalanuvchi sozlamalarda faol seanslarini (qurilma, vaqt) ko'radi va tugatadi. Yangi qurilmadan kirilganda Telegram orqali xabar boradi.

## 4. Parolni tiklash

### 4.1. Telegram orqali

1. Foydalanuvchi username yoki telefonni kiritadi.
2. Sayt har doim bir xil javob beradi: "Agar hisob mavjud bo'lsa, kod yuborildi".
3. Bot 6 xonali kod yuboradi.
4. Foydalanuvchi kod va yangi parolni kiritadi.
5. Barcha seanslar tugatiladi; audit jurnaliga yoziladi; Telegram'ga xabar boradi.

### 4.2. Admin yordamida

1. Foydalanuvchi Admin bilan bog'lanadi.
2. Admin shaxsni aniqlaydi va panelda "Tiklash kodini yaratish" ni bosadi.
3. Tizim bir martalik kod ko'rsatadi; kod 30 daqiqa amal qiladi.
4. Admin kodni foydalanuvchiga aytadi.
5. Foydalanuvchi kod bilan yangi parolni **o'zi** o'rnatadi.

Admin parolni ko'rmaydi va o'rnatmaydi. Har bir bunday amal audit jurnalida turadi.

### 4.3. Kod qoidalari

| Parametr | Qiymat |
|---|---|
| Uzunlik | 6 raqam |
| Muddat | 5 daqiqa (Admin yaratgani 30 daqiqa) |
| Urinishlar | 5 ta; keyin kod bekor bo'ladi |
| Qayta so'rash | 60 soniyadan keyin |
| Chegara | Soatiga 5 ta, kuniga 10 ta |
| Saqlash | Faqat hashi |
| Ishlatilgach | Darhol bekor bo'ladi |

## 5. Admin himoyasi **[C]**

Admin hisobi butun tadqiqot ma'lumotiga kiradi, shuning uchun qo'shimcha himoyalanadi.

- **Ikki bosqichli kirish majburiy:** paroldan keyin Telegram-bot orqali kod yoki autentifikator ilovasi (TOTP).
- Zaxira kodlar: 10 ta bir martalik kod, qog'ozda saqlanadi.
- Qisqa seans (3-bo'lim).
- Xavfli amallardan oldin parol qayta so'raladi: rol berish, eksport, sozlamalarni o'zgartirish, sertifikatni bekor qilish.
- Admin kirishlari va amallari to'liq auditda.
- Admin paneli manziliga urinishlar cheklovi qat'iyroq.

## 6. Urinishlar cheklovi

| Amal | Chegara |
|---|---|
| Kirish | Bir username uchun 15 daqiqada 5 ta; bir IP uchun 15 daqiqada 20 ta; keyin kutish vaqti ortib boradi |
| Ro'yxatdan o'tish | Bir IP uchun soatiga 5 ta |
| Kod so'rash | 4.3-bo'lim |
| Kod kiritish | Har kod uchun 5 ta |
| Username tekshirish | Daqiqasiga 20 ta |
| Xabar yuborish | Daqiqasiga 30 ta |
| Fayl yuklash | Soatiga 30 ta |
| Yuklab olish havolasi | Daqiqasiga 10 ta |
| Umumiy API | Daqiqasiga 300 ta |

Universitet tarmog'ida ko'p talaba bitta IP dan chiqishi mumkin, shuning uchun IP bo'yicha chegaralar yumshoq, hisob bo'yicha chegaralar qat'iy.

## 7. Ruxsatlarni tekshirish

[04-hujjat](04-rollar-va-ruxsatlar.md)dagi qoidalar. Qo'shimcha:

- Obyektga murojaatda egalik yoki biriktirilganlik har doim tekshiriladi.
- Ro'yxat qaytaradigan so'rovlar faqat ruxsat etilgan yozuvlarni qaytaradi.
- Ommaviy amallarda har bir obyekt alohida tekshiriladi.
- Ruxsatlar matritsasi bo'yicha avtomatik testlar har o'zgarishda ishlaydi.

## 8. Fayllar xavfsizligi

| Chora | Tavsif |
|---|---|
| Turlar ro'yxati | Faqat ruxsat etilgan turlar; fayl mazmuni bo'yicha tekshiriladi, nomiga ishonilmaydi |
| Hajm chegarasi | Maqsadga qarab: rasm 10 MB, hujjat 50 MB, audio 20 MB, video 200 MB |
| Nom | Saqlashda tasodifiy kalit; asl nom faqat ko'rsatish uchun |
| Berish | Yopiq fayllar faqat imzolangan qisqa muddatli manzil orqali |
| Ko'rsatish | Foydalanuvchi fayllari alohida manzildan va yuklab olish sarlavhasi bilan beriladi, brauzerda bajarilmaydi |
| Rasmlar | Qayta kodlanadi, ichki ma'lumoti (joylashuv va h.k.) olib tashlanadi |
| Virus tekshiruvi | ClamAV; tekshiruvdan o'tmagan fayl berilmaydi **[C]** |

## 9. Veb himoyasi

| Tahdid | Chora |
|---|---|
| SQL in'eksiya | Parametrlangan so'rovlar (Drizzle) |
| XSS | Chiqishni ekranlash; muharrir matni tozalanadi; qat'iy Content-Security-Policy |
| CSRF | `SameSite` cookie va CSRF tokeni |
| Clickjacking | `frame-ancestors 'none'` |
| Ochiq yo'naltirish | Faqat ichki manzillarga |
| Transport | Faqat HTTPS; HSTS |
| Maxfiy kalitlar | Muhit o'zgaruvchilarida; repozitoriyga tushmaydi |
| Bog'liqliklar | Avtomatik zaiflik tekshiruvi |
| Xato xabarlari | Ichki tafsilot foydalanuvchiga ko'rsatilmaydi |

## 10. Maxfiylik va shaxsiy ma'lumot

| Mavzu | Yechim |
|---|---|
| Rozilik | Ro'yxatdan o'tishda; versiyalanadi; qaytarib olinadi ([15-hujjat](15-tadqiqot-malumotlari-va-analitika.md) §8) |
| Kamaytirish | Faqat buyurtmachi belgilagan maydonlar; tug'ilgan sana va joy ixtiyoriy |
| Kirish | Shaxsiy ma'lumotni faqat Admin va biriktirilgan mentor ko'radi |
| Eksport | Standart holatda psevdonimlashtirilgan |
| Loglar | Parol, kod, token va telefon raqami logga yozilmaydi |
| Hisobni o'chirish | Foydalanuvchi so'raydi; shaxsiy maydonlar tozalanadi |
| Shifrlash | Aloqa HTTPS orqali; zaxira nusxalar shifrlangan; disk shifrlash server imkoniyatiga qarab |
| Video | O'quvchilar ko'ringan videolar yopiq; muallif ruxsat borligini tasdiqlaydi |

### Huquqiy masalalar **[?]** O-07

Quyidagilar huquqshunos bilan tasdiqlanishi kerak; bu hujjat yuridik maslahat emas.

1. "Shaxsga doir ma'lumotlar to'g'risida"gi qonun bo'yicha O'zbekiston fuqarolarining ma'lumotini mamlakat hududidagi serverda saqlash talabi. Arxitektura shunga mos qurilgan.
2. Shaxsga doir ma'lumotlar bazasini davlat reyestrida ro'yxatdan o'tkazish kerak-kerakmasligi.
3. Tadqiqot uchun universitetning etika yoki ilmiy kengashi ruxsati kerak-kerakmasligi.
4. 18 yoshga to'lmagan talabalar ma'lumotini qayta ishlash tartibi (O-09).

## 11. Tahdidlar modeli

| Tahdid | Ehtimol | Oqibat | Chora |
|---|---|---|---|
| Parolni tanlab topish | Yuqori | O'rta | Urinishlar cheklovi, tarqalgan parollarni taqiqlash |
| Admin hisobini egallash | O'rta | Juda yuqori | Ikki bosqichli kirish, qisqa seans, audit |
| Boshqa foydalanuvchi ma'lumotini ko'rish | O'rta | Yuqori | Qamrov tekshiruvi, avtomatik testlar |
| Soxta hisoblar | O'rta | O'rta (tadqiqotni ifloslaydi) | Telegram tasdiqlash, yagona telefon, sifat belgilari |
| Pullik faylni to'lovsiz olish | O'rta | Past | Huquq tekshiruvi, qisqa muddatli havola |
| Soxta to'lov tasdig'i | Past | O'rta | Imzo va summa tekshiruvi, takrorlanmaslik |
| Zararli fayl yuklash | O'rta | Yuqori | Tur va virus tekshiruvi, alohida manzil |
| Test javoblarini o'zgartirish | Past | Yuqori | Server vaqti, faqat qo'shiladigan jadval |
| Ma'lumot yo'qolishi | Past | Juda yuqori | Zaxira, tiklash sinovi ([17-hujjat](17-deploy-zaxira-va-xizmat.md)) |
| Eksport faylining tarqalishi | O'rta | Yuqori | Psevdonim, eksport qaydi, 90 kunda o'chirish |

## 12. Audit

Audit jurnali faqat qo'shiladi. Har bir yozuvda: kim, qaysi amal, qaysi obyekt, qachon, qaysi IP va qurilma, qo'shimcha ma'lumot.

Amallar ro'yxati [07-hujjat](07-admin-paneli.md) §15 da.
