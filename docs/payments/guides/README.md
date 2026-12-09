# Karta orqali to'lov — foydalanuvchi va Administrator qo'llanmasi

Xizmat: katalogdagi tasdiqlangan loyihani yuklab olish — **10 000 so'm**. PILLA pul yechmaydi va bank hisobiga
ulanmaydi: foydalanuvchi pulni Administrator kartasiga o'zi o'tkazadi, chekni yuklaydi, AI Mentor chekni faqat
**dastlabki** tekshiradi, yuklab olishni esa **faqat Administrator** bank ilovasida pul tushganini tekshirgach ochadi.
Texnik tavsif: [../CARD-RECEIPT-PAYMENTS.md](../CARD-RECEIPT-PAYMENTS.md).

> Rasmlar va videolarda faqat **soxta sinov ma'lumotlari** bor: karta 4111 1111 1111 1111, «PILLA TEST»,
> +998900000000, @pilla_test_admin, «SINOV BANK (namuna)» cheki. Haqiqiy karta, chek yoki shaxsiy bank ma'lumoti yo'q.

## Foydalanuvchi uchun

1. **Loyihalar → Katalog** da loyihani oching va **«Karta orqali to'lash — 10 000 so'm»** tugmasini bosing.
2. Oynada summa, Administrator kartasi va qisqa yo'riqnoma bor. **«Karta raqamidan nusxa olish»** raqamni bank
   ilovasiga qo'yish uchun nusxalaydi.

   ![To'lov oynasi: summa, karta, yo'riqnoma, chek yuklash](images/user-modal.jpg)

3. Bank ilovangizda kartaga **aynan 10 000 so'm** o'tkazing va muvaffaqiyatli o'tkazma chekini saqlang
   (skrinshot yoki PDF).
4. Chekni oynaga yuklang (JPG, PNG yoki PDF, 5 MB gacha) va **«Chekni yuborish»** ni bosing. Holat ketma-ket o'zgaradi:
   **Kutilmoqda → AI dastlabki tekshiruvida → Administrator tekshiruvida → Tasdiqlandi** (yoki **Rad etildi**).
   Chek tekshirilayotganda ikkinchisini yuborib bo'lmaydi.
