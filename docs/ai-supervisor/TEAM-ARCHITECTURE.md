# PILLA — besh modul agenti uchun jamoa arxitekturasi

**Holat:** loyiha. Egasi hali tasdiqlamagan. Agentlar shu hujjat tasdiqlangandan keyin ishga tushiriladi.
**Sana:** 2026-12-03.
**Asos:** `feat/p-pedagogical-observation` @ `7299776`. `develop` @ `885d22f`; P branchi undan 53 commit oldinda va hali birlashtirilmagan.
**Kim uchun:** loyiha egasi, koordinator va beshta modul agenti (P, I, L1, L2, A).
**Bogʻliq hujjatlar:**
- [docs/PARALLEL_AGENTS_PLAN.md](../PARALLEL_AGENTS_PLAN.md) — 2026-11-30 da tasdiqlangan oldingi tizim (agentlar papka boʻyicha: DB, WEB, AI). Undagi sinalgan qoidalar shu yerda qayta ishlatiladi. Oʻsha tizim 2026-12-01 da yopilgan ([AGENT_STATUS.md](../../AGENT_STATUS.md)).
- [docs/MODULE_SPECIFICATIONS.md](../MODULE_SPECIFICATIONS.md), [docs/ROLE_PERMISSION_MATRIX.md](../ROLE_PERMISSION_MATRIX.md), [docs/MODULE_DECISIONS_PENDING.md](../MODULE_DECISIONS_PENDING.md).

Har bir faktning manbasi koʻrsatilgan (fayl yoki buyruq). **«Taklif»** deb belgilangan joylar — hali qaror qilinmagan, koordinator va egasi tasdiqlaydi. Aniqlanmagan narsalar 13-boʻlimda.

---

## 0. Tekshirilgan holat (2026-12-03)

