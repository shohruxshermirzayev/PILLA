# DECISIONS — P moduli (qisqa jurnal)

Toʻliq qarorlar jurnali: [`docs/DECISIONS.md`](../DECISIONS.md) (D-68, D-69, D-70). Bu fayl — nazoratchi uchun qisqa koʻrinish.

## Qabul qilingan texnik qarorlar

| Qaror | Sabab | Rad etilgan alternativa |
|---|---|---|
| Video va muqova server orqali, foydalanuvchi tokeni bilan oqim (D-68) | CSP brauzerning Supabase'ga ulanishini taqiqlaydi; har soʻrov RLS bilan tekshiriladi; keshda nusxa qolmaydi | Imzolangan havola (D-66): havola tarqalsa muddati tugaguncha ishlaydi, CSP'ni kengaytirish kerak |
| RLS faqat `SELECT`; yozish faqat `SECURITY DEFINER` funksiyalar orqali (`search_path=''`) | Holatlar mashinasi va rol tekshiruvi bitta joyda, bazada | Jadvalga toʻgʻridan-toʻgʻri `INSERT/UPDATE` siyosatlari: holat oʻtishlarini nazorat qilish qiyin |
| Xarita va rubrika versiyalanadi, tasdiqlangan versiya oʻzgarmaydi | Topshirilgan ish aniq versiyaga bogʻlanadi | Bitta oʻzgaruvchan xarita: eski natijalar maʼnosi oʻzgarib ketadi |
| Ekspert xulosasisiz tasdiqlash bazada rad etiladi (D-69) | AI mazmuni tasdiqlangan deb koʻrinmasligi kerak | Faqat interfeysda ogohlantirish |
| `minors_visible` aniq `false` boʻlmaguncha eʼlon yoʻq (B-05, D-69) | Huquqiy masala hal boʻlmagan; rozilik taxmin qilinmaydi | Ogohlantirish bilan eʼlonga ruxsat berish |
| Yuklash Next orqali oqim, 2 GiB chegarasi | Brauzer Supabase'ga ulanmaydi (CSP) | Brauzerdan toʻgʻridan-toʻgʻri TUS — kelajak uchun tavsiya (texnik qarz) |
| `env.ts`: boʻsh qiymat «berilmagan» deb hisoblanadi | `username-available` e2e testi lokal `.env.local` ga bogʻliq boʻlmasligi uchun | `NODE_ENV=test`: React ishlab chiqish versiyasini yuklaydi |
| Talabaga Storage'da faqat yuklab olish amali (`storage.operation`) (S1, 2026-12-02) | Talaba oʻz tokeni bilan muddatsiz imzolangan havola olib, rozilik yoki B-05 cheklovini chetlab oʻtishi mumkin edi (sinov stekida tasdiqlangan) | Videoni maxfiy kalit bilan oqimlash; faylni koʻchirib havolalarni bekor qilish |
| Javoblar reviziyasi (S2) | Ikki oyna yoki qurilmada eski nusxa yangi javoblarni oʻchirardi | Boʻlimlarni birlashtirish |
| Rate limiting: ilovada foydalanuvchi boʻyicha (xotirada, 2026-12-03) + gateway taklifi | Bitta `web` konteyneri rejalashtirilgan; bazaga yozuvsiz; IP va koʻp nusxa — gateway (G-2, G-3) | Auth cheklagichini avtosaqlashga ulash (maxfiy kalit, har urinish bazada) |
| D-68 — shartli tasdiqlangan (egasi, D-70) | 8/8 xavfsizlik talabi bajarilgan; TD-1 — samaradorlik sharti | — |
| ~~I modulining nomi — «Innovatsion va integratsion yondashuv» (egasi, 2026-12-03; TEAM-ARCHITECTURE N-1)~~ — **bekor qilingan**, keyingi qatorga qarang | Spetsifikatsiya va koddagi nom bilan mos | «Fanlararo integratsiya» |
| I modulining rasmiy nomi — «Fanlararo integratsiya (integratsiyalashgan darslar)» (texnik rahbar, 2026-12-03; oldingi qatorni almashtiradi). «Innovatsion va integratsion yondashuv» — konseptual tavsif. Kodlar `innovative_lessons`, `integration` oʻzgarmaydi | Texnik rahbar qarori; COORDINATOR-AUDIT 12.1 bilan mos | «Innovatsion va integratsion yondashuv» rasmiy nom sifatida |

## Egasining ruxsatini talab qiladigan qarorlar

1. Q-1: `20261202100000` va `20261202100100` ni asosiy lokal bazaga qoʻllash (ekspert koʻrigidan keyin).
2. Production bazasi va deploy.
3. `main` / `develop` ga merge.
4. B-05: voyaga yetmaganlar koʻringan videolar boʻyicha huquqiy qaror.
5. Ekspertni tanlash va paketni yuborish (Claude yubormaydi).
6. Ochiq savollar O-1 … O-9 (metodika, 7.2).
7. Production uchun katta video yuklash usuli (texnik qarz TD-1).
8. D-68 ni shartsiz tasdiqlash (hozir: shartli).
| Avtosaqlash — route handler (`/api/observation/answers/{id}`), server amali emas (2026-12-03) | Server amali sahifadan chiqishda yangi sahifa manziliga ketib bajarilmasdi (brauzer testi bilan isbotlangan); doimiy manzil `keepalive` bilan oyna yopilganda ham yetadi | Chiqishda navigatsiyani kechiktirish; server amalini har sahifaga import qilish |
| Yangilash poygasi: matnsiz «saqlangan versiya» belgisi + bir martalik qayta yuklash | Brauzerda javob matni qolmaydi (umumiy kompyuter); poyga kam uchraydi | Saqlangan javoblarni zaxirada qoldirish (maxfiylik) |
| Natijasi nomaʼlum yozuvlar — oxirgi 3 tasi | Bitta yozuv uzilishlar ketma-ketligida yoʻqolib, soxta «stale» berardi (testda takrorlangan) | Faqat oxirgisi (oldingi holat) |
| TD-5: ogohlantirish, bloklash emas; chegara 10 % (kamida 3 daq) | Manba yoʻq — dizayn qarori; Admin tekshiradi | Eʼlonni bloklash |
| TD-7: aniqlash + Admin tugmasi; avtomatik oʻchirish yoʻq | Oʻchirish qaytarilmaydi; har nom qayta tekshiriladi va auditga yoziladi | Davriy avtomatik tozalash (ruxsat kerak) |
| Kontrast: P uchun `SuccessNotice`; umumiy `FormMessage` oʻzgartirilmadi | Boshqa modullarga tegmaslik talabi | Umumiy komponentni oʻzgartirish |
