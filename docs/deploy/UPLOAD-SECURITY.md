# PILLA — fayl yuklash xavfsizligi

Kim uchun: server administratori va ishlab chiquvchi.

Bu hujjat foydalanuvchi faylini yuklashda nima tekshirilishini va nima tekshirilmasligini tushuntiradi. Kod:
[`src/lib/files/`](../../apps/web/src/lib/files/).

## 1. Qatlamlar (yuklash yo'li bo'yicha)

Barcha yuklash yo'llari bitta zanjirdan o'tadi. Yo'llar:

* loyihalar (L-2);
* amaliyot portfoliosi;
* chat;
* lingvistika materiallari;
* kuzatuv darsi media'si.

Zanjir:

1. **Bir xil manbali so'rov** (`isSameOrigin`). Kirgan foydalanuvchi bo'lishi va so'rovlar chegarasidan oshmasligi kerak.
2. **Ruxsat — fayl o'qilishidan oldin.** Bazada tekshiriladi (masalan, `pj_can_upload`).
3. **Ruxsat etilgan turlar ro'yxati** (kengaytma ↔ MIME):
   * PDF, DOCX, PPTX, XLSX, PNG, JPEG;
   * MP4 (amaliyot va kuzatuv);
   * WebP (kuzatuv muqovasi).

   Fayl nomining kengaytmasi e'lon qilingan turga mos bo'lishi shart. Boshqa tur `415` bilan rad etiladi. Quyidagilar
   ro'yxatda yo'q, shuning uchun qabul qilinmaydi:
   * bajariladigan fayl (`.exe`, `.js`, `.html`, `.svg`);
   * arxiv (`.zip`);
   * makrosli Office (`.docm`, `.xlsm`, `.pptm`).
4. **Hajm.**
   * `Content-Length` majburiy.
   * Har bir yo'lning qat'iy chegarasi bor. Tana e'lon qilingan hajmdan oshsa, o'qish to'xtatiladi.
   * Caddy so'rov tanasini kirishdan oldin ham cheklaydi: kuzatuv dars videosi yo'lida
     (`/api/observation/manage/lessons/*/media`) 2100 MB, qolgan barcha yo'llarda 60 MB. Ortig'i — 413.
   * Admin portfolio yo'llari tanani faqat Admin seansi tekshirilgandan keyin o'qiydi; boshqa yuklash yo'llari avval
     `Content-Length` va seansni tekshiradi.
   * Storage bucket'larida ham chegara bor (10 MB – 2 GB).
5. **Tayyorlash** (`prepareUpload`):
   * **Rasm** (JPEG, PNG, WebP). Metama'lumot olib tashlanadi: GPS, qurilma, muallif, sana, izohlar. Tasvirning o'zi
     qayta kodlanmaydi.
   * **Office** (DOCX, PPTX, XLSX), [`ooxml-metadata.ts`](../../apps/web/src/lib/files/ooxml-metadata.ts).
     * `docProps/core.xml`, `app.xml` va `custom.xml` bo'sh XML bilan almashtiriladi. Natijada quyidagilar
       saqlanmaydi: muallif, oxirgi tahrirlagan, tashkilot, menejer, vaqtlar, sarlavha, kalit so'zlar va maxsus
       xususiyatlar.
     * Hujjat mazmuni bayt-ma-bayt saqlanadi.
     * Makros loyihasi (`vbaProject.bin`) yoki `macroEnabled` turi bo'lsa, fayl **rad etiladi**.
     * Shifrlangan, ZIP64 yoki buzuq arxiv ham rad etiladi.
   * **PDF.** Antivirus yoqilgan bo'lsa, tekshiruv uchun to'liq o'qiladi. Aks holda oqim holida o'tadi.
   * **Video** (MP4) doim oqim holida o'tadi (2 GB gacha). Antivirus tekshirmaydi (3-bo'lim).
6. **Tur imzosi** (birinchi baytlar) va **SHA-256** saqlash paytida hisoblanadi (`inspectUpload`, `signatureGuard`).
   Imzo turga mos kelmasa, fayl saqlanmaydi. Xesh, tur va hajm bazaga faqat server (service_role) tomonidan yoziladi.
