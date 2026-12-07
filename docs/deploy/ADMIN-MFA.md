# Admin va Expert uchun majburiy ikki bosqichli kirish (TOTP)

Production'da Admin panelga TOTP'siz kirish bo'lmasligi kerak. Bu bazadagi `staff_mfa_required` bayrog'i bilan
yoqiladi. Bayroq `roles.requires_mfa` belgilangan barcha rollarga ta'sir qiladi: hozir bular `admin` va `expert`.

Migratsiya: `supabase/migrations/20261212110000_staff_mfa_required.sql`. Orqaga qaytarish:
`supabase/rollback/20261212110000_staff_mfa_required.down.sql`.

## Nima o'zgaradi

| | Bayroq o'chiq (standart) | Bayroq yoqilgan (production) |
|---|---|---|
| TOTP yoqmagan Admin/Expert | Parol bilan kiradi, rol huquqlari ishlaydi (D-67) | Faqat TOTP sozlash sahifasini ko'radi. Bazada rol huquqlari **yo'q** |
| TOTP yoqgan, kod kiritilmagan seans | Rol huquqlari yo'q | Rol huquqlari yo'q |
| TOTP + kod (aal2) | Hammasi ishlaydi | Hammasi ishlaydi |
| Talaba va boshqa rollar | O'zgarmaydi | O'zgarmaydi |

Himoya ikki qatlamli:

* **Baza (asosiy):** `private.mfa_satisfied()` barcha ruxsat tekshiruvlarida ishlatiladi. Veb-ilovani chetlab o'tib to'g'ridan-to'g'ri API'ga
  yuborilgan so'rov ham huquq olmaydi.
* **Veb:** xodim `/app` sahifasida majburiy sozlashga yo'naltiriladi. `/admin` esa `/app` ga qaytaradi. Bayroqni o'qib bo'lmasa,
  veb ehtiyot uchun TOTP'ni majburiy deb hisoblaydi.

Bayroq yoqilganda hech kim qulflanib qolmaydi: TOTP sozlash Supabase Auth API orqali ishlaydi va rol huquqi talab qilmaydi.

## Tiklash kodlari

* TOTP yoqilgach, 10 ta bir martalik kod **bir marta** ko'rsatiladi (`xxxx-xxxx-xxxx-xxxx`, 64 bit tasodif).
* Bazada faqat SHA-256 xeshi saqlanadi (`private.mfa_recovery_codes`). API rollari jadvalni o'qiy olmaydi.
* Hisob sahifasida faqat qolgan kodlar soni ko'rinadi. «Yangi kodlar yaratish» faqat kod bilan kirilgan (aal2) seansda
  ishlaydi va eski kodlarni bekor qiladi.
* Telefon yo'qolsa, kirish sahifasida «Telefoningiz yo'qmi?» bo'limida kod kiritiladi. Kod to'g'ri bo'lsa:
  1. barcha kodlar bekor qilinadi;
  2. TOTP omili o'chiriladi;
  3. **barcha** seanslar tugatiladi;
  4. foydalanuvchi parol bilan qayta kiradi va TOTP'ni qaytadan sozlaydi (bayroq yoqilgan bo'lsa, bu majburiy).
* Urinishlar TOTP kodi bilan umumiy chegarada hisoblanadi: bitta hisob uchun 15 daqiqada 10 ta.
* Xavfsizlik jurnaliga quyidagilar yoziladi: `mfa_recovery_codes_issued`, `mfa_recovery_code_used`,
  `mfa_recovery_code_failed`, `staff_mfa_required_on/off`. Kodlarning o'zi yozilmaydi.

## Production'da yoqish tartibi (egasi)

1. Migratsiya production bazasiga qo'llanadi. Buning uchun egasining **alohida ruxsati** kerak.
2. Birinchi Admin parol bilan kiradi. Hisob sahifasida TOTP'ni yoqadi va tiklash kodlarini xavfsiz joyga (parollar
   menejeriga) saqlaydi.
3. Bayroq yoqiladi. Buni faqat server (service_role) yoki baza egasi qila oladi:
   ```sql
   select public.set_staff_mfa_required(true);
   ```
4. Tekshiruv: `select public.staff_mfa_required();` → `true`. TOTP'siz Expert hisobi bilan kirilganda faqat sozlash
   sahifasi ko'rinishi kerak.

## Hamma kodlar ham, telefon ham yo'qolsa

Boshqa Admin yoki baza egasi foydalanuvchi TOTP omilini o'chiradi: Supabase Studio → Authentication → foydalanuvchi →
MFA factors → Delete. Studio'siz serverda (infra/production/compose.yml — Studio yo'q) baza orqali, foydalanuvchi id'si
bilan:
```bash
docker compose -f infra/production/compose.yml --env-file /opt/pilla/.env.production exec db \
  psql -U postgres -c "delete from auth.mfa_factors where user_id = '<uuid>'; delete from auth.sessions where user_id = '<uuid>';"
``` Shundan keyin foydalanuvchi parol bilan kirib, TOTP'ni qayta sozlaydi. Bu amal qilinganda
foydalanuvchining shaxsini boshqa kanal orqali tasdiqlang.
