# PILLA — yakuniy mahsulotga tayyorlik (asosiy nazorat hujjati)

> Egasi va ChatGPT nazoratchisi uchun. Har sessiyada yangilanadi; sessiya uzilsa ish shu hujjat va Git'dan davom etadi.
> Holatlar: **COMPLETE** — ishlaydi, dalil bilan; **PARTIAL** — qisman; **MISSING** — yo'q; **BLOCKED** — tashqi kalit,
> ekspert tasdig'i yoki egasi qarori kerak; **UNVERIFIED** — tekshirilmagan. Tasdiqlanmagan ish «tayyor» deb yozilmaydi.
> Ustuvorlik: **U1** — yakuniy mahsulot uchun majburiy, **U2** — muhim, **U3** — keyinroq.

**Yangilangan:** 2026-12-06 (tungi direktiva: dizayn, email kodi, emailsiz hisob, bosh sahifa, chat, L-1 tarixi, AI auditi).
**Ish branchi:** `feat/scale-readiness` (P + I + L-1 + L-2 + A); ustida ketma-ket feature branchlar, eng uchi — `feat/ai-mentor-audit` (hammasini o'z ichiga oladi). `main`/`develop` va `preview/p-i-local` ga merge/push yo'q (egasi ruxsati kerak).
**Batafsil audit:** [PILLA-UMUMIY-AUDIT-2026-12-05.md](PILLA-UMUMIY-AUDIT-2026-12-05.md).

## Hozirgi ish (navbat)

| # | Ish | Holat |
|---|---|---|
| 1 | 2000 foydalanuvchi: yuklama sinovi (k6, sinov steki) | **o'lchandi** — [LOAD-TEST.md](LOAD-TEST.md): 3 nusxa, 300 VU — p95 232 ms, 0 % xato |
| 2 | Admin foydalanuvchilar ro'yxati: sahifalash | **bajarildi** (`3b3e411`) |
| 3 | Ichki chat: baza + veb + fayl + moderatsiya | **bajarildi** (`4aeb166`); xavfsizlik tuzatishlari `db3049c` (yashirilgan xabar faqat Admin'ga), `d4a9eee` (MFA sharti bazada) |
| 4 | L-1 kontenti: 11 bo'lim × 5 mavzu (AI qoralama) | **bajarildi** (`bade59a`): 55 mavzu, 417 mashq; ekspert ro'yxati — [L1-EXPERT-REVIEW.md](L1-EXPERT-REVIEW.md) |
| 5 | Ta'lim shakli (kunduzgi/kechki/sirtqi) | **bajarildi** (`ab35b55`) |
| 6 | Admin: umumiy ko'rinish, audit jurnali, muassasalar | **bajarildi** (`93320b2`) |
| 7 | AI mentor: lokal Ollama provayderi, orchestrator + auditor, veb sahifa | **bajarildi** (`7eb2214`; xavfsizlik `72b59c9`; `/mentor` sahifasi — shu commit) |
| 8 | Bildirishnomalar markazi | **bajarildi** (`44716f1`, `d4a9eee`) |
| 9 | L-2: tanlov va baholash interfeysi; sinov buyurtmasini qaytarish | **bajarildi** (`35e2e5f`) |
| 10 | Zaxira va tiklash skripti + sinov | **bajarildi** (`5a786da`): sinov stekida 78 jadval, 28 403 qator mos, tiklash 7 s |
| 11 | Push `feat/scale-readiness`, CI, lokal preview'ga qo'shish, asosiy lokal bazaga migratsiyalar (zaxiradan keyin), brauzerda rollar bo'yicha tekshiruv | **bajarildi lokalda**: CI 207 yashil; zaxira `pilla-20261205T144506Z`; 6 migratsiya asosiy lokal bazada; L-1 qoralamalari (528 yozuv, nashr qilinmagan) import; 3000-portda talaba/Expert/Admin tekshiruvi (topilgan 360 px toshishi `4c7b0af` da tuzatildi). `preview/p-i-local` push — **egasi tasdig'i kutilmoqda** |
| 12 | L-1 yozma javob (insho): topshiriq (Expert qoralama, Admin nashr), talaba javobi (so'z hisoblagichi, chegara), Expert/Admin ko'rib chiqishi (qabul / izoh bilan qaytarish — ball yo'q, AI baholamaydi), talabaga bildirishnoma, 4 til | **bajarildi** (`9ceaaef` baza, `bd277bd` veb, CI 215 yashil): baza 7 + tozalash 1, unit 5, brauzer 4 (axe, 360 px × 4 til); sinov stekida tekshirildi. Topshiriq matnlarini ekspert tayyorlaydi — hozircha topshiriq yo'q |
| 13 | L-1 ekspert ko'rigi belgisi (ma'ruza, mashq, sinov, yozma topshiriq): faqat L ga biriktirilgan Expert qo'yadi/olib tashlaydi, matn tahrirlansa avtomatik o'chadi, nashr/arxivda saqlanadi; Admin muharrirda va ro'yxatda ko'radi, «ekspert ko'rmagan qoralamalar» soni; nashr bloklanmaydi (Admin qarori) | **bajarildi** (`0b82fca`, CI 216 yashil): baza 4 + tozalash 1, brauzer 1; asosiy lokal bazada (zaxiradan keyin), 3000-portda tekshirildi |
| 14 | Yuklangan rasmlardan EXIF/GPS va boshqa metama'lumotni olib tashlash (talabalar maktab amaliyotidan rasm yuklaydi — joylashuv oshkor bo'lmasin) | **bajarildi** (shu commit): unit 5, haqiqiy JPEG/PNG tozalangandan keyin ochiladi; yuklash brauzer sinovlari (chat, L-2, A, P, portfolio) 27/27 |
| 15 | Dizayn tizimi v2 (qurt → pilla → kapalak, P·I·L·L·A navigatsiyasi) | **bajarildi** (`feat/design-system`: `42f3e29`, `0505437`; CI 226 yashil) |
| 16 | Ro'yxatdan o'tishda email bir martalik kod (D-71) | **bajarildi lokalda** (`feat/auth-email-otp`: `e711e5b`, `a2517ac`, `0875f62`; CI 228 yashil); ishchi SMTP — BLOCKED (B-06), xat faqat lokal Mailpit'ga |
| 17 | Admin emailsiz hisob ochadi (D-72): username, bir martalik faollashtirish kodi, foydalanuvchi parolni o'zi o'rnatadi | **bajarildi** (`feat/admin-accounts`: `921c11e`, `f43f53f`; CI 229 yashil; brauzer 3 test) |
| 18 | Bosh sahifa: «Keyingi qadamlar» (`my_progress()` dan) va «So'nggi faollik» | **bajarildi** (`feat/dashboard-activity`: `c183fa0`; CI 230 yashil) |
| 19 | Chat: o'qildi belgisi, qidiruv, aloqa uzilishi/tiklanishi (D-73; Realtime emas — 5 s so'rov) | **bajarildi** (`feat/chat-upgrades`: `54f7553`; brauzer `chat-upgrades.spec`) |
| 20 | L-1 kontent tarixi (D-74): oldingi versiya to'liq matni, muallif, ekspert belgisi, o'zgargan maydonlar | **bajarildi** (`feat/l1-revisions`: `ccc95a3`; PGlite 4, brauzer 1) |
| 21 | AI mentor auditi: soxta provayder javobi ochiq belgilanadi; pullik provayder standartda o'chiq | **bajarildi** (`feat/ai-mentor-audit`: `56c912c`; jonli tekshiruv — lokal xizmat (fake) + brauzer) |
| 22 | Admin statistika va analitika markazi (D-75): davr/bo'lak/7 filtr, KPI, o'sish, faollik, modullar, topshiriq va testlar, taqsimot, portfolio; taqdimot rejimi, chop etish/PDF hisoboti, CSV va Excel; sinov hisobi belgisi (audit bilan) — sinov hisoblari raqamlarga kirmaydi | **bajarildi lokalda** (`feat/admin-analytics`; PGlite 6, unit 11, brauzer `admin-analytics.spec` — raqamlar SQL bilan solishtiriladi; asosiy lokal bazaga migratsiya — egasi ruxsati bilan) |
| 23 | L-1 kontentini Admin dasturchisiz boshqaradi (D-76): bo'limlar bazada (4 tilda nom, tartib, arxiv, bo'sh bo'limni o'chirish; arxivdagi bo'limda chop etilgan kontent bo'lmaydi), kichik mavzular, mavzu va mashq tartibi, «ekspert ko'rigida» holati, tarixdan bir tugma bilan tiklash (testlar ham), yozma topshiriq qoralamasini o'chirish, mavzu rasmlari va fayllari (yopiq bucket, EXIF olib tashlanadi, tavsif majburiy) | **bajarildi lokalda** (`feat/l1-admin-content`; PGlite 14 yangi (jami 834), unit 16 yangi (jami 538), brauzer 2 yangi spec (to'liq to'plam 122/123, 1 o'tkazildi); asosiy lokal bazaga 2 migratsiya — egasi ruxsati bilan) |

## 3.1. Foydalanuvchilar va ro'yxatdan o'tish

| Talab | Holat | Dalil | Yetishmaydi | U | Reja |
|---|---|---|---|---|---|
| Ism, familiya, otasining ismi, muassasa, fakultet, yo'nalish, kurs, guruh, telefon; tug'ilgan sana/joy ixtiyoriy | COMPLETE | `lib/auth/registration-schema.ts`, `auth.spec.ts` | — | — | — |
| Kunduzgi / kechki / sirtqi ta'lim shakli | COMPLETE | `20261207110000_profile_study_form.sql` (CHECK, `create_registration`/`resubmit_registration`), forma maydoni (majburiy), Admin arizalar sahifasi; PGlite + unit + `auth.spec.ts` | — | — | — |
| Validatsiya | COMPLETE | zod sxemasi, unit testlar | — | — | — |
| Takroriy hisobning oldini olish | COMPLETE | `profiles` da `username`, `phone`, `email` UNIQUE | — | — | — |
| Xavfsiz autentifikatsiya | COMPLETE | HttpOnly seans, bazadagi urinishlar chegarasi, seansga bog'liq kirish, ixtiyoriy TOTP | Admin uchun TOTP majburiy emas (D-67) | U2 | egasi qarori |
| Login va parolni tiklash | PARTIAL | `/recover`: Admin bergan bir martalik kod; email orqali tiklash kodi bor, SMTP yo'q | SMS/email jo'natish | BLOCKED | SMTP (B-06), SMS provayder |
| Ro'yxatdan o'tishda email tasdiqlash (bir martalik kod) | COMPLETE lokalda (SMTP BLOCKED) | D-71, `20261208100000_signup_email_codes`; brauzer: Mailpit orqali kod; CI 228 | ishchi SMTP (B-06) | U1 |
| Emailsiz foydalanuvchini Admin ochadi | COMPLETE | D-72, `/admin/users/new`: username (yoki familiya.ism), bir martalik kod 7 kun, parolni foydalanuvchi o'zi o'rnatadi, takroriy login/telefon rad, audit `users.created`; maxfiy kalit faqat serverda; `admin-accounts.spec.ts` | — | — |
| Admin yordamida tiklash | COMPLETE | Admin → Foydalanuvchilar → «Tiklash kodi» | — | — | — |
| Foydalanuvchilarni boshqarish, rollar, bloklash | COMPLETE | `/admin/users` (sahifalash, 50 tadan), `admin.spec.ts` | — | — | — |

## 3.2. Admin panel

| Talab | Holat | Dalil | Yetishmaydi | U |
|---|---|---|---|---|
| Talabalarni ko'rish va boshqarish | COMPLETE | `/admin/users`: qidiruv, holat, muassasa, kurs, ta'lim shakli va guruh filtrlari (sahifalash filtrni saqlaydi), rollar, «Xabar yozish»; `admin-console.spec.ts` | — | — |
| OTM, fakultet, yo'nalish, kurs, guruhlarni boshqarish | PARTIAL | `/admin/institutions`: qo'shish (4 til), tahrirlash, arxivlash/qaytarish, takroriy nom rad etiladi; `admin-console.spec.ts` | fakultet/guruh hozircha erkin matn (ma'lumotnoma yo'q) | U2 |
| Faollik va yutuqlar statistikasi | COMPLETE (iso) | `/admin/overview` — statistika va analitika markazi (`admin_analytics`, D-75): jami/bugun/7/30 kun, davrda yangi, faol va nofaol; kun/hafta/oy/yil dinamikasi; modullar, topshiriq va testlar, fakultet/mutaxassislik/kurs/ta'lim shakli taqsimoti, portfolio va loyihalar; filtrlar; taqdimot, PDF hisobot, CSV/Excel; sinov hisoblari chiqariladi; `admin-analytics.spec.ts` | asosiy lokal bazaga migratsiya `20261209100000` — egasi ruxsati bilan | — |
| P, I, L-1, L-2, A natijalari | COMPLETE | `/admin/overview` — beshala modul + chat bitta sahifada; haqiqiy va sinov buyurtmalari alohida | — | — |
| Portfolio va loyihalar moderatsiyasi | COMPLETE | `/admin/portfolio`, `/projects/manage` | — | — |
| Foydalanuvchilar bilan muloqot | COMPLETE | `/messages` (3.8 ga qarang), Admin foydalanuvchiga o'zi yoza oladi | — | — |
| Amaliyot jarayonini boshqarish | COMPLETE | `/practice/manage` | — | — |
| Kontentni boshqarish | PARTIAL | P, L-1 boshqaruvi; L-1 Expert qoralama → Admin nashr; L-1 tahrirlar tarixi (D-74); **D-76:** L-1 bo'limlari, mavzu va kichik mavzular, nazariya, misollar, rasm va hujjatlar, mashqlar, testlar, javoblar, izohlar, tartib, qoralama/ko'rik/nashr/arxiv — hammasi Admin panelidan (23-ish) | L-1 «ekspert ko'rigi» belgisi qo'shildi (13-ish): biriktirilgan Expert belgilaydi, tahrirda o'chadi, Admin ko'radi; P/I/A da ekspert tasdig'i — rubrikalar bilan (BLOCKED) | U2 |
| AI funksiyalarini boshqarish va monitoring | PARTIAL | `/admin/overview` → «AI xizmati»: ulanmagan / ishlamayapti / ishlayapti, provayder, qoralama promptlar yoqilganmi (`/ai/health`, pul sarflanmaydi); xizmat jurnali (har qadam: agent, model, kechikish, tokenlar — matnsiz), budjet/tezlik chegarasi | promptlarni Admin panelidan tasdiqlash oqimi (ekspert jarayoni bilan) | U2 |
| Audit va tizim jurnallari | COMPLETE | `/admin/audit` (`audit_logs_masked`, amal bo'yicha filtr, keyset sahifalash) | tizim (server) jurnallari — hosting bilan | U3 |

## 3.3–3.7. Modullar

| Modul | Holat | Dalil | Yetishmaydi | U |
|---|---|---|---|---|
| P — Pedagogik kuzatuv | COMPLETE (kontent BLOCKED) | baza 30, unit 37, e2e 7, brauzer 17 test | videoga savollar, talabaning o'z videosi; xarita/rubrika ekspert tasdig'i (BLOCKED) | U2 |
| I — Fanlararo integratsiya | PARTIAL | baza 10, unit 5, brauzer 8 | rubrika (D-63, BLOCKED), fayl ilovalari, AI yordam | U2 |
| L-1 — Lingvistika | PARTIAL (kontent ekspertda BLOCKED) | baza 26, unit 40, brauzer 12; 11 bo'lim × 5 mavzu, 417 mashq (`bade59a`; 2–5-mavzular AI qoralama, faqat qoralama sifatida import qilinadi); umumiy takrorlash testi L-GEN-01 (22 savol, `fc1c664`); asosiy lokal bazada qoralama sifatida, talaba ko'rmaydi | ekspert tasdig'i ([L1-EXPERT-REVIEW.md](L1-EXPERT-REVIEW.md)), pre/post test savollari (tadqiqotchi), Milliy sertifikat simulyatori (BLOCKED: rasmiy format va BMBA ruxsati); yozma javob (insho) — **qo'shildi** (pastda, 12-ish), topshiriq matnlari ekspertdan | U1 |
| L-2 — Loyihalar | COMPLETE (to'lov BLOCKED) | `35e2e5f`: tanlovlar sahifalari, himoya bahosi (sana Toshkent vaqti bo'yicha tekshiriladi), faqat sinov buyurtmasini qaytarish (`pj_refund_test_order`, haqiqiy buyurtma rad etiladi); `projects-competition.spec.ts` | Click/Payme (BLOCKED, B-09) | — |
| A — Amaliyot va portfolio | COMPLETE (mezonlar BLOCKED) | baza 54, unit 21, brauzer 1 to'liq oqim; CI 201–204 | 9 mezonni kafedra tasdiqlashi (BLOCKED) | — |

To'lov: sinov rejimi uch shart bilan qulflangan; haqiqiy to'lov provayderi ulanmagan va soxtalashtirilmaydi.

## 3.8. Ichki chat

| Talab | Holat | Dalil |
|---|---|---|
| Xabar yuborish/qabul qilish, tarix, o'qilgan/o'qilmagan, fayl (PDF/rasm/hujjat, ≤10 MiB, ichi tekshiriladi), suhbatni yopish/qayta ochish, Admin javoblari va moderatsiyasi (sabab bilan yashirish), spam chegarasi, begona foydalanuvchi uchun 404 | COMPLETE | `4aeb166`: `20261207100000_internal_chat.sql`, `internal-chat.test.ts` (12 test), `chat.spec.ts` (brauzer, 360 px × 4 til, axe) |
| Yashirilgan xabar matni va fayli API orqali ham faqat Admin'ga | COMPLETE (commit navbatda) | xavfsizlik ko'rigi topilmasi (MEDIUM) tuzatildi: RLS + `ch_hidden_messages` (egasi faqat belgini ko'radi) |
| O'qildi belgisi, suhbatlar qidiruvi, aloqa uzilishi/tiklanishi | COMPLETE | D-73, `20261208120000_chat_receipts_search`; «Yuborildi/O'qildi» oxirgi o'z xabari ostida; qidiruv mavzu va matn bo'yicha (begona suhbat chiqmaydi); `chat-upgrades.spec.ts` (offline emulyatsiya) |
| Bildirishnomalar | COMPLETE | chat: o'qilmaganlar soni; umumiy markaz `/notifications` (audit jurnalidan: P, I, L-2, A qarorlari, ro'yxat, taklif, Expert biriktirish) |

Bu Telegram integratsiyasi emas: Telegram'ga o'xshash ichki chat.

Texnologiya qarori: brauzerda Supabase mijozi yo'q (xavfsizlik qarori, seans HttpOnly cookie'da) — shuning uchun Realtime o'rniga
server orqali qisqa so'rov (polling, 5 s, faqat sahifa ko'rinib turganda; D-73). Bu jonli (Realtime) emas — 5 soniyagacha kechikish bor.
2000 foydalanuvchida bu yuklama kichik (o'lchanadi).

## 4. AI mentor (Multi-Agent)

| Talab | Holat | Dalil | Reja |
|---|---|---|---|
| Provayder adapteri, timeout, retry, fallback, log, byudjet | COMPLETE (xizmatda) | `apps/ai` (FastAPI), 351 pytest; mentor budjeti kirish tokenlarini ham band qiladi, shaxsiy ma'lumot barcha maydonlardan olinadi (`72b59c9`) | — |
| Real provayder bilan funksional sinov | PARTIAL | bepul lokal Ollama adapteri; [MENTOR-LIVE-CHECK.md](../apps/ai/docs/MENTOR-LIVE-CHECK.md): hamma so'rov 200, lekin sifat past va 40–220 s | ekspert tasdiqlagan promptlar, kuchliroq model (egasi), RAG |
| 9 agent, orchestrator, auditor, 2 tuzatish sikli | COMPLETE (xizmatda; promptlar AI qoralama — BLOCKED) | `7eb2214`: `mentor/` (orchestrator 7 mutaxassisdan ≤2 tasini tanlaydi, auditor, ≤2 tuzatish, manbasiz da'vo belgilanadi, baho so'rovi rad etiladi); tasdiqlanmagan promptda `503 prompt_not_approved` | promptlarni ekspert tasdig'i |
| Veb interfeys (AI mentor sahifasi) | COMPLETE | `/mentor`: imzolangan so'rov (`lib/ai/mentor.ts`), har javobda «rasmiy baho emas»; qoralama promptda «Sinov rejimi», auditor hal qilmasa «mutaxassis bilan tekshiring», manbasiz da'volar ro'yxati; javobni sinov (soxta) provayderi qaytarsa — «Sinov javobi, haqiqiy AI emas» (2026-12-06 auditi); xizmat ulanmagan / prompt tasdiqlanmagan / chegara — ochiq xabar. `ai-mentor.test.ts` (8), `mentor.spec.ts` (360 px × 4 til, axe). Jonli sinov (sinov steki + Ollama): savol → orkestrator → lingvistika → auditor, 2 tuzatish, 112 s; tasdiqlanmagan promptda modelga so'rov ketmaydi | — |
| Multimodal (rasm, hujjat, audio, video) | MISSING | — | U3: hujjat matni; rasm — model imkoniyatiga qarab |
| AI rasmiy baho qo'ymaydi | COMPLETE | `official: false` (xizmat), A da CHECK | — |
| Pulli provayder | BLOCKED | egasi qarori (B-07) | — |

## 5–6. Yagona tajriba, tillar, interfeys

| Talab | Holat | Izoh |
|---|---|---|
| Bitta hisob bilan barcha modullar | COMPLETE | `/app` bosh sahifasi, beshala modul ochiq |
| Shaxsiy dashboard va umumiy progress | COMPLETE | `f49ca58`: `my_progress()` (faqat o'z sonlari, faol + MFA) → `/app` da har modul kartochkasida progress satri va chiziq; asosiy lokal bazada tekshirildi (zaxira `pilla-20261205T152455Z`) |
| Yagona portfolio | COMPLETE | A portfoliosi P/I/L-1/L-2 ishlarini yig'adi |
| Bildirishnomalar | COMPLETE | `/notifications` + sarlavhada qo'ng'iroq; `notifications.spec.ts` (360 px × 4 til, axe) |
| 4 til | COMPLETE | `i18n:check` — 2652 kalit × 4 til |
| 360 px, axe | COMPLETE | brauzer testlari (har modul) |

## 7. 2000 foydalanuvchi

| Talab | Holat | Dalil |
|---|---|---|
| Yuklama sinovi | **o'lchandi: 1 nusxa 150 VU — p95 207–295 ms; 3 nusxa 300 VU — p95 232 ms, 133 so'rov/s, 0 % xato. 2000 bir vaqtdagi foydalanuvchiga tayyor deb aytilmaydi (production'da qayta o'lchash)** | [LOAD-TEST.md](LOAD-TEST.md) |
| Indekslar | COMPLETE (issiq yo'llar) | audit; `20261207090000_practice_review_perf.sql` (A ko'rib chiqish navbati) |
| Pagination | PARTIAL | Admin foydalanuvchilar, audit jurnali, chat ro'yxati — tayyor; boshqa ro'yxatlar bitta talaba doirasida |
| Rate limit | PARTIAL (ongli qaror) | bazada (barcha nusxalar uchun umumiy): kirish, ro'yxatdan o'tish, tiklash, MFA, parol, chat xabar/suhbat/fayl. Jarayon xotirasida (har nusxa alohida — N nusxada chegara N barobar): modul saqlash/yuklash, bildirishnoma, AI mentor (AI xizmatining o'z budjeti bor). Bular ikkinchi to'siq; bazaga ko'chirish har so'rovga yozuv qo'shadi (2000 foydalanuvchida qimmat). Ishchi serverda nusxalar soni aniq bo'lgach qayta ko'riladi |
| Kesh, background jobs, AI navbati, xatolar kuzatuvi | MISSING | U2 |
| Zaxira va tiklash | PARTIAL | `tools/backup/` skriptlari + tiklash mashqi (sinov steki, 7 s); serverda cron va WAL arxivi — server bilan (BLOCKED) |

## 8. Xavfsizlik

Batafsil: auditning 8-bo'limi. Critical/High topilma yo'q. Bu sessiyadagi avtomatik xavfsizlik ko'rigi 2 ta MEDIUM topdi —
ikkalasi tuzatildi va test bilan yopildi: chat yashirilgan xabari API orqali egasiga ko'rinardi (`db3049c`); chat va
bildirishnomalarda baza MFA shartini tekshirmasdi (`d4a9eee`). Bog'liqliklar: `pnpm audit --prod` — critical/high yo'q,
2 moderate faqat ishlab chiqish vositasida; Dependabot sozlandi (`1b67c5f`, `main`ga tushgach ishlaydi).
Mentor xizmati ko'rigi (2 MEDIUM: ilova nomi/manba sarlavhasi tozalanmasdi; budjet kirish tokenlarini hisobga olmasdi) — `72b59c9` da
tuzatildi va test bilan yopildi.
Saqlash muddati tozalashi: mexanizm bor (`purge_security_events`, anonimlashtirish), muddatni egasi belgilaydi (B-05) — shundan keyin
serverda rejalashtiriladi.
Rasm metama'lumoti (EXIF/GPS, XMP, IPTC, izohlar) serverda olib tashlanadi — chat, L-2, A amaliyot, P media va portfolio
surati yuklamalarida (`lib/files/image-metadata.ts`; faqat Orientation qoladi, tasvir qayta kodlanmaydi, buzuq rasm rad etiladi).
Ochiq: CSP `unsafe-inline` (PPR inline skriptlari uchun ongli qaror, hujjatlangan), antivirus (ClamAV) yo'q, rozilik matni (yurist), saqlash muddati tozalashi rejalashtirilmagan.

## Tashqi to'siqlar (BLOCKED) — egasi yoki tashqi tomon

- Server, domen, SMTP, SMS; Click/Payme shartnomalari va kalitlari; pulli AI kaliti va byudjeti.
- Kafedra ekspertlari: P xaritasi/rubrikasi, A 9 mezoni, I rubrikasi, L-1 kontenti tasdig'i.
- Milliy sertifikat: rasmiy format va BMBA ruxsati.
- Huquqiy matnlar: maxfiylik, rozilik, voyaga yetmaganlar videosi, ommaviy oferta.

## Jurnal

- 2026-12-05: A yakunlandi (CI 201–203), preview push (`cc59f06`), umumiy audit (CI 204). Yuklama sinovi jihozlari
  (`tools/load`), 2000 talaba bilan birinchi o'lchov. Admin sahifalash. Chat bazasi. L-1 kontenti boshlandi.
- 2026-12-05 (kechqurun): `3b3e411` yuklama + A indeksi; `4aeb166` ichki chat; `ab35b55` ta'lim shakli; `93320b2` Admin
  umumiy ko'rinish/audit/muassasalar; `bade59a` L-1 kontenti (55 mavzu, AI qoralama). Xavfsizlik ko'rigi: chat RLS
  tuzatildi. To'liq brauzer sinovida topildi: sarlavhadagi o'qilmaganlar soni har sahifada so'ralib, tez yurganda 429
  berardi — tab ichida 30 s kesh bilan tuzatildi.
- 2026-12-05 (tun): `f1d44af` L kontent testi (5 mavzu), `5a786da` zaxira/tiklash, `1b67c5f` Dependabot, `dc30129` sxema
  hujjati, `44716f1` bildirishnomalar markazi, `d4a9eee` MFA sharti bazada + sarlavha 768 px. To'liq brauzer sinovi
  (iso): 95/100 o'tdi, 2 yiqilgan va 2 ishga tushmagan test tuzatildi va qayta o'tdi.
- 2026-12-05 (tun, 2): `fc1c664` L-1 umumiy test, `35e2e5f` L-2 tanlov/baholash/sinov qaytarish, `7eb2214` AI mentor
  (Ollama), `2ab91fc` yuklama 3 nusxa, `d64d0cf` CI chegaralari; CI 207 yashil. Asosiy lokal baza zaxiralandi, 6 migratsiya
  qo'llandi, L-1 qoralamalari import qilindi (nashrsiz). 3000-portda rollar bo'yicha brauzer tekshiruvi: chat (talaba ↔ Admin,
  jonli javob, yopish), bildirishnomalar, Admin sahifalari, L-2 to'lovlar (faqat sinov qaytarish), ro'yxatdan o'tishda ta'lim
  shakli — ishlaydi; Admin arizalar kartochkasi 360 px da 80 px toshardi — `4c7b0af`. Mentor xavfsizlik ko'rigi — `72b59c9`.
- 2026-12-05 (tun, 3): `9cad95a` AI mentor veb sahifasi (`/mentor`; jonli sinov: sinov steki + Ollama, 112 s, «Sinov
  rejimi» belgisi bilan; tasdiqlanmagan promptda modelga so'rov ketmaydi), `f49ca58` bosh sahifa progressi (7-migratsiya
  asosiy lokal bazaga zaxiradan keyin). Lokal preview: `9d07c4d` (push — egasi tasdig'i kutilmoqda).
- 2026-12-05 (tun, 4): egasi tanlovi bo'yicha L-1 yozma javob (insho): `9ceaaef` baza (2 jadval, 5 funksiya, RLS, audit,
  bildirishnoma), veb — `/linguistics/essays`, `/linguistics/review`, `/linguistics/manage/essays`. Qarorni faqat inson
  qiladi; ball yo'q; AI baholamaydi. Sinov hisoblarini tozalash yangi jadvallarni ham o'chiradi.
- 2026-12-05 (tun, 5): `bd277bd` yozma javob veb qatlami (CI kutilmoqda), L-1 ekspert ko'rigi belgisi — AI qoralamalarini ekspert
  tekshiruvi jarayoni uchun (kim, qachon); AI materiali ekspert tasdiqlagan deb ko'rsatilmaydi — belgini faqat Expert qo'yadi.
- 2026-12-05 (tun, 6): 3000-portda rollar bo'yicha tekshiruvda topildi: L mashq va I dars muharririda qator kalitlari
  serverda so'rovlar bo'ylab o'sib borardi (gidratatsiya mos kelmasligi, `id`/`htmlFor`) — `88f1745`. Ikkala migratsiya
  asosiy lokal bazada (zaxiralar `pilla-20261205T174333Z`, `pilla-20261205T175855Z`); lokal preview `a47bd9d` (push — egasi
  tasdig'i kutilmoqda).
- 2026-12-05 (tun, 7): CI 217 (`88f1745`) yashil. Rasm yuklamalarida EXIF/GPS tozalash. Egasining tungi direktivasi qabul
  qilindi (dizayn tizimi, email OTP, emailsiz foydalanuvchi, chat, L-1 kursi, AI audit) — alohida feature branchlarda.
- 2026-12-06: tungi direktiva bo'yicha feature branchlar (ketma-ket, eng uchi `feat/ai-mentor-audit`): dizayn tizimi
  (CI 226), email bir martalik kodi (CI 228), Admin emailsiz hisob (CI 229), bosh sahifa faolligi (CI 230), chat
  o'qildi/qidiruv/aloqa (`54f7553`), L-1 kontent tarixi (`ccc95a3`), AI mentor auditi (`56c912c`). PGlite 814 test,
  unit 511, tegishli brauzer spec'lari yashil. Yangi migratsiyalar faqat izolyatsiyalangan sinov bazasida qo'llandi
  (asosiy lokal baza va preview — egasi ruxsatidan keyin, zaxira bilan).