7. **Yuklab berish.** Fayl `Content-Disposition` va `X-Content-Type-Options: nosniff` bilan beriladi. Fayl brauzerda
   sayt nomidan HTML yoki skript sifatida ishga tushmaydi.

Foydalanuvchiga qaytadigan xatolar:

| Holat | Javob | Foydalanuvchi nima ko'radi |
|---|---|---|
| Makrosli hujjat yoki virus | `415 {error:"type"}` | «Bu turdagi fayl qabul qilinmaydi» |
| Antivirus javob bermadi | `503` | «Yuklab bo'lmadi, keyinroq urinib ko'ring» |

Sabab server jurnalida: `upload.blocked reason=macro|malware ext=…`, `upload.scan_unavailable ext=…`. Fayl nomi va
foydalanuvchi jurnalga yozilmaydi.

## 2. Antivirus (ClamAV)

* Yoqish uchun:
  * `docker compose ... --profile antivirus up -d clamav`;
  * `/opt/pilla/.env.production` faylida `CLAMAV_HOST=clamav` va `CLAMAV_PORT=3310`;
  * `web` konteynerini qayta ishga tushirish.

  Imzolar bazasi konteyner ichida `freshclam` bilan yangilanadi. Bu uchun Internet kerak, shuning uchun konteyner
  `egress` tarmog'ida.
* Ish tartibi. Fayl `clamd` ga INSTREAM protokoli bilan yuboriladi
  ([`antivirus.ts`](../../apps/web/src/lib/files/antivirus.ts)):
  * `CLAMAV_HOST` berilmasa — tekshiruv o'chiq;
  * berilgan, lekin javob bo'lmasa — yuklash rad etiladi (tekshirilmagan fayl jim o'tmaydi).
* **Xotira.** clamd ~1–1.5 GB RAM ishlatadi (imzolar bazasi). Server rejasiga qo'shing
  ([DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md)).
* **Hajm chegarasi.** clamd standarti: `StreamMaxLength` 100 MB, `MaxFileSize` 100 MB. Tekshiriladigan fayllar
  50 MB gacha, shuning uchun yetadi.
* **Tasvir.** `clamav/clamav:1.4` faqat x86_64 uchun. ARM serverda `clamav/clamav-debian:1.4` ishlating.
* **Sinov (2026-12-07, lokal, `clamav/clamav-debian:1.4`):**

  | Kirish | Natija |
  |---|---|
  | EICAR sinov fayli | `infected` |
  | Tozalangan DOCX | `clean` |
  | O'chiq xizmat | `unavailable` |

  Protokol unit testda soxta clamd bilan ham tekshiriladi: `tests/unit/upload-security.test.ts`.

## 3. Nima tekshirilmaydi (qolgan xavf)

* **Video antivirus tekshiruvidan o'tmaydi.** Sabablari: hajmi katta (2 GB gacha) va MP4 bajariladigan tur emas.
  Imzosi tekshiriladi va fayl `nosniff` bilan beriladi.
* **PDF ichidagi JavaScript yoki havolalar** olib tashlanmaydi. PDF brauzerning o'z ko'rsatkichida yoki yuklab olinib
  ochiladi. ClamAV ma'lum zararli PDF'larni topadi, yangi turdagisini topmasligi mumkin.
* **Office hujjati ichidagi ma'lumot tozalanmaydi.** Bularga kiradi:
  * izoh va tahrir izlari mualliflari (`word/comments.xml`, `ppt/commentAuthors.xml`, `w:author`);
  * ichiga joylangan rasmlarning EXIF ma'lumoti;
  * yashirin matn.

  Bu hujjat mazmunining bir qismi. Foydalanuvchiga yuklashdan oldin «Hujjatni tekshirish» (Word: File → Info →
  Check for Issues) tavsiya etiladi.
* **Antivirus o'chiq bo'lsa,** faqat 1-bo'limdagi tekshiruvlar ishlaydi.
