# P moduli — texnik qarzlar roʻyxati

Yangilangan: 2026-12-02. Har bir band uchun: nima, nega qoldirilgan, taʼsiri, tavsiya, kim qaror qiladi.

| № | Qarz | Taʼsiri | Daraja | Tavsiya | Qaror |
|---|---|---|---|---|---|
| TD-1 | **Katta videoni sekin tarmoqda yuklash.** Yuklash Next orqali oqim; Node `requestTimeout` 300 s; davom ettirish yoʻq | Faqat Admin/Expert yuklashi uziladi va qaytadan boshlanadi. Koʻrish xavfsizligiga taʼsiri yoʻq (sinov stekida tekshirilgan, [loyiha](resumable-upload-design.md) §1) | Oʻrta (production oldidan) | Hozir video 720p, bir necha yuz MB. Production oldidan imzolangan TUS yuklash ([loyiha](resumable-upload-design.md)) | Egasi (D-68 sharti, 2026-12-02) |
| TD-2 | **Baholovchi navbati 500 qator bilan cheklangan**, sahifalash yoʻq | 500 dan ortiq topshirilgan ishda eskilari roʻyxatda koʻrinmaydi (baholash sahifasi toʻgʻridan-toʻgʻri havola bilan ishlaydi) | Past (hozirgi hajmda) | Kursor bilan sahifalash (`submitted_at`, `id`) | Claude (keyingi bosqich) |
| TD-3 | **CDN va HLS yoʻq.** Har bir koʻrish server orqali, kesh oʻchirilgan (`no-store`) | Koʻp foydalanuvchida server trafigi va ulanishlar oshadi | Past–oʻrta | Foydalanuvchilar soni oshganda HLS yoki qisqa muddatli imzolangan havola (yoʻl tuzilmasi tayyor) | Egasi (infratuzilma) |
| TD-4 | **Telefonda boʻlim ichida qayd yozish maydoni yoʻq** | Telefonda qayd paneli va xarita orasida aylantirish kerak; saqlangach boʻlimga qaytish bilan yumshatilgan | Past | Boʻlim ichida ixcham qayd maydoni | Claude (UX) |
| TD-5 | **Video kesilmaganini avtomatik tekshirish yoʻq** (T-1) | Admin kesilgan videoni yuklashi mumkin | Past | Davomiylik darsdagi kutilgan vaqt bilan solishtiriladi; Admin uchun ogohlantirish | Egasi (jarayon) |
| TD-6 | **Katta fayl lokal testlanmagan.** Lokal Storage chegarasi 50 MiB; 43 MB gacha oʻlchangan | Yuzlab MB li fayl faqat production'ga oʻxshash muhitda tekshiriladi | Past | Staging muhitida 500 MB+ fayl bilan yuklash va koʻrish | Egasi (staging) |
| TD-7 | **Yetim fayllar.** Darsga bogʻlash xato bersa va keyin faylni oʻchirish ham muvaffaqiyatsiz boʻlsa, Storage'da fayl qoladi (jurnalga yoziladi) | Joy egallaydi; maʼlumot oqmaydi (bogʻlanmagan fayl hech kimga berilmaydi, Storage siyosati) | Juda past | Davriy hisobot yoki tozalash (fayl oʻchirish — egasining roziligi bilan) | Egasi |
| TD-8 | **Qaydni bir nechta boʻlimga bogʻlash yoʻq** (O-8) | Talaba bir lahzani ikki boʻlimda ishlatish uchun ikkinchi qayd yozadi | Past | Egasi qaroriga koʻra koʻp-koʻp jadval | Egasi (pedagogik) |

Mustaqil tekshiruvlar natijasida yangi bandlar qoʻshilishi mumkin: shu fayl va [ish jurnali](work-log.md).
