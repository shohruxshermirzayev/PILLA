# Davom ettiriladigan video yuklash — texnik loyiha (TD-1)

Sana: 2026-12-02. Holat: **taklif, amalga oshirilmagan.** Egasining koʻrsatmasi: «Kelajakdagi resumable upload yechimi uchun texnik tavsiya yoz, lekin hozircha yangi upload arxitekturasini ishlab chiqishga kirishma». Mavjud yuklash tizimi oʻzgartirilmagan.

## 1. Muammo

Hozirgi yuklash: brauzer → `POST /api/observation/manage/lessons/{id}/media` → Next server faylni oqim bilan Supabase Storage'ga uzatadi.

Cheklovlar:
- Node.js `http.Server` standart `requestTimeout` — 300 soniya. Bu soʻrovni (tanasi bilan) **qabul qilish** vaqtining chegarasi. `next start` uni oʻzgartirish imkonini bermaydi.
  - Misol: 1 GB faylni 300 soniyada yuklash uchun taxminan 27 Mbit/s barqaror tezlik kerak (hisob, oʻlchov emas).
- Uzilgan yuklash boshidan qaytariladi, davom ettirish yoʻq.
- Production'da oldidagi proksi (CDN, reverse proxy) ham tana hajmi va vaqtga oʻz chegarasini qoʻyishi mumkin.

**Taʼsir doirasi.** Faqat kontent tayyorlovchi (Admin yoki modul Experti) yuklashi.

Koʻrish xavfsizligiga taʼsiri yoʻq. 2026-12-02 da tekshirilgan:
- yangi fayl har doim yangi yoʻlga yoziladi (`randomUUID`, `x-upsert: false`), mavjud video ustiga yozilmaydi;
- dars faylga faqat Storage «ok» qaytargandan keyin bogʻlanadi (`po_attach_lesson_media`);
- sinov stekida 50 MB deb eʼlon qilingan yuklash 5 MB dan keyin uzildi. Natija: `storage.objects` da 0 qator, Storage konteyneri diskida fayl yoʻq, oʻqishga urinish rad etildi;
- koʻrish yoʻli (`GET …/video`) faqat bazadagi yoʻlni beradi;
- `requestTimeout` soʻrovni qabul qilish vaqtiga taalluqli. Uzoq davom etadigan video **javobini** (koʻrishni) u uzmaydi.

## 2. Variantlar

| Variant | Mazmuni | Afzalligi | Kamchiligi |
|---|---|---|---|
| **A. Imzolangan TUS yuklash (tavsiya)** | Server ruxsatni tekshirib, aniq yoʻl uchun imzolangan yuklash tokenini beradi. Brauzer faylni 6 MB boʻlaklar bilan Storage'ning TUS manziliga toʻgʻridan-toʻgʻri yuklaydi. Server yakunida faylni tekshirib, darsga bogʻlaydi | Davom ettiriladi; Next serverni band qilmaydi; Supabase rasmiy usuli | CSP `connect-src` ga Storage manzili qoʻshiladi (faqat boshqaruv sahifasi uchun); fayl imzosi yuklashdan keyin tekshiriladi |
| B. Vaqt chegaralarini oshirish | Maxsus Node server yoki proksida `requestTimeout` ni oshirish | Kod deyarli oʻzgarmaydi | Davom ettirish yoʻq; `next start` oʻrniga maxsus server; proksi chegaralari baribir qoladi |
| C. Next ichida TUS server | `tus-node-server` Next'da, Storage'ga uzatadi | CSP oʻzgarmaydi | Murakkab; server holat saqlaydi (bir nechta nusxada ishlamaydi); trafik serverdan oʻtadi |
| D. Hajmni cheklash | Videoni 720p, bir necha yuz MB qilib tayyorlash | Hech narsa oʻzgarmaydi | Asosiy muammoni hal qilmaydi |

**Tavsiya:**
- **qisqa muddat:** D;
- **production oldidan:** A.

## 3. A variantining loyihasi

### 3.1. Oqim

