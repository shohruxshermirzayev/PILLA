# O'zgarishlar tarixi

Format: [Keep a Changelog](https://keepachangelog.com/). Sanalar Toshkent vaqti bo'yicha.

## [Chiqarilmagan]

### Qo'shildi

- Admin → Foydalanuvchilar: ekspertni modullarga biriktirish interfeysi (D-64). Faol Expert qatorida joriy biriktirishlar (modul — muassasa, guruh) va «Bekor qilish» tugmasi; yangi biriktirish formasi (modul, muassasa, ixtiyoriy guruh — 40 belgigacha, baza chegarasi bilan bir xil). Mavjud `public.assign_expert` va `revoke_expert_assignment` funksiyalari ishlatiladi — migratsiya yo'q. Takroriy faol biriktirish `assignmentFailed` xabari bilan rad etiladi; bekor qilingan yozuv o'chirilmaydi. Shu paytgacha bu interfeys yo'q edi: P va I modullarida ekspert ko'rigi faqat SQL orqali biriktirish bilan ishlardi. 4 til; brauzer testi (biriktirish, takror, bekor qilish, axe, 360 px).
- I moduli — Fanlararo integratsiya (integratsiyalashgan darslar), birinchi versiya AI'siz (D-63): talaba integratsiyalashgan dars rejasini tuzadi (2–5 fan, maqsad, kompetensiyalar, bosqichlar va metodlar, materiallar), topshiradi; Admin yoki biriktirilgan Expert tasdiqlaydi yoki izoh bilan qaytaradi. `il_lessons` + RLS + audit, 4 til, telefon ekrani. Testlar: baza 19, veb birlik 19, brauzer 4 ([docs/modules/innovative-lessons/](modules/innovative-lessons/README.md)).
- Phase 1, Admin bo'limi (D-53): ikki bosqichli kirish (TOTP) — sozlash va kirishda kod; arizalar navbati va qarorlar (tasdiqlash, ma'lumot so'rash, rad etish — izoh bilan); foydalanuvchilar — qidiruv, rol berish va olish, bloklash. Birinchi Admin buyrug'i `admin:create` (D-48). Brauzer testlari 33 ta (Admin oqimi, TOTP, axe).
- Phase 1, kirish qismining interfeysi (D-52): ro'yxatdan o'tish va kirish sahifalari (4 tilda, foydalanuvchi nomi bandligi yozish paytida tekshiriladi), hisob sahifasi — ariza holatlari (kutilmoqda, qo'shimcha ma'lumot so'ralgan — qayta yuborish formasi bilan, rad etilgan, bloklangan) va tasdiqlangan hisob uchun bosh sahifa; chiqish `POST /api/auth/logout` orqali; bosh sahifada ro'yxatdan o'tish va kirish havolalari. Brauzer testlari (Playwright): 30 ta — oqimlar, qulaylik (axe, ikki mavzu), telefon ekrani; CI'da har yuklashda.
- Phase 1, kirish qismining server tomoni (D-51): ro'yxatdan o'tish (Auth hisobi + ariza, muvaffaqiyatsizlikda qaytarib olish, "yetim" hisobni tozalash), username va parol bilan kirish, chiqish, seansni `proxy.ts` da yangilash, HttpOnly seans cookie'si, `GET /api/auth/username-available`; urinishlar chegarasi bazada (`rate_limit_hit`); parol siyosati umumiy paketda (`validatePassword`). Testlar: veb birlik 24 → 194, yig'ilgan server 21 → 39, haqiqiy Supabase bilan 20 ta yangi test; 30 ta ataylab buzish tekshiruvi. Sahifalar (forma) hali yo'q.
- Phase 1, ro'yxatdan o'tish — baza qismi (D-45–D-50): muassasalar ma'lumotnomasi, profilning ro'yxat maydonlari, qarorlar tarixi; ariza yaratish, ko'rib chiqish (tasdiqlash, rad etish, ma'lumot so'rash), qayta yuborish, bloklash, rol berish va olish funksiyalari — har biri ruxsat tekshiruvi va audit bilan bitta tranzaksiyada; "kamida bitta faol Admin" qoidasi trigger bilan va bir vaqtda bajarilgan amallarda ham; audit jurnalida yozilish tartibi (`seq`). Umumiy paketda: Auth identifikatori (`authIdentifier`) va baza xato kodlari (`DATABASE_ERRORS`). Testlar: 250 ta jarayon ichidagi PostgreSQL'da, 281 ta haqiqiy Supabase'da (haqiqiy Auth, TOTP va REST API bilan to'liq zanjir; ikki ulanishli poyga testlari); 35 ta ataylab buzish tekshiruvi. Server va sahifalar hali yo'q.
- 2-versiya hujjatlar to'plami (`docs/`, 23 ta hujjat) va qarorlar jurnali ([DECISIONS.md](DECISIONS.md)).
- Phase 0 auditi ([PHASE0_AUDIT.md](PHASE0_AUDIT.md)).
- Talablarni moslashtirish auditi ([REQUIREMENTS_ALIGNMENT_AUDIT.md](REQUIREMENTS_ALIGNMENT_AUDIT.md)) va uning hujjat tuzatishlari: 1-versiya hujjatlariga "ESKIRGAN" belgisi, agentlarning o'zaro baholashi, bildirishnoma arxitekturasi, D-27 va D-36 (egasining qarori va ish tartibi).
- GitHub Actions CI: yig'ish, lint, turlar, birlik testlari, baza testlari (PGlite va haqiqiy PostgreSQL 18).
- CI `compose` ishi: `infra/docker/compose.dev.yml` dagi PostgreSQL va Redis GitHub serverida ishga tushiriladi, migratsiyalar va 42 ta baza testi ular ustida. Topilma: `minio/minio` tasviri Docker Hub'da yo'q (K-04).
- [M0_READINESS.md](M0_READINESS.md): M0 tayyorgarligi tahlili, tarmoq va PR rejasi, himoya choralari.
- Phase 1: o'zbek kirill (`uz-Cyrl`) — lotin matnidan transliteratsiya (qoidalar, istisnolar, inson tuzatishlari fayli); bosh sahifa to'rt tilda va 2-versiya ranglarida (to'q ko'k, indigo, oltin); mazmuni besh modul va tadqiqot bo'limiga moslangan. Yig'ilgan serverda to'rt til uchun testlar.
- Holat fayllari (D-44): [PROGRESS.md](../PROGRESS.md), [BLOCKERS.md](../BLOCKERS.md), [TEST-STATUS.md](../TEST-STATUS.md). Ish `develop` tarmog'ida davom etadi.
- Migratsiya M7 ([M7_PARITY_REPORT.md](M7_PARITY_REPORT.md)): eski va yangi tizim taqqoslandi; [README.md](../README.md) yangi tizim uchun qayta yozildi, eski yo'l "eskirgan" deb belgilandi (o'chirilmagan).
- Migratsiya M6 ([M6_REPORT.md](M6_REPORT.md)): `apps/ai` — Python FastAPI skeleti: provayderlar uchun bitta shartnoma, Claude, OpenAI va Gemini adapterlari qobig'i (jonli API bilan tekshirilmagan), vaqt chegarasi, qayta urinish va zaxira mantiqi, `GET /ai/health`; 91 ta test. CI'da Python ishi va maxfiy kalitlar skaneri.
- Migratsiya M5 ([M5_REPORT.md](M5_REPORT.md)): veb-ilovaning server qatlami — muhit o'zgaruvchilarini tekshirish, Supabase server mijozlari, `GET /api/health` (eski `/api/v1/health` o'rni); `public.health()` funksiyasi; veb testlari (birlik va yig'ilgan server); haqiqiy Supabase bilan butun zanjir tekshiruvi. Paritet yakunlandi: 40 bog'langan, 2 bekor qilingan.
- Migratsiya M4 ([M4_REPORT.md](M4_REPORT.md)): RLS siyosatlari va aniq huquqlar; tasdiqlanmagan hisob faqat o'z ariza holatini ko'radi; Admin ruxsatlari faqat TOTP'dan o'tgan seansda; Technical Administrator uchun shaxsiy maydonlarsiz ko'rinishlar; rol testlari baza darajasida va REST API orqali.
- Migratsiya M3 ([M3_REPORT.md](M3_REPORT.md)): paritet ro'yxati va tekshiruvchisi (eski 42 testning har biri yangi tizimda o'z o'rniga ega ekanini CI tekshiradi); `asRole()` yordamchisi; test izolyatsiyasi testlari; test soni chegaralari ko'tarildi.
- Migratsiya M2 ([M2_REPORT.md](M2_REPORT.md)): `supabase/migrations/` — `profiles`, rollar (4 ta), ruxsatlar (18 ta), rol biriktirish, faqat qo'shiladigan audit jurnali; `accessV2` umumiy paketda; 82 ta baza testi jarayon ichidagi PostgreSQL'da va haqiqiy Supabase'da.
- Xavfsizlik (K-11): API rollaridan avtomatik huquqlar (jumladan TRUNCATE) olib tashlandi; test har bir jadvalni tekshiradi.
- Migratsiya M1 ([M1_REPORT.md](M1_REPORT.md)): `supabase/config.jsonc` (ochiq ro'yxatdan o'tish o'chiq, parol kamida 10 belgi, email tasdiqlash, TOTP), CI'da to'liq Supabase to'plami va 12 ta tekshiruv.
- Migratsiya M0 ([M0_REPORT.md](M0_REPORT.md)): `f0-final` tegi; CI'da eski fayllarni o'chirishdan va test soni kamayishidan himoya; `supabase-probe` ishi (Supabase PostgreSQL 17.12 da eski 42 test o'tadi).
- Lokal Docker tekshiruvi ([F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) §5a): Colima ishga tushirildi; compose'dagi PostgreSQL 18.7 va Redis lokal ishlaydi, migratsiyalar qo'llanadi, testlar 41/42.
- Supabase lokal tekshiruvi ([M0_READINESS.md](M0_READINESS.md) §1a): PostgreSQL 17.12, `uuidv7()` yo'q, kerakli kengaytmalar ro'yxati.
- Topilmalar: K-07 (`updated_at` ikki xil soat bilan yoziladi; D-39), K-08 (`config.jsonc`), K-09 (CLI telemetriyasi o'chirildi), K-10 (uyqu). Q-10 va Q-11 savollari egasi tomonidan hal qilindi (D-40, D-41).

### Tuzatildi

- Umumiy `FormMessage` muvaffaqiyat xabari: yashil matn yashil fon ustida sahifa fonida kontrast 4,5:1 ga yetmasdi (axe, yorug' mavzu, Admin portfoliosi). Endi matn asosiy rangda, holat — chegara va fonda (WCAG 1.4.3). Qulaylik testlariga muvaffaqiyat xabarlari qo'shildi (kirish sahifasi, Admin portfoliosi; ikki mavzu).
- Hisob sahifasi: seans tokenining imzosi to'g'ri, lekin profil topilmasa, sabab Auth'ning o'zidan (`getUser`) aniqlanadi. Auth foydalanuvchini yoki seansni tanimasa (boshqa muhitdan qolgan seans, o'chirilgan hisob) — «Seans eskirgan» xabari; hisob bor, ariza yo'q bo'lsa — avvalgi xabar. Ikkala holatda «Chiqish va qayta kirish» tugmasi (`POST /api/auth/logout`). Avval bu holat «ariza topilmadi, qayta ro'yxatdan o'ting» deb ko'rsatilardi va jurnalga yozilmasdi (2026-12-03, lokal muhit almashtirilganda topildi).
- Hisob sahifasi Admin seansida (TOTP'dan keyin) ochilmas edi: o'z profili va rollari filtrsiz so'ralgan, Admin esa barcha foydalanuvchilarni ko'radi. Endi so'rovlar foydalanuvchi kaliti bilan cheklangan (brauzer testi topdi).
- Qulaylik (axe topdi): sarlavhadagi logotip havolasi va til almashtirgich havolalarining nomi ko'rinadigan matnni o'z ichiga olmas edi (WCAG 2.5.3). Endi ko'rinadigan matn nomning boshida, to'liq nom ekran o'quvchi uchun qo'shimcha.
- Bir tranzaksiyada yozilgan audit yozuvlarining tartibi aniqlanmas edi (vaqti bir xil, identifikator millisekund aniqligida) — bitta test shu sababli ba'zan yiqilardi. Endi tartibni `audit_logs.seq` beradi (D-50).
- Test muhiti haqiqiy Supabase'dan farq qilardi: unda Auth manzili yagona emas edi. Endi yagona; muhit testi ikkala muhitda tekshiradi.
- Yig'ilgan serverda kirill sahifasi cheksiz yo'naltirishga tushardi (maxsus `/uz-cyrl` prefiksi sababli; ishlab chiqish rejimida ko'rinmasdi). Endi manzil til kodining o'zi: `/uz-Cyrl`; kichik harfli yozilish unga yo'naltiriladi.
- Bosh sahifadagi ikkinchi darajali havola telefonda 44 px dan past edi.
- `updated_at` yangilanishda ham baza soati bilan yoziladi (K-07, D-41). Avval ilova soati ishlatilgani uchun ilova va baza soatlari farq qilganda vaqt orqaga ketardi; lokal Docker'da bitta test yiqilardi.

### O'zgartirildi

- 1-versiya spetsifikatsiya `docs/v1/` ga ko'chirildi (tarix sifatida).
- Egasining qarorlari (2026-11-30): M0–M7 bosqichlariga ruxsat (D-40); D-29, D-30, D-31, D-32, D-38, D-39 tasdiqlandi; texnik qarorlar va ish tartibi Claude'ga topshirildi (D-44). Shu asosda D-33, D-34, D-37, D-42, D-43 qabul qilindi.
- Tuzatish: M4 hisobotida baza darajasidagi rol testlari soni 42 deb yozilgan edi — to'g'risi 39; M5 hisobotida muhit testlari 6 emas, 9.
- [DECISIONS.md](DECISIONS.md): PROPOSED holatining ta'rifi aniqlashtirildi — egasi tasdiqlamaguncha taklif qaror hisoblanmaydi.

## 2026-11-29 — F0 poydevori (1-versiya bo'yicha)

### Qo'shildi

- pnpm monorepo: `apps/web` (Next.js 16.4), `apps/api` (NestJS 12), `packages/shared`, `tools/content-templates`.
- Bosh sahifa: o'zbek, rus, ingliz tillari; yorug' va qorong'i mavzu; ipak tolasi chizmasi.
- Umumiy qoidalar: telefonni me'yorlashtirish, username tekshiruvi, o'zbek apostroflari, rollar va ruxsatlar (73 test).
- Baza asosi: foydalanuvchilar, rollar, ruxsatlar, faqat qo'shiladigan audit jurnali (42 ta baza va API testi).
- Mijoz uchun 5 ta kontent shabloni (Excel, Word).
