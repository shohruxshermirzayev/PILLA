# PILLA — production'dan oldingi yakuniy audit (2026-12-08)

* **Kim uchun:** loyiha egasi, universitet IT bo'limi, nazoratchi (ChatGPT).
* **Tekshirilgan versiya:** `preview/p-i-local` = `86d47fd` (GitHub'da tekshirildi). Shu commit uchun GitHub CI
  (run 47992680335) — 8/8 ish muvaffaqiyatli. `main` = `ab905be` (2026-11-29, faqat spetsifikatsiya hujjati),
  `develop` = `885d22f` (2026-12-01); `preview` `main` dan 419 commit oldinda.
* **Qayerda:** lokal Mac (Apple Silicon), Docker/colima VM (4 vCPU, 8 GB). **Universitet serveri yo'q** — serverga
  moslik tasdiqlanmagan. Yuklama raqamlari lokal o'lchov, server o'lchovi emas.
* **O'zgartirilmagan:** production, `main`/`develop`, asosiy lokal baza (faqat o'qish; statistika funksiyasi
  `BEGIN … ROLLBACK` ichida chaqirildi). Kod o'zgartirilmagan. Sinovlar alohida iso stekida va bir martalik
  `pilla-audit` / `pilla-dr` Docker to'plamlarida o'tkazildi va ular o'chirildi.

Belgilar: ✅ tekshirildi va ishladi · ❌ tekshirildi, muammo bor · ⚠️ qisman · ⛔ tekshirib bo'lmadi (sabab yozilgan).

## 1. Avtomatik testlar (86d47fd, 2026-12-08)

