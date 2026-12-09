# Karta orqali to'lov va chekni tekshirish (L-2 «Loyihalar»)

Holat: **amalga oshirilgan** (baza, AI tekshiruvi, veb: to'lov oynasi va Admin «To'lovlar» paneli) — branch
`feat/manual-card-payments`, 2026-12-08. Preview'ga qo'shilmagan, ishchi muhitda yoqilmagan.

Xizmat: katalogdagi tasdiqlangan loyihani yuklab olish — 10 000 so'm (`private.pj_settings.download_price_uzs`).
Foydalanuvchi Administrator kartasiga o'zi pul o'tkazadi, chekni yuklaydi; AI Mentor chekni **faqat dastlabki** tekshiradi;
yuklab olish huquqini **faqat Administrator** bank ilovasida pul tushganini mustaqil tekshirgandan keyin ochadi.

PILLA pul yechmaydi, bank hisobiga ulanmaydi va to'lovni avtomatik tasdiqlamaydi.

Foydalanuvchi va Administrator qo'llanmasi (rasmlar, videolar, videolarni saqlash taklifi): [guides/README.md](guides/README.md).

## 1. Audit xulosasi (mavjud kod)

| Qism | Holat | Qayta ishlatiladi |
|---|---|---|
| `pj_orders` | provayder `test/click/payme`, holat `pending→paid/failed/cancelled`, `paid→refunded`; bitta ochiq buyurtma (`pj_orders_one_pending`), tranzaksiya bir marta (`pj_orders_txn_once`) | ha — yangi provayder `card` |
| `private.pj_apply_payment` | provayder, summa, holat, tranzaksiya qayta ishlatilmagani tekshiriladi; huquq beradi; audit `payments.paid` | ha — Admin tasdig'i shu orqali |
| `pj_entitlements`, `private.pj_entitlement` | yuklab olish faqat faol huquq bilan (`pj_download` → PL002 `payment`) | o'zgarmaydi |
| `pj_payment_confirm` | faqat `click/payme`, service_role | `card` uchun yopiq qoladi |
| Storage `project-files` | yopiq; yozish faqat server (maxfiy kalit) + imzo/o'lcham/SHA-256 tekshiruvi (`lib/projects/storage.ts`) | naqsh qayta ishlatiladi, alohida bucket |
| Bildirishnomalar | `notifications` jadvali; audit triggeri yoki modul funksiyasi yozadi | ha — to'g'ridan-to'g'ri yozuv (L-1 esse naqshi) |
| AI xizmati | FastAPI, HMAC ichki imzo (`internal_auth.py`, `lib/ai/signing.ts`), tana chegarasi 1 MB | ha — yangi himoyalangan manzil |
| Admin to'lovlar sahifasi | `/projects/payments` (`payments.read`): statistika va ro'yxat | kengaytiriladi |
| Telegram | integratsiya yo'q | **qo'shilmaydi** (7-bo'lim) |

## 2. Maxfiylik qarorlari

- Repozitoriy ochiq: **karta raqami, telefon va Telegram foydalanuvchi nomi repoga yozilmaydi.** Ular server muhitida:
  `PAYMENT_CARD_NUMBER` (Luhn tekshiruvi), `PAYMENT_CARD_HOLDER`, `PAYMENT_ADMIN_PHONE`, `PAYMENT_ADMIN_TELEGRAM`.
  Testlar va videolarda faqat sinov qiymatlari (`4111 1111 1111 1111`, `+998 90 000 00 00`, `@pilla_test_admin`).
- Karta raqami faqat to'lov oynasida (server sahifa ichida) ko'rsatiladi; API javoblari, loglar, bildirishnomalar va
  bazada saqlanmaydi. AI xizmatiga faqat oxirgi 4 raqam yuboriladi (chekdagi niqoblangan qabul qiluvchini solishtirish).
- Chek ichidagi matn AI'ga emas, **lokal OCR**ga beriladi (tesseract / pdftotext AI konteyneri ichida); tahlil qoidaga
  asoslangan (summa, sana, tranzaksiya raqami, holat, qabul qiluvchi). Tashqi model (Gemini va h.k.) chaqirilmaydi —
  bank cheki uchinchi tomonga chiqmaydi. Bazaga faqat ajratilgan maydonlar va belgilar yoziladi, OCR'ning to'liq matni emas.

## 3. Ikki qulf (yoqish)

Buyurtma ochish uchun ikkalasi kerak:
1. Server: `PAYMENT_CARD_NUMBER` sozlangan (`lib/payments/card.ts` → `cardPaymentConfig()`).
2. Baza: `private.pj_settings.card_payments_enabled = true` (faqat service_role: `pj_set_card_payments(true)`).

Standart — ikkalasi o'chiq. Ishchi muhitda yoqish — egasining qarori.

## 4. Ma'lumotlar modeli (migratsiya `20261213100000_card_payments.sql`)

- `pj_orders.provider` ga `card` qo'shiladi (`is_test = false`).
- `public.pj_card_receipts` — chek: `order_id`, `user_id`, `project_id`, `object_path` (xavfsiz nom
  `<user>/<order>/<uuid>.<ext>`), `sha256` (yagona — bir fayl ikki marta qabul qilinmaydi), `mime`, `size_bytes`, `status`,
  `ai_result` (jsonb: ajratilgan maydonlar, belgilar, xulosa), `extracted_txn`, `flags[]`, `reject_reason`, `reviewed_by`,
  `reviewed_at`, `admin_txn_id`, `purged_at`.
  - holatlar: `ai_review` → `admin_review` → `approved` | `rejected`; bitta buyurtmada bitta faol (`ai_review/admin_review`) chek;
  - jadvalga to'g'ridan-to'g'ri `select`/`insert`/`update` yo'q — faqat funksiyalar (security definer).
- Yangi ruxsat `payments.manage` (Admin roli).
- Bucket `payment-receipts`: yopiq, 5 MB, `image/jpeg`, `image/png`, `application/pdf`. Storage RLS: chek egasi va
  `payments.read` ruxsatli Admin o'qiydi; yozish/o'chirish faqat server (maxfiy kalit).

Funksiyalar:

| Funksiya | Kim | Vazifa |
|---|---|---|
| `pj_create_order(project, 'card', key)` | foydalanuvchi | ochiq `card` buyurtma (karta qulfi yoqilgan bo'lsa) |
| `pj_card_payment_state(project)` | foydalanuvchi | o'z buyurtmasi, chek holati, rad sababi |
| `pj_card_receipt_register(user, order, path, sha, mime, size)` | service_role | chekni qayd etadi (`ai_review`); takroriy fayl → `duplicate` |
| `pj_card_receipt_ai_result(receipt, result)` | service_role | AI xulosasi, bazadagi takror tranzaksiya belgisi, `admin_review`, Adminlarga bildirishnoma |
| `pj_card_receipts_admin(status)` | `payments.read` | navbat: foydalanuvchi, loyiha, summa, tranzaksiya, AI xulosasi |
| `pj_card_receipt_approve(receipt, txn, bank_verified)` | `payments.manage` | `pj_apply_payment(..., 'card', ...)` → `paid` + huquq; audit; foydalanuvchiga xabar |
| `pj_card_receipt_reject(receipt, reason)` | `payments.manage` | `rejected` + sabab; buyurtma ochiq qoladi (qayta yuborish) |
| `pj_card_receipts_purge_due(after, limit≤100)` | service_role | o'chirish navbati: tasdiqlangan/rad etilgan, qarordan 180+ kun, `purged_at` bo'sh (kursor bo'yicha) |
| `pj_card_receipts_purge_mark(ids)` | service_role | `purged_at` — faqat fayl Storage'da (`storage.objects`) haqiqatan yo'q bo'lsa |
| `pj_card_receipts_purge_failed(ids, code)` | service_role | o'chmagan fayl: xato kodi va urinishlar soni (`private.pj_card_receipt_purge_failures`) |

AI hech qaysi holatda `approved` qo'ya olmaydi: `pj_card_receipt_ai_result` faqat `ai_review → admin_review` o'tkazadi.

## 5. Oqim

1. Katalog sahifasi → «Karta orqali to'lash» → oyna: summa, karta (nusxa olish tugmasi), qisqa yo'riqnoma, chek maydoni.
2. `POST /api/projects/[id]/card-receipt` (multipart emas — xom tana, `Content-Type` + `Content-Length`): sessiya, tezlik
   chegarasi, tur/o'lcham, imzo baytlari va SHA-256 (oqimda) → buyurtma (idempotent) → Storage → `register`.
3. Server AI xizmatiga imzolangan so'rov yuboradi (`POST /ai/payments/receipt-check`): fayl baytlari, kutilgan summa,
   karta oxirgi 4 raqami, buyurtma vaqti. Javob: ajratilgan maydonlar + belgilar. AI ishlamasa — `unavailable` belgisi.
4. `ai_result` → `admin_review`; Adminlarga ilova ichida bildirishnoma (foydalanuvchi, loyiha, summa, AI xulosasi, havola,
   «AI xulosasi xato bo'lishi mumkin»).
5. Admin «To'lovlar» paneli: chekni ko'radi, bankda mustaqil tekshiradi → tasdiqlash (tranzaksiya raqami + «bankda
   tekshirdim» belgisi) yoki rad etish (sabab). Ikkalasi audit jurnalida; foydalanuvchiga bildirishnoma.

Shubhali belgilar: `amount_mismatch`, `amount_missing`, `unreadable`, `no_success_status`, `txn_missing`,
`duplicate_txn` (bazada), `duplicate_file` (bazada — yuklashda rad), `date_before_order`, `date_missing`,
`recipient_mismatch`, `recipient_unverified`.

## 6. Saqlash va o'chirish siyosati

- Chek fayli: qaror (tasdiq/rad) dan **180 kun** o'tgach o'chiriladi (migratsiya `20261214100000_card_receipt_purge.sql`,
  muddat `private.pj_card_receipt_retention()`). Yozuv (summa, tranzaksiya, SHA-256, qaror, audit) buxgalteriya va takror
  chekni aniqlash uchun saqlanadi. Faol (`ai_review`, `admin_review`) va `duplicate` cheklar navbatga tushmaydi.
- Ishga tushirish: `apps/web/scripts/purge-receipts.mts` — compose `receipts-purge` xizmati (`[ops]` profili, ichki tarmoq,
  faqat `SERVICE_ROLE_KEY`), systemd `infra/production/pilla-receipts-purge.timer` har kuni 04:30 (Toshkent) ishga
  tushiradi; `Persistent=true` — server o'chiq bo'lgan kun keyingi yoqilishda bajariladi.
- Tartib (100 tadan, kursor bilan): `purge_due` → Storage API `DELETE /storage/v1/object/payment-receipts` → `purge_mark`
  (fayl `storage.objects`da qolgan bo'lsa belgilanmaydi) → qolganlari `purge_failed` (`storage_http_503`,
  `still_present`, ...). Belgilanmagan chek keyingi ishga tushishda avtomatik qayta urinadi; ikki marta ishga tushirish
  zarar qilmaydi (o'chgan fayl = muvaffaqiyat).
- Jurnal: bitta JSON qator — faqat sonlar (`due`, `deleted`, `marked`, `failed`, `batches`) yoki xato kodi; fayl yo'li,
  ism, karta, kalit yo'q. Audit: `payments.receipts_purged {count}`, `payments.receipts_purge_failed {count, error}`.
  Chiqish kodi: 0 — hammasi o'chdi; 1 — o'chmagan fayl yoki xato (systemd «failed» → monitoring); 2 — sozlama yo'q.
- Qo'lda tekshirish: `sudo systemctl start pilla-receipts-purge.service && journalctl -u pilla-receipts-purge -n 20`.
- Hisob anonimlashtirilsa (migratsiya `20261215100000_card_receipt_privacy.sql`, `profiles.status → deleted` triggeri):
  tekshiruvdagi (`ai_review`, `admin_review`) cheklar `cancelled` holatiga o'tadi (Admin endi qaror qila olmaydi), ochiq
  `card` buyurtma `cancelled`; shu hisobning BARCHA cheklari 180 kunni kutmay keyingi `receipts-purge` ishga tushishida
  o'chiriladi. Yozuv (summa, tranzaksiya, SHA-256, qaror) qoladi, lekin profil anonim — shaxsga bog'lanmaydi. Auditda
  `payments.account_deleted {receipts_cancelled, orders_cancelled}` — faqat sonlar.
- Admin bildirishnomasida foydalanuvchi ismi yozilmaydi (loyiha, summa, AI xulosasi, havola); anonimlashtirishda eski
  bildirishnomalardagi `user_name` ham olib tashlanadi.
- Rad etish sababi foydalanuvchiga ko'rinadi va saqlanadi, shuning uchun unda shaxsiy ma'lumot taqiqlangan: karta raqami
  (13–19 raqam), telefon (+998… yoki «90 123 45 67»), email, @foydalanuvchi — server va baza rad etadi (`reasonPersonal`).
  Tranzaksiya raqami va summa yozish mumkin. Audit jurnalida sabab matni emas, faqat uzunligi saqlanadi.
- OCR to'liq matni saqlanmaydi; loglarda karta raqami, chek matni yoki fayl nomi yo'q.

## 7. Telegram

Xavfsiz Telegram integratsiyasi (bot, token saqlash, ruxsat) mavjud emas — **qo'shilmadi**. Administrator ilova ichidagi
bildirishnoma orqali xabar oladi. Kelajakda: bot tokeni faqat server muhitida (`TELEGRAM_BOT_TOKEN`), xabarda karta va
chek yo'q, faqat «yangi so'rov» va panel havolasi. Ichki chat (talaba ↔ Admin jamoasi) Adminlarga tizim xabari uchun
mo'ljallanmagan — ishlatilmadi.

## 8. Testlar

Baza (`supabase/tests/card-payments.test.ts`): to'g'ri summa, noto'g'ri summa (belgi), o'qilmaydigan chek, takroriy chek
fayli, boshqa loyiha chekini qayta ishlatish, takroriy tranzaksiya, boshqa foydalanuvchi chekini ko'rish (jadval, funksiya,
Storage), Admin tasdig'i, rad etish, raddan keyin qayta yuborish, tasdiqsiz yuklab olish, AI tasdiqlay olmasligi.
O'chirish (`supabase/tests/card-receipt-purge.test.ts`): 180 kun chegarasi, muddati yetmagan/faol chek, Storage xatosida
`purged_at` qo'yilmasligi, qayta urinish, 100 talik partiyalar va davom etish, ruxsatsiz rollar, jurnalda faqat sonlar;
haqiqiy Storage bilan `apps/web/tests/integration/receipts-purge.integration.test.ts`.
AI (`apps/ai/tests/test_receipts.py`): tahlilchi va manzil. Veb: birlik testlari + brauzer tekshiruvi va videolar.

## 9. Bajarilmaydigan / keyingi bosqich

- Telegram xabari (7-bo'lim).
- Anonim hisobning tasdiqlangan cheki faylini darhol o'chirish buxgalteriya talablariga mosligi — yurist/buxgalter
  tasdig'i kerak (yozuv va summa saqlanadi, faqat fayl o'chadi).
- Ishchi muhitda yoqish (egasi: karta muhit o'zgaruvchilari + `pj_set_card_payments(true)`).
