# PILLA — umumiy yakuniy audit (2026-12-05)

> Loyiha egasi va ChatGPT nazoratchisi uchun. Manba: kod, migratsiyalar, testlar va CI — branch `feat/a-practice-portfolio`
> (P + I + L-1 + L-2 + A birga) va asosiy lokal baza. Hujjat bilan kod farq qilsa, kod asos qilingan. Maxfiy qiymatlar yo'q.

## Qisqa xulosa

| Yo'nalish | Baho | Bir jumlada |
|---|---|---|
| P — Pedagogik kuzatish | **Tayyor, egasi qarorlari kutilmoqda** | To'liq oqim ishlaydi va sinovdan o'tgan; mezonlar ekspert tasdig'ini, video yuklash yo'li qarorni kutadi |
| I — Innovatsion darslar | **MVP, bo'shliqlar bor** | Reja → tekshiruv → versiyalar ishlaydi; baholash mezonlari, fayl ilovalari va AI qismi yo'q |
| L-1 — Lingvistik bilimlar | **MVP, bo'shliqlar bor** | Mexanizm kuchli; kontent faqat AI qoralamasi, Milliy sertifikat simulyatori va yozma javobni baholash yo'q |
| L-2 — Loyihalar | **MVP, bo'shliqlar bor** | Loyiha, moderatsiya, katalog tayyor; to'lov faqat sinov rejimida, tanlov/baholash interfeysi yo'q |
| A — Amaliyot va portfolio | **Tayyor, egasi qarorlari kutilmoqda** | Spetsifikatsiya to'liq bajarilgan; mezonlarni kafedra tasdiqlashi va fayl siyosati qoldi |
| AI mentor | **Qisman** | Python xizmat skeleti va himoyalar tayyor; veb ilovaga ulanmagan, RAG yo'q, promptlar tasdiqlanmagan |
| Kontent | **Tayyor emas** | Hamma o'quv kontenti AI qoralamasi; mijozdan kontent kelmagan |
| Xavfsizlik | **Kuchli poydevor, ochiq xavflar bor** | RLS 100%, yozish faqat funksiyalar orqali, audit; CSP, antivirus, bog'liqliklar skaneri, umumiy so'rov chegarasi yo'q |
| 2000 foydalanuvchi | **Arxitektura yetarli, isbotlanmagan** | Indekslar yaxshi; yuklama testi yo'q, paginatsiya o'rniga qattiq chegaralar, so'rov chegarasi bitta jarayon xotirasida |
| Production | **Tayyor emas** | Server, domen, SMTP, to'lov shartnomalari, Docker/TLS, zaxira avtomatikasi va monitoring yo'q |

**Umumiy hukm:** funksional jihatdan platforma yopiq pilot uchun deyarli tayyor (5 modul lokal preview'da birga ishlaydi,
CI yashil). Production'ga chiqishni ikki narsa to'xtatib turibdi: (1) egasi va tashqi tomon qarorlari — server, domen,
huquqiy matnlar, kontent, ekspertlar, to'lov shartnomalari; (2) infratuzilma muhandisligi — joylashtirish, zaxira,
monitoring, yuklama testi. Kod sifati emas, aynan shu ikkisi asosiy to'siq.

## Umumiy holat (tekshirilgan)