| To'plam | Natija |
|---|---|
| Tarjima kalitlari (uz, uz-Cyrl, ru, en) | ✅ har birida 3251 kalit, farq yo'q |
| TypeScript, ESLint | ✅ xatosiz |
| Web unit | ✅ 611/611 |
| Baza (PGlite: RLS, funksiyalar, migratsiya) | ✅ 858 o'tdi, 31 o'tkazildi |
| API e2e | ✅ 42/42 |
| AI xizmati (pytest) | ✅ 380 o'tdi, 1 o'tkazildi (Ollama'ga xos) |
| Web e2e (yig'ilgan server) | ✅ 61/61 |
| Web integratsiya (haqiqiy Supabase + Mailpit) | ✅ 36/36 |
| Brauzer (desktop + mobil, haqiqiy Chrome, iso Supabase) | ✅ 134 o'tdi, 1 o'tkazildi (2 GB video yuklama sinovi — katta fayl berilmagan) |
| Maxfiy kalitlar skaneri | ✅ 952 fayl, kalit yo'q |

Izoh: birinchi brauzer yugurishida 3 test yiqildi va 3 tasi ishga tushmadi — Mac batareyada uyquga ketgan paytga
to'g'ri keldi (`pmset` jurnali: 10:40–10:56, 10:57–11:00, 11:03–11:05). `admin.spec.ts` va `auth.spec.ts` uyqusiz
qayta ishga tushirildi: 23/23 o'tdi.

## 2. Modullar: Student va Admin oqimlari (haqiqiy brauzer testlari)

| Modul | Student | Admin | Expert | Dalil |
|---|---|---|---|---|
| P — pedagogik kuzatuv | ✅ darsni topadi, video, xarita, ma'lumot yo'qolmaydi (internet/seans uzilishi) | ✅ xarita/rubrika tasdiqlash, dars, video, e'lon | ✅ | `observation.spec.ts` 15 test |
| I — integratsiya | ✅ reja, qoralama, tuzatish | ✅ qaytarish, tasdiqlash | ✅ o'z muassasasi | `integration.spec.ts` 8 |
| L-1 — lingvistika | ✅ mashq, test, insho, xatolar | ✅ kontent, nashr, tarix, media, yozuvlar | ✅ qoralama tayyorlaydi, nashr qila olmaydi | `linguistic*` 25 |
| L-2 — loyihalar | ✅ loyiha, katalog, sinov to'lovi, yuklab olish | ✅ moderatsiya, tanlov, qaytarish, statistika | ⛔ Expert oqimi yo'q (modulda nazarda tutilmagan) | `projects*` 3 |
| A — amaliyot | ✅ | ✅ | ✅ rahbar | `practice.spec.ts` 1 (to'liq yo'l, 43 s) |
| Portfolio | — | ✅ PDF yuklash, sahifa rasmlari, qoralama, takror rad | — | `portfolio.spec.ts` 8 |

**Kontent holati (asosiy lokal baza, faqat o'qish so'rovi):**

| Jadval | Holat |
|---|---|
| `po_maps`, `po_rubrics` (P) | 1 qoralama, 1 qoralama — **tasdiqlanmagan**. Migratsiya izohi: «Tasdiqlanmagan versiya bilan dars e'lon qilinmaydi» |
| `pp_rubrics` (A) | 1 qoralama (`practice-core`, AI tayyorlagan) |
| `lg_lectures` / `lg_exercises` / `lg_tests` (L-1) | 55 / 417 / 56 qoralama; e'lon qilingan faqat 1 DEMO ma'ruza va 1 DEMO test |
| `pj_projects` (L-2) | 1 ta, «FAQAT SINOV» |

Ya'ni kod ishlaydi, lekin **talaba uchun haqiqiy, tasdiqlangan kontent hali yo'q**.

## 3. Rollar va ruxsatlar

* ✅ Mobil auditda (360 px) Student 15, Expert 7, Admin 19 sahifa — hammasi 200, yo'naltirish yo'q.
* ✅ Teskari tekshiruv (haqiqiy brauzer): Student 16 ta va Expert 9 ta boshqaruv/Admin sahifasini ochganda «Sahifa
  topilmadi» — ma'lumot chiqmaydi. `/projects/payments` Student'ga faqat o'z buyurtmalarini ko'rsatadi
  (RLS `pj_orders_select`: `user_id = auth.uid()` yoki `payments.read`).
* ✅ Baza (iso, 57 migratsiya): RLS o'chiq jadval **0**, ochiq bucket **0** (10 tadan), hajmsiz bucket 0,
  Storage siyosatlari 31, `search_path`siz SECURITY DEFINER **0**, `private` da `authenticated` huquqi **0**,
  `anon`: faqat `institutions` SELECT va `health`, `published_portfolio_achievements` funksiyalari.
* ❌ (Low) Taqiqlangan sahifa HTTP **200** qaytaradi (mazmuni «topilmadi»), 404 emas — PPR oqimi sababli.

## 4. Admin statistikasi — bazaga solishtirish

`public.admin_analytics` asosiy lokal bazada Admin nomidan (`BEGIN … ROLLBACK`) chaqirildi va mustaqil SQL bilan
qayta hisoblandi:

| Ko'rsatkich | Funksiya | Mustaqil SQL |
|---|---|---|
| Jami (sinov hisoblarisiz) | 31 | 31 |
| Holat: active / pending / blocked | 14 / 16 / 1 | 14 / 16 / 1 |
| 7 kunda yangi / bugun | 6 / 0 | 6 / 0 |
| Davrda faol foydalanuvchi | 28 | 28 (manba jadvallardan to'g'ridan-to'g'ri) |
| Lingvistika hodisalari | 8 | 8 |
| Chiqarilgan sinov hisoblari | 4 | 4 |
| Kurs (1/2/4/ko'rsatilmagan) | 1/16/1/13 | 1/16/1/13 |
| Fakultet, yo'nalish, muassasa | mos | mos |

✅ Raqamlar to'g'ri. Kesimlar: kun/hafta/oy/yil, muassasa, fakultet, yo'nalish, guruh, kurs, ta'lim shakli, modul,
mashq/test natijalari. ❌ (Medium) **To'lovlar kesimi analitikada yo'q** (`analytics-view.tsx` da to'lov yo'q);
to'lovlar alohida `/projects/payments` va `/projects/stats` sahifalarida.

## 5. Ro'yxatdan o'tish, kirish, email, tiklash, chat

* ✅ Ro'yxatdan o'tish (email → kod → ma'lumotlar, shartlarga rozilik), Admin tasdig'i, kirish, TOTP, email kodi
  (5 noto'g'ri urinishdan keyin yopiladi), parol tiklash (kod va email orqali), parol almashtirish, JavaScript'siz
  formalar — brauzer testlari (`auth`, `recover`, `account-password`, `no-js`, `a11y`). Email — **Mailpit** orqali.
* ⛔ Haqiqiy Gmail orqali xat — App Password yo'q.
* ✅ Chat (talaba ↔ Admin jamoasi — foydalanuvchi murojaatlari kanali): fayl, javob, moderatsiya, o'qildi, qidiruv,
  aloqa uzilishi. ✅ Bildirishnomalar.
* ❌ (High) **IP bo'yicha chegaralar** (`lib/auth/rate-limit.ts`): ro'yxatdan o'tish 60/soat/IP, kirish 150/15 daq/IP,
  email kodi 20/soat/IP, email tiklash 10/soat/IP. Talabalar kampusdan **bitta NAT IP** orqali chiqsa yoki serverdan
  oldin universitet proksisi bo'lib `TRUSTED_PROXY_COUNT` noto'g'ri bo'lsa, semestr boshida soatiga 60 kishi
  ro'yxatdan o'ta oladi.

## 6. AI mentor, Gemini Free, maxfiylik

* ✅ Kod qoidalari (`apps/ai/src/pilla_ai/config.py`): Gemini Free tanlansa — faqat ro'yxatdagi bepul modellar,
  `AI_PII_SCRUB_ENABLED` majburiy, global kunlik va daqiqalik limit majburiy; aks holda xizmat ishga tushmaydi.
  Pullik provayder `AI_ALLOW_PAID_PROVIDERS=false` (compose'da qat'iy). Testlar: `test_gemini_free.py` (kvota,
  429, shaxsiy ma'lumot Gemini'ga yetmaydi, kalit xato matniga tushmaydi).
* ✅ AI xizmati to'xtaganda mentor sahifasi «vaqtincha ishlamayapti» deydi (production to'plamida sinaldi).
* ⚠️ Shaxsiy ma'lumotni almashtirish to'liq emas (`pii.py`): email, telefon, pasport va berilgan ismlar; matndagi
  boshqa ism, manzil, maktab nomi o'tadi. Maxfiylik siyosati loyihasi buni ochiq aytadi.
* ⛔ Haqiqiy Gemini so'rovi — kalit yo'q. ⚠️ (High) Free kvota 2000 foydalanuvchi uchun kam bo'lishi kutiladi
  (CAPACITY-2000.md: bir savol 11 tagacha chaqiruv). Aniq kvota AI Studio'da.

## 7. Fayllar, antivirus, to'lovlar

* ✅ Yuklash xavfsizligi: imzo, Office makros/metama'lumot, `nosniff`, Caddy 60 MB (video yo'li 2100 MB), unit va
  brauzer testlari. Antivirus protokoli unit testda, 2026-12-07 lokal ClamAV bilan EICAR → `infected`.
* ⚠️ (Medium) ClamAV ixtiyoriy profil; o'chiq bo'lsa antivirus yo'q. `clamav/clamav:1.4` faqat x86_64; +1.5 GB RAM.
* ⛔ 2 GB video yuklama sinovi o'tkazib yuborildi (katta fayl berilmagan).
* ❌ (Medium) Haqiqiy to'lov (Click, Payme) **ulanmagan** (`lib/projects/payments.ts`: `configured: false`). Sinov
  provayderi faqat lokal Supabase manzilida ishlaydi; production'da `PAYMENTS_TEST_MODE=on` bo'lsa web ishga
  tushmaydi. Ya'ni production'da pullik loyihani sotib olib bo'lmaydi.

## 8. Til, mobil, qulaylik

* ✅ 4 til: kalitlar to'liq; ru/en ichida tarjima qilinmagan o'zbekcha matn topilmadi; uz-Cyrl'dagi lotin
  qoldiqlari faqat atamalar (JSON, API, PhD, cookie nomlari).
* ✅ Mobil audit (360 px, 3 rol, 41 sahifa): gorizontal aylanish 0, konsol xatosi 0.
* ❌ (Medium) 44 px dan kichik bosiladigan elementlar 7 sahifada: `/integration/new` (15 ta, 20×20 katakchalar),
  `/practice/manage` (7 ta katakcha), Admin sahifalarida bir nechta matn havolasi (20–24 px). Avtomatik mobil
  testlar faqat ochiq sahifalarni (bosh, kirish, ro'yxat) qamraydi.
* ⚠️ (Medium) P modulida xarita va rubrika versiyalari Admin tomonidan **xom JSON** ko'rinishida tahrirlanadi.
* ✅ axe (a11y) 11 test, JavaScript'siz 3 test.

## 9. Xavfsizlik

* ✅ HTTPS orqali (Caddy, production obrazlari): seans cookie `Secure; HttpOnly; SameSite=Lax`; HSTS 2 yil, CSP,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; `Server`, `X-Powered-By` yo'q.
* ✅ Ishga tushishdagi tekshiruv (`deploy-check.ts`): HTTPS'siz `SITE_URL`, sinov to'lovi, chala Gmail, chala AI,
  bir nechta nusxada umumiy bo'lmagan limit — **xato, web ishga tushmaydi**.
* ❌ (High) Xodimlar TOTP'i majburiy emas (`staff_mfa_required` standart o'chiq) — real ma'lumotdan oldin yoqilishi
  shart (ADMIN-MFA.md). Jurnalda ogohlantirish chiqadi.
* ✅ Audit jurnali (`/admin/audit`), xavfsizlik hodisalari jadvali faqat qo'shiladi.
* ⚠️ `pnpm audit`: production obrazida kritik/yuqori yo'q (2026-12-07); `pip-audit` CI'da.
* ❌ (Low) `/api/admin/analytics/export` `format` noto'g'ri bo'lsa autentifikatsiyadan oldin 400 qaytaradi.

## 10. Huquqiy: maxfiylik, shartlar, rozilik, saqlash, o'chirish

* ✅ Ro'yxatdan o'tishda shartlarga rozilik majburiy, versiya bazaga yoziladi (`terms_consent`).
* ❌ (Critical) Maxfiylik siyosati va Shartlar — **loyiha**: operator nomi/manzili, xosting joyi, saqlash muddatlari,
  transchegaraviy uzatish (Gmail, Gemini) yurist xulosasini kutmoqda (`docs/legal/README.md`).
* ❌ (High) Hisobni o'chirish/anonimlashtirish: bazada `anonymize_profile`, `purge_security_events` bor, lekin
  **interfeysda yo'q** (veb-ilovada chaqiruv topilmadi). Siyosat «administratorga murojaat qiling» deydi — hozir faqat
  qo'lda SQL bilan. Saqlash muddatlari belgilanmagan, tozalash rejalashtirilmagan.

## 11. Zaxira, tiklash, monitoring, falokatdan tiklash

Lokal production to'plamida (`infra/production/compose.yml`, `86d47fd` obrazlari) sinaldi:

* ❌ (**Critical**) **`backup` xizmati yangi o'rnatishda ishlamaydi:** `mktemp: … /work/out/.work-XXXXXX: Permission
  denied`. Sabab: obraz `backup` (uid 10001) bilan ishlaydi, `/work/out` obrazda yo'q, Docker yaratgan nomli volume
  `root:root`. CI bu xizmatni ishga tushirmaydi, kechagi sinov boshqa ulanish bilan bo'lgan. Tuzatish:
  `infra/backup/Dockerfile` da `USER` dan oldin `mkdir -p /work/out && chown backup:backup /work/out`.
* ✅ Volume egaligi qo'lda berilgach: zaxira OK (age bilan shifrlangan, `age-encryption.org/v1`), 90 jadval, Storage
  1 fayl, rclone orqali «tashqi» papkaga.
* ✅ Deshifrlash (`restore-archive.sh`): SHA256 3/3 OK.
* ✅ **To'liq falokatdan tiklash** — yangi, bo'sh to'plamga: `pg_restore --clean --if-exists` (egalik saqlangan),
  90/90 jadvalda qatorlar soni mos; Storage arxivi yangi volume'ga; barcha xizmatlar sog'lom; Storage'dan olingan fayl
  SHA256 asl bilan bir xil; Admin eski paroli bilan brauzerda kirdi.
* ❌ (High) To'liq tiklash tartibi **hujjatda yo'q** (faqat vaqtinchalik bazaga drill). Muhim: `--no-owner` bilan
  tiklansa Auth xizmati ishga tushmaydi (sinovda ko'rildi); 14 ta `extensions` xatosi zararsiz; `.env.production`
  sirlari zaxiraga kirmaydi — alohida saqlanishi kerak.
* ✅ Ogohlantirish skripti testi 3/3, zaxira saqlash muddati testi OK (Linux konteynerida).
* ⛔ Haqiqiy tashqi provayder (S3/SFTP), healthchecks signal, systemd taymerlari — server yo'q.
* ⚠️ (Medium) Disk, CPU, xotira uchun avtomatik ogohlantirish yo'q (MONITORING.md: `df -h` qo'lda); Sentry yo'q.

## 12. Production Docker, proksi, HTTPS, CI/CD

* ✅ Toza PostgreSQL 17 bazaga `migrate.sh --apply`: 57/57, qo'llanmagan 0. CI ham har push'da shuni qiladi.
* ✅ Faqat Caddy tashqariga ochiq; web, ai, db, auth, rest, storage ichki tarmoqda.
* ✅ Birinchi Admin runbook skripti bilan yaratildi.
* ⛔ Haqiqiy domen, DNS, Let's Encrypt, x86_64 serverda yig'ish — server yo'q (lokalda Caddy ichki CA).
* ⚠️ CD yo'q: joylash qo'lda (runbook), bu ataylab. `main` da kod yo'q — release qaysi branch/tegdan bo'lishini egasi
  hal qiladi.
* ⚠️ Migratsiyalar faqat oldinga; obrazni eski versiyaga qaytarish faqat sxema o'zgarmagan holatda sinaldi.

## 13. Chidamlilik sinovlari (lokal production to'plami)

| Sinov | Natija |
|---|---|
| web jarayoni `kill -9` (VM ichidan, nosozlik) | ✅ `unless-stopped` 1 s da qayta ishga tushirdi; seans saqlandi |
| db jarayoni `kill -9` | ✅ avtomatik tiklandi, ilova ishladi |
| db 20 s javob bermaydi (`docker pause`) | ⚠️ `/api/health` 2 s da 503 (to'g'ri), ochiq sahifalar ishlaydi; **kirishli sahifalar 15 s gacha osiladi** (Medium); qaytgach darhol tiklandi |
| Internet uzilishi (`egress` tarmog'idan uzish) | ✅ sayt, kirish, modullar ishlaydi; tashqi so'rov bloklandi |
| AI xizmati to'xtashi | ✅ mentor aniq xabar beradi |
| Butun to'plam to'xtatilib qayta ko'tarilishi | ✅ 35 s; ma'lumot va seans saqlandi |
| Eski versiyaga qaytish (web obrazi) | ✅ 3 s (eski obrazda `/privacy` yo'qligi — haqiqatan almashganining dalili); oldinga 2 s |
| Docker demoni/serverning haqiqiy qayta yuklanishi | ⛔ lokal muhitda egasining boshqa xizmatlari sababli bajarilmadi |

Eslatma: `docker kill` Docker uchun qo'lda to'xtatish — `unless-stopped` uni qayta ishga tushirmaydi (sinovda
ko'rildi). Haqiqiy nosozlik `kill -9` bilan sinaldi.

## 14. Yuklama (lokal o'lchov, server emas)

Muhit: colima VM 4 vCPU / 8 GB (Apple Silicon, arm64), bitta web nusxasi, HTTPS Caddy orqali; yuklama generatori
macOS'da. 20 s har bosqich, xato 0, 429 yo'q.

| Yo'l | 10 parallel | 25 parallel | 50 parallel |
|---|---|---|---|
| `/uz` (ochiq) | 282 so'rov/s, p95 53 ms | 304, p95 110 ms | 329, p95 190 ms |
| `/uz/login` | 336, p95 43 ms | 354, p95 98 ms | 369, p95 167 ms |
| `/uz/app` (kirish bilan) | 28, p95 443 ms | 35, p95 805 ms | 36, p95 1547 ms |
| `/uz/linguistics` (kirish bilan) | 29, p95 403 ms | 34, p95 812 ms | 36, p95 1534 ms |
| `/uz/admin/overview` | 21, p95 521 ms | 24, p95 1217 ms | 24, p95 2144 ms |

Eng yuqori CPU: web 223%, db 141%, auth 66%, caddy 55% — 4 vCPU to'yingan. Kirishli sahifalar bitta web nusxasida
~35 so'rov/s da to'yinadi. Auth konteynerining yuklamasi har sahifa Auth'ga murojaat qilishi mumkinligini ko'rsatadi
(tekshirilmagan).

## 15. 2000 ro'yxatdagi foydalanuvchi uchun minimal talablar (hisob-kitob, kafolat emas)

2000 ro'yxatdagi ≠ 2000 bir vaqtdagi. Taxminlar (o'lchanmagan): eng yuqori soatda 10–20% faol = 200–400 kishi;
har biri 20–30 s da bir sahifa → **7–20 sahifa/s**; ochiq tabdagi chat har 5 s (`THREAD_POLL_MS`), o'qilmaganlar va
bildirishnomalar har 60 s → yana ~7–13 yengil so'rov/s. Imtihon yoki muddat oldidan yuqoriroq bo'lishi mumkin.

Lokal o'lchov bilan solishtirsak, 4 vCPU zaxirasi kichik. Shuning uchun:

| Daraja | CPU | RAM | Disk | Tarmoq | Izoh |
|---|---|---|---|---|---|
| Minimal (ishga tushadi) | 4 vCPU x86_64 | 8 GB | 160 GB SSD | 100 Mbit/s | ClamAV'siz; 1 web nusxasi |
| Tavsiya | 8 vCPU x86_64 | 16 GB | 250 GB SSD | 1 Gbit/s | 2 web nusxasi + `RATE_LIMIT_STORE=database`, ClamAV bilan |

Disk va tarmoq — video hajmiga bog'liq (CAPACITY-2000.md). Universitet serverining haqiqiy ko'rsatkichlarisiz bu
jadval tasdiqlanmaydi; serverda k6/oha bilan o'lchash kerak. CAPACITY-2000.md chat polling oqimini hisobga olmagan.

## 16. Topilmalar (daraja bo'yicha)

| # | Daraja | Topilma | Dalil |
|---|---|---|---|
| C1 | Critical | Backup xizmati yangi serverda ishlamaydi (volume huquqi) | 11-bo'lim, qayta takrorlandi |
| C2 | Critical | Universitet serveri, domen, HTTPS, DNS yo'q — joylash va moslik tekshirilmagan | — |
| C3 | Critical | Pedagogik kontent tasdiqlanmagan: P xarita/rubrika (dars e'lon qilinmaydi), A rubrika, L-1 faqat DEMO | 2-bo'lim, baza so'rovi |
| C4 | Critical | Maxfiylik siyosati va Shartlar loyiha; yurist xulosasi yo'q | `docs/legal/README.md` |
| H1 | High | To'liq falokatdan tiklash tartibi hujjatda yo'q (`--no-owner` bilan Auth buziladi; `.env` zaxirada yo'q) | 11-bo'lim |
| H2 | High | IP bo'yicha ro'yxat/kirish chegaralari kampus NAT/proksi bilan to'qnashishi mumkin | `rate-limit.ts` |
| H3 | High | Hisobni o'chirish/anonimlashtirish interfeysi yo'q, saqlash muddatlari belgilanmagan | 10-bo'lim |
| H4 | High | Xodimlar TOTP'i majburiy emas (standart) | `staff_mfa_required` |
| H5 | High | Gmail, Gemini, tashqi zaxira, healthchecks, Let's Encrypt real sinalmagan | ⛔ |
| H6 | High | Bitta web nusxasi lokal ~35 kirishli so'rov/s; serverda yuklama o'lchanmagan | 14-bo'lim |
| H7 | High | Gemini Free kvotasi 2000 foydalanuvchi uchun yetmasligi kutiladi | CAPACITY-2000.md |
| H8 | High | Kod `main` da yo'q; release jarayoni egasi qarorini kutmoqda | GitHub |
| M1 | Medium | Baza javob bermasa kirishli sahifalar 15 s+ osiladi | 13-bo'lim |
| M2 | Medium | Admin analitikasida to'lovlar kesimi yo'q | 4-bo'lim |
| M3 | Medium | Click/Payme ulanmagan — pullik yuklab olish production'da ishlamaydi | `payments.ts` |
| M4 | Medium | Mobil: 7 sahifada 44 px dan kichik elementlar; kirishli sahifalar uchun avtomatik mobil test yo'q | 8-bo'lim |
| M5 | Medium | P xarita/rubrika xom JSON bilan tahrirlanadi | 8-bo'lim |
| M6 | Medium | ClamAV ixtiyoriy, x86_64 obraz, +1.5 GB | 7-bo'lim |
| M7 | Medium | Disk/CPU/xotira ogohlantirishi va xato kuzatuvi (Sentry) yo'q | MONITORING.md |
| M8 | Medium | Sxema o'zgargan relizda orqaga qaytish faqat zaxiradan | 12-bo'lim |
| M9 | Medium | CAPACITY-2000.md chat polling'ni hisobga olmagan | 15-bo'lim |
| L1 | Low | Taqiqlangan sahifalar 404 o'rniga 200 (mazmun «topilmadi») | 3-bo'lim |
| L2 | Low | Analitika eksporti `format` xatosida auth'dan oldin 400 | `export/route.ts` |
| L3 | Low | uz-Cyrl: «Эмаил» transliteratsiyasi | `uz-Cyrl.json` |