| Tekshiruv | Natija |
|---|---|
| Joriy branch | `feat/p-pedagogical-observation`, lokal = `origin`, ishchi papka toza |
| Worktree'lar (`git worktree list`) | Faqat bitta: `/Users/macbook/Dev/PILLA`. Oldingi tizimning `/Users/macbook/Dev/PILLA-wt/` papkasi mavjud emas |
| Lokal branchlar | `develop`, `main` (remote), `feat/p-pedagogical-observation`, Portfolio branchlari, oldingi tizimdan qolgan `agent/db`, `agent/web`, `agent/ai` (worktree'siz), `migration/*`, `research/*`, `wip/web-02` va boshqalar |
| `develop` va P | `develop` P'ning ajdodi: P ichida `develop` ning hamma commiti bor, P 53 commit oldinda |
| CI | `.github/workflows/ci.yml`: **har bir branchga har push**da ishlaydi (`on: push`). Concurrency `ci-${{ github.ref }}`: bir branchdagi yangi push eski run'ni bekor qiladi |
| Bu hujjat | Yangi. Oldin `TEAM-ARCHITECTURE.md` boʻlmagan |

---

## 1. Loyiha arxitekturasi va papkalar

```
Brauzer (uz, uz-Cyrl, ru, en) ── HTTPS, HttpOnly cookie «pilla-session» ──▶ apps/web (Next.js 16, App Router)
   CSP: connect-src 'self' — brauzer Supabase'ga toʻgʻridan-toʻgʻri ulanmaydi
                                                   │
             server tomoni: server amallari, route handler'lar, src/proxy.ts (seansni yangilash)
                                                   │  foydalanuvchi seansi bilan PostgREST (RPC) va GoTrue (Auth)
                                                   ▼
                                    supabase/ — PostgreSQL + RLS, SECURITY DEFINER funksiyalar, Storage
apps/ai (FastAPI) — veb bilan HALI ULANMAGAN (apps/web/src/lib/env.ts da AI oʻzgaruvchisi yoʻq)
packages/shared — rollar, modul kodlari, tillar, parol, username va telefon qoidalari, transliteratsiya
```

| Papka | Vazifasi | Manba |
|---|---|---|
| `apps/web/` | Frontend va yagona server qatlami (D-28: alohida API serveri yoʻq) | `apps/web/AGENTS.md` |
| `apps/web/src/app/[locale]/` | `(site)` ochiq sahifalar, `(auth)` kirish va roʻyxat, `(app)` hisob, Admin va modullar | `find src/app` |
| `apps/web/src/app/api/` | Route handler'lar: `auth/*`, `health`, `institutions`, `admin/portfolio/*`, `portfolio/*`, `observation/*` | — |
| `apps/web/src/lib/` | Server mantigʻi: `auth/`, `supabase/`, `env.ts`, `observation/`, `portfolio/`, `security-headers.ts` | — |
| `apps/web/src/components/` | UI: umumiy (`forms/`, `site-header`, `site-footer`, `locale-switcher`, `theme-toggle`, `logo`), boʻlimlar (`auth/`, `account/`, `admin/`, `home/`), modullar (`observation/`, `portfolio/`) | — |
| `apps/web/messages/*.json` | 4 tildagi matnlar (bitta fayl — bitta til) | 6-boʻlim |
| `apps/ai/` | Python AI xizmati (FastAPI): provayderlar (`claude`, `openai`, `gemini`, `fake`), zaxira mantigʻi, PII, chegaralar, ichki imzo | `apps/ai/src/pilla_ai/` |
| `supabase/` | Migratsiyalar, testlar (PGlite va haqiqiy Supabase), `config.jsonc`, `rollback/`, `content/` | `supabase/README.md` |
| `packages/shared/` | Umumiy TypeScript qoidalari | `packages/shared/src/` |
| `tools/` | `ci/` (test soni chegaralari, kalit skaneri, oʻchirish himoyasi), `agents/` (oldingi tizimning chegara tekshiruvi), `content-templates` | — |
| `.github/workflows/ci.yml` | CI | — |
| **Eski tizim (tegilmaydi)** | `apps/api/`, `infra/docker/`, `docs/v1/`, `content-templates/` | PARALLEL_AGENTS_PLAN 4.2 |

**Deploy:** rejalashtirilgan, bajarilmagan. Server tanlanmagan (Q-01). Reja: bitta server, self-hosted Supabase, `web` konteyneri, `caddy` ([docs/DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md)).

---

## 2. Frontend, backend, AI xizmati va Supabase bogʻlanishi

| Bogʻlanish | Qanday | Manba |
|---|---|---|
| Brauzer → veb-server | Server komponentlari, server amallari, route handler'lar. Seans cookie'da (`pilla-session`) | `src/lib/supabase/session-cookie.ts` |
| Veb-server → Supabase | Har soʻrovga yangi mijoz: `getSupabaseServerClient()` (foydalanuvchi seansi), `createSupabaseAnonClient()` (seanssiz). Ruxsatni RLS va funksiyalar beradi | `src/lib/supabase/server.ts` |
| Maxfiy kalitli mijoz | `src/lib/supabase/admin.ts` (`server-only`). Faqat Auth'da hisob yaratish va oʻchirish hamda faqat serverga ochilgan funksiyalar uchun (D-30, D-51). Admin amallari undan foydalanmaydi (D-46) | `apps/web/AGENTS.md` |
| Fayllar | Storage yopiq bucket'larda. Brauzerga server orqali, foydalanuvchi tokeni bilan oqim. Masalan: P — `observation-media`; Portfolio — `portfolio-originals`, `portfolio-previews`; umumiy — `private-videos`; A — `practice-documents` | migratsiyalar |
| Veb → AI xizmati | **Hali ulanmagan.** AI xizmatida faqat `GET /ai/health`; ichki imzo sarlavhalari tayyor (`X-Pilla-Timestamp`, `X-Pilla-Nonce`, `X-Pilla-User`, `X-Pilla-Signature`) | `apps/ai/src/pilla_ai/main.py`, `internal_auth.py` |
| Muhit oʻzgaruvchilari | `src/lib/env.ts` (Zod), faqat `serverEnv()` orqali; `NEXT_PUBLIC_` siz | `apps/web/AGENTS.md` |

---

## 3. Autentifikatsiya, rollar va umumiy API

**Autentifikatsiya** (`apps/web/src/lib/auth/`):
- roʻyxat (Admin tasdigʻi bilan) va username bilan kirish;
- tiklash kodi, parolni almashtirish, ixtiyoriy TOTP (D-67), seanslar;
- urinishlar chegarasi (`rate-limit.ts`, bazada).

Jurnalga shaxsiy maʼlumot yozilmaydi.

**Rollar** ([ROLE_PERMISSION_MATRIX.md](../ROLE_PERMISSION_MATRIX.md) §5):
- `student`, `expert`, `tech_admin`, `admin`;
- qamrov: `own`, `assigned`, `all`, `masked`;
- ruxsatlar manbai — `packages/shared/src/v2/access.ts` (`accessV2`). Bazadagi roʻyxat migratsiya bilan toʻldiriladi, test ikkalasi bir xilligini tekshiradi;
- modul uchun mavjud ruxsatlar: `content.manage`, `assessments.manage`, `assessments.grade`, `projects.moderate`, `practice.review`, `experts.assign`, `certificates.manage`.

**Ekspert biriktirish:**
- jadval `expert_assignments.module_code`;
- funksiya `private.is_assigned_expert(student_id, module)` (`20261201110000_expert_assignments.sql`).

**Umumiy SQL yordamchilari:**
- `private.is_active()`, `private.has_permission(permission, scope)` (`20261130100000_rls_helpers.sql`);
- `private.audit(action, entity_type, entity_id, metadata)` (`20261130120000_registration.sql`);
- xato kodlari: `packages/shared/src/v2/database-errors.ts`.

**Umumiy API:** alohida API serveri yoʻq. Har bir modul oʻz route handler'lari va server amallarini `apps/web` ichida yozadi; umumiy yoʻllar — `api/auth/*`, `api/health`, `api/institutions`.

---

## 4. Beshta modul: mavjud kod va kelajakdagi joylashuv

### 4.1. Modul kodlari

Ikki joyda belgilangan; ular **oʻzgartirilmaydi**.

| Agent | Modul (rasmiy nom, MODULE_SPECIFICATIONS) | Baza kodi (`v2/access.ts` `MODULES`, `expert_assignments`) | UI kodi (`platform.ts` `MODULES`) |
|---|---|---|---|
| P | Pedagogik kuzatuv | `pedagogical_observation` | `pedagogy` |
| I | **Fanlararo integratsiya (integratsiyalashgan darslar)** — rasmiy nom (texnik rahbar, 2026-12-03). Spetsifikatsiyada: «Innovatsion va integratsion yondashuv asosida amaliy darslar» | `innovative_lessons` | `integration` |
| L1 | Lingvistik bilimlarni mustahkamlash | `linguistic_knowledge` | `linguistics` |
| L2 | Loyiha asosida mustaqil taʼlim | `project_learning` | `projects` |
| A | Amaliyotga joriy qilish | `practice_portfolio` | `practice` |

> *(Eskirgan qayd — quyidagi tuzatishga qarang.)* **I modulining nomi (egasi tasdiqladi, 2026-12-03):** «Innovatsion va integratsion yondashuv». Spetsifikatsiya va UI matnidagi toʻliq nom — «Innovatsion va integratsion yondashuv asosida amaliy darslar». Avvalgi topshiriqdagi «Fanlararo integratsiya» nomi notoʻgʻri, ishlatilmaydi. Kodlar (`innovative_lessons`, `integration`) oʻzgarmaydi (N-1 yopildi).

> **Tuzatish (texnik rahbar, 2026-12-03):** I modulining rasmiy nomi — «Fanlararo integratsiya (integratsiyalashgan darslar)». «Innovatsion va integratsion yondashuv» rasmiy modul nomi emas; u konseptual tavsif sifatida ishlatilishi mumkin. Yuqoridagi qayd (`483164d`) shu bilan bekor qilinadi. Kodlar (`innovative_lessons`, `integration`) oʻzgarmaydi. Spetsifikatsiyalar, umumiy UI tarjimalari (`Home.modules.integration`) va AI promptlari hali yangilanmagan — koordinator va AI egasi bilan alohida.

### 4.2. Mavjud kod

| Modul | Holat | Fayllar |
|---|---|---|
| **P** | Qurilgan (feature branchda, `develop` da emas), sinov stekida va CI'da tekshirilgan; migratsiyalar asosiy va production bazaga qoʻllanmagan (Q-1) | Marshrut `src/app/[locale]/(app)/observation/**`; API `src/app/api/observation/**`; `src/components/observation/**`, `src/lib/observation/**`; matnlar `Observation`; migratsiyalar `20261202100000_pedagogical_observation.sql`, `20261202100100_po_seed_content.sql`, rollback `supabase/rollback/20261202100000_*.down.sql`; mazmun `supabase/content/pedagogical-observation/`; testlar `supabase/tests/pedagogical-observation.test.ts`, `apps/web/tests/{unit/observation.test.ts, browser/observation*.spec.ts, e2e/observation-answers.e2e.test.ts}`; hujjatlar `docs/modules/pedagogical-observation/**` |
| **I** | Kod yoʻq | Faqat baza kodi, UI kodi va `Home.modules.integration` matni |
| **L1** | Kod yoʻq | Faqat kodlar va `Home` matni |
| **L2** | Kod yoʻq | Faqat kodlar va `Home` matni; ruxsat `projects.moderate` mavjud |
| **A** | **Qisman** — faqat baza qatlami | `20261201120000_school_evaluations.sql`: `school_evaluations` jadvali, `practice-documents` bucket'i, `practice.review`. Veb-ilovada kod topilmadi (`grep school_evaluation apps/web/src` — boʻsh). Migratsiya izohi: «modulning qolgan qismlari umumiy yadro qarori (ticket 10) hal boʻlguncha qurilmaydi» |

**Portfolio** (`admin/portfolio`, `(site)/portfolio`, `components/portfolio`, `lib/portfolio`, `20261201130000_admin_portfolio.sql`, `20261201140000_portfolio_sections.sql`):
- bu **beshta moduldan biri emas**. U Admin yutuqlarining ochiq sahifasi;
- migratsiya izohiga koʻra: «Bu talabaning amaliyot portfoliosi ("Amaliyotga joriy qilish" moduli) emas; u bilan maʼlumot boʻlishilmaydi»;
- hech bir modul agenti unga tegmaydi.

### 4.3. Kelajakdagi joylashuv (taklif — P namunasi asosida)

P qanday joylashgan boʻlsa, qolganlari ham shunday joylashadi. Har modulning oʻz papkalari bor, shuning uchun agentlar fayl darajasida toʻqnashmaydi.

| Qism | Namuna (P) | Yangi modul uchun shablon |
|---|---|---|
| Sahifalar | `src/app/[locale]/(app)/observation/` | `src/app/[locale]/(app)/<marshrut>/` |
| API | `src/app/api/observation/` | `src/app/api/<marshrut>/` |
| Komponentlar | `src/components/observation/` | `src/components/<modul>/` |
| Server mantigʻi | `src/lib/observation/` | `src/lib/<modul>/` |
| Matnlar | `Observation` nomlar fazosi | `<Modul>` nomlar fazosi (6-boʻlim) |
| Jadval va funksiya prefiksi | `po_` (`po_lessons`, `po_save_observation`) | modulning oʻz prefiksi |
| Bucket | `observation-media` | `<modul>-…` |
| Testlar | `supabase/tests/pedagogical-observation.test.ts`, `apps/web/tests/unit/observation.test.ts`, `tests/browser/observation.spec.ts` | `…/<modul>.test.ts`, `…/<modul>.spec.ts` |
| Hujjatlar | `docs/modules/pedagogical-observation/` | `docs/modules/<modul>/` |

**Marshrut nomlari va prefikslar hali tanlanmagan** (13-boʻlim, N-3). Taklif:

| Modul | Marshrut | Prefiks |
|---|---|---|
| I | `/lessons-lab` | `il_` |
| L1 | `/linguistics` | `lk_` |
| L2 | `/projects` | `pl_` |
| A | `/practice` | `pp_` |

A uchun mavjud `school_evaluations` jadvali prefikssiz; u oʻzgartirilmaydi.

---

## 5. Hamma modullar foydalanadigan umumiy komponentlar

Bular **umumiy**: modul agenti ularni mustaqil oʻzgartirmaydi (8-boʻlim).

| Komponent | Fayl | Izoh |
|---|---|---|
| Forma maydonlari, `FormMessage`, `SubmitButton` | `src/components/forms/fields.tsx` | Auth, Admin, modullar. Maʼlum muammo: `FormMessage` muvaffaqiyat rangi sahifa fonida kontrasti 4,25:1 (P buni oʻz `SuccessNotice` bilan aylanib oʻtgan) |
| Sarlavha, pastki qism, til va mavzu tanlash, logo | `src/components/site-header.tsx`, `site-footer.tsx`, `locale-switcher.tsx`, `theme-toggle.tsx`, `logo.tsx` | — |
| Hisob sahifasidagi modullar roʻyxati | `src/components/account/account-sections.tsx` (`MODULES` boʻyicha; hozir faqat `pedagogy` havolali, qolgani «tez orada») | Har yangi modul shu yerga havola qoʻshadi — koordinatsiya |
| Bosh sahifadagi modullar | `src/components/home/modules.tsx`, `Home.modules` | — |
| Navigatsiya (`Link`, `useRouter`) | `src/i18n/navigation.ts` | `next/link` ishlatilmaydi |
| Auth va seans | `src/lib/auth/**`, `src/lib/supabase/**`, `src/proxy.ts` | — |
| Muhit | `src/lib/env.ts` | Yangi oʻzgaruvchi — koordinatsiya |
| Xavfsizlik sarlavhalari (CSP) | `src/lib/security-headers.ts` | — |
| Ranglar va shriftlar | `src/app/globals.css`, `src/app/fonts/` | Faqat tokenlar |
| Umumiy paket | `packages/shared/src/**` | — |
| SQL yordamchilari | 3-boʻlim | Mavjud migratsiyalarda |

**Ichki P komponentlari umumiy emas.** `components/observation/ui.tsx` (`SuccessNotice`, `DraftNotice` va boshqalar) va `resilient.ts` — P ga tegishli. Boshqa modulga kerak boʻlsa, koordinator ularni umumiy joyga koʻchiradi (alohida vazifa).

---

## 6. Tarjimalar va 4 til (i18n)

- **Tillar:** `uz` (lotin, asosiy), `uz-Cyrl`, `ru`, `en`. Manzil prefiksi doim bor (`localePrefix: "always"`). Roʻyxat — `packages/shared` (`LOCALES`, `DEFAULT_LOCALE`) (`src/i18n/routing.ts`).
- **Fayllar:** `apps/web/messages/{uz,uz-Cyrl,ru,en}.json`. Bitta til — bitta fayl, hammasi bir soʻrovda yuklanadi (`src/i18n/request.ts`).
- **Hozirgi nomlar fazolari:** `Metadata`, `Common`, `Nav`, `Locale`, `Theme`, `Home`, `Footer`, `NotFound`, `Auth`, `Account`, `Mfa`, `Admin`, `Portfolio`, `Observation`.
- **Qoidalar** (`apps/web/AGENTS.md`):
  - matn kodda qattiq yozilmaydi; yangi kalit **toʻrtta faylga birga** qoʻshiladi;
  - `uz-Cyrl` qoʻlda yozilmaydi — `pnpm i18n:cyrl` bilan `uz` dan yaratiladi;
  - `pnpm i18n:fix` — `oʻ`, `gʻ` (U+02BB) va tutuq belgisi (U+02BC) tuzatiladi;
  - `pnpm i18n:check` — yoʻq kalit, boʻsh qiymat, mos kelmagan oʻzgaruvchi; yigʻish shundan boshlanadi;
  - ICU koʻplik shakllari ishlatiladi. `=0 {…}` shoxi tekshiruvchida xato beradi (P tajribasi) — 0 uchun alohida kalit.
- **Toʻqnashuv xavfi:** besh agent bir xil 4 ta JSON faylni tahrirlaydi.
  - **Qoida:** har agent faqat oʻz nomlar fazosiga (`Observation`, keyin `<Modul>`) kalit qoʻshadi yoki oʻzgartiradi; boshqa nomlar fazosi koordinatsiya orqali.
  - JSON boshqa-boshqa joyda oʻzgarsa, git odatda oʻzi birlashtiradi. Lekin `uz-Cyrl.json` butunlay qayta yaratiladi, shuning uchun koordinator birlashtirgandan keyin `pnpm i18n:cyrl` va `pnpm i18n:check` ni qayta yuritadi.
  - Har modul uchun alohida JSON faylga ajratish mumkin (taklif, N-4). Bu umumiy `request.ts` ni oʻzgartiradi va koordinatsiya talab qiladi.

---

## 7. Baza jadvallari va migratsiya qoidalari

**Mavjud migratsiyalar** (`supabase/migrations/`, 28 ta):

| Guruh | Migratsiyalar |
|---|---|
| Poydevor | `20261130090000`…`20261130210000`: huquqlar, yordamchilar, identifikatsiya va audit, rollar va ruxsatlar, RLS, roʻyxat, tiklash, seanslar, xavfsizlik hodisalari, muassasalar, email tokenlari, maxfiy kirish |
| Umumiy xizmatlar | `20261201090000` yopiq video, `20261201100000` maʼlumot saqlash muddati, `20261201110000` ekspert biriktirish, `20261202090000` ixtiyoriy MFA |
| A | `20261201120000_school_evaluations` |
| Portfolio | `20261201130000`, `20261201140000` |
| P | `20261202100000`, `20261202100100` (asosiy bazaga qoʻllanmagan) |

**Qoidalar** (PARALLEL_AGENTS_PLAN §6 asosida, modul tizimiga moslab):

1. **Fayl nomi:** `YYYYMMDDHHMMSS_<nom>.sql`. Vaqt belgisi `develop` dagi oxirgi migratsiyadan katta. Har modul oʻz fayllarini yozadi, boshqa modul fayliga tegmaydi.
2. **Faqat qoʻshish.** Ustun, jadval yoki maʼlumot oʻchirilmaydi. Qaytarib boʻlmaydigan oʻzgarish — egasining alohida tasdigʻi (D-44).
3. **`develop` ga tushgan migratsiya tahrirlanmaydi** — xato yangi migratsiya bilan tuzatiladi. Istisno (P amaliyoti, egasi ruxsat bergan holat): hech qayerda qoʻllanmagan, `develop` ga tushmagan modul migratsiyasining oʻzi tahrirlanadi va xesh `migration-audit.md` da yangilanadi.
4. **Yozish faqat `SECURITY DEFINER` funksiyalar orqali** (`set search_path = ''`), RLS faqat oʻqish uchun, har amal `private.audit` bilan; jadval va funksiyalar modul prefiksi bilan.
5. **Bitta commit'da birga:**
   - migratsiya va testlari (`supabase/tests/<modul>.test.ts`);
   - `supabase/tests/rls-defaults.test.ts` dagi kutilgan huquqlar;
   - rollback skripti (`supabase/rollback/<vaqt>_<nom>.down.sql`, faqat `psql -1` bilan);
   - modul hujjati.
6. **Umumiy qism oʻzgarishi — koordinatsiya orqali:** umumiy jadvallar va funksiyalar (`profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs`, `expert_assignments`, `private.*` yordamchilari), yangi ruxsat kodi (`access.ts` + migratsiya + `ROLE_PERMISSION_MATRIX.md`), yangi xato kodi (`database-errors.ts`).
7. **Umumiy test fayli** `rls-defaults.test.ts` hamma modul tomonidan oʻzgaradi (har modul oʻz qatorlarini qoʻshadi) — konflikt koordinator merge'ida hal qilinadi.
8. **Bazaga qoʻllash:**
   - modul agenti asosiy lokal yoki production bazaga **hech narsa qoʻllamaydi**;
   - tekshiruv: PGlite (`pnpm --filter @pilla/supabase test`), alohida sinov steki (P amaliyoti: `pilla_iso`, alohida portlar) yoki CI (u har push'da migratsiyalarni boʻsh bazaga qoʻllaydi);
   - asosiy lokal bazaga — faqat koordinator, egasining har safar alohida ruxsati bilan (Q-1 = A).

---

## 8. Fayl egaligi: kim nimani oʻzgartiradi

### 8.1. Modul agenti — faqat oʻz hududi

Har agent **faqat** oʻz moduli fayllarini oʻzgartiradi. Hudud fayl yoʻllari bilan belgilanadi. Taklif (P — mavjud yoʻllar; boshqalar — N-3 dagi nomlar tanlangach aniqlanadi):

| Agent | Ruxsat etilgan yoʻllar |
|---|---|
| **P** | `apps/web/src/app/[locale]/(app)/observation/**`, `apps/web/src/app/api/observation/**`, `apps/web/src/components/observation/**`, `apps/web/src/lib/observation/**`, `apps/web/tests/unit/observation*.test.ts`, `apps/web/tests/e2e/observation*.e2e.test.ts`, `apps/web/tests/browser/observation*.spec.ts`, `supabase/migrations/2026120210*_po*.sql` va `*_pedagogical_observation*.sql`, `supabase/rollback/*pedagogical_observation*`, `supabase/content/pedagogical-observation/**`, `supabase/tests/pedagogical-observation.test.ts`, `docs/modules/pedagogical-observation/**`; `messages/*.json` ichida faqat `Observation` |
| **I, L1, L2, A** | Xuddi shu shablon, oʻz marshruti, komponentlari, `lib`, testlari, migratsiyalari (oʻz prefiksi), `docs/modules/<modul>/**`; `messages/*.json` ichida faqat oʻz nomlar fazosi |
| **A (qoʻshimcha)** | Mavjud `school_evaluations` migratsiyasi tahrirlanmaydi (u `develop` da); kengaytirish — yangi migratsiya bilan |

### 8.2. Mustaqil oʻzgartirish TAQIQLANGAN fayllar (faqat koordinatsiya orqali)

| Toifa | Fayllar |
|---|---|
| **Konfiguratsiya** | `package.json` (ildiz va paketlar), `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `apps/web/next.config.*`, `tsconfig*`, ESLint sozlamalari, `vitest*.ts`, `playwright.config.ts`, `supabase/config.jsonc`, `.github/**`, `tools/**` |
| **Autentifikatsiya va seans** | `apps/web/src/lib/auth/**`, `apps/web/src/lib/supabase/**`, `apps/web/src/proxy.ts`, `apps/web/src/app/[locale]/(auth)/**`, `apps/web/src/app/api/auth/**` |
| **Umumiy server qatlami** | `apps/web/src/lib/env.ts`, `security-headers.ts`, `health.ts`, `institutions.ts`, `account.ts`, `admin.ts`, `dates.ts` va boshqa modulsiz `lib` fayllari |
| **Umumiy UI** | `src/components/forms/**`, `site-header.tsx`, `site-footer.tsx`, `locale-switcher.tsx`, `theme-toggle.tsx`, `logo.tsx`, `components/account/**`, `components/admin/**`, `components/home/**`, `app/globals.css`, `app/fonts/**`, `app/[locale]/layout.tsx`, `(app)/layout.tsx`, `(site)/**`, `admin/**`, `app/**` |
| **i18n** | `src/i18n/**`, `scripts/i18n-*.mjs`, boshqa nomlar fazolari (`Common`, `Nav`, `Home`, `Account`, `Admin`, `Auth` …) |
| **Baza (umumiy)** | `develop` dagi har qanday migratsiya, umumiy jadvallar va `private.*` yordamchilari, `supabase/tests/support/**`, `supabase/README.md` |
| **Umumiy paket** | `packages/shared/**` (rollar, modul kodlari, xato kodlari, tillar) |
| **AI xizmati** | `apps/ai/**` (veb bilan ulanmagan; ulanish va prompt'lar — alohida qaror) |
| **Boshqa modul va Portfolio** | boshqa agentning hududi; `components/portfolio/**`, `lib/portfolio/**`, `api/portfolio/**`, `api/admin/portfolio/**`, `(site)/portfolio/**`, `admin/portfolio/**`, Portfolio migratsiyalari |
| **Umumiy hujjatlar va holat** | `docs/DECISIONS.md`, tasdiqlangan spetsifikatsiyalar (BUSINESS_REQUIREMENTS, ROLE_PERMISSION_MATRIX, MODULE_SPECIFICATIONS, UX_UI_DESIGN_SYSTEM, LOCALIZATION_AND_ACCESSIBILITY, AI_MULTI_AGENT_ARCHITECTURE, SCIENTIFIC_RESEARCH_METHODOLOGY, NON_FUNCTIONAL_REQUIREMENTS), `CHANGELOG.md`, `TEST-STATUS.md`, `PROGRESS.md`, `PROJECT_STATUS.md`, `TASK_BOARD.md`, `AGENT_STATUS.md`, shu hujjat |
| **Eski tizim** | `apps/api/**`, `infra/**`, `docs/v1/**`, `content-templates/**` |
| **Maxfiy** | `.env`, `.env.local`, `.env.*` — oʻqilmaydi ham, oʻzgartirilmaydi ham |
| **Egasining boshqa sessiyasi** | `.scratch/**`, `research/*` branchlari, `GLOSSARY.md` (oʻqiladi) |

### 8.3. Koordinatsiya qanday boʻladi

1. Agent oʻz holat fayliga soʻrov yozadi: `SOʻROV-<agent>-<n>: <fayl> — <nima va nima uchun>`.
2. Koordinator (yoki u tayinlagan agent) umumiy oʻzgarishni alohida commit bilan qiladi va hammaga xabar beradi.
3. Agentlar oʻz branchini yangilaydi (`git rebase develop` — faqat koordinator soʻraganda) va testlarni qayta yuritadi.
4. Qaror talab qiladigan masala — `TAKLIF-<agent>-<n>`; D-raqamni koordinator beradi.

### 8.4. Chegara qanday tekshiriladi

- **Hozir:** `tools/agents/check-boundaries.sh` va `tools/agents/ownership.txt` faqat oldingi tizim uchun (`db`, `web`, `ai`; branch `agent/<nom>`).
- **Kerak** (koordinator vazifasi, N-6): `ownership.txt` ni 8.1 dagi yoʻllar bilan modul agentlariga moslash. Taqiqlangan yoʻllar regex'i ham shu faylda boʻladi.
- **Merge oldidan:** `git diff --name-only develop...<branch> | grep -vE '<hudud>'` — natija boʻsh boʻlishi shart.

---

## 9. Git: branch, worktree, commit, push va Pull Request

> **Hozircha hech qaysi agent uchun worktree yoki branch yaratilmagan** (shu hujjat tasdiqlanguncha).

### 9.1. Joylashuv (taklif — PARALLEL_AGENTS_PLAN 8.1 asosida)

```
/Users/macbook/Dev/PILLA               koordinator (develop, birlashtirish va push'ni nazorat qiladi)
/Users/macbook/Dev/PILLA-wt/p          feat/p-pedagogical-observation   (mavjud branch; hozir asosiy papkada)
/Users/macbook/Dev/PILLA-wt/i          feat/i-innovative-lessons
/Users/macbook/Dev/PILLA-wt/l1         feat/l1-linguistic-knowledge
/Users/macbook/Dev/PILLA-wt/l2         feat/l2-project-learning
/Users/macbook/Dev/PILLA-wt/a          feat/a-practice-portfolio
/Users/macbook/Dev/PILLA-wt/_review    birlashtirishdan oldingi test papkasi (detached)
```

- Hamma worktree bitta `.git` ni boʻlishadi.
- `git worktree prune`, `remove`, `repair` hech kim tomonidan bajarilmaydi: egasining research worktree'si boʻlishi mumkin (PARALLEL_AGENTS_PLAN 4.2).
- **Muhim:** P branchi hozir asosiy papkada checkout qilingan. Uni worktree'ga koʻchirish (yoki asosiy papkani `develop` ga qaytarish) — koordinator ishi (N-7).

### 9.2. Branch nomlari

`feat/<agent>-<modul-kodi>` (P uchun mavjud nom saqlanadi). Har branch `develop` dan ochiladi. Bir agent — bitta branch.

### 9.3. Commit

- Kichik, mantiqiy commit; bitta commit'da bir nechta mustaqil oʻzgarish yoʻq.
- Xabar: `feat|fix|docs(<modul>): …` (masalan, `fix(observation): …`).
- Har commit oxirida attribution qatori (sessiya koʻrsatmasi boʻyicha).
- Commit oldidan:
  - faqat oʻz hududi (8.1);
  - kalit skaneri: `node tools/ci/scan-secrets.mjs`;
  - `.env*` qoʻshilmagan;
  - testlar yashil.

### 9.4. Push

**Tanlanmagan variantlar** (13-boʻlim, N-5). Egasi tanlaydi:

| Variant | Mazmun | Kim push qiladi |
|---|---|---|
| A | Agent oʻz feature branchini `origin` ga push qiladi (P hozir shunday ishlaydi) | Agent |
| B | Push faqat koordinator | Koordinator (oldingi tizim — git hook bilan taqiqlangan) |

**Har ikkala variantda:**
- `main` va `develop` ga hech qaysi agent push qilmaydi;
- force push yoʻq;
- har push'dan keyin CI natijasi tekshiriladi;
- bir branchda oldingi run tugamasdan yangi push qilinmaydi (aks holda concurrency eski run'ni bekor qiladi).

### 9.5. Pull Request

**Hozirgi holat:** loyihada PR tartibi ishlatilmagan. Oldingi tizimda koordinator lokal `git merge --no-ff` qilgan. Shuningdek, `gh` CLI avtorizatsiya qilinmagan (P sessiyasi kuzatuvi). Repo'da PR shabloni va `CODEOWNERS` yoʻq (`.github/` da faqat `workflows/ci.yml` va `actions/setup-supabase-cli`). `main` va `develop` himoya qoidalari **tekshirilmadi**: GitHub API soʻrovlar chegarasiga yetdi (2026-12-03), avtorizatsiya yoʻq.

**Taklif** (N-5):
- har modul ishi uchun `feat/<agent>-…` → `develop` PR;
- PR tavsifi: oʻzgargan fayllar (faqat hudud), testlar va CI havolasi, ochiq masalalar;
- birlashtirish — faqat koordinator yoki egasi, 10-boʻlimdagi tekshiruvdan keyin;
- `main` ga birlashtirish bu rejaga kirmaydi (egasining alohida qarori).

---

## 10. Modullarni birlashtirish va umumiy testlar

PARALLEL_AGENTS_PLAN §9 asosida; bir vaqtda bitta branch.

**Agent «tayyor» deyishdan oldin** (oʻz worktree'sida, hammasi yashil):

| Tekshiruv | Buyruq |
|---|---|
| Turlar, lint | `pnpm --filter @pilla/web exec tsc --noEmit`, `pnpm --filter @pilla/web lint` |
| Tarjimalar | `pnpm --filter @pilla/web i18n:check` |
| Birlik | `pnpm --filter @pilla/web test`, `pnpm --filter @pilla/shared test` |
| Baza | `pnpm --filter @pilla/supabase test` (PGlite); haqiqiy Supabase — faqat alohida sinov stekida yoki CI'da |
| Yigʻish va e2e | `pnpm --filter @pilla/web build`, `test:e2e` |
| Brauzer | `test:browser` (Playwright, axe, 360 px) — sinov steki bilan |
| Himoyalar | `node tools/ci/scan-secrets.mjs`, `bash tools/ci/guard-deletions.sh f0-final` |

**Koordinator — har birlashtirishdan oldin:**

1. Asosni yangilash (`git pull --ff-only origin develop`). `develop` oʻzgargan boʻlsa — agentdan rebase va testlarni qayta yuritish.
2. **Chegara tekshiruvi** (8.4) — hududdan tashqari fayl boʻlmasligi; `develop` dagi migratsiya oʻzgarmaganligi (`git diff --name-status develop...<b> -- supabase/migrations | grep -v '^A'` boʻsh).
3. **Konflikt:** `git merge-tree --write-tree --name-only develop <branch>`.
4. **Kod review:** xavfsizlik (RLS, ruxsat, xato matni, jurnal), testlar zaiflashtirilmagan (`.skip`, `.only`, oʻchirilgan test yoʻq), mock haqiqiy deb koʻrsatilmagan.
5. **Birlashtirilgan natija ustida testlar** (`_review` worktree'sida): hamma toʻplam + i18n (`uz-Cyrl` qayta yaratiladi) + `rls-defaults` + CI test soni chegaralari.
6. **Birlashtirish** → `develop` da toʻliq tekshiruv → push → CI yashil. Qizil boʻlsa — `git revert -m 1` (force push yoʻq).
7. **Umumiy fayllar** (CI chegaralari `.github/workflows/ci.yml`, `rls-defaults`, i18n, hisob sahifasidagi havolalar) — koordinator birlashtirgandan keyin yangilaydi.

**Modullararo bogʻliqlik:** modul boshqa modul jadvaliga yoki kodiga toʻgʻridan-toʻgʻri murojaat qilmaydi. Umumiy yadro (kontent, baholash, vazifa, kompetensiya, fayllar — MODULE_DECISIONS_PENDING ticket 10) hal boʻlmagan; u hal boʻlsa, koordinator alohida vazifa sifatida quradi.

---

## 11. Xavfsizlik va ruxsat chegaralari (hamma agentlar uchun)

Egasining alohida ruxsatisiz quyidagilar **bajarilmaydi**:
- `main` yoki `develop` ga merge yoki push;
- asosiy lokal yoki production bazaga migratsiya qoʻllash;
- production deploy;
- foydalanuvchi maʼlumotini oʻchirish yoki ommaviy oʻzgartirish;
- production Storage fayllarini oʻchirish;
- pullik servis yoki yangi infratuzilma ulash;
- maxfiy kalitni chiqarish;
- force push, branch yoki teg oʻchirish;
- worktree oʻchirish yoki prune.

**Modulga xos huquqiy bloklar:** P va A — voyaga yetmaganlar tasviri (B-05); L2 — toʻlov (B-09); AI ishlatadigan modullar — prompt va rozilik (AI_MULTI_AGENT_ARCHITECTURE).

---

## 12. Umumiy resurslar

- **Lokal Supabase:**
  - asosiy stek (`supabase_db_pilla`, 54321/54322) — tegilmaydi;
  - P sinov steki `pilla_iso` (5562x) — P ga tegishli.
  - Bir nechta agent bir stekni boʻlishsa, testlar bir-birining maʼlumotini buzishi mumkin. Har agentga alohida sinov steki yoki navbat kerak (N-8).
- **Portlar:** 3000 — egasining dev serveri (toʻxtatilmaydi); P brauzer testlari — 3210 (`PILLA_BROWSER_PORT`). Har agentga alohida port kerak.
- **Kompyuter quvvati:** brauzer testlari va yigʻish ogʻir; parallel yurgizish navbat bilan (PARALLEL_AGENTS_PLAN 7.3).

---

## 13. Qolgan noaniqliklar (taxmin bilan toʻldirilmadi)

| № | Masala | Nima maʼlum | Kim hal qiladi |
|---|---|---|---|
| N-1 | I modulining nomi | ✅ **Yopildi (2026-12-03):** egasi tasdiqladi — «Innovatsion va integratsion yondashuv» (toʻliq: «… asosida amaliy darslar», `innovative_lessons`). «Fanlararo integratsiya» ishlatilmaydi. **Tuzatish (texnik rahbar, 2026-12-03):** rasmiy nom — «Fanlararo integratsiya (integratsiyalashgan darslar)»; «Innovatsion va integratsion yondashuv» — konseptual tavsif; oldingi qayd bekor | Egasi (hal qilindi), texnik rahbar (tuzatildi) |
| N-2 | L1 va L2 belgilari | Spetsifikatsiyada ikkalasi ham «L»; L1 = Lingvistika, L2 = Loyihalar deb topshiriqdan olindi | Egasi (tasdiqlash) |
| N-3 | I, L1, L2, A marshrutlari, jadval prefikslari, bucket nomlari | Hech biri tanlanmagan (4.3 — taklif) | Koordinator + egasi |
| N-4 | Tarjimalarni modul boʻyicha alohida fayllarga ajratish | Hozir bitta fayl; ajratish umumiy `request.ts` ni oʻzgartiradi | Koordinator |
| N-5 | Push va PR tartibi | PR ishlatilmagan; `gh` avtorizatsiyasiz; PR shabloni va `CODEOWNERS` yoʻq; branch himoyasi tekshirilmadi (API chegarasi) | Egasi |
| N-6 | Chegara tekshiruvini modul agentlariga moslash | `tools/agents/*` faqat db/web/ai uchun | Koordinator |
| N-7 | P branchining worktree'ga koʻchishi | Hozir asosiy papkada | Koordinator |
| N-8 | Har agentga alohida Supabase sinov steki va portlar | P uchun `pilla_iso` bor; boshqalarga yoʻq; kompyuter quvvati yetishi tekshirilmagan | Koordinator + egasi |
| N-9 | Umumiy yadro (ticket 10) va qurish tartibi (ticket 11) | MODULE_DECISIONS_PENDING da ochiq | Egasi |
| N-10 | AI xizmatini veb bilan ulash | Ulanmagan; I modulining asosiy funksiyalari AI'ga bogʻliq | Egasi + koordinator |
| N-11 | Koordinator kim | Oldingi tizimda — asosiy papkadagi sessiya (Opus) | Egasi |
| N-12 | P ning `develop` ga birlashishi | P 53 commit oldinda, birlashtirilmagan; boshqa agentlar `develop` dan boshlasa, P kodini koʻrmaydi | Egasi |
| N-13 | Oldingi tizimdan qolgan lokal branchlar (`agent/db`, `agent/web`, `agent/ai`, `wip/web-02`) | Worktree'lari yoʻq; oʻchirish — egasining ruxsati | Egasi |
