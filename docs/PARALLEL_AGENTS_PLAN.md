# PILLA — 4 ta Claude Code agenti bilan parallel ishlash rejasi

**Holat:** TASDIQLANGAN (egasi, 2026-11-30; 12-bo'lim). Tayyorgarlik 14-bo'limdagi ro'yxat bo'yicha bajarilmoqda; to'rtta agent egasining alohida yakuniy tasdig'idan keyin ishga tushiriladi.
**Asos:** `develop` @ `1f08fdb`

Kim uchun: loyiha egasi va shu rejaga amal qiladigan to'rtta Claude Code sessiyasi.

---

## 0. Tekshirilgan holat

| Tekshiruv | Natija |
|---|---|
| Loyihaning haqiqiy manzili | `/Users/macbook/Dev/PILLA`. `pwd -P` va `git rev-parse --show-toplevel` bir xil; papka symlink emas. `.git` shu yerdagi papka — bu asosiy worktree |
| Tarmoq | `develop`, `1f08fdb`; `origin/develop` bilan bir xil; ishchi papka toza (shu reja faylidan tashqari) |
| `main` | tegilmagan (`ab905be`); `develop` 66 commit oldinda; `f0-final` tegi joyida |
| Mavjud worktree'lar | (1) `/Users/macbook/Dev/PILLA` — `develop`. (2) `/private/tmp/claude-501/-Users-macbook-Desktop-Test/f6fad82a-…/scratchpad/wt-research-01` — `research/milliy-sertifikat-formati` (egasining boshqa sessiyasi, 6 soat oldin). **Unga tegilmaydi** (4.2) |
| Rejadagi worktree papkasi | `/Users/macbook/Dev/PILLA-wt` — mavjud emas |
| Disk | 326 GB bo'sh |
| Vositalar | git 2.54 (`merge-tree --write-tree` bor), Claude Code 2.1.311 (`--settings`, `--model`, `-n`, `--bg` bor), Python 3.12.16, Colima ishlayapti |
| Git hook'lar | maxsus hook yo'q |
| Testlar (2026-11-30) | hammasi yashil: umumiy 206, PGlite 305, haqiqiy Supabase 336, veb 202/45/22, brauzer 35, AI 91, eski 42 |

---

## 1. Arxitektura xaritasi

```
                         Brauzer (4 til: uz, uz-Cyrl, ru, en)
                                       │  HTTPS, HttpOnly cookie "pilla-session"
                                       ▼
┌──────────────────────────── apps/web (Next.js 16) ────────────────────────────┐
│ src/proxy.ts          seansni yangilash, hisob sahifalarini himoyalash          │
│ src/app/[locale]/     (site) ochiq · (auth) kirish/ro'yxat · (app) hisob, Admin │
│ src/app/api/          auth/logout, auth/username-available, institutions, health│
│ src/lib/auth/         ro'yxat, kirish, chiqish, urinishlar chegarasi, TOTP      │
│ src/lib/supabase/     server mijozi (seans) · admin (maxfiy kalit, server-only) │
│ messages/*.json       4 tildagi matnlar                                         │
└──────────────┬──────────────────────────────────────────────┬──────────────────┘
               │ PostgREST (RPC) + GoTrue (Auth)               │ (Phase 4) ichki HTTP
               ▼                                               ▼
┌──────── supabase/ (lokal: Colima + Supabase CLI) ───────┐   ┌──── apps/ai (FastAPI) ────┐
│ migrations/  13 ta SQL: sxema, RLS, funksiyalar         │   │ gateway.py  zaxira mantiqi │
│ tests/       PGlite (har safar yangi baza) va haqiqiy   │   │ providers/  claude, openai,│
│              Supabase                                   │   │             gemini, fake   │
│ config.jsonc portlar (54321/54322), Auth sozlamalari    │   │ /ai/health                 │
└─────────────────────────────────────────────────────────┘   └────────────────────────────┘
               ▲
┌──── packages/shared ─────┐   Eski tizim (M8 gacha saqlanadi, tegilmaydi):
│ auth/ parol, username,    │   apps/api, infra/docker, docs/v1, content-templates
│ telefon · text/ translit. │   Hujjatlar: docs/ · Holat: PROGRESS.md, TEST-STATUS.md, BLOCKERS.md
│ v2/ rollar, xato kodlari  │   CI: .github/workflows/ci.yml, tools/ci/
└───────────────────────────┘
```

| Qism | Joy | Testlari | Ishga tushirish |
|---|---|---|---|
| Frontend va server qatlami | `apps/web/src/` | `apps/web/tests/unit`, `tests/e2e` | `pnpm --filter @pilla/web test`, `test:e2e` (avval `build`) |
| Veb + haqiqiy Supabase | — | `apps/web/tests/integration` | lokal Supabase kerak |
| Brauzer testlari | — | `apps/web/tests/browser` (Playwright, axe) | lokal Supabase kerak |
| Matnlar | `apps/web/messages/*.json` | `pnpm i18n:check` | — |
| Supabase sozlamasi | `supabase/config.jsonc` | — | — |
| Migratsiyalar | `supabase/migrations/*.sql` | `supabase/tests/**` | PGlite: `pnpm --filter @pilla/supabase test` |
| Umumiy qoidalar | `packages/shared/src/` | `*.spec.ts` | `pnpm --filter @pilla/shared test` |
| AI xizmati | `apps/ai/src/pilla_ai/` | `apps/ai/tests/` | `.venv/bin/python -m pytest` |
| CI va himoyalar | `.github/workflows/ci.yml`, `tools/ci/` | test soni chegaralari, paritet, o'chirish himoyasi, kalit skaneri | — |

---

## 2. Vazifalarni ajratish tahlili

Keyingi ishlar papkalar bo'yicha uchta mustaqil chegaraga bo'linadi:
- **baza** — `supabase/`;
- **veb** — `apps/web/`;
- **AI xizmati** — `apps/ai/`.

Ular faqat quyidagi joylarda kesishadi:
- umumiy hujjatlar va holat fayllari;
- `pnpm-lock.yaml`;
- CI test chegaralari;
- yagona lokal Supabase.

Bu kesishmalar koordinatorga beriladi. Modullar (Phase 2–3) ajratilmaydi: ularning qarorlari egasining boshqa sessiyasida (`.scratch/modullar/`) hal qilinmoqda.

---

## 3. Agentlar va vazifalar

| Agent | Model | Sessiya | Worktree | Branch |
|---|---|---|---|---|
| **0 — Koordinator** | Opus | `pilla-koordinator` | `/Users/macbook/Dev/PILLA` | `develop` |
| **1 — DB** | Sonnet | `pilla-db` | `/Users/macbook/Dev/PILLA-wt/db` | `agent/db` |
| **2 — WEB** | Sonnet | `pilla-web` | `/Users/macbook/Dev/PILLA-wt/web` | `agent/web` |
| **3 — AI** | Sonnet | `pilla-ai` | `/Users/macbook/Dev/PILLA-wt/ai` | `agent/ai` |

GitHub'ga push va `develop` ga merge **faqat koordinator** bajaradi. Yordamchi agentlar buni texnik jihatdan ham qila olmaydi (8.2).

### 3.1. Agent 1 — DB (yagona migratsiya egasi)

| ID | Vazifa | Talab | Kimga kerak |
|---|---|---|---|
| DB-01 | Seanslar: o'z seanslari ro'yxati, bittasini yoki boshqalarini tugatish; Admin uchun foydalanuvchi seanslarini tugatish; audit | AUTH-09 | WEB-03 |
| DB-02 | `security_events` jadvali (RLS), hodisani yozish (faqat server), o'z hodisalari ro'yxati, tanish qurilmalar xeshi | AUTH-10 | WEB-04 |
| DB-03 | Muassasalar ma'lumotnomasini Admin yuritishi: qo'shish, tahrirlash, arxivlash, audit | D-47 | WEB-05 |
| DB-04 | Email tasdiqlash va email orqali tiklash tokenlari: faqat xesh, muddatli, bir martalik | AUTH-05, AUTH-07 | WEB-06 |
| DB-05 | Tech Admin uchun vaqtinchalik to'liq kirish: muddat, sabab, audit. Ochiq savol bo'lsa — `blockers` | RBAC-04 | WEB-07 |

- Har vazifadan oldin DB agenti **shartnomani** holat fayliga yozadi: funksiya nomi, parametrlari, qaytadigan qiymat, `PL0xx` kodlari.
- DB agenti haqiqiy Supabase'ni ishlatmaydi (7.1). Uning tekshiruvi — PGlite: har ishga tushishda yangi bazaga o'z worktree'sidagi barcha migratsiyalar qo'llanadi.

### 3.2. Agent 2 — WEB

| ID | Vazifa | Bog'liqlik |
|---|---|---|
| WEB-01 | Parolni tiklash: server amali, `/{til}/recover` sahifasi, kirish sahifasida havola, Admin'dagi "tiklash kodi" tugmasi, tiklash urinishlari chegarasi, 4 tilda matn, testlar | Yo'q (baza qismi tayyor va lokal bazada qo'llangan). **Birinchi** |
| WEB-02 | 404 sahifa matni JavaScript'siz (K-13) | Yo'q |
| WEB-03 | Seanslar sahifasi | DB-01 birlashgan va lokal bazaga qo'llangan (7.1) |
| WEB-04 | Yangi qurilma ogohlantirishi, xavfsizlik hodisalari | DB-02 |
| WEB-05 | Admin: muassasalar sahifasi | DB-03 |
| WEB-06 | Email tasdiqlash va tiklash sahifalari (lokal pochta tutqichi; haqiqiy yuborish B-06 dan keyin) | DB-04 |
| WEB-07 | Tech Admin paneli | DB-05 |

Bog'liq vazifalar uchun WEB shartnoma bo'yicha soxta mijoz va birlik testlari bilan ishni oldindan boshlashi mumkin. Lekin integration va brauzer testlari faqat migratsiya lokal bazaga qo'llangach yuradi.

### 3.3. Agent 3 — AI

[AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md) va [M6_REPORT.md](M6_REPORT.md) §7 doirasida. Kalit ishlatilmaydi, pul sarflanmaydi — faqat `fake` provayder.

| ID | Vazifa | Eslatma |
|---|---|---|
| AI-01 | Next.js ↔ AI xizmati ichki autentifikatsiyasi (AI tomoni) va WEB uchun shartnoma | Veb tomoni keyin WEB'ga |
| AI-02 | Budjet, tezlik chegarasi, taxminiy narx: interfeys va xotiradagi saqlash | Bazaga yozish keyin, DB bilan shartnoma |
| AI-03 | Matn yaratish manzili (oddiy va SSE oqimi), "rasmiy baho yo'q" va "zaxira model yashirilmaydi" qoidalari testlari bilan | Soxta provayder |
| AI-04 | Vazifalar va promptlar ro'yxati (versiyali) — faqat texnik tuzilma | Pedagogik matn o'ylab topilmaydi |
| AI-05 | Shaxsiy ma'lumotni olib tashlash yordamchisi — texnik qismi, standart holatda o'chiq | Yoqish B-05, Q-02 dan keyin |

### 3.4. Agent 0 — Koordinator

| ID | Vazifa |
|---|---|
| K-00 | Tasdiqdan keyin tayyorgarlik (14-bo'lim): reja va kuzatuv fayllarini commit va push qilish, hook'lar, sozlama fayllari, worktree'lar |
| K-01 | Monitoring: hodisalar jurnalini kuzatish, AGENT_STATUS va TASK_BOARD'ni darhol yangilash (10-bo'lim) |
| K-02 | Merge oldidan kod review, testlar va konflikt tekshiruvi; merge; push; CI (9-bo'lim) |
| K-03 | Umumiy hujjatlar: DECISIONS (D-raqamlar), CHANGELOG, FUNCTIONAL_SPECIFICATION, TEST-STATUS, BLOCKERS, PROGRESS, PROJECT_STATUS |
| K-04 | Chegaradan tashqari so'rovlar: yangi bog'liqlik, `packages/shared`, CI chegaralari |
| K-05 | Egasining boshqa sessiyasi yuklaganlarini olish (`git pull --ff-only`) va agentlarga rebase haqida xabar |
| K-06 | Egasidan ruxsat so'rash: lokal bazaga migratsiya qo'llash, buzadigan amallar, kalitlar, pullik xizmatlar, deploy |

---

## 4. Fayl chegaralari

### 4.1. Har bir agent yozishi mumkin bo'lgan fayllar

| Agent | Fayllar |
|---|---|
| DB | `supabase/migrations/**` (faqat yangi fayllar), `supabase/tests/**`, `supabase/README.md`, `packages/shared/src/v2/database-errors.ts` va `.spec.ts`, `packages/shared/src/v2/access.ts` va `.spec.ts`, `docs/DATABASE_SCHEMA.md`, `docs/ERD.md` |
| WEB | `apps/web/**` (shu jumladan `messages/*.json`), `docs/API_SPECIFICATION.md` |
| AI | `apps/ai/**` |
| Koordinator | qolgan hammasi, shu jumladan: ildizdagi fayllar, `.github/**`, `tools/**`, `packages/shared/**` (DB'nikidan tashqari), `docs/DECISIONS.md`, `CHANGELOG.md`, `FUNCTIONAL_SPECIFICATION.md`, `ROADMAP.md`, `QA_TEST_PLAN.md`, `SECURITY_AND_PRIVACY.md`, hisobotlar |

Har bir agent faqat o'z holat fayliga ham yozadi: `/Users/macbook/Dev/PILLA-wt/_status/<agent>.md` va umumiy hodisalar jurnaliga bitta qator qo'shadi.

### 4.2. Yordamchi agentlarga taqiqlangan

- **Boshqa agentning hududi** va koordinatorning fayllari.
- **Tasdiqlangan spetsifikatsiyalar** (faqat o'qiladi): BUSINESS_REQUIREMENTS, ROLE_PERMISSION_MATRIX, MODULE_SPECIFICATIONS, UX_UI_DESIGN_SYSTEM, LOCALIZATION_AND_ACCESSIBILITY, AI_MULTI_AGENT_ARCHITECTURE, SCIENTIFIC_RESEARCH_METHODOLOGY, NON_FUNCTIONAL_REQUIREMENTS.
- **Egasining boshqa sessiyasi:**
  - `.scratch/**`;
  - `GLOSSARY.md` (o'qiladi);
  - `research/*` branchlari;
  - research worktree papkasi. `git worktree prune`, `git worktree remove` va `git worktree repair` hech kim tomonidan bajarilmaydi — `prune` vaqtinchalik papkadagi research worktree yozuvini o'chirib yuborishi mumkin.
- **Eski tizim:** `apps/api/**`, `docs/v1/**`, `infra/**`, `content-templates/**`.
- **Maxfiy fayllar:** `.env`, `.env.local` va boshqa `.env.*` — o'qilmaydi va o'zgartirilmaydi; ilova ularni o'zi o'qiydi.
- **`develop` dagi migratsiyalar:** tahrirlanmaydi. Masalan, `20261130150000_password_recovery.sql` izohidagi "D-55" (to'g'risi D-56) fayl ichida tuzatilmaydi.
- **Git:**
  - `push`, `merge`, `pull`;
  - `develop`, `main` yoki boshqa agent branchini o'zgartirish;
  - branch yoki teg yaratish yoki o'chirish;
  - `reset --hard`, `clean`, `stash drop` yoki `stash clear`, `update-ref`, `worktree`.
  - `git rebase develop` — faqat koordinator so'raganda va faqat o'z branchida.
- **Supabase va Docker:** `supabase start | stop | db reset | db push | migration up | link`, Colima va Docker konteynerlarini boshqarish.
- **Yangi npm paket** (`pnpm add`): lockfile koordinatorniki, so'rov orqali.

### 4.3. Chegara qanday ta'minlanadi (to'rt qatlam — birortasi yagona himoya emas)

1. **macOS sandbox** (8.3): agentning Bash buyruqlari operatsion tizim darajasida cheklanadi — faqat o'z worktree'si, `_status/` va gitning o'z ulushiga yozadi; boshqa agentlarning worktree'lari, `_review`, research papkasi va `.env.local` o'qilmaydi. Sandbox ishga tushmasa, sessiya ham ishlamaydi (`failIfUnavailable`), sandboxdan tashqarida qayta urinish taqiqlangan (`allowUnsandboxedCommands: false`).
2. **Claude Code ruxsatlari** (8.3): boshqa hudud, koordinator fayllari, `.env` va taqiqlangan buyruqlar `deny` ro'yxatida. Hujjatga ko'ra bu qoidalar o'zi xavfsizlik chegarasi emas (masalan, `git -C . push` ni ushlamaydi) — shuning uchun boshqa qatlamlar bilan birga.
3. **Git hook'lari** (8.2): agent papkasidan push va `develop`/`main`/boshqa branch o'zgarishi rad etiladi.
4. **Koordinator tekshiruvi** (9- va 10.5-bo'limlar): chegara tekshiruvi, `develop` reflog'i, worktree ro'yxati — birlashtirishdan oldin va har 15 daqiqada.

Qolgan xavf (ochiq aytiladi): navbat skriptlari (`pilla-check`, `pilla-supabase-tests`) sandboxdan tashqarida ishlaydi, chunki ular Docker va yig'ishga muhtoj; ular agent yozgan kodni (testlarni) bajaradi. Bunday kod boshqa papkaga tegishga urinsa, uni 4-qatlam (kod review va chegara tekshiruvi) ushlaydi.

### 4.4. Ma'lumot va kalitlar

- **Haqiqiy foydalanuvchi ma'lumoti** lokal kompyuterda yo'q (ishchi server hali yo'q, B-04). Shunga qaramay hech bir agent bazadan yozuv o'chirmaydi; testlar faqat o'zi yaratgan sinov hisoblarini o'chiradi. Qolgan sinov hisoblarini o'chirish — har safar egasining ruxsati bilan (Q-2).
- **Kalitlar:** lokal Supabase kalitlari faylga yozilmaydi va ekranga chiqmaydi — `pilla-supabase-tests` ularni faqat test jarayoniga beradi. `.env.local` faqat WEB worktree'sida, agentlar uni o'qiy olmaydi (sandbox + ruxsat). Hisobot fayllari kalit qidiruvidan o'tkaziladi. Haqiqiy (ishchi) kalitlar bu kompyuterda yo'q va agentlarga berilmaydi. GitHub hisob ma'lumotlari o'qilmaydi.

---

## 5. Konfliktlarning oldini olish

| Umumiy joy | Qoida |
|---|---|
| `apps/web/messages/*.json` | Faqat WEB yozadi |
| D-raqamlar, `docs/DECISIONS.md` | Agent holat fayliga `TAKLIF-<agent>-<n>` yozadi; koordinator merge'da D-raqam beradi |
| `CHANGELOG`, `FUNCTIONAL_SPECIFICATION`, `TEST-STATUS`, `PROGRESS`, `PROJECT_STATUS`, `TASK_BOARD`, `AGENT_STATUS` | Faqat koordinator |
| CI test chegaralari | Faqat koordinator, merge'dan keyin; agent yangi test sonini holat fayliga yozadi |
| `pnpm-lock.yaml` | Yangi paket faqat koordinator orqali |
| `packages/shared` | Xato kodlari va rollar — DB; qolgani — koordinator |
| `supabase/tests/rls-defaults.test.ts` | Faqat DB |
| Baza shartnomasi | Avval e'lon qilinadi; o'zgarsa DB holat faylida `SHARTNOMA O'ZGARDI`, koordinator WEB'ga xabar beradi |
| `develop` o'zgarishi | Koordinator xabar beradi; agent `git rebase develop` qiladi va testlarni qayta yuritadi |
| Egasining boshqa sessiyasi | Har merge'dan oldin `git pull --ff-only origin develop` |

---

## 6. Supabase migratsiyalari — yagona mas'ul

1. **Kim yozadi:** migratsiyani faqat DB agenti yozadi. Boshqa agentga jadval yoki funksiya kerak bo'lsa, u so'rov yozadi; koordinator vazifani DB'ga beradi.
2. **Fayl nomi:** `YYYYMMDDHHMMSS_<nom>.sql`. Vaqt belgisi `develop` dagi oxirgi migratsiyadan katta bo'ladi. Rebase'dan keyin tartib buzilsa, DB hali birlashtirilmagan o'z faylining nomini o'zgartiradi.
3. **Tahrirlash taqiqi:** `develop` ga tushgan migratsiya tahrirlanmaydi. Xato yangi migratsiya bilan tuzatiladi.
4. **Bitta commit'da birga:**
   - testlar;
   - `rls-defaults.test.ts` dagi kutilgan huquqlar;
   - kerak bo'lsa `support/supabase-shim.sql`;
   - `DATABASE_SCHEMA.md` dagi tavsif;
   - kerak bo'lsa xato kodi.
5. **Faqat qo'shish:** ustun, jadval yoki ma'lumot o'chirilmaydi. Qaytarib bo'lmaydigan o'zgarish kerak bo'lsa — egasining alohida tasdig'i (D-44).
6. **Lokal bazaga qo'llash** (egasining qarori Q-1 = A): migratsiya `develop` ga birlashgach, uni lokal Supabase'ga faqat koordinator qo'llaydi va **har bir migratsiya oldidan egasidan alohida ruxsat so'raydi**. Ruxsat bo'lmaguncha yangi migratsiyaning haqiqiy muhitdagi tekshiruvi — GitHub CI: u har push'da migratsiyalarni bo'sh, vaqtinchalik bazaga qo'llaydi.

---

## 7. Umumiy resurslar

### 7.1. Yagona lokal Supabase — reset'siz tartib

Egasining qarori: `supabase db reset` ga hozircha ruxsat yo'q. Shuning uchun:

| Kim | Haqiqiy Supabase'da nima qiladi |
|---|---|
| DB agenti | Hech narsa. Faqat PGlite (har safar yangi baza, o'z migratsiyalari bilan) |
| WEB agenti | Integration va brauzer testlari — lock ostida, bazani tozalamasdan. Testlar o'zi yaratgan sinov hisoblarini o'zi o'chiradi; hozir shu tartibda 336 + 22 + 35 test o'tadi |
| AI agenti | Kerak emas |
| Koordinator | Merge oldidan va keyin to'liq testlar — lock ostida, reset'siz. Yangi migratsiyani qo'llash (`supabase migration up` — faqat qo'shadi, o'chirmaydi) — har safar egasining ruxsati bilan |

**Lock** (bir vaqtda bitta jarayon ishlatadi):
```bash
until mkdir /Users/macbook/Dev/PILLA-wt/_locks/supabase 2>/dev/null; do sleep 30; done
echo "<agent> $(date -Iseconds) <vazifa>" > /Users/macbook/Dev/PILLA-wt/_locks/supabase/owner
# ... integration / brauzer / haqiqiy Supabase testlari ...
rm -f /Users/macbook/Dev/PILLA-wt/_locks/supabase/owner && rmdir /Users/macbook/Dev/PILLA-wt/_locks/supabase
```

Testlarni yiqitishi mumkin bo'lgan holatlar va javob:
- **Sinov qoldig'i.** Test yarim yo'lda uzilsa, sinov hisobi qoldiq bo'lib qolishi mumkin; keyingi testlar "toza baza" shartida yiqiladi. Javob: agent bazani o'zi tozalamaydi — `blockers` ga yozadi. Koordinator qoldiqni ko'rsatadi va tozalash uchun egasidan ruxsat so'raydi.
- **WEB branchi va baza sxemasi mos emas.** WEB'ning bog'liq vazifasi lokal bazada hali yo'q funksiyani kutsa, integration testlari migratsiya qo'llanmaguncha kutadi.

### 7.2. Portlar

| Agent | `next dev` | Brauzer testlari (`PILLA_BROWSER_PORT`) | AI (`AI_PORT`) |
|---|---|---|---|
| Koordinator | 3000 | 3210 | 8000 |
| WEB | 3001 | 3211 | — |
| DB | — | — | — |
| AI | — | — | 8100 |

### 7.3. Kompyuter quvvati va og'ir ishlar navbati

10 yadro, 16 GB xotira.
- **Og'ir ishlar navbat bilan:** har bir `pnpm build`, `test:e2e` va Playwright `pilla-lock heavy` orqali — bir vaqtda faqat bittasi. Haqiqiy Supabase testlari `pilla-lock supabase` orqali. Ikkalasi kerak bo'lsa tartib doim `supabase` → `heavy`.
- **Xotira va swap nazorati:** koordinator `pilla-sysmon --watch 300` ni fonda yuritadi (har 5 daqiqada `_status/system.log`). OGOHLANTIRISH: bo'sh xotira < 15% yoki swap > 3 GB — yangi og'ir ish boshlanmaydi, egasiga xabar. KRITIK: < 8% yoki swap > 6 GB — AI agenti to'xtatib turiladi (`claude stop`, suhbat saqlanadi), egasiga xabar.
- Boshlang'ich holat (2026-11-30, testlar paytida): bo'sh xotira 60%, swap 566 MB.

### 7.5. Doimiy yordamchi skriptlar (`/Users/macbook/Dev/PILLA-wt/_config/bin/`, gitdan tashqarida)

| Skript | Vazifasi |
|---|---|
| `pnpm`, `pnpx` | corepack orqali (tizimda global `pnpm` yo'q); tizimga hech narsa o'rnatilmagan |
| `pilla-lock <heavy\|supabase> <buyruq>` | navbat |
| `pilla-check <db\|web\|ai\|all>` | "tayyor"dan oldingi tekshiruvlar (9-bo'lim); build navbat bilan; natija `_status/reports/<agent>-check.txt` |
| `pilla-supabase-tests <supabase\|web\|browser>` | haqiqiy Supabase bilan testlar — navbat bilan, reset'siz, kalitlarsiz chiqish |
| `pilla-sysmon [--watch N]` | xotira va swap |

Agentlar sessiyasi `PATH` ga shu papka qo'shilgan holda ishga tushadi (11-bo'lim).

**Muhim qoida (K-00 sinovida aniqlandi):** `pilla-*` skriptlari sandboxdan tashqarida ishlaydi, lekin faqat **alohida buyruq** sifatida chaqirilganda: `pilla-supabase-tests web` — to'g'ri; `pilla-supabase-tests web | grep …`, `… && pilla-check web` — noto'g'ri, butun zanjir sandbox ichida qoladi. Bunday holatda `pilla-lock` kutmasdan, tushuntirish bilan to'xtaydi (chiqish kodi 3). Sozlamadagi istisno naqshi `"<buyruq> *"` ko'rinishida yoziladi (bo'sh joy va yulduzcha bilan); `"<buyruq>"` ning o'zi argumentli chaqiruvni qamramaydi.

### 7.4. Worktree sozlamasi

- `pnpm install --frozen-lockfile` — har bir Node worktree'sida.
- `.env.local` hech bir agent worktree'sida **yo'q** (K-00 da aniqlandi: asosiy papkada ham yo'q). Testlar kalitlarni ishga tushirish paytida `pilla-supabase-tests` orqali oladi — kalitli fayl ko'paytirilmaydi. `next dev` ni qo'lda ochish kerak bo'lsa, buni koordinator qiladi.
- `apps/ai/.venv` — AI worktree'sida, `apps/ai/README.md` bo'yicha (`pip install --no-deps -r requirements-lock.txt` — tarmoqdan yuklash, pullik emas).

---

## 8. Git worktree, branchlar va himoya

### 8.1. Joylashuv

```
/Users/macbook/Dev/PILLA            develop     Koordinator (push va merge faqat shu yerdan)
/Users/macbook/Dev/PILLA-wt/db      agent/db    DB (Sonnet)
/Users/macbook/Dev/PILLA-wt/web     agent/web   WEB (Sonnet)
/Users/macbook/Dev/PILLA-wt/ai      agent/ai    AI (Sonnet)
/Users/macbook/Dev/PILLA-wt/_review (detached)  Koordinatorning merge oldidan test papkasi (doimiy)
/Users/macbook/Dev/PILLA-wt/_status/            jonli holat fayllari va hodisalar jurnali (gitdan tashqarida)
/Users/macbook/Dev/PILLA-wt/_locks/             lock'lar
/Users/macbook/Dev/PILLA-wt/_config/            har bir agentning ruxsat sozlamasi (gitdan tashqarida)
(tegilmaydi) /private/tmp/…/wt-research-01   research/milliy-sertifikat-formati — egasining boshqa sessiyasi
```

- Hamma worktree bitta `.git` ni bo'lishadi: koordinator agent branchlarini push'siz ko'radi.
- Agent branchlari faqat lokal. Ish tugagach worktree va branchni olib tashlash — faqat egasining roziligi bilan.

### 8.2. Git hook'lari — push va merge'ni texnik taqiqlash

Hook'lar `.git/hooks/` da: barcha worktree'lar uchun umumiy, git'da kuzatilmaydi. K-00 da yaratiladi.
- Hook'lar faqat `/Users/macbook/Dev/PILLA-wt/` ichidagi papkalarda ishlaydi: asosiy papkada va egasining research worktree'sida ular hech narsa qilmaydi (egasining boshqa sessiyasi ishi buzilmaydi).
- **`pre-push`:** agent papkasidan har qanday push rad etiladi.
- **`reference-transaction`:** agent papkasi faqat o'z branchini (`refs/heads/agent/<nom>`) o'zgartira oladi; `develop`, `main`, `research/*`, boshqa agent branchlari, teglar va remote ref'lar rad etiladi. `_review` papkasi esa hech qanday branchni o'zgartira olmaydi (faqat detached HEAD).
- Ikkala hook avval sinab ko'riladi (14-bo'lim): rad etilishi kerak bo'lganlari haqiqatan rad etiladi, koordinatorning odatdagi ishi buzilmaydi.

### 8.3. Ruxsat sozlamalari ("cheklangan avtomatik")

Har bir yordamchi agent `--permission-mode auto` va o'z sozlama fayli bilan ishga tushadi: `--settings /Users/macbook/Dev/PILLA-wt/_config/<agent>.json`. Fayl ruxsat qoidalarini va sandbox sozlamasini o'z ichiga oladi (yo'llar: `//` — mutlaq, `./` — joriy papkaga nisbatan). Sandbox: yozish — o'z worktree'si, `_status/`, gitning `objects`, `worktrees/<agent>`, `refs/heads/agent`; yozish taqiqlangan — `.git/hooks`, `.git/config`, `develop`/`main` ref fayllari, boshqa worktree'lar metama'lumoti; o'qish taqiqlangan — boshqa agent worktree'lari, `_review`, research papkasi, `.env.local`; tarmoq — faqat localhost (Supabase, test serverlari), tashqi domenlar yopiq.

- **Avtomatik:**
  - kodni o'qish;
  - o'z hududida fayl yozish;
  - `pnpm build | lint | typecheck | test`, `pytest`, `ruff`;
  - `git status | diff | log | add | commit`;
  - o'z holat fayliga yozish.
- **So'raladi (`ask`):**
  - fayl o'chirish (`rm`);
  - `git rebase`;
  - `pip install`;
  - tarmoqqa chiqadigan buyruqlar (`curl`, `wget` — localhost'dan tashqari);
  - Docker buyruqlari;
  - deploy vositalari.
- **Taqiqlangan (`deny`):**
  - `git push | merge | pull | reset --hard | clean | branch -d/-D/-f/-m | tag | update-ref | worktree | checkout develop | checkout main | stash drop | stash clear`;
  - `gh`;
  - `supabase start | stop | db reset | db push | migration up | link`;
  - `colima`;
  - `pnpm add`;
  - `.env`, `.env.local`, `.env.*.local` ni o'qish yoki tahrirlash;
  - boshqa agent hududidagi va koordinator fayllarini tahrirlash.

Namuna (WEB uchun; DB va AI uchun hudud yo'llari 4.1 bo'yicha almashtiriladi). Yo'l naqshlarining aniq sintaksisi K-00 da `/permissions` buyrug'i bilan tekshiriladi:

```json
{
  "permissions": {
    "deny": [
      "Bash(git push:*)", "Bash(git merge:*)", "Bash(git pull:*)", "Bash(git reset --hard:*)",
      "Bash(git clean:*)", "Bash(git branch -d:*)", "Bash(git branch -D:*)", "Bash(git branch -f:*)",
      "Bash(git branch -m:*)", "Bash(git tag:*)", "Bash(git update-ref:*)", "Bash(git worktree:*)",
      "Bash(git checkout develop:*)", "Bash(git checkout main:*)", "Bash(git stash drop:*)", "Bash(git stash clear:*)",
      "Bash(gh:*)", "Bash(supabase:*)", "Bash(colima:*)", "Bash(pnpm add:*)",
      "Read(./**/.env)", "Read(./**/.env.local)", "Read(./**/.env.*.local)",
      "Edit(./supabase/**)", "Edit(./apps/ai/**)", "Edit(./apps/api/**)", "Edit(./packages/**)",
      "Edit(./tools/**)", "Edit(./.github/**)", "Edit(./.scratch/**)", "Edit(./infra/**)",
      "Edit(./content-templates/**)", "Edit(./GLOSSARY.md)", "Edit(./*.md)", "Edit(./package.json)",
      "Edit(./pnpm-lock.yaml)", "Edit(./pnpm-workspace.yaml)",
      "Edit(./docs/DECISIONS.md)", "Edit(./docs/CHANGELOG.md)", "Edit(./docs/FUNCTIONAL_SPECIFICATION.md)",
      "Edit(./docs/ROADMAP.md)", "Edit(./docs/DATABASE_SCHEMA.md)", "Edit(./docs/ERD.md)", "Edit(./docs/v1/**)"
    ],
    "ask": ["Bash(rm:*)", "Bash(git rebase:*)", "Bash(pip install:*)", "Bash(curl:*)", "Bash(wget:*)", "Bash(docker:*)"]
  }
}
```

Supabase'ni WEB faqat test skriptlari orqali ishlatadi: `supabase status` kalitlarni ekranga chiqaradi, shuning uchun to'g'ridan-to'g'ri `supabase` buyrug'i taqiqlangan. Kerakli muhit o'zgaruvchilari test skriptiga koordinator tomonidan beriladi (K-00 da `_config/web.env`, gitdan tashqarida; uni test skripti o'qiydi, agent o'qimaydi).

Koordinator `auto` rejimida ishlaydi. Quyidagilar uchun egasidan so'raydi:
- buzadigan git amallari;
- `supabase migration up` va `db reset`;
- maxfiy kalitlar;
- pullik xizmatlar;
- ishchi serverga chiqarish;
- `main` ga birlashtirish.

---

## 9. Merge oldidan tekshiruv va `develop` ga birlashtirish

**Agent "tayyor" deyishdan oldin** (o'z worktree'sida, hammasi yashil bo'lishi shart):

| Agent | Tekshiruvlar |
|---|---|
| DB | `pnpm build`, `lint`, `typecheck`; `pnpm --filter @pilla/shared test`; `pnpm --filter @pilla/supabase test` (PGlite) |
| WEB | `pnpm build`, `lint`, `typecheck`; `pnpm --filter @pilla/web test`, `test:e2e`; lock ostida integration va brauzer testlari |
| AI | `ruff check`, `ruff format --check`, `pytest` |
| Hammasi | `node tools/ci/scan-secrets.mjs`, `bash tools/ci/guard-deletions.sh f0-final` |

**Koordinator — har bir merge oldidan** (bir vaqtda bitta branch; tartib DB → WEB → AI):

1. **Asosni yangilash:** `git pull --ff-only origin develop`.
2. **Eskirgan asos:** `develop` agent branchi ochilgandan beri o'zgargan bo'lsa — agentdan `git rebase develop` va testlarni qayta yuritishni so'rash.
3. **Chegara tekshiruvi** — natija bo'sh bo'lishi shart:
   ```bash
   git diff --name-only develop...agent/web | grep -vE '^(apps/web/|docs/API_SPECIFICATION\.md$)'
   git diff --name-only develop...agent/db  | grep -vE '^(supabase/|packages/shared/src/v2/(database-errors|access)(\.spec)?\.ts$|docs/(DATABASE_SCHEMA|ERD)\.md$)'
   git diff --name-only develop...agent/ai  | grep -vE '^apps/ai/'
   git diff --name-status develop...agent/db -- supabase/migrations | grep -v '^A'
   ```
4. **Konflikt tekshiruvi** — ishchi papkaga tegmasdan:
   ```bash
   git merge-tree --write-tree --name-only develop agent/<x>   # chiqish kodi 1 = konflikt bor
   ```
5. **Kod review:**
   - diff to'liq o'qiladi;
   - xavfsizlik: RLS, ruxsatlar, xato matnida ichki sabab yo'qligi, jurnalga shaxsiy ma'lumot tushmasligi;
   - "faqat ishlaydigani tayyor": mock haqiqiy deb ko'rsatilmagan;
   - testlar zaiflashtirilmagan: `git diff develop...agent/<x> -- '*test*' '*spec*'` da o'chirilgan test, `.skip`, `.only` yoki yumshatilgan tekshiruv yo'q;
   - kerak bo'lsa `/code-review`.
6. **Merge oldidan testlar — birlashtirilgan natija ustida**, koordinatorning doimiy review worktree'sida (`/Users/macbook/Dev/PILLA-wt/_review`, K-00 da bir marta yaratiladi, olib tashlanmaydi). U `develop` ga ta'sir qilmaydi:
   ```bash
   git -C /Users/macbook/Dev/PILLA-wt/_review checkout --detach develop
   git -C /Users/macbook/Dev/PILLA-wt/_review merge --no-ff --no-edit agent/<x>    # faqat shu worktree'dagi vaqtinchalik commit
   # shu papkada: full-check (build, lint, typecheck, barcha birlik va PGlite testlari, himoyalar) + AI testlari;
   # WEB uchun lock ostida integration va brauzer testlari (bazada yangi migratsiya talab qilinmasa)
   ```
   Branchda lokal bazada hali yo'q migratsiya bo'lsa, haqiqiy Supabase testi lokalda yuritilmaydi (Q-1).
7. **Merge:** testlar yashil bo'lsagina, asosiy papkada `git merge --no-ff agent/<x> -m "merge: agent/<x> — <vazifalar>"`.
8. **To'liq tekshiruv `develop` da** (merge'dan keyin, push'dan oldin):
   - `full-check.sh` (build, lint, typecheck, barcha birlik va PGlite testlari, paritet, himoyalar);
   - lock ostida haqiqiy Supabase, integration va brauzer testlari;
   - AI testlari.
9. **Yashil bo'lsa:**
   - D-raqamlar va hujjatlar;
   - CI chegaralari;
   - kuzatuv fayllari (10-bo'lim);
   - commit, `git push origin develop`, CI kutish.

   CI yashil bo'lgach vazifa `MERGED` bo'ladi.
10. **Qizil bo'lsa:** `git revert -m 1 <merge-commit>` (force push yo'q), vazifa `RETURNED (sabab)`, agentga qaytariladi.
11. **Xabar:** boshqa agentlarga "rebase qiling".

`main` ga birlashtirish bu rejaga kirmaydi (B-03, egasining alohida tasdig'i).

---

## 10. Kuzatuv tizimi

### 10.1. Fayllar

| Fayl | Joyi | Kim yozadi | Qachon |
|---|---|---|---|
| `_status/<agent>.md` | `/Users/macbook/Dev/PILLA-wt/_status/`, gitdan tashqarida | Faqat o'sha agent | Vazifa boshlanganda, har tekshiruvdan keyin, **vazifa tugashi bilan darhol** (vazifaning oxirgi qadami — commit'dan keyin), xato chiqqanda; kamida soatiga bir marta |
| `_status/events.log` | o'sha joy | Har bir agent bitta qator qo'shadi (`>>`) | Har hodisada: `START`, `CHECK_FAIL`, `TASK_DONE`, `BLOCKED`, `REQUEST`, `HEARTBEAT` |
| `AGENT_STATUS.md` | ildiz, git | Koordinator | `events.log` dagi har hodisadan keyin darhol; lokal commit, keyingi push bilan GitHub'ga chiqadi |
| `TASK_BOARD.md` | ildiz, git | Koordinator | Vazifa holati o'zgarganda darhol |
| `PROJECT_STATUS.md` | ildiz, git | Koordinator | Faqat `MERGED` bo'lganda (push va yashil CI'dan keyin) |
| `PROGRESS.md` | ildiz, git | Koordinator | Har katta bosqichdan keyin; 3-bo'limi TASK_BOARD'ga havola |

**"Darhol" qanday ta'minlanadi:**
- Koordinator `events.log` ni doimiy kuzatadi (`tail -f` — Monitor vositasi bilan). Yangi qator kelishi bilan uyg'onadi va fayllarni yangilaydi.
- Bundan tashqari har 15 daqiqada to'liq tekshiruv (10.5) — jim qolgan agentlarni topish uchun.

### 10.2. Jonli holat fayli (`_status/web.md` namunasi)

```markdown
agent: web            model: sonnet
updated: 2026-12-01T10:20+05:00
task: WEB-01 — IN_PROGRESS (boshlangan 09:05)
branch: agent/web @ abc1234 — develop'dan 3 commit oldinda
commits:
  - abc1234 feat(web): parolni tiklash sahifasi
  - 9f8e7d6 feat(web): parolni tiklash server amali
checks: build OK · lint OK · typecheck OK · unit 214/214 · e2e 45/45 · integration 25/25 · browser — lock kutilmoqda
ready_for_review: no
errors:                                    # ochiq xatolar; hal bo'lgach "hal: ..." deb qoladi
  - 10:02 typecheck: RecoveryField turi — hal: 10:10
contract: —
requests:
  - koordinatorga: CI veb chegarasini 214 ga ko'tarish
proposed_decisions:
  - TAKLIF-web-1: tiklash urinishlari — hisob bo'yicha soatiga 10, manzil bo'yicha soatiga 30
blockers: —
remaining: WEB-02, WEB-03 (DB-01 kutilmoqda), WEB-04 … WEB-07
next: brauzer testi
```

`events.log` qatori:
```
2026-12-01T10:20:31+05:00 web TASK_DONE WEB-01 abc1234 checks=all-green
```

### 10.3. `AGENT_STATUS.md` (koordinator yig'adi)

| Agent | Model | Branch @ commit | Joriy vazifa | Oxirgi faollik | Commitlar (develop'dan keyin) | Commit qilinmagan | Oxirgi tekshiruv | Ochiq xatolar | Qaytarilgan | Qolgan vazifalar |
|---|---|---|---|---|---|---|---|---|---|---|
| DB | Sonnet | agent/db @ … | DB-01 | 10:12 (holat) / 10:05 (commit) | 2 | 0 | PGlite 312/312 | 0 | 0 | DB-02 … DB-05 |
| WEB | Sonnet | … | … | … | … | … | … | … | … | … |
| AI | Sonnet | … | … | … | … | … | … | … | … | … |

Faylning pastida:
- **"Xatolar jurnali":** sana, agent, vazifa, xato, holat (ochiq / hal), qanday hal bo'lgani.
- **"Hodisalar":** `events.log` ning oxirgi 20 qatori.

Ustunlar manbai:
- oxirgi faollik — holat faylidagi `updated` va `git log -1`;
- commitlar — `git rev-list --count develop..agent/<x>`;
- commit qilinmagan — `git -C <wt> status --porcelain`;
- qolganlari — holat faylidan va TASK_BOARD'dan.

### 10.4. `TASK_BOARD.md` va umumiy progress

| ID | Vazifa | Agent | Holat | Bog'liq | Talab | Branch / merge commit | Testlar |
|---|---|---|---|---|---|---|---|
| WEB-01 | Parolni tiklash | WEB | IN_PROGRESS | — | AUTH-07, AUTH-11 | agent/web | — |
| DB-01 | Seanslar funksiyalari | DB | TODO | — | AUTH-09 | — | — |
| WEB-03 | Seanslar sahifasi | WEB | BLOCKED (DB-01) | DB-01 | AUTH-09 | — | — |

- **Holatlar:**
  - `TODO` → `IN_PROGRESS` → `READY_FOR_REVIEW` → `IN_REVIEW` → `MERGED`;
  - shuningdek `BLOCKED (sabab)` va `RETURNED (sabab)`.
- **`MERGED` qo'yiladi, faqat agar:**
  - merge oldidan tekshiruv o'tgan;
  - `develop` da to'liq testlar yashil;
  - push qilingan;
  - CI yashil (run raqami yoziladi).

**Umumiy progress** (`PROJECT_STATUS.md`) faqat `MERGED` vazifalardan hisoblanadi:
- **Vazifalar bo'yicha:** progress = `MERGED` vazifalar ÷ shu rejadagi jami vazifalar (DB 5 + WEB 7 + AI 5 = 17). `READY_FOR_REVIEW`, `IN_REVIEW` va agent branchidagi ish hisobga olinmaydi.
- **Talablar bo'yicha:** talab (masalan, AUTH-09) ✅ bo'ladi, faqat unga tegishli barcha vazifalar `MERGED` bo'lsa. Qisman bo'lsa 🔄, qaysi qismi tayyorligi yoziladi.
- Har bir raqam yonida dalil: merge commit va CI run havolasi.

### 10.5. Har 15 daqiqalik tekshiruv (koordinator)

```bash
cd /Users/macbook/Dev/PILLA
for a in db web ai; do
  wt=/Users/macbook/Dev/PILLA-wt/$a
  echo "== $a: $(git -C $wt log -1 --format='%h %cr %s')"
  echo "   develop'ga nisbatan: $(git rev-list --left-right --count develop...agent/$a | awk '{print "orqada "$1", oldinda "$2}')"
  echo "   commit qilinmagan: $(git -C $wt status --porcelain | wc -l | tr -d ' ')"
  grep -E '^(updated|task|ready_for_review|blockers):' /Users/macbook/Dev/PILLA-wt/_status/$a.md | sed 's/^/   /'
done
git reflog -5 develop                          # develop faqat koordinator merge'lari bilan o'zgarganini tekshirish
ls /Users/macbook/Dev/PILLA-wt/_locks/ 2>/dev/null
git worktree list                              # research worktree joyida ekanini tekshirish
```

| Ogohlantirish belgisi | Javob |
|---|---|
| `updated` 60 daqiqadan eski | Sessiya terminalini yoki `claude logs pilla-<agent>` ni tekshirish |
| Chegaradan tashqari fayl | Agentga qaytarish |
| `blockers` bo'sh emas | `BLOCKERS.md` ga yozish yoki vazifani almashtirish; egasiga xabar |
| Lock 45 daqiqadan uzoq | Egasini tekshirish |
| `develop` reflog'ida koordinatordan boshqa o'zgarish | Darhol to'xtatish va egasiga xabar |
| Research worktree ro'yxatda yo'q | Egasiga xabar (biz tegmaganmiz — tekshirish uchun) |

Tasdiqdan keyin bu buyruqlar `tools/agents/status.sh` ga, chegara tekshiruvi esa `tools/agents/check-boundaries.sh` va `tools/agents/ownership.txt` ga aylantiriladi (K-00).

---

## 11. Ishga tushirish buyruqlari (14-bo'lim tekshiruvidan keyin)

**0-qadam — tayyorgarlik** (koordinator; har bir buyruq oldidan 14-bo'limdagi tekshiruv):
```bash
cd /Users/macbook/Dev/PILLA
test "$(pwd -P)" = /Users/macbook/Dev/PILLA && test "$(git rev-parse --show-toplevel)" = /Users/macbook/Dev/PILLA || exit 1
git checkout develop && git pull --ff-only origin develop
# K-00: shu reja + PROJECT_STATUS.md, TASK_BOARD.md, AGENT_STATUS.md, tools/agents/* — commit va push
# K-00: .git/hooks/pre-push va reference-transaction — yaratish va sinash
mkdir -p /Users/macbook/Dev/PILLA-wt/{_status,_locks,_config}
# K-00: _config/{db,web,ai}.json (ruxsatlar), _config/web.env (test skripti uchun)
git worktree add -b agent/db  /Users/macbook/Dev/PILLA-wt/db  develop
git worktree add -b agent/web /Users/macbook/Dev/PILLA-wt/web develop
git worktree add -b agent/ai  /Users/macbook/Dev/PILLA-wt/ai  develop
git worktree add --detach /Users/macbook/Dev/PILLA-wt/_review develop
(cd /Users/macbook/Dev/PILLA-wt/_review && pnpm install --frozen-lockfile)
(cd /Users/macbook/Dev/PILLA-wt/db  && pnpm install --frozen-lockfile)
(cd /Users/macbook/Dev/PILLA-wt/web && pnpm install --frozen-lockfile)
(cd /Users/macbook/Dev/PILLA-wt/ai/apps/ai && python3.12 -m venv .venv && .venv/bin/pip install --no-deps -r requirements-lock.txt)
git worktree list        # 6 ta: asosiy, research (o'zgarmagan), db, web, ai, _review
```

Koordinator sessiyasi boshlanganda fonda: `pilla-sysmon --watch 300` (xotira va swap) va `events.log` kuzatuvi.

**1-qadam — to'rtta sessiya** (to'rtta terminal oynasida, `--bg` bilan fonda ham bo'ladi):
```bash
# 1 — Koordinator (Opus)
cd /Users/macbook/Dev/PILLA && PATH=/Users/macbook/Dev/PILLA-wt/_config/bin:$PATH PILLA_AGENT=koordinator claude -n pilla-koordinator --model opus --permission-mode auto \
  "Sen PILLA koordinatorisan. docs/PARALLEL_AGENTS_PLAN.md ni to'liq o'qi va 3.4, 9, 10-bo'limlarga amal qil. /Users/macbook/Dev/PILLA-wt/_status/events.log ni kuzatishni boshla."

# 2 — DB (Sonnet)
cd /Users/macbook/Dev/PILLA-wt/db && PATH=/Users/macbook/Dev/PILLA-wt/_config/bin:$PATH PILLA_AGENT=db claude -n pilla-db --model sonnet --permission-mode auto \
  --settings /Users/macbook/Dev/PILLA-wt/_config/db.json --add-dir /Users/macbook/Dev/PILLA-wt/_status \
  "Sen PILLA'ning DB agentisan. docs/PARALLEL_AGENTS_PLAN.md ni to'liq o'qi; 3.1, 4, 5, 6, 7, 9, 10.2-bo'limlar sen uchun. Faqat 4.1 dagi DB fayllarini o'zgartir. DB-01 dan boshla: avval shartnomani holat fayliga yoz."

# 3 — WEB (Sonnet)
cd /Users/macbook/Dev/PILLA-wt/web && PATH=/Users/macbook/Dev/PILLA-wt/_config/bin:$PATH PILLA_AGENT=web claude -n pilla-web --model sonnet --permission-mode auto \
  --settings /Users/macbook/Dev/PILLA-wt/_config/web.json \
  --add-dir /Users/macbook/Dev/PILLA-wt/_status /Users/macbook/Dev/PILLA-wt/_locks \
  "Sen PILLA'ning WEB agentisan. docs/PARALLEL_AGENTS_PLAN.md ni to'liq o'qi; 3.2, 4, 5, 7, 9, 10.2-bo'limlar sen uchun. Faqat apps/web/** va docs/API_SPECIFICATION.md ni o'zgartir. WEB-01 dan boshla."

# 4 — AI (Sonnet)
cd /Users/macbook/Dev/PILLA-wt/ai && PATH=/Users/macbook/Dev/PILLA-wt/_config/bin:$PATH PILLA_AGENT=ai claude -n pilla-ai --model sonnet --permission-mode auto \
  --settings /Users/macbook/Dev/PILLA-wt/_config/ai.json --add-dir /Users/macbook/Dev/PILLA-wt/_status \
  "Sen PILLA'ning AI agentisan. docs/PARALLEL_AGENTS_PLAN.md ni to'liq o'qi; 3.3, 4, 5, 9, 10.2-bo'limlar sen uchun. Faqat apps/ai/** ni o'zgartir. Kalit ishlatma, pul sarflama — faqat fake provayder. AI-01 dan boshla."
```

Fonda ishlatilsa:
- ro'yxat — `claude agents`;
- ulanish — `claude attach pilla-web`;
- chiqish — `claude logs pilla-web`;
- to'xtatish — `claude stop pilla-web` (suhbat saqlanadi).

**Barcha agentlar uchun umumiy qoidalar** (D-44 va egasining doimiy ko'rsatmalari):
- **Ish uslubi:**
  - javoblar o'zbek lotin yozuvida;
  - modullar to'liq nomi bilan (`GLOSSARY.md`);
  - faqat o'z jarayonlari to'xtatiladi (nom bo'yicha `pkill` yo'q).
- **Halollik:**
  - faqat ishlaydigan funksiya "tayyor";
  - mock haqiqiy deb ko'rsatilmaydi;
  - testlar o'chirilmaydi va zaiflashtirilmaydi;
  - iqtibos, test natijasi yoki rasmiy BMBA savoli o'ylab topilmaydi; AI rasmiy baho qo'ymaydi.
- **Xavfsizlik:**
  - maxfiy yoki haqiqiy shaxsiy ma'lumot commit qilinmaydi;
  - GitHub hisob ma'lumotlari o'qilmaydi.
- **To'siqlar:** kalit, pul, CAPTCHA, ishchi server, baza o'zgarishi yoki pedagogik qaror kerak bo'lsa — holat fayliga `blockers`, `events.log` ga `BLOCKED`, va mustaqil ish davom etadi.

---

## 12. Qarorlar

### 12.1. Egasi tasdiqladi (2026-11-30) — K-00 da `docs/DECISIONS.md` ga D-57 dan boshlab yoziladi

| № | Qaror |
|---|---|
| 1 | 4 sessiya: Koordinator (Opus) + DB, WEB, AI (Sonnet) |
| 2 | `supabase db reset` ga hozircha ruxsat yo'q: DB agenti faqat PGlite; haqiqiy Supabase testlari reset'siz va lock ostida (7.1) |
| 3 | Agent branchlari faqat lokal; GitHub'ga push va `develop` ga merge faqat koordinator (8.2 hook'lari bilan ta'minlanadi) |
| 4 | Cheklangan avtomatik ruxsatlar: oddiy yozish, o'qish va testlar avtomatik; buzadigan amallar, baza reset, maxfiy kalitlar, pullik xizmatlar va ishchi serverga chiqarish — egasining ruxsati bilan (8.3) |
| 5 | Har agent faqat o'z fayllarida (4-bo'lim) |
| 6 | Monitoring har vazifa tugashi bilan darhol yangilanadi (10.1) |
| 7 | Umumiy progress faqat `MERGED` vazifalardan (10.4) |
| 8 | Har agentning xatolari, oxirgi faolligi, commitlari va qolgan ishlari kuzatiladi (10.3) |
| 9 | Migratsiyalar yagona mas'ul — DB agenti (6-bo'lim) |
| 10 | Har merge oldidan koordinator: kod review, testlar, konflikt tekshiruvi (9-bo'lim) |
| 11 | Research worktree va `research/*` branchlariga tegilmaydi; `git worktree prune/remove/repair` bajarilmaydi |
| 12 | Worktree faqat haqiqiy manzil tekshirilgach yaratiladi (14-bo'lim) |

Koordinator tomonidan qabul qilingan texnik qarorlar (D-44 bo'yicha):
- worktree joyi `/Users/macbook/Dev/PILLA-wt/<agent>`;
- `--no-ff` merge, tartib DB → WEB → AI;
- jonli holat gitdan tashqarida;
- D-raqamlarni va yangi bog'liqliklarni faqat koordinator beradi.

### 12.2. Egasining javoblari (2026-11-30)

| № | Qaror |
|---|---|
| Q-1 = A | Har bir Supabase migratsiyasini lokal bazaga qo'llashdan oldin egasidan alohida ruxsat |
| Q-2 = A | Uzilgan testlardan qolgan sinov hisoblarini o'chirishdan oldin egasidan alohida ruxsat |
| 13 | Git hook'lari yagona himoya emas: sandbox, Claude Code ruxsatlari, worktree chegaralari va koordinator tekshiruvi birga (4.3) |
| 14 | Agentlar boshqa agent worktree'siga kira olmaydi (sandbox `denyRead` + ruxsat qoidalari) |
| 15 | Research worktree mutlaqo o'zgartirilmaydi; unda hech qanday buyruq (hatto `git status`) bajarilmaydi — holati faqat asosiy repodan, o'qish orqali tekshiriladi |
| 16 | Haqiqiy foydalanuvchi ma'lumoti o'chirilmaydi (4.4) |
| 17 | Barcha maxfiy kalitlar himoyalanadi (4.4) |
| 18 | To'rtta sessiya paytida RAM va swap nazorat qilinadi (7.3) |
| 19 | Og'ir build va Playwright testlari navbat bilan (7.3) |
| 20 | Har bosqich natijasi egasiga ko'rsatiladi; xavfli yoki qaytarib bo'lmaydigan amal oldidan alohida ruxsat |

---

## 13. Xavflar

| Xavf | Chora |
|---|---|
| Reset'siz bazada sinov qoldig'i testlarni yiqitadi | Lock; testlar o'zini tozalaydi; qoldiqni faqat egasining ruxsati bilan o'chirish (Q-2) |
| WEB DB'ni kutib qoladi | WEB-01, WEB-02 bog'liqliksiz; shartnoma va soxta mijoz; migratsiya qo'llanishi — Q-1 |
| Yangi migratsiya lokal haqiqiy bazada sinalmaydi | PGlite (har safar yangi baza) + GitHub CI'da bo'sh bazaga qo'llash; yiqilsa `revert` |
| Agent push yoki merge qilmoqchi bo'ladi | `deny` ruxsatlari + git hook'lari + reflog nazorati |
| Agent boshqa hududni o'zgartiradi | `deny` ruxsatlari + merge oldidan chegara tekshiruvi |
| Research worktree yo'qoladi | `worktree prune/remove/repair` taqiqi; har tekshiruvda `git worktree list` |
| Egasining boshqa sessiyasi bilan poyga | Har merge oldidan `pull --ff-only`; force push yo'q |
| Sonnet agentlari murakkab xavfsizlik qismida xato qiladi | Merge oldidan Opus koordinator review'i; DB-05 (Tech Admin) va xavfsizlik vazifalarida chuqur review |
| Kompyuter yuklamasi | Brauzer testlari ketma-ket; ko'pi bilan 2 ta parallel yig'ish |
| `develop` buziladi | `--no-ff` merge, `git revert -m 1`, `f0-final` va oxirgi yashil commit |

---

## 14. Ishga tushirishdan oldingi tekshiruv ro'yxati

Har bir band bajarilgach belgilanadi. Bitta band bajarilmasa — keyingisiga o'tilmaydi.

**A. Tasdiq**
- [ ] Egasi shu yangilangan rejani tasdiqladi va "boshla" dedi
- [ ] Q-1 va Q-2 bo'yicha javob bor yoki standart (A) qabul qilingan

**B. Manzil va repozitoriy**
- [ ] `pwd -P` = `git rev-parse --show-toplevel` = `/Users/macbook/Dev/PILLA`
- [ ] `git rev-parse --git-common-dir` → `/Users/macbook/Dev/PILLA/.git` (asosiy worktree)
- [ ] `/Users/macbook/Dev/PILLA-wt` mavjud emas (yoki bo'sh) — mavjud papka ustiga yozilmaydi
- [ ] Diskda kamida 20 GB bo'sh joy (hozir 326 GB)

**C. Git holati**
- [ ] Joriy branch `develop`, ishchi papka toza (shu reja commit qilingandan keyin)
- [ ] `git pull --ff-only origin develop` muvaffaqiyatli; `develop` = `origin/develop`
- [ ] `agent/db`, `agent/web`, `agent/ai` branchlari hali mavjud emas
- [ ] `git worktree list` da research worktree o'z joyida va o'z branchida (`research/milliy-sertifikat-formati`, `8bed465` yoki egasi yangilagan commit) — **unga hech qanday buyruq berilmaydi**
- [ ] `main` va `f0-final` o'zgarmagan

**D. Boshlang'ich testlar** (`develop` da, worktree'lardan oldin)
- [ ] `full-check.sh` yashil
- [ ] haqiqiy Supabase (reset'siz) 336/336, integration 22/22, brauzer 35/35
- [ ] AI 91/91
- [ ] oxirgi GitHub CI yashil

**E. Himoyalar** (worktree'lardan oldin)
- [ ] `.git/hooks/pre-push` va `reference-transaction` yaratildi
- [ ] Sinovlar o'tdi:
  - asosiy papkadan `develop` push'i — ruxsat;
  - vaqtinchalik sinov worktree'sidan push va `develop` ga yozish — rad etiladi;
  - sinov worktree'si olib tashlandi.
- [ ] `_config/{db,web,ai}.json` yozildi; har biri `/permissions` bilan tekshirildi:
  - `git push`, `supabase`, `.env` o'qish — rad etiladi;
  - o'z hududida yozish — ruxsat;
  - boshqa hududda yozish — rad etiladi.
- [ ] `_status/`, `_locks/`, `_config/` papkalari yaratildi; `events.log` bo'sh fayl

**F. Kuzatuv fayllari** (`develop` da, commit va push)
- [ ] `PROJECT_STATUS.md` (progress 0/17, faqat `MERGED` hisoblanadi)
- [ ] `TASK_BOARD.md` (17 vazifa, bog'liqliklari bilan)
- [ ] `AGENT_STATUS.md` (3 agent, bo'sh holat)
- [ ] `PROGRESS.md` 3-bo'limi TASK_BOARD'ga havola qiladi
- [ ] `docs/DECISIONS.md` ga 12.1 dagi qarorlar (D-57 …)
- [ ] `tools/agents/status.sh`, `check-boundaries.sh`, `ownership.txt`
- [ ] CI yashil

**G. Worktree'lar**
- [ ] To'rtta worktree yaratildi (db, web, ai, _review); `git worktree list` da 6 ta yozuv — research yozuvi o'zgarmagan
- [ ] `_review`: `pnpm install` o'tdi; review skriptlari shu papka yo'li bilan ishlaydi (`full-check.sh` dagi qattiq yozilgan yo'l K-00 da parametrga aylantiriladi)
- [ ] Har birida `git branch --show-current` to'g'ri (`agent/db`, `agent/web`, `agent/ai`) va HEAD = `develop`
- [ ] DB, WEB, `_review`: `pnpm install --frozen-lockfile` o'tdi; `.env.local` hech qayerga nusxalanmagan
- [ ] AI: `.venv` o'rnatildi, `pytest` 91/91
- [ ] Har bir worktree'da qisqa tekshiruv: DB — PGlite 305; WEB — birlik 202; AI — 91

**H. Ishga tushirish**
- [ ] Portlar band emas: 3001, 3211, 8100
- [ ] Lokal Supabase ishlayapti (`docker ps` da `supabase_*_pilla`), lock papkasi bo'sh
- [ ] Koordinator sessiyasi ishga tushdi va `events.log` ni kuzatmoqda
- [ ] DB, WEB, AI sessiyalari ishga tushdi; har biri birinchi `START` qatorini yozdi va holat faylini yaratdi
- [ ] 15 daqiqadan keyin birinchi to'liq tekshiruv (10.5) — ogohlantirish yo'q
