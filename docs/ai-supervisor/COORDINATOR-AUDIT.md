# PILLA — koordinator integratsiya auditi

**Holat:** audit hujjati. Hech qanday merge, migratsiya, sozlama yoki hook o'zgarishi bajarilmagan.
**Sana:** 2026-12-03.
**Muallif:** bosh koordinator (Claude Code), papka `/Users/macbook/Dev/PILLA-KOORDINATOR`, branch `develop`.
**Asos:** `develop` @ `885d22f`, `feat/portfolio-launch` @ `30a84ba`, `feat/p-pedagogical-observation` @ `7b96977`.
**Ruxsat:** loyiha egasining 2026-12-03 dagi qarorlari (12.1-bo'lim). Bu hujjatni yaratishga ruxsat berilgan; `TEAM-ARCHITECTURE.md` asl nusxasi o'zgartirilmaydi.
**Bog'liq:** `docs/ai-supervisor/TEAM-ARCHITECTURE.md` (P branchida), `docs/PARALLEL_AGENTS_PLAN.md`, `docs/MIGRATION_Q1_PLAN.md`.

Har bir fakt `git` buyrug'i yoki GitHub'ning ochiq API'si orqali tekshirilgan. **«Taklif»** deb belgilangan joylar hali qaror emas.

---

## 0. Qisqa xulosa

| Savol | Javob |
|---|---|
| `develop` va P tarixi | `develop` P ning to'liq ajdodi: P 54 commit oldinda, `develop` da P'da yo'q commit 0 ta. Birlashtirish fast-forward, konflikt yo'q |
| P ning tarkibi | 22 commit — `feat/portfolio-launch` (Portfolio, TOTP ixtiyoriy D-67, parol almashtirish, shriftlar, 2 migratsiya) + 32 commit — P moduli |
| CI | P: Run 121 ✅ (`7b96977`). Portfolio-launch: Run 91 ✅ (`30a84ba`). `develop` uchi uchun natija API'dan olinmadi |
| Portfolio-launch tayyorligi | Kod sifati yuqori, jiddiy nuqson topilmadi. To'siqlar texnik emas, jarayonga oid: PR vositasi (`gh` yo'q) va birlashtirilgan natijani lokal sinash |
| P tayyorligi | Portfolio-launch'dan keyin tayyor. Migratsiyalar muzlatiladi (egasi qarori). Umumiy fayllardagi 8 ta o'zgarish ko'rib chiqildi va qabul qilinadi (4-bo'lim) |
| To'rt agentni ishga tushirishning to'siqlari | Eski hook'lar yangi joylashuvni bloklaydi; ownership yangilanmagan; PR vositasi yo'q; Supabase sinov steklari uchun xotira yetarli emas; marshrut va nomlar tasdiqlanmagan; umumiy fayllar konfliktga moyil (11-bo'lim) |
| Yangi topilma | **Repo ochiq (public).** `main` va `develop` himoyalanmagan |

---

## 1. Tekshiruv usuli va cheklovlar

- Faqat o'qish uchun buyruqlar ishlatildi: `git log`, `git diff`, `git show`, `git merge-tree`, `git ls-tree`, `git grep`. Hech bir branch checkout qilinmadi.
- GitHub ochiq API (autentifikatsiyasiz `curl`) faqat o'qish uchun ishlatildi: CI natijalari va branch himoyasi.
- `gh` CLI o'rnatilmagan (`command -v gh` — yo'q, `/opt/homebrew/bin/gh` ham yo'q). Egasi qaroriga ko'ra o'rnatilmadi. GitHub MCP serveri bu sessiyada ulanmadi (`CONNECT_TIMEOUT`).
- Testlar lokal yurgizilmadi: bu worktree holatini o'zgartirishni va sinov stekini talab qiladi. Ruxsat 11.2-bo'limda so'ralgan.
- `.env*` fayllari o'qilmadi. Kalitga o'xshash yagona qator (`sb_secret_namuna…`) — test uchun namuna qiymat; xuddi shu namuna `develop` da ham bor.
- P agentining papkasi (`/Users/macbook/Dev/PILLA`) va sessiyasiga tegilmadi.

---

## 2. Branchlar holati

| Branch | Uchi | `develop` ga nisbatan | Holat va tavsiya |
|---|---|---|---|
| `develop` | `885d22f` | — | Koordinator bazasi. GitHub'da **himoyalanmagan** |
| `main` | `ab905be` (origin) | — | Faqat spetsifikatsiya. **Himoyalanmagan** |
| `feat/portfolio-launch` | `30a84ba` | +22, `develop` ga qo'shilmagan | PR №1 nomzodi. P ichida to'liq bor. CI Run 91 ✅ |
| `feat/p-pedagogical-observation` | `7b96977` | +54 (PL bilan birga) | PR №2 nomzodi. CI Run 121 ✅. P agenti `/Users/macbook/Dev/PILLA` da ishlaydi |
| `agent/ai` | `fe191d2` | 0, to'liq qo'shilgan | Noyob ish yo'q. Saqlanadi (egasi qarori) |
| `agent/db` | `d361ec6` | 0, to'liq qo'shilgan | Shunday |
| `agent/web` | `2773e6a` | 0, to'liq qo'shilgan | Shunday |
| `wip/web-02` | `6ffa895` | +1, qo'shilmagan | `lib/fonts.ts`, `global-not-found.tsx`; `next.config.ts` va `[locale]/layout.tsx` da PL bilan to'qnashadi (S-8) |
| `phase-1` | `2495f84` | +1 WIP, juda eski asos (`e03019e`) | «TUGALLANMAGAN, yig'ilmaydi». O'zbek kirill va 2-versiya palitrasi `develop` da boshqa yo'l bilan qilingan, shuning uchun eskirgan bo'lishi ehtimoli katta (qatorma-qator solishtirilmadi) |
| `f0-poydevor`, `migration/m0…m6`, `feature/admin-portfolio`, `fix/portfolio-unconfirmed-profile`, `feat/portfolio-confirmed-profile`, `research/milliy-sertifikat-formati` | — | 0, qo'shilgan | Tarix uchun |
| `research/yopiq-video-saqlash` | origin | — | Egasining tadqiqot branchi; tegilmaydi |

Worktree'lar: faqat ikkitasi bor — `/Users/macbook/Dev/PILLA` (P) va `/Users/macbook/Dev/PILLA-KOORDINATOR` (koordinator). `/Users/macbook/Dev/PILLA-wt/` papkasi mavjud emas.

---

## 3. `feat/portfolio-launch` — to'liq diff auditi

### 3.1. Tarkib

22 commit (`609006c` … `30a84ba`), 72 fayl, +3 597 / −224 qator. Tarix `develop` @ `885d22f` ustida chiziqli. Profil tuzatishlari (`5cfb2cc`, `48ac8c5`) saqlangan: «dotsent» matni joyida.

| Guruh | Fayllar |
|---|---|
| Portfolio kodi | `admin/portfolio/{page,[id]/page,actions,errors}`, `(site)/portfolio/{page,[id]/page}`, `api/admin/portfolio/{route,[id]/original/route}`, `components/portfolio/{achievement-fieldset,page-gallery,preview-generator}`, `lib/portfolio/{server,shared}` |
| Portfolio skriptlari | `scripts/portfolio-plan.mts`, `scripts/portfolio-upload.mts` |
| Auth | `lib/auth/{mfa,change-password,rate-limit}.ts`, `lib/admin.ts`, `(app)/actions.ts`, `(app)/app/page.tsx`, `components/account/{totp,change-password-form}.tsx` |
| Admin skriptlari | `scripts/{create-first-admin,set-admin-password,prompt}.mts` |
| UI va shriftlar | `[locale]/layout.tsx`, `app/fonts/{onest,literata}/**` (OFL 1.1, `OFL.txt` bilan) |
| Konfiguratsiya va CI | `next.config.ts` (`images`), `package.json` (`admin:password`), `tsconfig.json` (`allowImportingTsExtensions`), `ci.yml` (test soni chegaralari) |
| Migratsiyalar | `20261201140000_portfolio_sections.sql`, `20261202090000_optional_mfa.sql` va ikkalasining rollback'i |
| Tarjimalar | `Portfolio` +18/~1, `Account` +8, `Mfa` +2/~2, `Auth` +2 (har 4 tilda); `uz-Cyrl.overrides.json` (`Mfa.setup.body`) |
| Testlar | birlik, e2e, integratsiya, brauzer, Supabase (`admin-portfolio`, `rls`, `rls-defaults`, `support/*`) |
| Hujjatlar | `DECISIONS.md` (D-67), `ROLE_PERMISSION_MATRIX.md`, `SECURITY_AND_PRIVACY.md`, `FUNCTIONAL_SPECIFICATION.md`, `PORTFOLIO_LAUNCH_LOG.md`, `PORTFOLIO_SECTIONS_MIGRATION.md` |

### 3.2. Migratsiyalar

**`20261202090000_optional_mfa.sql` (D-67, egasi tasdiqlagan 2026-12-02)**
- Yangi `private.mfa_satisfied()`: `security definer`, `set search_path = ''`, `revoke all … from public`. Shart: seans `aal2` **yoki** foydalanuvchida `verified` TOTP omili yo'q.
- `private.has_permission` qayta yaratilgan; farqi faqat MFA shartida. Seansga bog'liqlik (`private.session_active()`) saqlangan.
- `develop` dagi migratsiyalarda `aal` faqat `has_permission` ichida tekshiriladi (`git grep "'aal'"`). Demak, o'zgarish hamma ruxsatlarga bir xil tarqaladi, chetda qolgan tekshiruv yo'q.
- TOTP yoqilgan foydalanuvchi uchun `aal1` seans rol huquqlarini olmaydi. Buni testlar tasdiqlaydi (`rls.test.ts`, `admin-access.test.ts`, brauzer testi).
- Rollback mavjud. **Ogohlantirish:** rollback TOTP'siz Admin va Expert'ni darhol bloklaydi; buni faqat egasi ruxsati bilan ishlatish kerak.

**`20261201140000_portfolio_sections.sql`**
- `section` ustuni `not null default 'other'` va ruxsat etilgan qiymatlar `check` cheklovi bilan. Mavjud qatorlar `other` guruhiga tushadi. Ma'lumot o'chirilmaydi.
- `published_portfolio_achievements`, `create_…`, `update_…` funksiyalari qayta yaratilgan: `security definer`, `search_path = ''`, `private.can_manage_portfolio()`, `private.audit`. Huquqlar qayta berilgan va `rls-defaults.test.ts` da yangi imzolar bilan qayd etilgan.
- Kichik eslatma (**PL-4**): yangi indeks `(section, issued_on …)` tartibida, ochiq funksiya esa `issued_on` bo'yicha tartiblaydi, shuning uchun indeks tartiblashda ishlatilmaydi. Ma'lumot kam, ta'siri sezilmaydi.

Timestamp tartibi to'g'ri: `20261201130000` (develop'dagi oxirgisi) < `20261201140000` < `20261202090000` < P migratsiyalari.

### 3.3. Auth

| № | Topilma | Daraja | Izoh |
|---|---|---|---|
| PL-1 | TOTP Admin va Expert uchun ixtiyoriy (D-67) | O'rta, egasi qabul qilgan | TOTP'siz Admin hisobini faqat parol himoya qiladi. Parolni bilgan hujumchi o'z TOTP'ini yoqib, haqiqiy Admin'ni hisobdan chiqarib yuborishi mumkin. **Tavsiya:** production'dan oldin Admin hisobida TOTP yoqilsin (texnik majburlash emas, tashkiliy qoida) |
| PL-2 | Parolni almashtirishda joriy parol `signInWithPassword` bilan alohida mijozda tekshiriladi, keyin `signOut({ scope: "local" })` | Past | To'g'ri yechim: joriy seansga tegmaydi, urinishlar hisob bo'yicha cheklangan (15 daqiqada 5 ta), keyin boshqa seanslar yopiladi, TOTP yoqilgan bo'lsa `aal2` talab qilinadi. Yon ta'sirlar: Auth xizmati so'rovni veb-serverning IP manzilidan ko'radi (Auth'ning IP bo'yicha cheklovi hamma foydalanuvchiga umumiy bo'ladi); `last_sign_in_at` yangilanadi |
| PL-3 | `mfaSatisfied()` ilovada va `private.mfa_satisfied()` bazada bir xil qoidaga ega | — | Himoya bazada, ilova faqat yo'naltiradi. To'g'ri |
| PL-5 | Tasdiqlanmagan omil `unenroll` qilinadi (`mfa.ts:52`); tasdiqlangan omilni o'chirish interfeysi yo'q | — | Xavfsiz tomonga |

### 3.4. Portfolio kodi

- Takroriy PDF: server SHA-256 bo'yicha tekshiradi (`findDuplicateOriginal`). **PL-6 (past):** bazada `sha256` uchun unique cheklov yo'q, shuning uchun bir vaqtdagi ikki yuklash takror yaratishi mumkin. Admin bitta, xavf amalda yo'q.
- `next/image` faqat `/api/portfolio/*/*/*` uchun yoqilgan, so'rov parametrlarisiz, kesh 5 daqiqa. E'lon bekor qilingach, nusxa uzog'i bilan 5 daqiqa ko'rinib turadi. Bu ongli tanlov va izohda yozilgan.
- `dangerouslySetInnerHTML`, `eval`, `innerHTML` qo'shilmagan.

### 3.5. Skriptlar

- `set-admin-password.mts` faqat `127.0.0.1`, `localhost`, `::1` da ishlaydi (manzil tekshiriladi). Maxfiy kalitni `.env.local` dan oladi. Parol ekranga chiqmaydi va hech qayerga yozilmaydi. Standart lokal DB manzili `postgres:postgres@127.0.0.1:54322` — Supabase CLI'ning ochiq standart qiymati, sir emas.
- `portfolio-upload.mts` faqat lokal `--base` ni qabul qiladi. Admin brauzerda o'zi kiradi; skript parol yoki kodni ko'rmaydi. Taqiqlangan fayllarni xesh bo'yicha bloklaydi. Brauzer profili manifest yonida qoladi — bu fayl repoga tushmasligi kerak (manifest papkasi repodan tashqarida).
- `pg` allaqachon `apps/web` ning bog'liqligi.

### 3.6. Testlar

- Yangi `.only`, `.skip` yoki `fixme` yo'q.
- 3 ta test o'chirilgan, ularning hammasi «TOTP majburiy» holatini tekshirardi. O'rniga D-67 bo'yicha 9 ta test qo'shilgan, jumladan «TOTP yoqilgan Admin `aal1` da kira olmaydi».
- CI chegaralari oshirilgan: PGlite 548→555, birlik 223→252, e2e 45→49, haqiqiy Supabase 579→586, integratsiya 30→31, brauzer 42→52.

### 3.7. Hujjatlar

- **PL-7 (ma'lumot):** `docs/DECISIONS.md` (D-42, D-48, D-53), `docs/M4_REPORT.md` va `develop` dagi migratsiya izohlarida («Admin, aal2») TOTP hali «majburiy» deb yozilgan. Ular tarixiy yozuvlar; amaldagi qoida D-67. Migratsiya izohlarini tuzatib bo'lmaydi (muzlatilgan). Tavsiya: `SECURITY_AND_PRIVACY.md` da «D-67 dan oldingi hujjatlarda TOTP majburiy deb yozilgan» degan bitta eslatma.
- `PORTFOLIO_SECTIONS_MIGRATION.md` alohida qo'llash rejasi. `MIGRATION_Q1_PLAN.md` yangilanmagan (S-3).

### 3.8. Portfolio-launch xulosasi

Kod sifati va xavfsizlik bo'yicha **to'siq yo'q**. PR №1 ni ochishdan oldin kerak:
1. PR vositasi (11.2-bo'lim, Q-1);
2. birlashtirilgan natijani lokal sinash ruxsati (Q-2);
3. PR tavsifida PL-1 qoldiq xavfi va optional_mfa rollback ogohlantirishi qayd etilishi.

---

## 4. P branchining umumiy fayllari auditi

P qatlami (`30a84ba..7b96977`) 96 ta faylni o'zgartiradi. Ulardan modulga tegishli bo'lmaganlari:

| Fayl | O'zgarish | Baho |
|---|---|---|
| `apps/web/src/lib/env.ts` | Bo'sh qiymat «berilmagan» deb hisoblanadi (`SUPABASE_SECRET_KEY`, `TRUSTED_PROXY_COUNT`) | Qabul qilinadi: umumiy foydali, testlangan (`env.test.ts`). Yangi qoidaga ko'ra koordinatsiya talab qiladi |
| `apps/web/src/lib/security-headers.ts` | CSP'ga `media-src 'self' blob:` | Qabul qilinadi: tor kengaytirish, `security-headers.e2e.test.ts` yangilangan. Boshqa video modullari (I, L1) ham shunga tayanadi |
| `components/account/account-sections.tsx` | `module.code === "pedagogy"` uchun havola qattiq yozilgan | Ishlaydi, lekin kengaymaydi (S-6). P qo'shilgandan keyin koordinator ro'yxatga asoslangan ko'rinishga o'tkazadi |
| `messages/*.json` | Faqat `Observation` (+426 kalit) va `Account` (+1 — `openModule`) | Chegaraga mos. `Account.openModule` umumiy kalit, qabul qilinadi |
| `uz-Cyrl.overrides.json` | `Observation.*` qatorlari; `Portfolio.owner.position` qatori faqat vergul tufayli diff'da ko'rinadi (qiymat o'zgarmagan) | Qabul qilinadi. Merge'dan keyin `pnpm i18n:cyrl` va `pnpm i18n:check` |
| `.github/workflows/ci.yml` | Faqat test soni chegaralari | Qabul qilinadi (S-7) |
| `supabase/tests/rls-defaults.test.ts` | +45 qator: P jadvallari va funksiyalari | Qabul qilinadi; har modul shu yerga qo'shadi |
| `supabase/tests/support/api.ts` | Test hisoblarini tozalash ro'yxatiga `po_*` jadvallari; `hint` maydoni | Qabul qilinadi. **Yangi topilma (S-11):** tozalash ro'yxati umumiy fayl, har modul unga qo'shadi |
| `supabase/tests/support/database.ts`, `test-account-cleanup.test.ts`, `e2e/username-available.e2e.test.ts`, `unit/env.test.ts` | Test yordamchilari | Qabul qilinadi |
| `docs/DECISIONS.md` | D-68, D-69, D-70 (egasi tasdiqlagan) | Qabul qilinadi |
| `docs/ai-supervisor/*` | P holat fayllari va TEAM-ARCHITECTURE | Qabul qilinadi; holat tizimini birlashtirish — S-2 |

P migratsiyalari: `20261202100000_pedagogical_observation.sql` (SHA-256 `49a25f26…`), `20261202100100_po_seed_content.sql` (`39e22ee5…`). Xeshlar `migration-audit.md` dagi qiymatlarga mos. `po_seed_content` ning alohida rollback'i yo'q: asosiy rollback jadvallarni olib tashlaydi va seed ham ular bilan birga ketadi. **Egasi qarori:** P migratsiyalari `develop` da muzlatiladi; ekspert ko'rigidan keyingi har qanday tuzatish yangi migratsiya bilan qilinadi.

Kichik eslatma (**P-1**, past): `lib/observation/rate-limit.ts` foydalanuvchi identifikatorini tokendan imzosini tekshirmasdan oladi (izohda asoslangan: soxta token bazada rad etiladi). Boshqa foydalanuvchining `sub` qiymatini bilgan hujumchi uning 1 daqiqalik hisobini to'ldirishi mumkin. Xavf past; umumiy cheklagich qurilganda yopiladi (S-4).

---

## 5. TEAM-ARCHITECTURE.md dagi 13 noaniqlik — joriy holati

| № | Masala | Holat 2026-12-03 |
|---|---|---|
| N-1 | I modulining nomi | **Hal bo'ldi:** «Fanlararo integratsiya (integratsiyalashgan darslar)». Kod nomlari (`innovative_lessons`, `integration`) o'zgarmaydi |
| N-2 | L1 va L2 | **Hal bo'ldi:** L1 — Lingvistika, L2 — Loyihalar |
| N-3 | Marshrut, prefiks, bucket | Taklif — 10-bo'lim. Egasi tasdiqlashi kerak |
| N-4 | Tarjimalarni ajratish | **Printsip tasdiqlandi.** Mexanizmni koordinator boshqaradi; hozircha fayllar o'zgartirilmaydi. Reja — 6-bo'lim, S-12 |
| N-5 | Push va PR | **Hal bo'ldi:** agent faqat o'z feature branchiga push qiladi; `develop` ga faqat PR orqali; PR'ni koordinator tekshiradi va merge qiladi. Ochiq: PR vositasi (`gh` yo'q) va branch himoyasi |
| N-6 | Chegara tekshiruvi | Reja — 7-bo'lim. Fayllarni o'zgartirishga ruxsat yo'q |
| N-7 | P qayerda ishlaydi | **Hal bo'ldi:** P `/Users/macbook/Dev/PILLA` da qoladi |
| N-8 | Sinov steklari va portlar | Taklif — 9-bo'lim. Xotira cheklovi aniqlandi (16 GB) |
| N-9 | Umumiy yadro (ticket 10), qurish tartibi (ticket 11) | Ochiq (egasi) |
| N-10 | AI ulanishi | Ochiq (egasi va koordinator) |
| N-11 | Koordinator kim | **Hal bo'ldi:** `/Users/macbook/Dev/PILLA-KOORDINATOR`, `develop` |
| N-12 | P ning `develop` ga qo'shilishi | **Hal bo'ldi:** avval PL, keyin P; har biri audit, test va PR'dan o'tadi; P migratsiyalari muzlatiladi |
| N-13 | Eski branchlar | **Hal bo'ldi:** o'chirilmaydi. Inventar — 2 va 7-bo'limlar |

---

## 6. Takliflar: §9.1, N-7, N-11, R-3, S-1…S-12

**§9.1 (joylashuv), N-7, N-11.** TEAM-ARCHITECTURE §9.1 haqiqatga mos emas. Asl hujjat o'zgartirilmagani uchun, amaldagi joylashuv shu yerda qayd etiladi:

```
/Users/macbook/Dev/PILLA               P agenti — feat/p-pedagogical-observation (asosiy checkout)
/Users/macbook/Dev/PILLA-KOORDINATOR   koordinator — develop (worktree)
/Users/macbook/Dev/PILLA-wt/i          taklif: I  — feat/i-integration          (hali yaratilmaydi)
/Users/macbook/Dev/PILLA-wt/l1         taklif: L1 — feat/l1-linguistics         (hali yaratilmaydi)
/Users/macbook/Dev/PILLA-wt/l2         taklif: L2 — feat/l2-projects            (hali yaratilmaydi)
/Users/macbook/Dev/PILLA-wt/a          taklif: A  — feat/a-practice             (hali yaratilmaydi)
```

Taklif: TEAM-ARCHITECTURE tasdiqlanganda bu jadval alohida `TEAM-ARCHITECTURE` v2 hujjatiga yoki shu auditning ilovasiga yoziladi; asl hujjat esa tarix sifatida qoladi.

**R-3.** Eski hook'lar yangi joylashuvga zid. Batafsil va yangilash rejasi — 7-bo'lim.

| № | Masala | Taklif | Kim, qachon |
|---|---|---|---|
| S-1 | Ikki qarorlar jurnali | `docs/DECISIONS.md` yagona rasmiy jurnal; D-raqamni faqat koordinator beradi. Agentlarning ichki jurnallari `TAKLIF-<agent>-<n>` shaklida yuritiladi va D-raqam olmaydi | Koordinator, P merge'idan keyin |
| S-2 | Ikki holat tizimi | Ildizdagi `AGENT_STATUS.md` — hamma agentlar uchun bitta jadval (koordinator yuritadi). Har agentda `docs/ai-supervisor/<agent>/` papkasi (CURRENT-STATE, NEXT-TASK). P ning mavjud fayllari `docs/ai-supervisor/p/` ga ko'chiriladi — buni P agenti bilan kelishib, alohida vazifa sifatida | Koordinator + P |
| S-3 | Q-1 rejasi bo'lingan | `MIGRATION_Q1_PLAN.md` ga 4 ta yangi migratsiya qo'shiladi: `portfolio_sections`, `optional_mfa`, `pedagogical_observation`, `po_seed_content` (xeshlar va rollback'lar bilan) | Koordinator, PR №2 dan keyin |
| S-4 | Ikki so'rovlar cheklagichi | Umumiy `lib/rate-limit/` (xotirada va bazada ishlaydigan ikki rejim). P ga keyinchalik o'tkazish taklif qilinadi | Koordinator, agentlardan oldin |
| S-5 | `FormMessage` kontrasti 4,25:1 | `components/forms/fields.tsx` da token tuzatiladi (WCAG 1.4.3) | Koordinator, agentlardan oldin |
| S-6 | Hisob sahifasidagi qattiq yozilgan havola | `MODULE_ROUTES` xaritasi (`modul kodi → marshrut`), havola faqat marshrut mavjud bo'lsa ko'rinadi. Har modul faqat xaritaga bitta qator qo'shadi | Koordinator, agentlardan oldin |
| S-7 | CI test soni chegaralari | Variant A: chegarani agent emas, koordinator merge'dan keyin yangilaydi. Variant B: modul bo'yicha alohida chegaralar (`tools/ci/test-counts.json`). Tavsiya — B | Egasi tanlaydi |
| S-8 | `wip/web-02` va PL shrift ishi | `wip/web-02` dagi `global-not-found.tsx` g'oyasi alohida vazifa bo'ladi; shrift qismi eskirgan deb belgilanadi. Branch saqlanadi | Egasi, keyinroq |
| S-9 | `feat/portfolio-launch` ning alohida mavjudligi | PR №1 merge qilingach, bu branchda yangi ish qilinmaydi. Portfolio ishi kerak bo'lsa — `develop` dan yangi branch ochiladi | Koordinator |
| S-10 | Modul agenti umumiy fayllarni o'zgartirishi | Har PR'da chegara tekshiruvi (7.3); hududdan tashqari fayl faqat tasdiqlangan `SO'ROV` bilan | Koordinator |
| S-11 | Test hisoblarini tozalash ro'yxati umumiy (`supabase/tests/support/api.ts`) | Ro'yxat modul bo'yicha alohida fayllarga bo'linadi (`support/cleanup/<modul>.ts`), umumiy faylda faqat import qoladi | Koordinator, agentlardan oldin |
| S-12 | Tarjimalarni modul bo'yicha ajratish | Taklif: `messages/<locale>.json` umumiy nomlar fazolari uchun qoladi; modul matnlari `messages/modules/<modul>/<locale>.json` da; `src/i18n/request.ts` ularni birlashtiradi; `i18n-check` va `i18n-generate-cyrl` ikkala joyni ham qamraydi. Locale ro'yxati va mexanizm — koordinatorda. Hozircha fayllar o'zgartirilmaydi | Koordinator, egasi ruxsati bilan |

---

## 7. Eski hook va agent tizimi: inventar va yangilash rejasi

### 7.1. Inventar

| Element | Joyi | Vazifasi | Ishlatilishi | Yangi arxitekturaga mosligi |
|---|---|---|---|---|
| `pre-push` hook | `.git/hooks/` (versiyalanmaydi, hamma worktree uchun umumiy) | `/Users/macbook/Dev/PILLA-wt/*` papkalaridan push'ni rad etadi; push faqat `/Users/macbook/Dev/PILLA` dan | Faol. Hozir hech kimga ta'sir qilmaydi (`PILLA-wt` yo'q) | **Zid:** agent o'z branchiga push qiladi (egasi qarori); koordinator esa endi `PILLA-KOORDINATOR` da |
| `reference-transaction` hook | `.git/hooks/` | `PILLA-wt/<nom>` da faqat `refs/heads/agent/<nom>` ni o'zgartirishga ruxsat beradi | Faol, hozir ta'siri yo'q | **Zid:** `feat/<agent>-…` ref'ini, push'dan keyingi `refs/remotes/origin/…` ni va `git fetch` yangilanishlarini rad etadi. Agent commit ham qila olmaydi |
| `tools/agents/ownership.txt` | repo | `db`, `web`, `ai` hududlari (regex) | Faqat `check-boundaries.sh` o'qiydi | Yangi modullar yo'q |
| `tools/agents/check-boundaries.sh` | repo | `agent/<nom>` branchini hudud, migratsiya va konflikt bo'yicha tekshiradi | CI'da ishlatilmaydi; faqat `PARALLEL_AGENTS_PLAN.md` da tilga olingan | Branch nomi `agent/*` ga qattiq bog'langan; «migratsiya faqat DB agentiniki» qoidasi yangi modelga zid |
| `tools/agents/status.sh` | repo | `PILLA-wt` dagi agentlar, navbatlar (`_locks`), xotira, reflog | Ishlamaydi (`PILLA-wt` yo'q) | Yo'llar va agent nomlari eskirgan; navbat g'oyasi foydali (9-bo'lim) |
| `agent/ai`, `agent/db`, `agent/web` | branchlar | Oldingi tizim ishlari | To'liq `develop` da | Takrorlanish yo'q. Saqlanadi |

### 7.2. Hook'larni yangilash rejasi (faqat reja; fayllarga tegilmaydi)

1. **Agentlar xaritasi** — yangi fayl `tools/agents/worktrees.txt`: `<papka> <agent> <branch regex>`. Hook papka nomiga emas, shu xaritaga tayanadi. Shunda P (`/Users/macbook/Dev/PILLA`) ham qamraladi.
   ```
   /Users/macbook/Dev/PILLA          p   ^feat/p-
   /Users/macbook/Dev/PILLA-wt/i     i   ^feat/i-
   /Users/macbook/Dev/PILLA-wt/l1    l1  ^feat/l1-
   /Users/macbook/Dev/PILLA-wt/l2    l2  ^feat/l2-
   /Users/macbook/Dev/PILLA-wt/a     a   ^feat/a-
   ```
   Eslatma: `/Users/macbook/Dev/PILLA` egasining asosiy papkasi ham. P boshqa joyga ko'chganda bu qator olib tashlanadi.
2. **`reference-transaction`:** xaritadagi papkada faqat o'z `refs/heads/feat/<agent>-*` va `refs/remotes/origin/*` ga ruxsat. `refs/heads/develop`, `main`, boshqa agentlar branchlari va teglar — rad etiladi. Xaritada yo'q papkalar (koordinator, egasining sessiyalari) cheklanmaydi.
3. **`pre-push`:** xaritadagi papkadan faqat o'z `feat/<agent>-*` branchiga push. `develop`, `main`, o'chirish (`0000…` sha) va force push (masofadagi sha mahalliy sha'ning ajdodi emas) rad etiladi. Koordinator papkasidan ham `develop` va `main` ga to'g'ridan-to'g'ri push rad etiladi, chunki integratsiya faqat PR orqali (egasi tasdiqlashi kerak).
4. **Versiyalash:** hook manbalari `tools/agents/hooks/` da saqlanadi, o'rnatish skripti `.git/hooks/` ga nusxa qiladi. `core.hooksPath` ishlatilmaydi: u egasining boshqa sessiyalariga ham ta'sir qiladi.
5. **Tekshiruv:** yangi hook'lar vaqtinchalik sinov repozitoriysida sinab ko'riladi, keyin o'rnatiladi. Eski hook'lar `.git/hooks/*.pre-team-architecture` nomi bilan zaxiralanadi (o'chirilmaydi).
6. **Ruxsat:** 1–5-bandlar egasining alohida tasdig'idan keyin bajariladi.

### 7.3. `ownership.txt` va `check-boundaries.sh` rejasi

Yangi format (taklif): `<agent>\t<hudud regex>`. Qo'shimcha `shared` qatorlari faqat «qo'shish» uchun ochiq fayllarni bildiradi; ularga tegilgan bo'lsa, natija xato emas, «koordinator ko'rigi kerak» bo'ladi.

```
p	^(apps/web/src/app/\[locale\]/\(app\)/observation/|apps/web/src/app/api/observation/|apps/web/src/components/observation/|apps/web/src/lib/observation/|apps/web/tests/(unit|e2e|browser)/observation|apps/web/tests/browser/fixtures/sample-|supabase/(migrations|rollback)/[0-9]{14}_(po_|pedagogical_observation)|supabase/content/pedagogical-observation/|supabase/tests/pedagogical-observation\.test\.ts$|docs/modules/pedagogical-observation/|docs/ai-supervisor/p/)
i	^(apps/web/src/app/\[locale\]/\(app\)/integration/|apps/web/src/app/api/integration/|apps/web/src/components/integration/|apps/web/src/lib/integration/|apps/web/tests/(unit|e2e|browser)/integration|supabase/(migrations|rollback)/[0-9]{14}_(il_|innovative_lessons)|supabase/content/innovative-lessons/|supabase/tests/innovative-lessons\.test\.ts$|docs/modules/innovative-lessons/|docs/ai-supervisor/i/)
l1	^(apps/web/src/app/\[locale\]/\(app\)/linguistics/|apps/web/src/app/api/linguistics/|apps/web/src/components/linguistics/|apps/web/src/lib/linguistics/|apps/web/tests/(unit|e2e|browser)/linguistics|supabase/(migrations|rollback)/[0-9]{14}_(lk_|linguistic_knowledge)|supabase/content/linguistic-knowledge/|supabase/tests/linguistic-knowledge\.test\.ts$|docs/modules/linguistic-knowledge/|docs/ai-supervisor/l1/)
l2	^(apps/web/src/app/\[locale\]/\(app\)/projects/|apps/web/src/app/api/projects/|apps/web/src/components/projects/|apps/web/src/lib/projects/|apps/web/tests/(unit|e2e|browser)/projects|supabase/(migrations|rollback)/[0-9]{14}_(pl_|project_learning)|supabase/content/project-learning/|supabase/tests/project-learning\.test\.ts$|docs/modules/project-learning/|docs/ai-supervisor/l2/)
a	^(apps/web/src/app/\[locale\]/\(app\)/practice/|apps/web/src/app/api/practice/|apps/web/src/components/practice/|apps/web/src/lib/practice/|apps/web/tests/(unit|e2e|browser)/practice|supabase/(migrations|rollback)/[0-9]{14}_(pp_|practice_portfolio)|supabase/content/practice-portfolio/|supabase/tests/practice-portfolio\.test\.ts$|docs/modules/practice-portfolio/|docs/ai-supervisor/a/)
shared	^(apps/web/messages/[^/]+\.json$|supabase/tests/rls-defaults\.test\.ts$|supabase/tests/support/api\.ts$)
```

Nomlash qoidasi (Q-6, 12.3.5 — tasdiqlangan 2026-12-03): marshrut, API, komponent, `lib` va veb testlari — **UI kodi** (`integration`, `linguistics`, `projects`, `practice`); hujjat, kontent papkasi va baza testi — **baza kodining kebab ko'rinishi** (`innovative-lessons`, `linguistic-knowledge`, `project-learning`, `practice-portfolio`); migratsiya nomi — prefiks yoki baza kodi (P namunasi: `po_`, `pedagogical_observation`). Regex'lar namunaviy yo'llarda va joriy repo fayllarida sinalgan (12.3.5).

`check-boundaries.sh` uchun o'zgarishlar:
- branchni `agent/<nom>` o'rniga `feat/<agent>-*` dan topish;
- «migratsiya faqat DB agentiniki» qoidasini olib tashlash. O'rniga: yangi migratsiya faqat agentning o'z prefiksi bilan va faqat `A` (qo'shilgan) holatda; `develop` dagi migratsiya o'zgarmagan;
- `messages/*.json` uchun nomlar fazosi tekshiruvi (kichik Node skript: agent o'z nomlar fazosidan tashqaridagi kalitni o'zgartirmagan);
- CI'ga ulash ixtiyoriy (PR'da ishlaydigan alohida qadam).

---

## 8. Agentlar uchun ownership chegaralari

**Hamma agentlarga taqiqlangan** (faqat `SO'ROV-<agent>-<n>` orqali, koordinator bajaradi):
- konfiguratsiya: ildiz va paketlar `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig*`, `next.config.*`, ESLint, `vitest*`, `playwright.config.ts`, `supabase/config.jsonc`, `.github/**`, `tools/**`;
- Auth va seans: `lib/auth/**`, `lib/supabase/**`, `src/proxy.ts`, `(auth)/**`, `api/auth/**`;
- umumiy server fayllari: `lib/env.ts`, `lib/security-headers.ts`, `lib/admin.ts`, `lib/account.ts`, `lib/institutions.ts` va boshqa modulsiz `lib/*`;
- umumiy UI: `components/{forms,account,admin,home,auth}/**`, `site-header`, `site-footer`, `locale-switcher`, `theme-toggle`, `logo`, `app/globals.css`, `app/fonts/**`, layout'lar, `(site)/**`, `admin/**`;
- i18n mexanizmi: `src/i18n/**`, `scripts/i18n-*.mjs`, locale ro'yxati, boshqa nomlar fazolari;
- baza: `develop` dagi har qanday migratsiya, umumiy jadvallar, `private.*`, `supabase/tests/support/**` (S-11 dan keyin — faqat o'z cleanup fayli);
- `packages/shared/**`, `apps/ai/**`;
- Portfolio: `components/portfolio/**`, `lib/portfolio/**`, `api/portfolio/**`, `api/admin/portfolio/**`, `(site)/portfolio/**`, `admin/portfolio/**`, `scripts/portfolio-*`;
- umumiy hujjatlar: `docs/DECISIONS.md`, tasdiqlangan spetsifikatsiyalar, ildizdagi holat fayllari, `TEAM-ARCHITECTURE.md`, shu hujjat;
- eski tizim: `apps/api/**`, `infra/**`, `docs/v1/**`, `content-templates/**`;
- `.env*` (o'qish ham taqiqlangan); egasining `.scratch/**`, `research/*`.

| Agent | Ruxsat etilgan hudud | Qo'shimcha |
|---|---|---|
| P | 7.3 dagi `p` qatori; `messages` ichida faqat `Observation` | P migratsiyalari muzlatilgan — tuzatish faqat yangi `po_` migratsiyasi bilan |
| I | `integration` hududi, `il_` migratsiyalari; `messages` ichida faqat `Integration` | `apps/ai` ga tegmaydi. AI kerak bo'lsa — so'rov (N-10) |
| L1 | `linguistics` hududi, `lk_`; faqat `Linguistics` | AI va RAG — so'rov orqali |
| L2 | `projects` hududi, `pl_`; faqat `Projects` | To'lov bilan bog'liq hech narsa yo'q (B-09) |
| A | `practice` hududi, `pp_`; faqat `Practice` | `school_evaluations` migratsiyasi tahrirlanmaydi. Admin Portfolio bilan aralashtirilmaydi. Voyaga yetmaganlar tasviri — B-05 |

Umumiy, faqat qo'shish uchun ochiq fayllar (merge'ni koordinator qiladi): `supabase/tests/rls-defaults.test.ts`, `messages/*.json` dagi o'z nomlar fazosi (S-12 gacha), `supabase/tests/support/api.ts` dagi tozalash ro'yxati (S-11 gacha).

---

## 9. Test muhiti va portlar taklifi

**Fakt:** kompyuterda 16 GB xotira va 10 CPU. Hozir ikkita Supabase steki ishlab turibdi: asosiy `pilla` (54320–54324) va P'ning `pilla_iso` (55620–55624). Egasining dev serveri 3000-portda. Bitta stek bir nechta konteynerdan iborat (`pilla_iso` da 6 ta: db, auth, kong, inbucket va boshqalar). Har agentga alohida stek (jami 6 ta) bu xotiraga sig'maydi.

**Taklif:**

| Resurs | Kim | Supabase portlari (api/db/shadow/studio/inbucket) | Veb port |
|---|---|---|---|
| Asosiy stek `pilla` | Egasi — tegilmaydi | 54321 / 54322 / 54320 / 54323 / 54324 | 3000 (dev) |
| `pilla_iso` | P | 55620–55624 | 3210 (brauzer testlari), 3211 (namuna) |
| `pilla_mod` — modullar uchun umumiy stek | I, L1, L2, A — navbat bilan | 55630–55634 | I 3220, L1 3230, L2 3240, A 3250 |
| `pilla_review` — PR tekshiruvi | Koordinator | 55690–55694 | 3290 |

Qoidalar:
- Kundalik ishda agentlar faqat PGlite (`pnpm --filter @pilla/supabase test`) va birlik testlaridan foydalanadi; ular stek talab qilmaydi.
- Haqiqiy Supabase va brauzer testlari: `pilla_mod` da, navbat (lock) bilan. Navbat g'oyasi `status.sh` dagi `_locks/supabase`, `_locks/heavy` dan olinadi. Asosiy tekshiruv — CI.
- Bir vaqtda ko'pi bilan 3 ta stek ishlaydi (asosiy + ikkitasi). `pilla_review` faqat PR tekshiruvi paytida yoqiladi.
- Har agent `pilla_mod` da faqat o'z test hisoblari bilan ishlaydi (tozalash ro'yxati S-11).
- Steklarni yaratish va portlarni band qilish egasining ruxsatidan keyin.

---

## 10. Marshrut, API prefiks va bucket nomlari taklifi

Qoidalar: baza va UI kodlari o'zgarmaydi; marshrut UI kodiga mos (P — istisno, `/observation` saqlanadi); hujjat papkasi baza kodining kebab ko'rinishi (P namunasi); jadval prefiksi 2 harf.

| Agent | Nomi (egasi) | Baza kodi | UI kodi | Marshrut | API | Jadval/funksiya prefiksi | Bucket | i18n | Hujjatlar |
|---|---|---|---|---|---|---|---|---|---|
| P | Pedagogik kuzatuv | `pedagogical_observation` | `pedagogy` | `/observation` (mavjud) | `/api/observation` | `po_` | `observation-media` (mavjud) | `Observation` | `docs/modules/pedagogical-observation/` |
| I | Fanlararo integratsiya (integratsiyalashgan darslar) | `innovative_lessons` | `integration` | `/integration` | `/api/integration` | `il_` (integrated lessons) | `integration-media` | `Integration` | `docs/modules/innovative-lessons/` |
| L1 | Lingvistika | `linguistic_knowledge` | `linguistics` | `/linguistics` | `/api/linguistics` | `lk_` | `linguistics-media` (kerak bo'lsa) | `Linguistics` | `docs/modules/linguistic-knowledge/` |
| L2 | Loyihalar | `project_learning` | `projects` | `/projects` | `/api/projects` | `pl_` | `project-files` | `Projects` | `docs/modules/project-learning/` |
| A | Amaliyot | `practice_portfolio` | `practice` | `/practice` | `/api/practice` | `pp_` (`school_evaluations` o'zgarmaydi) | `practice-documents` (mavjud) | `Practice` | `docs/modules/practice-portfolio/` |

Tekshirildi: `/integration`, `/linguistics`, `/projects`, `/practice` marshrutlari band emas. Mavjud bucket'lar: `observation-media`, `portfolio-originals`, `portfolio-previews`, `portfolio-profile`, `practice-documents`, `private-videos`. Mavjud jadval prefikslari: `po_`, `portfolio_`.

Eslatmalar:
- TEAM-ARCHITECTURE I uchun `/lessons-lab` ni taklif qilgan; men `/integration` ni tavsiya qilaman — egasi bergan nom va UI kodiga mos.
- A ning baza kodi (`practice_portfolio`) va hujjat papkasi «portfolio» so'zini saqlaydi, bu Admin Portfolio bilan adashtirishi mumkin. Kod o'zgartirilmaydi; hujjatlarda «Amaliyot» deb yoziladi.
- Video kerak bo'lgan modullar umumiy `private-videos` dan foydalanadimi yoki o'z bucket'idanmi — ochiq savol (Q-8).

---

## 11. Integratsiya xavflari va ketma-ketligi

### 11.1. Xavflar

| № | Xavf | Daraja | Yumshatish |
|---|---|---|---|
| R-1 | `main` va `develop` himoyalanmagan (GitHub API: `protected: false`). Kimdir to'g'ridan-to'g'ri push qilishi mumkin | Yuqori | Egasi GitHub'da branch himoyasini yoqadi: PR talab qilinadi, CI yashil bo'lishi shart, force push taqiqlanadi |
| R-2 | **Repo ochiq.** Portfolio egasining shaxsiy ma'lumotlari, xavfsizlik arxitekturasi va D-67 qoldiq xavfi hammaga ko'rinadi | Yuqori, egasi bilishi kerak | Egasi qarori: ataylab qilinganmi |
| R-3 | Eski hook'lar yangi joylashuvni bloklaydi | Yuqori (agentlar ishga tushganda) | 7.2-bo'lim |
| R-4 | PR vositasi yo'q (`gh` o'rnatilmagan, GitHub MCP ulanmagan) | Yuqori (jarayonni to'xtatadi) | Q-1 |
| R-5 | D-67: TOTP'siz Admin hisobi | O'rta | Production'dan oldin Admin'da TOTP yoqish |
| R-6 | optional_mfa rollback TOTP'siz xodimlarni bloklaydi | O'rta | Rollback faqat egasi ruxsati bilan; PR tavsifida qayd etiladi |
| R-7 | Umumiy fayllarda konflikt (CI chegaralari, `rls-defaults`, `messages/*`, `account-sections`, tozalash ro'yxati) | O'rta | S-6, S-7, S-11, S-12 — agentlardan oldin |
| R-8 | Muzlatilgan P migratsiyasi ekspert ko'rigidan keyin tuzatish talab qiladi | O'rta | Yangi `po_` migratsiyalari; Q-1 rejasida tartibi qayd etiladi |
| R-9 | Supabase steklari uchun xotira | O'rta | 9-bo'lim |
| R-10 | Holat va qarorlar tizimi bo'lingan | Past–o'rta | S-1, S-2, S-3 |
| R-11 | `develop` uchi uchun CI natijasi tekshirilmadi | Past | PR №1 dan oldin GitHub Actions sahifasida tekshirish |
| R-12 | PL-2, PL-4, PL-6, P-1 | Past | Texnik qarzlar ro'yxatiga |

### 11.2. Ketma-ketlik

| Qadam | Nima | Kim | Ruxsat |
|---|---|---|---|
| 0 | Shu audit | Koordinator | ✅ bajarildi |
| 1 | PR vositasini tanlash (Q-1) va branch himoyasi (R-1) | Egasi | Kerak |
| 2 | PR №1 uchun lokal tekshiruv: koordinator papkasida PL uchini detached holatda olib, to'liq to'plam (tsc, lint, i18n, birlik, PGlite, build, e2e) yurgizish, keyin `develop` ga qaytish. Haqiqiy Supabase va brauzer — CI'da yoki `pilla_review` da | Koordinator | Kerak (Q-2) |
| 3 | PR №1: `feat/portfolio-launch` → `develop`. Tavsif: fayllar, CI Run 91, PL-1/R-6, migratsiyalar qo'llanmaydi | Koordinator ochadi | Q-1 ga bog'liq |
| 4 | PR №1 ni ko'rib chiqish (checklist — TEAM-ARCHITECTURE §10 va shu hujjat §3), merge commit bilan birlashtirish, `develop` da CI yashil | Koordinator | Egasining merge tasdig'i |
| 5 | PR №2: P → `develop`. PR №1 dan keyin diff faqat P qatlami (96 fayl). Migratsiyalar muzlatilgani qayd etiladi | Koordinator | Egasining tasdig'i |
| 6 | P merge'idan keyingi koordinator commitlari: `MIGRATION_Q1_PLAN.md` (S-3), `DECISIONS.md` ga 2026-12-03 qarorlari (D-raqamlar), `AGENT_STATUS.md` (S-2), `SECURITY_AND_PRIVACY.md` eslatmasi (PL-7) | Koordinator | Tasdiq |
| 7 | Umumiy tayyorgarlik: S-4, S-5, S-6, S-11, S-12, S-7 | Koordinator | Tasdiq |
| 8 | Hook va ownership yangilash (7.2–7.3) | Koordinator | Alohida tasdiq |
| 9 | Sinov steklari (9-bo'lim) | Koordinator | Alohida tasdiq |
| 10 | Agentlarni bittadan ochish (tavsiya: avval A yoki L1 — umumiy yadroga bog'liqligi kamroq; I va L2 — N-9, N-10 dan keyin) | Koordinator | Har biri uchun alohida tasdiq |

Migratsiyalar hech bir qadamda bazaga qo'llanmaydi. Q-1 — alohida ruxsat bilan.

---

## 12. Qarorlar

### 12.1. Egasi 2026-12-03 da qabul qilgan qarorlar

1. Integratsiya tartibi: avval `feat/portfolio-launch`, keyin P. Har biriga to'liq diff auditi, testlar va PR tekshiruvi. Tekshiruvsiz hech narsa `develop` ga tushmaydi.
2. P migratsiyalari `develop` da muzlatiladi; Q-1 ruxsatisiz hech qanday bazaga qo'llanmaydi.
3. Modul nomlari: P — Pedagogik kuzatuv; I — Fanlararo integratsiya (integratsiyalashgan darslar); L1 — Lingvistika; L2 — Loyihalar; A — Amaliyot.
4. Agent faqat o'z feature branchiga push qiladi; `develop` ga faqat PR orqali; PR'ni koordinator tekshiradi va merge qiladi; `main` ga hech kim to'g'ridan-to'g'ri push qilmaydi.
5. `gh` o'rnatilmagan va hozircha o'rnatilmaydi.
6. P `/Users/macbook/Dev/PILLA` da, koordinator `/Users/macbook/Dev/PILLA-KOORDINATOR` da (`develop`).
7. Eski hook'lar, `tools/agents/*`, `wip/web-02`, `phase-1`, `agent/*` o'chirilmaydi. Hook va ownership uchun faqat reja.
8. Tarjimalarni modul bo'yicha ajratish printsipi qo'llab-quvvatlanadi; mexanizmni koordinator boshqaradi; hozircha fayllar o'zgarmaydi.

### 12.2. Hali ochiq savollar (egasi)

| № | Savol | Nima uchun kerak |
|---|---|---|
| Q-1 | PR qanday ochiladi va merge qilinadi: `gh` ni keyinroq o'rnatish, GitHub veb-interfeysi (PR'ni egasi ochadi, koordinator ko'rib chiqadi), yoki GitHub MCP'ni qayta ulash? | Usiz 3–5-qadamlar bajarilmaydi |
| Q-2 | Koordinator papkasida PL va P uchlarini detached holatda olib, lokal test yurgizishga ruxsat (yangi worktree yaratmasdan)? | Egasi «testlar majburiy» degan |
| Q-3 | `main` va `develop` uchun GitHub branch himoyasini yoqasizmi (PR + CI talab qilinadi, force push taqiqlanadi)? | R-1 |
| Q-4 | Repo ochiq bo'lishi ataylabmi? | R-2 |
| Q-5 | Production'dan oldin Admin hisobida TOTP yoqish tashkiliy qoida bo'ladimi? | R-5 |
| Q-6 | 10-bo'limdagi marshrut, prefiks, bucket va hujjat papkalari tasdiqlanadimi (ayniqsa I uchun `/integration` va `il_`)? | Ownership va hook regex'lari shularga bog'liq |
| Q-7 | CI chegaralari: variant A yoki B (S-7)? | R-7 |
| Q-8 | Video modullari umumiy `private-videos` dan foydalanadimi yoki o'z bucket'idanmi? | I, L1 |
| Q-9 | Sinov steklari rejasi (9-bo'lim) va koordinator uchun `pilla_review` steki? | R-9 |
| Q-10 | Umumiy yadro (ticket 10), qurish tartibi (ticket 11), AI ulanishi (N-9, N-10) | I, L2, A doirasi |
| Q-11 | TEAM-ARCHITECTURE v2: alohida yangi hujjat sifatida yozilsinmi? | Asl hujjat o'zgarmaydi |
| Q-12 | `wip/web-02` dagi `global-not-found.tsx` g'oyasi vazifa sifatida qayta ochilsinmi? | S-8 |
| Q-13 | D-raqam berish va yagona holat tizimi (S-1, S-2) qabul qilinadimi? P holat fayllarini `docs/ai-supervisor/p/` ga ko'chirish P agenti bilan kelishiladimi? | R-10 |

### 12.3. Texnik rahbarning 2026-12-03 dagi qarorlari (LOYIHA — commit qilinmagan)

**Holat:** loyiha. Hujjat commit qilinmagan. Quyidagi «tasdiqlangan» bandlar — texnik rahbar qarori; «ochiq» bandlar — egasi qarorini kutadi va hech qanday amal bajarilmaydi.

#### 12.3.1. Tasdiqlangan qarorlar

| № | Qaror | Bajarilgani | Bajarilmaydigani (hozircha) |
|---|---|---|---|
| T-1 | **I modulining rasmiy nomi — «Fanlararo integratsiya (integratsiyalashgan darslar)».** «Innovatsion va integratsion yondashuv» rasmiy nom emas, konseptual tavsif sifatida ishlatilishi mumkin. Kodlar `innovative_lessons`, `integration` o'zgarmaydi | P branchidagi nazoratchi hujjatlarida tuzatish qaydi (`73a4490`; eski qayd `483164d` o'chirilmagan) | Spetsifikatsiyalar, `docs/DECISIONS.md` (D-raqam), umumiy UI tarjimalari (`Home.modules.integration`, 4 til — rus va ingliz tarjimasini egasi beradi), kod izohlari — koordinator, PR №2 dan keyin. AI promptlari — AI egasi bilan kelishilmaguncha o'zgarmaydi |
| T-2 | **Q-2:** lokal, buzmaydigan testlar, lint, typecheck va build — ruxsat | — | Migratsiya, production va tashqi xizmatlarga ta'sir qiluvchi amallar — alohida tasdiq |
| T-3 | **Q-1:** GitHub'ning o'z Pull Request jarayoni ishlatiladi; `gh` majburiy emas va o'rnatilmaydi | — | `gh` kerak bo'lsa: Homebrew, `gh auth login --web` (token tizim kalit omborida), `--insecure-storage` yo'q; yoki faqat shu repo uchun fine-grained token (`GH_TOKEN`). Faqat koordinatorda |
| T-4 | **Q-3:** `main` va `develop` himoyasi uchun reja (12.3.3); sozlamalar o'zgartirilmaydi | Reja | Sozlash |
| T-5 | **Q-4:** repozitoriy private bo'lishi tavsiya etiladi | — | Ko'rinishni o'zgartirish va pullik tarif (Pro) — **taqiqlangan** (hozircha) |
| T-6 | **N-10:** I modulining birinchi versiyasi AI'siz quriladi (D-63 bilan mos) | — | AI ulash va promptlarni o'zgartirish |
| T-7 | P tuzatishlari faqat `feat/p-pedagogical-observation` ga push qilinadi; `develop`/`main` ga push, merge yo'q | `7dee940`, `73a4490` | — |
| T-8 | **Q-6 (qisman):** hujjat va kontent papkasi qoidasi (12.3.5) tasdiqlandi | 7.3 dagi `i`, `l1`, `l2`, `a` regex'lari yozildi va sinaldi (12.3.5) | Marshrut, jadval prefiksi va bucket nomlari (10-bo'lim) — ochiq |

#### 12.3.2. GitHub tariflari: tasdiqlangan faktlar

Manba: GitHub hujjatlarining manba repozitoriysi `github/docs` (`main` @ `6df4d01f8e8f`) va `cli/cli` (`trunk` @ `88e8d7abc3e5`), 2026-12-03 da o'qildi (`docs.github.com` tarmoq proksisida yopiq).

| Fakt | Manba fayl |
|---|---|
| Himoyalangan branchlar GitHub Free'da **faqat ochiq (public)** repolarda; private repolarda — Pro, Team, Enterprise | `data/reusables/gated-features/protected-branches.md` |
| Rulesets — xuddi shu shart | `data/reusables/gated-features/repo-rules.md` |
| Standart GitHub-hosted runner ochiq repolarda bepul | `content/billing/concepts/product-billing/github-actions.md` |
| Oylik kiritilgan hisoblash: Free — $12, Pro — $18 (pul miqdorida); Linux standart runner — $0,006/daqiqa | `data/reusables/billing/actions-included-quotas.md`, `.../github-actions.md` |
| Artifact xotirasi: Free — 500 MB, Pro — 1 GB; kesh — 10 GB/repo | `actions-included-quotas.md` |
| GitHub fine-grained tokenni tavsiya qiladi; tanlangan repolar bilan cheklanadi | `content/authentication/.../managing-your-personal-access-tokens.md` |
| `gh auth login` tokenni tizim kalit omborida saqlaydi; bo'lmasa matnli faylga; `--insecure-storage` — matnli fayl | `cli/cli: pkg/cmd/auth/login/login.go` |

**Tasdiqlanmagan (fakt sifatida ishlatilmaydi):** Pro narxi; job daqiqalarining yaxlitlanishi; kiritilgan miqdor tugaganda workflow to'xtashi yoki pullik davom etishi; repo private bo'lganda mavjud himoya qoidalarining taqdiri.

#### 12.3.3. Q-3 va Q-4 bog'liqligi va Actions hisob-kitobi

**O'lchov (GitHub API, 2026-12-03):** 2026-11-29 10:41 dan 2026-12-03 10:41 gacha (4 kun) 123 run (95 muvaffaqiyatli, 16 yiqilgan, 11 bekor qilingan) — kuniga ≈ 31. Muvaffaqiyatli run: 7 job, jami **12,7 daqiqa** (oxirgi 8 run o'rtachasi); har job daqiqaga yuqoriga yaxlitlansa — 16,4 daqiqa (yaxlitlash tasdiqlanmagan, yuqori chegara sifatida). Eng og'ir job — «Supabase lokal muhiti» (~6 daqiqa); «Yig'ish, lint, turlar, testlar» — ~2,5 daqiqa. Artifact: faqat yiqilganda, 7 kun, hozir 6,4 MB. Bog'liqliklar keshi o'chiq (`package-manager-cache: false`).

| Stsenariy (oyiga 30 kun) | Daqiqa | Narx ($0,006) | Free $12 dan ortig'i |
|---|---|---|---|
| Joriy sur'at, 31 run/kun | 11 800 – 15 300 | $71 – $92 | $59 – $80 |
| 10 run/kun | 3 800 – 4 900 | $23 – $30 | $11 – $18 |
| Free sig'imi | 2 000 | $12 | 0 — ≈ 4–5 to'liq run/kun |

Yiqilgan va bekor qilingan runlar qisqaroq, shuning uchun joriy sur'at bo'yicha hisob yuqori chegaraga yaqin. Beshta modul agenti ishlasa, run soni oshadi.

**Xulosa:** private + Free — himoya yo'q va joriy CI hajmi kiritilgan miqdordan 6–8 barobar ko'p. Public + Free — himoya va CI bepul, lekin ma'lumot ochiq (R-2). Private + Pro — himoya bor, lekin pullik va $18 ham joriy hajmga yetmaydi.

**Pulsiz kamaytirish variantlari (tavsiya, bajarilmagan):** (1) hujjat-faqat commitlarda og'ir joblar yurmasin (`paths-ignore` yoki job sharti) — so'nggi 2 hujjat commiti to'liq 12 daqiqa sarfladi; (2) feature branch push'larida faqat «Yig'ish, lint, turlar, testlar», to'liq to'plam — `develop`/`main` push va PR'da; (3) bog'liqliklar keshini yoqish; (4) agentlar CI tugaguncha qayta push qilmaydi (concurrency bekor qilgan runlar ham daqiqa sarflaydi). Taxminiy natija: kuniga ~25 yengil (≈3 daq) va ~4 to'liq run → oyiga ≈ 4 200 daqiqa ≈ $25 — hali ham $12 dan ko'p; Free'da private uchun to'liq CI'ni PR bilan cheklash kerak bo'ladi. `ci.yml` umumiy fayl — o'zgartirish koordinator va egasi tasdig'i bilan.

**Q-3 reja (sozlanmaydi):** shart — repo public yoki pullik tarif. Qoidalar: merge faqat PR orqali; tasdiqlash soni — yagona egada 0 (yoki 1 + egaga favqulodda chetlab o'tish); majburiy tekshiruvlar — `ci.yml` dagi 7 job nomi; force push va o'chirish taqiqlanadi; adminlarga ham tatbiq etiladi. CI hozir `push` da ishlaydi — PR head commit natijasini ko'rsatadi. Tartib: Q-4/tarif qarori → `develop` da sinov PR → `main`.

#### 12.3.4. N-9 bo'yicha tavsiya

Dalillar: ticket 10 ga ta'sir qiluvchi 04 hal bo'lgan (D-62); D-61 — eng tayyor kontentli moduldan boshlash, mijoz javoblari (03) kelmagan; P umumiy yadrosiz qurilgan (versiyali rubrika, baholash, media yuklash, cheklagich — modul ichida). **Tavsiya — gibrid:** faqat P'da isbotlangan va boshqa modullarga aniq kerak bo'lgan qismlar koordinator tomonidan ajratiladi (S-4 cheklagich, S-6 marshrut xaritasi, S-11 tozalash, media yuklash yordamchisi); qolgani modulda. Tartib — kontent tayyorligi bo'yicha egasi belgilaydi; texnik jihatdan A va L1 umumiy yadroga kam bog'liq; I — AI'siz (T-6). **Ochiq — egasi.**

#### 12.3.5. Q-6: hujjat papkasi nomuvofiqligi — tuzatish rejasi (bajarilmagan)

Nomuvofiqlik: 10-bo'limda hujjat papkasi baza kodidan (`docs/modules/innovative-lessons/`), 7.3 dagi `i` regex'ida esa UI kodidan (`docs/modules/integration/`, `supabase/content/integration/`).

1. Qoida (P namunasi bo'yicha): **marshrut, API, komponent, `lib` — UI kodi** (`integration`); **hujjat va kontent papkasi — baza kodining kebab ko'rinishi** (`innovative-lessons`), P'dagi `docs/modules/pedagogical-observation/`, `supabase/content/pedagogical-observation/` kabi.
2. 7.3 dagi `i` qatorida `docs/modules/integration/` → `docs/modules/innovative-lessons/`, `supabase/content/integration/` → `supabase/content/innovative-lessons/`; `l1`, `l2`, `a` qatorlari to'liq yoziladi (`linguistic-knowledge`, `project-learning`, `practice-portfolio`).
3. Regex'lar namunaviy yo'llar ro'yxatida sinab ko'riladi (har agent faqat o'z yo'liga mos).
4. Qoida Q-6 tasdig'i bilan birga qabul qilinadi; audit commit qilinishidan oldin tuzatiladi.

**Bajarildi (2026-12-03, texnik rahbar tasdig'i bilan; hujjat hali commit qilinmagan):**
- 7.3 dagi `i`, `l1`, `l2`, `a` qatorlari to'liq yozildi (P namunasi bo'yicha); qoida 7.3 ga izoh sifatida qo'shildi.
- Sinov (`grep -E`, regex'lar to'g'ridan-to'g'ri shu hujjatdan olindi): 44 ta namunaviy yo'l — 44 tasi to'g'ri (har agentning o'z yo'llari; `apps/web/tests/integration/`, `school_evaluations` va `portfolio_*` migratsiyalari, Portfolio kodi, eski `docs/modules/integration/` va `supabase/content/integration/` — hech kimga tegishli emas). Sinovning o'zi ham tekshirildi: ataylab noto'g'ri 2 ta kutilma ushlandi.
- Haqiqiy fayllar: `develop` — 437 fayl, birortasi ham modul hududiga tushmaydi; `feat/p-pedagogical-observation` — 543 fayl, 72 tasi `p` ga, `i`/`l1`/`l2`/`a` ga 0; hech bir fayl ikki agentga tushmaydi.
- P qatlamining `p` va `shared` dan tashqaridagi fayllari 4-bo'limdagi umumiy fayllar ro'yxati bilan mos (`ci.yml`, `env.ts`, `security-headers.ts`, `account-sections.tsx`, test yordamchilari, `docs/DECISIONS.md`) va ildizdagi `docs/ai-supervisor/*` (S-2/Q-13 dan keyin `docs/ai-supervisor/p/` ga).

#### 12.3.6. Ochiq bandlar (egasi qarori kutilmoqda)

Q-3 (amalga oshirish), Q-4 (ko'rinish), Q-5, Q-6 (marshrut, prefiks va bucket qismi; papka qoidasi — T-8), Q-7, Q-8, Q-9, Q-10 (N-9, N-10 ning AI ulash qismi), Q-11, Q-12, Q-13; N-3, N-6, N-8; CI hajmini kamaytirish (12.3.3); pullik tarif. Ular bo'yicha hech qanday amal bajarilmaydi.

### 12.4. Holat yangilanishi — avtonom rejim (2026-12-03)

Egasining 15 soatlik avtonom topshirig'i bo'yicha. Hech qaysi branch `develop`/`main` ga birlashtirilmagan; asosiy bazaga migratsiya qo'llanmagan va undan hech narsa o'chirilmagan.

#### 12.4.1. Branchlar va CI

| Branch | Asos | Mazmun | Oxirgi commit | CI |
|---|---|---|---|---|
| `feat/portfolio-launch` | `develop` | PR №1 nomzodi (3-bo'lim) | `30a84ba` | Run 91 ✅ |
| `feat/p-pedagogical-observation` | PL | P moduli; J-21; nazoratchi fayllari; `launch-readiness.md`; `OWNER-ACTIONS.md` (Q-1 rejasi va bajarilgani) | `f03cd40` | Run 154 ✅ |
| `fix/p-upload-cancel` | P (`73a4490`) | J-22: bekor qilingan video yuklash biriktirilmaydi | `212f3a7` | Run 130 ✅ |
| `fix/p-functional-audit` | J-22 | P funksional auditi (4 rol × 11 sahifa); biriktirilmagan Expert tushuntirishi; Expert baholash va Admin boshqaruvi brauzer testlari | `07af286` | Run 147 ✅, 151 ✅ |
| `fix/scroll-behavior` | PL | `<html data-scroll-behavior="smooth">` — Next.js 16 o'tishlarda silliq aylantirishni o'chiradi | `b885acc` | Run 165 ✅ |
| `fix/auth-session-isolation` | P (`73a4490`) | «Seans eskirgan» (`resolveMissingProfile`); `SESSION_COOKIE_SCOPE`; test bazasi himoyasi (fail-closed) | `291edf1` | Run 129 ✅ |
| `feat/i-integration` | PL | I moduli MVP; audit; qarorlar filtri; versiyalar tarixi; saqlanmagan o'zgarishlar himoyasi; Expert talaba ismini ko'radi; migratsiyalar (2 fayl, asosiy lokal bazaga qo'llangan) | `4821e9e` | Run 164 ✅ |
| `fix/form-message-contrast` | PL | Umumiy `FormMessage` muvaffaqiyat kontrasti (axe bilan isbot) | `436e1c7` | Run 136 ✅ |
| `feat/admin-expert-assignments` | PL | Admin → Foydalanuvchilar: ekspertni modul/muassasa/guruhga biriktirish va bekor qilish (D-64; migratsiyasiz, mavjud `assign_expert`) — P va I ekspert oqimining yetishmagan interfeysi | `b27a121` | ⏳ (CHECKPOINTS) |
| `docs/coordinator-audit` | `develop` | Shu hujjat | shu commit | — |

#### 12.4.2. Tavsiya etilgan PR tartibi va konfliktlar

1. `feat/portfolio-launch` → `develop`.
1a. `fix/scroll-behavior` (PL ustida, bitta fayl va test) — PL'dan keyin, konfliktsiz.
2. `fix/form-message-contrast` (PL ustida, kichik; umumiy komponent) — PL'dan keyin.
2a. `feat/admin-expert-assignments` (PL ustida) — P va I'dan oldin: ikkala modulda ekspert ko'rigi shu interfeysga tayanadi.
3. `feat/p-pedagogical-observation` + `fix/p-upload-cancel` (J-22) + `fix/p-functional-audit` — P.
4. `fix/auth-session-isolation` (P ustida).
5. `feat/i-integration` (PL ustida) — P'dan keyin rebase/merge: konflikt kutiladigan umumiy fayllar — `apps/web/messages/*.json` (har biri o'z nomlar fazosi: `Observation`, `Integration`), `components/account/account-sections.tsx` (P: `pedagogy` havolasi; I: `integration` havolasi — S-6 `MODULE_ROUTES` bilan birlashtirish tavsiya), `supabase/tests/rls-defaults.test.ts` (ikkala ro'yxat ham saqlanadi), `supabase/tests/support/api.ts` (tozalash qadamlari), `supabase/tests/support/database.ts` (`hint` — ikkala branchda bir xil o'zgarish), `docs/CHANGELOG.md`, `.github/workflows/ci.yml` (test chegaralari — S-7).

Har PR'dan keyin `develop` da CI; P va I migratsiyalari merge bilan hech qaysi bazaga qo'llanmaydi (Q-1 alohida).

#### 12.4.3. Egasi bajaradigan amallar

Asosiy lokal bazani o'zgartiruvchi ikki amal (26 ta test qoldig'ini o'chirish; Q-1) egasi ruxsat bergan bo'lsa ham Claude Code'ning avtomatik xavfsizlik tekshiruvi tomonidan bloklandi. To'liq zaxira olingan va tiklanishi tekshirilgan. Tayyor buyruqlar: `feat/p-pedagogical-observation` → `docs/ai-supervisor/OWNER-ACTIONS.md`.

#### 12.4.4. Yangi topilmalar

- **Asosiy papka = jonli dev server.** `/Users/macbook/Dev/PILLA` dagi branch almashtirilsa, egasi brauzerda ko'radigan sayt o'zgaradi (P sahifasi 404 bo'ldi). Qoida: asosiy papka P branchida; boshqa modul ishi — koordinator papkasida.
- **React 19 `<form action>`** xato qaytgan bo'lsa ham formani tozalaydi: boshqariladigan maydonlar yoki `onSubmit` + `startTransition` kerak (I da tuzatildi; P formalari allaqachon himoyalangan).
- **Lokal steklar JWT kalitini bo'lishadi** (Supabase CLI standart kaliti): sinov stekiga o'z kaliti berildi (supabase/README.md «Bir nechta lokal stek»).

#### 12.4.5. Birlashtirish mashqi (`git merge-tree`, faqat xotirada; ref va push yo'q)

Tartib: `develop` ← PL ← `fix/scroll-behavior` ← `fix/form-message-contrast` ← `feat/admin-expert-assignments` ← P ← `fix/p-upload-cancel` ← `fix/p-functional-audit` ← `fix/auth-session-isolation` ← `feat/i-integration` (2026-12-04, `origin` bo'yicha qayta tekshirildi: admin va audit branchlari toza; konfliktlar o'zgarmagan).

| Qadam | Natija | Yechim |
|---|---|---|
| PL, scroll-behavior, kontrast, admin, P, J-22, P auditi | Toza | — |
| auth | Konflikt: `docs/CHANGELOG.md` | «Tuzatildi» bo'limida ikkala qatorni saqlash |
| I | Konflikt: `apps/web/messages/{uz,uz-Cyrl,ru,en}.json` | Fayl oxirida ikkita yangi nomlar fazosi (`Observation`, `Integration`) — ikkalasini saqlash; keyin `pnpm i18n:cyrl` va `pnpm i18n:check` |
| I | Konflikt: `docs/CHANGELOG.md` (admin branch qatori bilan, «Qo'shildi» boshida) | Ikkala qatorni saqlash |
| I | Konflikt: `apps/web/src/components/account/account-sections.tsx` | P (`pedagogy` → `/observation`, `Account.openModule`) va I (`integration` → `/integration`, `Integration.home.open`) bitta xaritaga: `const MODULE_ROUTES = { pedagogy: "/observation", integration: "/integration" } as const;` — havola matni `Account.openModule` (P kaliti), `Integration.home.open` kerak bo'lmay qoladi (i18n tekshiruvi ishlatilmagan kalitni ushlamaydi — qoldirish yoki olib tashlash). Havola rangi `text-primary` (kontrast). **Qo'shimcha (preview'da topildi):** endi ikkita bir xil «Ochish» havolasi — har biriga `aria-label={`${t("openModule")}: ${tm(`${module.code}.name`)}`}` (WCAG 2.5.3, ko'rinadigan matn nom boshida); I brauzer testi `I.home.open` o'rniga `«Ochish: <I nomi>»` bo'yicha bosadi (`c38f517`) |

Avtomatik birlashadi: `supabase/tests/rls-defaults.test.ts`, `supabase/tests/support/api.ts`, `supabase/tests/support/database.ts` (`hint` o'zgarishi P va I da bir xil). CI test chegaralari: birlashgan `develop` da yangi sonlar bilan (S-7).

#### 12.4.7. Preview branch — birlashtirishning amaliy mashqi (2026-12-04)

`preview/p-i-local` (PL ustida; `develop`/`main` emas): 12.4.2 tartibida 7 ta branch haqiqiy birlashtirildi, konfliktlar 12.4.5 bo'yicha hal qilindi (`messages/*.json` — kalit bo'yicha 3 tomonlama birlashtirish, ikkala tomon o'zgartirgan kalit yo'q, 979 × 4). Topilma: «Ochish» havolalari (yuqorida). Natija: birlik 325, e2e 56, brauzer 82 (+1), PGlite 620 (+31), i18n 979×4; CI Run 172 ✅. Egasining 3000-port dev serveri shu branchdan ishlaydi (P va I bitta saytda). Haqiqiy PR'larni birlashtirishda shu natija kutiladi.

#### 12.4.6. Asosiy lokal baza (2026-12-04)

Q-1 egasining tasdig'i bilan qo'llandi (P ishlaydi, egasi tasdiqladi); zaxiralar `~/Dev/PILLA-backups/2026-12-04-0832-before-q1/` va `…-0839-after-q1/` tiklanib tekshirilgan. I migratsiyalari (`20261204100000`, `20261204110000`) egasining tasdig'i bilan qo'llandi (2026-12-04 ~10:22; zaxira `…-1021-before-i/`). 3001-port sinovidan qolgan 4 FAQAT-SINOV hisobi — tozalash skripti egasida. Merge bilan migratsiyalar hech qaysi bazaga qo'llanmaydi.