```
Admin brauzeri                    Next server                         Supabase Storage
1. Faylni tanlaydi (hajm, tur, davomiylik oʻqiladi)
2. POST …/media/prepare ───────▶ canEdit, dars holati (eʼlondan
   {kind, size, type}            keyin video qotgan), hajm, tur
                                 yoʻl: lessons/{id}/{kind}-{uuid}.{ext}
                                 createSignedUploadUrl(yoʻl) ─────▶ RLS: po_media_insert
                     ◀───────── {path, token}  (token 2 soat amal qiladi)
3. tus-js-client: POST/PATCH ────────────────────────────────────▶ /storage/v1/upload/resumable
   x-signature: token, chunkSize 6 MB                                bucket chegaralari: hajm, MIME
   (uzilsa — shu joydan davom etadi)
4. POST …/media/complete ──────▶ obyekt bormi, hajm = eʼlon qilingan,
   {path, kind, duration}        birinchi 12 bayt (Range) — MP4/JPEG/PNG/WebP
                                 po_attach_lesson_media(...)
                                 xato boʻlsa — obyekt oʻchiriladi
                                 muvaffaqiyatda — eski fayl oʻchiriladi
```

Faktlar Supabase hujjatidan (2026-12-02 tekshirilgan):
- Storage TUS protokolini qoʻllab-quvvatlaydi: manzil `/storage/v1/upload/resumable`, boʻlak hajmi 6 MB boʻlishi shart.
- Har bir yuklash URL'i 24 soatgacha amal qiladi. Bitta yoʻlga parallel yuklashda biri `409` oladi.
- `createSignedUploadUrl` tokeni 2 soat amal qiladi. TUS yuklashda u `x-signature` sarlavhasi orqali beriladi.
- Katta fayllar uchun toʻgʻridan-toʻgʻri Storage xost nomi (`<project>.storage.supabase.co`) tavsiya etiladi.

Manbalar:
- https://supabase.com/docs/guides/storage/uploads/resumable-uploads
- https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl

### 3.2. Xavfsizlik

| Talab | Qanday taʼminlanadi |
|---|---|
| Faqat kontent tayyorlovchi yuklaydi | `prepare` da `canEdit` va baza funksiyasi; token Storage RLS (`po_media_insert`) bilan yaratiladi |
| Faqat oʻsha dars papkasiga | Yoʻlni server tuzadi; token aynan bitta yoʻlga |
| Fayl turi va hajmi | Bucket `allowed_mime_types` va `file_size_limit`. `complete` da hajm va birinchi baytlar qayta tekshiriladi, chunki brauzer yuklashi `signatureGuard` dan oʻtmaydi |
| Eʼlon qilingan dars videosi oʻzgarmaydi | `po_attach_lesson_media` (oʻzgarmaydi) |
| Tugallanmagan yoki bogʻlanmagan fayllar | Kunlik tozalash: darsga bogʻlanmagan va 24 soatdan eski `lessons/*/…` obyektlari oʻchiriladi. Bu yangi «fayl oʻchirish» amali, egasining roziligi bilan yoqiladi |
| Koʻrish (D-68) | Oʻzgarmaydi: video baribir server orqali, foydalanuvchi tokeni bilan |
| CSP | `connect-src` ga faqat Storage xosti, faqat `/observation/manage/*` sahifalarida. Boshqa sahifalar oʻzgarmaydi |
| Token sizib chiqsa | 2 soat davomida faqat oʻsha yoʻlga yuklash mumkin. Fayl `complete` siz darsga bogʻlanmaydi, tozalashda oʻchadi |

### 3.3. Joriy qilish rejasi (taxminiy)

1. Egasining qarori:
   - production Supabase tarifi (fayl hajmi chegarasi tarifga bogʻliq — tanlangan tarifda tekshirilsin; pullik xizmat);
   - video hajmi siyosati.
2. `tus-js-client` qaramligi (litsenziya MIT, versiya mahkamlanadi).
3. `prepare` va `complete` yoʻllari; mavjud `POST …/media` kichik fayllar (muqova) uchun qoladi.
4. `MediaUpload` komponenti:
   - davom ettirish va progress;
   - xatoda qayta urinish;
   - oʻlchov boʻlmasa eski usulga qaytish.
5. Testlar:
   - baza: token faqat Editor'ga;
   - birlik: `complete` dagi tekshiruvlar;
   - brauzer: yuklash va uzilgandan keyin davom ettirish (sinov stekida);
   - CSP: buzilishlar 0.
6. Tozalash ishi (egasi roziligi bilan) va uning testi.
7. D-68 auditi qayta oʻtkaziladi (6- va 7-talab).

**Bajarilmaydi:** hozirgi yuklash tizimi oʻzgartirilmaydi; bu reja egasining alohida qaroridan keyin boshlanadi.