- Branchlar: hech biri `main`/`develop` ga merge qilinmagan. `preview/p-i-local` GitHub'da `cc59f06` (P + I + L-1 + L-2 + A), CI run 203 ✅.
- Asosiy lokal baza: P, I, L-1, L-2, A migratsiyalarining hammasi qo'llangan (`20261202…` – `20261206100000`);
  `public` sxemadagi har bir jadvalda RLS yoqilgan (RLS'siz jadval: 0). Production bazaga hech narsa qo'llanmagan.
- Testlar (CI chegaralari): Supabase PGlite 732, haqiqiy Supabase 763, veb unit 419, veb e2e 61, brauzer 97,
  integratsiya 31, umumiy 208, AI xizmati (pytest) 281. CI: run 201 ✅ (`42f420c`), run 202 ✅ (`3bb668b`, A branchi uchi).
- Eskirgan hujjatlar: L-2 README'dagi «Textarea muammosi P/I/L-1 da qolgan» (umumiy Textarea bilan tuzatilgan, `74321a1`);
  `CURRENT-STATE.md` da I migratsiyasi haqida bir-biriga zid qatorlar; L-1 `migration-plan.md` «qo'llanmagan» deydi —
  aslida asosiy lokal bazada qo'llangan. I va L-2 README'laridagi test sonlari `it.each` bilan hisoblanganga o'xshaydi.

## 1. P — Pedagogik kuzatish

- **Bor:** video darslar kutubxonasi, kuzatish xaritasi, vaqt belgili qaydlar, talaba tahlili, rubrika bo'yicha baholash
  (Admin yoki biriktirilgan Expert), Admin boshqaruvi va versiyalar. 7 jadval, rollback skripti.
- **Testlar:** baza 30, unit 37, e2e 7, brauzer 17.
- **Yo'q:** videoga savollar joylash; talaba o'z darsi videosini yuklab solishtirishi; AI video tahlili (4-bosqich).
- **Kutilmoqda:** xarita va rubrika — AI qoralamasi, ekspert tasdig'i kerak (paket `expert-review/` da tayyor);
  voyaga yetmaganlar ko'rinadigan video (B-05); katta video yuklash yo'li (TD-1, Node 300 s cheklovi), CDN/HLS yo'q (TD-3);
  Admin/Expert hali imzoli Storage havolasi yarata oladi (TD-10).

## 2. I — Innovatsion (integratsiyalashgan) darslar

- **Bor:** dars rejasi (bosqichlar, materiallar havola sifatida), yuborish, Expert/Admin tasdiqlashi yoki izoh bilan
  qaytarishi, o'z rejasini tekshira olmaslik, har yuborishda versiya.
- **Testlar:** baza 10 (+`it.each`), unit 5 (+`it.each`), brauzer 8.
- **Yo'q:** baholash mezonlari (D-63) — qaror faqat «tasdiqlash/qaytarish»; fayl ilovalari; AI bilan material yaratish va
  tekshirish (4-bosqich).
- **Kutilmoqda:** `/integration` yo'li va `il_` nomi (Q-6); ru/en modul nomi; rubrika; ilovalar uchun Storage qarori.

## 3. L-1 — Lingvistik bilimlar

- **Bor:** 11 bo'lim, ma'ruzalar, 7 turdagi mashqlar, ishlangan misollar, xatolar daftari, o'zlashtirish kuzatuvi,
  vaqtli testlar (oldingi/keyingi), manba belgilari; Expert qoralama yozadi, faqat Admin nashr qiladi.
- **Testlar:** baza 26, unit 40, brauzer 12.
- **Yo'q:** ma'ruzada rasm/diagramma; Milliy sertifikat formatidagi simulyator (D-60); yozma javob/esse va uni Expert
  baholashi; moslashuvchan mashqlar; tadqiqot eksporti.
- **Kontent:** `content/linguistics/L-01…L-11.json` — har bo'limda 1 ta mavzu (jami 11 mavzu, 31 mashq, 11 test), hammasi
  `source_type: ai`, ekspert ko'rmagan.

## 4. L-2 — Loyihalar

- **Bor:** loyiha yaratish, hammualliflar, versiyalar, fayllar (server tekshiruvi), litsenziya roziligi, Admin moderatsiyasi,
  katalog, statistika, sinov rejimidagi to'lov va yuklab olish huquqi. 15 jadval, yopiq bucket.
- **Testlar:** baza 27 (+`it.each`), unit 15 (+`it.each`), e2e 5, brauzer 2 (uzun to'liq oqimlar).
- **Qisman:** tanlovlar va loyiha baholash/himoya faqat bazada — kiritish sahifasi yo'q; qaytarish (refund) faqat server
  funksiyasi; narx o'zgartirish ekrani va tungi solishtirish yo'q.
- **To'lov:** Click/Payme ulanmagan (`configured: false`), adapter va callback yo'li yo'q. Sinov rejimi uch shart bilan
  qulflangan (muhit o'zgaruvchisi + lokal Supabase manzili + bazadagi belgi).
- **Kutilmoqda:** Click/Payme shartnomalari va kalitlari (B-09), fiskal chek, ommaviy oferta va qaytarish shartlari,
  litsenziya matni (`draft-1`, yurist).

## 5. A — Amaliyot va portfolio

- **Bor:** kundalik, darslar (I rejasini bog'lash), topshiriqlar va urinishlar, fayllar, portfolio (P/I/L-1/L-2 dan),
  7 bo'limli yakuniy hisobot (o'zgarmas versiyalar), 9 mezonli baholash (rahbar → Admin tasdig'i), tarix, JSON eksport,
  chop etish, statistika va CSV. 17 jadval, 40+ funksiya. Batafsil: [modules/practice-portfolio/README.md](modules/practice-portfolio/README.md).
- **Testlar:** baza 54, unit 21, brauzer 1 to'liq oqim (Admin → talaba → rahbar → Admin, begona, CSV, axe, 360 px × 4 til).
- **Xavfsizlik:** ikki mustaqil ko'rik (baza va veb), Critical/High/Medium yo'q, Low lar tuzatilgan.
- **Kutilmoqda:** 9 mezonni kafedra tasdiqlashi (asosiy bazada baholash shu sababli yopiq — to'g'ri holat); fayl chegaralari
  va video siyosati; mezon darajalari tavsifi hozir faqat o'zbekcha; mp4 Range yo'q (Safari).

## 6. AI mentor

- **Bor (kodda):** `apps/ai` — FastAPI xizmati: `/ai/health`, `/ai/generate`, `/ai/generate/stream`. Claude, OpenAI, Gemini
  adapterlari va soxta provayder; timeout, qayta urinish, zaxira provayder. Veb → AI so'rovlari HMAC imzo + vaqt + nonce
  bilan; 1 MiB chegarasi; foydalanuvchi bo'yicha so'rov chegarasi, kunlik token va USD byudjeti; shaxsiy ma'lumotni
  tozalash (`pii.py`, huquqiy xulosagacha o'chiq); manba belgilari. Har javob `official: false`. 8 vazifa turi, promptlar
  qoralama → tasdiqlangan oqimi. CI'da 281 pytest, tarmoqsiz.
- **Yo'q:**
  - veb ilovada AI chaqiruvi yo'q (faqat imzo moduli), interfeysda AI tugmasi yo'q; AI xizmati compose'da ishga tushmaydi;
  - hamma promptlar qoralama; `/ai/generate` tizim promptini chaqiruvchidan oladi — tasdiqlangan promptlar uchun alohida
    endpoint (AI-03) hali yo'q;
  - RAG yo'q: `kb_*` jadvallari, embedding, pgvector yo'q; ko'p agentli arxitektura faqat hujjatda (4-bosqich);
  - foydalanish hisobi bitta jarayon xotirasida (qayta ishga tushganda nolga tushadi).
- **«AI rasmiy baho bermaydi»:** A modulida bazada majburiy (`pp_ai_feedback.official = false` CHECK, yozuv o'zgarmaydi,
  faqat server kaliti yozadi; rasmiy baho alohida jadvalda, inson tasdig'i bilan). P'da baho faqat inson. Boshqa modullarda
  AI jadvali yo'q.
- **Pulli xizmat:** yoqilmagan, kalit yo'q; kalitsiz xizmat `ready: false`.
- **Yoqish uchun:** provayder, kalit va oylik byudjet (B-07); talabalar ma'lumotini xorijiy provayderga yuborish bo'yicha
  huquqiy xulosa (B-05); promptlarni Expert tasdiqlashi; narxlar; keyin muhandislik: AI-03, veb mijoz va interfeys
  (AI ishlamasa ham sahifa ishlaydi), foydalanish hisobini bazaga ko'chirish, joylashtirish, kerak bo'lsa RAG.

## 7. Kontent

- **Repoda bor (hammasi AI qoralamasi):** L-1 — 11 mavzu; P — rubrika (7 mezon × 4 daraja) va diagnostika xaritasi
  (13 bo'lim), bazada `draft`, tasdiqlash uchun ekspert xulosasi majburiy; A — 9 mezon, `ai_draft`. I va L-2 kontentsiz
  (foydalanuvchi kiritadi). `content-templates/` — 5 ta bo'sh shablon (kompetensiyalar, test savollari, dars, amaliy topshiriq
  va rubrika, audio ro'yxati). Excel/Word import qiluvchi yo'q (D-62 rejada).
- **Mijoz so'rovnomasi** (`CLIENT_CONTENT_QUESTIONNAIRE.md`): javob yo'q.
- **Mijoz/kafedra berishi yoki tasdiqlashi kerak:** kompetensiyalar ro'yxati; diagnostik va yakuniy testlar (tadqiqot
  vositasi); L-1 ning 11 bo'limi uchun ma'ruza, mashq, test va audio; Milliy sertifikat savollari — manbasi va BMBA yozma
  ruxsati bilan (rasmiy savol to'qib chiqarilmaydi); P xaritasi va rubrikasi, A mezonlari, I rubrikasi bo'yicha ekspert
  xulosasi; loyiha talablari va mualliflik siyosati; maktab o'qituvchisi baholash shakli; o'qituvchi va ota-ona roziligi bilan
  namunaviy dars videolari; hamma materiallarga huquq; kontent kirituvchi mas'ul shaxs.
- **Tillar:** interfeys 4 tilda (uz, uz-Cyrl, ru, en). O'quv kontenti: P rubrikasi uz/ru/en (ru/en mashina qoralamasi),
  L-1 faqat o'zbek lotin, A daraja tavsiflari faqat o'zbekcha; o'zbek kirill o'quv kontenti yo'q.

## 8. Xavfsizlik

- **Kuchli tomonlar (tekshirilgan):**
  - RLS barcha 73 jadvalda; test har bir `public` jadvalni, view'lardagi `security_barrier` ni va API rollari huquqlarining
    aniq ro'yxatini tekshiradi.
  - API rollariga faqat SELECT (bitta istisno: `profiles(locale, theme)` UPDATE); yozish 290 ta `SECURITY DEFINER`
    funksiya orqali, hammasida `search_path` qotirilgan.
  - Seans: HttpOnly cookie, brauzerda Supabase mijozi yo'q, refresh token aylanishi, seans tugasa bazada kirish darhol
    yopiladi; TOTP ixtiyoriy.
  - Kirish urinishlari chegarasi bazada (bir nechta server nusxasida ham ishlaydi), kalitlar xeshlangan.
  - Fayllar: oldindan ruxsat, imzo, aniq o'lcham, SHA-256, Storage'ga faqat server yozadi, yopiq bucketlar, server orqali
    berish.
  - `audit_logs` faqat qo'shiladi (UPDATE/DELETE/TRUNCATE trigger bilan bloklangan).
  - Xavfsizlik sarlavhalari: CSP, `frame-ancestors 'none'`, nosniff, HSTS (production), COOP, Permissions-Policy.
  - CI'da maxfiy kalitlar skaneri (joriy fayllar).
- **Ochiq xavflar (ustuvorlik tartibida):**
  1. Modullardagi so'rov chegaralari (amaliyot, kuzatish, loyihalar, pullik yuklab olish) bitta jarayon xotirasida —
     N ta konteynerda chegara N barobar. Yechim: baza jadvali yoki gateway (TD-9), yoki bitta konteyner majburiyati.
  2. `TRUSTED_PROXY_COUNT` standart qiymati 1 — production'da `X-Forwarded-For` ni qo'yadigan proksi bo'lmasa IP chegarasini
     aylanib o'tish mumkin (hisob bo'yicha chegara baribir ishlaydi). Joylashtirishda aniq sozlanadi.
  3. Admin hisoblarida TOTP majburiy emas (D-67).
  4. CSP `script-src 'unsafe-inline'` — XSS himoyasini susaytiradi; nonce/hash ga o'tish kerak.
  5. Antivirus va EXIF tozalash hujjatda va'da qilingan (SECURITY §4, NFR-15), kodda yo'q.
  6. Bog'liqliklar skaneri (Dependabot, `pnpm audit`, CodeQL) yo'q; maxfiy kalitlar git tarixida tekshirilmaydi.
  7. Ro'yxatdan o'tishda shaxsiy ma'lumotlarga rozilik bandi, maxfiylik siyosati va huquqiy matnlar yo'q (B-05).
  8. Ma'lumotlarni saqlash muddati bo'yicha tozalash rejalashtirilmagan (pg_cron yo'q, `purge_security_events` chaqirilmaydi).
  9. Repo ochiq/yopiqligi hujjatlarda zid (`scan-secrets.mjs` va SECURITY §1.3 — ochiq; CURRENT-STATE — yopiq).

## 9. 2000 foydalanuvchiga tayyorgarlik

- **Maqsad (NFR-01/02):** 2000 talaba, API javoblarining 95% i 500 ms dan tez, k6 bilan o'lchanadi. **Yuklama testi
  umuman yo'q.**
- **Yaxshi:** issiq yo'llarda indekslar bor (talaba/rahbar bo'yicha qidiruvlar, urinishlar, buyurtmalar, audit); N+1 ko'rinmadi,
  so'rovlar `.in()` bilan to'planadi. 2000 ro'yxatdan o'tgan foydalanuvchi — o'rtacha yuklama, sxema va RLS bunga yetarli.
- **Xavflar:**
  - haqiqiy paginatsiya yo'q (butun veb ilovada bitta `.range()`); Admin foydalanuvchilar ro'yxati — eng yangi 100 ta,
    arizalar — 200 ta, PostgREST `max_rows` 1000; chegaradan oshganlari jim kesiladi;
  - 36 RLS siyosati har qator uchun funksiya chaqiradi va seansni tekshiradi — narxi o'lchanmagan;
  - barcha yuklash/yuklab olish va video bitta Next.js konteyneri orqali o'tadi; katta video yo'li hal qilinmagan (TD-1);
    video hajmi bahosi (1.5 TB gacha) rejalashtirilgan 300 GB diskdan katta, foydalanuvchi kvotalari belgilanmagan;
  - kesh yo'q; ulanishlar puli (pooler) va Postgres o'lchami sozlanmagan;
  - so'rov chegaralari jarayon xotirasida (8-bo'lim, 1-xavf).
- **Ishga tushirishdan oldin:** staging serverda k6 yuklama testi → server va pooler o'lchami; so'rov chegaralarini
  umumiy omborga ko'chirish; Admin/rahbar/katalog ro'yxatlariga kursor paginatsiyasi; video yo'li va kvotalar qarori.

## 10. Production talablari

- **Bor:** vaqt belgili migratsiyalar, CI'da toza bazaga va `supabase db reset` bilan qo'llash, rollback skriptlari;
  6+ CI job (haqiqiy Supabase steki, brauzer testlari, test soni himoyasi); `/api/health`; ishga tushishda muhit
  o'zgaruvchilari sxemasi; qo'lda `pg_dump` zaxiralar va tiklash tekshiruvi.
- **Faqat reja:** `DEPLOYMENT_GUIDE.md` (o'zi joylashtiriladigan Supabase, Caddy, O'zbekistondagi VPS 8 vCPU / 16–32 GB /
  300 GB+) va `BACKUP_AND_RECOVERY.md` (tungi `pg_dump`, WAL arxivi, Storage nusxasi, oyma-oy tiklash mashqi).
- **Yo'q (tekshirilgan):** veb Dockerfile va `output: "standalone"`; production compose; Caddy/TLS; zaxira skriptlari;
  xatolarni kuzatish (Sentry va h.k.), tuzilgan loglar, uptime monitoring va ogohlantirishlar; SMTP/email, SMS;
  Click/Payme adapterlari; domen; server.
- **GitHub:** Free tarifdagi yopiq repo — branch himoyasi yo'q (B-13); Actions daqiqalari joriy CI hajmidan 6–8 barobar kam,
  CI har bir branchdagi har push'da ishlaydi; `develop`/`main` ga hali hech narsa kirmagan (PR #1–4 kutmoqda).

### Production'ga chiqish ro'yxati

**Bajarilgan:** RLS va huquq testlari; bazadagi kirish chegarasi; fayl tekshiruvi; o'zgarmas audit; xavfsizlik sarlavhalari;
maxfiy kalit skaneri; seansni bekor qilish; ixtiyoriy TOTP; migratsiyalar toza bazada va rollback; health endpoint;
to'lov sinov rejimi qulflari; 5 modul lokal preview'da birga, CI yashil.

**Egasi yoki tashqi tomon:**
1. O'zbekistonda server va provayder (Q-01 / B-04), domen (B-12), SMTP (B-06).
2. Huquqiy: maxfiylik siyosati, rozilik matni, voyaga yetmaganlar videosi, ommaviy oferta, litsenziya matni (B-05).
3. Click/Payme shartnomalari va kalitlari, fiskal chek (B-09).
4. Kontent va ekspertlar: P, A, I mezonlari tasdig'i; L-1 kontenti; Milliy sertifikat savollari va BMBA ruxsati (B-11).
5. Video saqlash qarori va kvotalar (B-08, D-66); fayl chegaralari.
6. GitHub: pullik tarif yoki CI triggerlarini qisqartirish; branch himoyasi (B-13); PR'larni ko'rib `develop` → `main` (B-03).
7. AI: provayder, kalit, byudjet, huquqiy xulosa (B-07), agar AI birinchi bosqichga kirsa.
8. Admin hisoblarida TOTP ni yoqish.

**Muhandislik ishi:**
1. Veb Dockerfile (standalone), production compose: Supabase, Caddy + TLS, zaxira; `TRUSTED_PROXY_COUNT` sozlash.
2. Zaxira avtomatikasi (pg_dump + WAL + Storage nusxasi + tashqi nusxa + ogohlantirish) va birinchi tiklash mashqi.
3. Xatolarni kuzatish, tuzilgan loglar, uptime monitoring.
4. k6 yuklama testi → server va pooler o'lchami.
5. So'rov chegaralari uchun umumiy ombor (TD-9); ro'yxatlarda paginatsiya.
6. Katta video yuklash yo'li (TD-1).
7. CSP nonce/hash; Dependabot yoki `pnpm audit`; git tarixini maxfiy kalitlarga skanerlash; saqlash muddati tozalashini
   rejalashtirish; antivirus/EXIF — yoki qilish, yoki hujjatdan olib tashlash.
8. Click/Payme adapterlari, imzoli callback, tungi solishtirish; refund va narx interfeysi.
9. Ro'yxatdan o'tishda rozilik belgisi.
10. Modul bo'shliqlari: L-2 tanlov/baholash interfeysi; I rubrikasi va ilovalar; L-1 simulyator va yozma javob; P videoga
    savollar va talaba videosi.

## Tavsiya etilgan tartib

1. **Egasi qarorlari** (parallel): server + domen + SMTP; huquqiy matnlar; ekspertlarni tayinlash va mezonlarni tasdiqlash;
   kontent yetkazib berish rejasi; GitHub tarifi.
2. **Staging muhit:** Docker + Caddy + zaxira + monitoring, `develop` ga PR'lar orqali birlashtirish.
3. **Yuklama testi** va paginatsiya / umumiy so'rov chegarasi.
4. **Yopiq pilot:** bitta guruh (30–50 talaba), P + A + L-1 (tasdiqlangan kontent bilan), to'lovsiz, AI'siz.
5. Pilot natijasiga ko'ra: to'lov (L-2), AI mentor, qolgan modul bo'shliqlari, keyin 2000 foydalanuvchiga kengaytirish.
