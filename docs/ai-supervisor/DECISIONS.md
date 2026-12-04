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
| Login: dev server asosiy stekka qaytarildi (A variant, egasi, 2026-12-03); sinov stekiga qaytish — `.env.local.iso-20261203` | Haqiqiy hisoblar asosiy bazada | Hisoblarni sinov stekiga ko'chirish (taqiqlangan) |
| Profil topilmasa Auth'dan (`getUser`) tekshirish: `stale_session` / `missing_profile` (auth, `cee8898`) | `getClaims` faqat imzoni tekshiradi; bir xil kalitli boshqa stek tokeni o'tadi | Har so'rovda `getUser` (qimmat); profilni avtomatik yaratish (taqiqlangan) |
| Muhitlarni ajratish: `SESSION_COOKIE_SCOPE` (faqat lokal/sinov) + sinov stekining o'z JWT kaliti (`5b07164`) | Seanslar steklar orasida aralashmasin; asosiy stek o'zgarmasin | Asosiy stek kalitini almashtirish (taqiqlangan) |
| Test bazasi himoyasi — fail-closed, istisno faqat GitHub Actions, o'chirish o'zgaruvchisi yo'q (`6054d0c`, `291edf1`) | 2026-11-30 da testlar asosiy bazada 26 ta hisob qoldirgan | Ogohlantirish bilan davom etish |
| Bekor qilingan yuklash biriktirilmaydi: `request.signal` (J-22, `212f3a7`) | Eski yuklash yangisining o'rnini egallashi mumkin edi | Bazada vaqt bo'yicha solishtirish (yangi migratsiya kerak) |
| Q-1 ni ekspertdan oldin qo'llash mumkin (taklif, egasi qaror qiladi) | Migratsiyalar muzlatilgan; tuzatishlar yangi migratsiya bilan; D-69 bazada majburiy | D-70 bo'yicha ekspertni kutish |
| I moduli `feat/portfolio-launch` ustida (alohida branch `feat/i-integration`) | P bilan aralashmasin; PL auth o'zgarishlari (ixtiyoriy TOTP) bilan mos; `develop` da ular yo'q | `develop` (sinov stekiga mos emas); P branchi (aralashadi) |
| I: bitta jadval `il_lessons`, bosqichlar/materiallar `jsonb` bazada tekshiriladi; fayl yo'q (havola); rubrikasiz qaror — tasdiqlash/qaytarish | MVP; rubrika D-63 bo'yicha tasdiqlanmagan; Storage — alohida qaror | Rubrikani o'ylab topish; fayl yuklash |
| I: marshrut `/integration`, prefiks `il_`, hujjat `docs/modules/innovative-lessons/` | COORDINATOR-AUDIT 10-bo'lim taklifi va Q-6 papka qoidasi | — (marshrut va prefiks hali tasdiqlanmagan) |
| Formalar `onSubmit` + `startTransition` (I) | React 19 `action` xato bo'lsa formani tozalardi | `<form action>` |
| Asosiy papka doim P branchida (dev server); boshqa modul ishi koordinator papkasida | P sahifasi 404 hodisasi (CP-10) | Asosiy papkada branch almashtirish |
| Ekspert biriktirish interfeysi alohida `feat/admin-expert-assignments` branchida, PL ustida (`b27a121`) | Admin bo'limi umumiy (P ham, I ham ishlatadi); bazadagi `assign_expert`/`revoke_expert_assignment` tayyor — migratsiya kerak emas | P yoki I branchiga qo'shish (ikkinchisida takrorlanardi) |
| Guruh nomi ≤ 40 belgi (forma va server amali) | Baza cheklovi `char_length(group_name) between 1 and 40`; avval formada 60 edi — 41–60 belgili guruh noaniq xato berardi | Bazadagi chegarani kengaytirish (migratsiya) |
| Takroriy biriktirish va faol bo'lmagan ekspert — bitta `assignmentFailed` xabari | Baza ikkalasiga ham PL002 qaytaradi; xabar ikkala sababni aytadi | Bazaga yangi xato kodi (migratsiya) |
| PR tartibida admin branch P va I'dan oldin (2a) | Ikkala modulda ekspert ko'rigi shu interfeysga tayanadi; birlashtirish mashqida toza | Oxirida birlashtirish |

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