5. Chek rad etilsa, oynada Administrator yozgan **sabab** ko'rinadi. To'g'ri chekni **«Chekni qayta yuborish»** bilan
   yuboring (bitta chekni ikki marta yuborib bo'lmaydi; jami 5 urinish).

   ![Rad etilgan chek va sabab](images/user-rejected.jpg)

6. Administrator tasdiqlagach bildirishnoma keladi va loyiha sahifasida **«Yuklab olish»** ochiladi.

   ![To'lov tasdiqlandi — yuklab olish ochiq](images/user-approved.jpg)

Savol bo'lsa — oynadagi Administrator telefoni yoki Telegram manzili.

## Administrator uchun

1. Yangi chek kelganda qo'ng'iroqchada bildirishnoma chiqadi: foydalanuvchi, loyiha, summa va AI xulosasi.
   **AI xato qilishi mumkin** — u faqat yordamchi.
2. **Admin → To'lovlar** (yoki «To'lovlarim» sahifasidagi «Karta orqali to'lov cheklarini tekshirish») — cheklar
   ro'yxati: Yangi / Tasdiqlangan / Rad etilgan / Hammasi.
3. Chekni oching: chek rasmi (yoki PDF), buyurtma (foydalanuvchi, loyiha, kutilgan summa) va **AI Mentor dastlabki
   xulosasi** — chekdagi summa, tranzaksiya, sana, qabul qiluvchi karta, shubhali belgilar.

   ![Shubhali chek: summa farq qiladi](images/admin-receipt-suspicious.jpg)

4. **Bank ilovangizda mustaqil tekshiring**: pul kartaga tushganmi, summa 10 000 so'mmi, tranzaksiya raqami mosmi.
5. Qaror:
   - **Tasdiqlash** — tranzaksiya raqamini (AI topgani oldindan yozilgan — bank bilan solishtiring) kiriting va
     «Bank ilovasida … mustaqil tekshirdim» belgisini qo'ying. Belgisiz tasdiqlanmaydi. Bitta tranzaksiya faqat bitta
     to'lov uchun; o'z to'lovingizni o'zingiz tasdiqlay olmaysiz.
   - **Rad etish** — foydalanuvchi ko'radigan sababni yozing (3–500 belgi). Foydalanuvchi qayta yuborishi mumkin.
     Sababga **shaxsiy ma'lumot yozmang**: ism-familiya, karta yoki telefon raqami, email, @foydalanuvchi nomi (tizim
     karta/telefon/email/@nomni qabul qilmaydi). Yaxshi misol: «Chekdagi summa 1 000 so'm, buyurtma 10 000 so'm» yoki
     «Chek o'qilmaydi — aniqroq skrinshot yuboring». Tranzaksiya raqamini yozish mumkin.
   - **Bekor qilindi** holati — foydalanuvchi hisobini o'chirgan; bunday chek bo'yicha qaror qilinmaydi, fayli avtomatik
     o'chadi.

   ![To'g'ri chek: shubhali belgi yo'q, tasdiqlash](images/admin-receipt-ok.jpg)

Ikkala qaror audit jurnaliga yoziladi, foydalanuvchiga bildirishnoma yuboriladi.

## Video qo'llanmalar

Videolar (MP4, H.264, 1280×800, ovozsiz) brauzer testi `apps/web/tests/browser/card-payments.spec.ts` dan
yozilgan — soxta ma'lumotlar bilan, lokal sinov stekida:

| Fayl | Davomiyligi | Hajmi | SHA-256 |
|---|---|---|---|
| `pilla-tolov-foydalanuvchi.mp4` | 41 s | 0,9 MB | `e5ae5d6d2fe3c05f1138289ff48d9dff17674c608a5f943d09b9e4f303a720d3` |
| `pilla-tolov-admin.mp4` | 34 s | 0,8 MB | `3a904631338ae67ffacc82f4b76b08f5ef76f3093fb3c2b98a307a939b62fa12` |

Videolar **Git tarixiga yozilmaydi** (`.gitignore`: `docs/**/*.mp4`, `docs/**/*.webm`). Hozir ular loyiha egasining
kompyuterida: `~/Dev/PILLA-media/payments-2026-12-08/`.

Qayta yozish (lokal sinov steki va AI konteyneri ishlab turganda):

```bash
cd apps/web && . ~/Dev/PILLA-sinov-steki/test-env.sh
PLAYWRIGHT_CHANNEL=chrome AI_SERVICE_URL=http://127.0.0.1:8099 AI_INTERNAL_SECRET=<sinov konteyneri siri> \
  PILLA_RECORD_VIDEO=/tmp/pilla-videos npx playwright test tests/browser/card-payments.spec.ts --project=desktop
ffmpeg -i /tmp/pilla-videos/user.webm -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart -an pilla-tolov-foydalanuvchi.mp4
```

### Katta video fayllarni saqlash — taklif

| Usul | Afzalligi | Kamchiligi |
|---|---|---|
| **GitHub Release ilovasi (tavsiya)** | Git tarixiga kirmaydi, fayl 2 GB gacha, repo bilan bir joyda, havola barqaror | Yuklash uchun GitHub veb-interfeysi yoki `gh release upload` (avtorizatsiya) |
| Git LFS | Fayl repo ichida ko'rinadi | Bepul kvota 1 GB (saqlash va trafik), har bir klon LFS talab qiladi |
| Tashqi ombor (S3/MinIO, zaxira bilan bir joyda) yoki YouTube (ro'yxatsiz) | Katta hajm, oqim bilan ko'rish | Alohida kirish huquqi va havolalarni boshqarish |

Tavsiya: har bir qo'llanma to'plami uchun **pre-release** (masalan, teg `guides-payments-2026-12-08`), MP4 lar ilova
sifatida; bu README dagi jadvalga Release havolasi qo'shiladi. Release yaratish — repo egasi amali.
