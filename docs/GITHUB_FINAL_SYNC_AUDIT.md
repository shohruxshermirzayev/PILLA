# GitHub bilan yakuniy sinxronlash auditi — 2026-12-01

Kim uchun: loyiha egasi va Claude Desktop sessiyasi. Maqsad: hamma PILLA worktree'lari va branchlarida GitHub'da yo'q, lekin zarur va tugallangan o'zgarish qolmaganini tekshirish va ularni xavfsiz yuklash.

## 1. Tekshirilgan joylar

| Worktree / joy | Branch | Commit | O'zgargan | Yangi (kuzatilmagan) |
|---|---|---|---|---|
| `/Users/macbook/Dev/PILLA` (asosiy) | `develop` | `22e7269` (audit oldidan) | 0 | 1 — `docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md` |
| `/Users/macbook/Dev/PILLA-wt/db` | `agent/db` | `d361ec6` | 0 | 0 |
| `/Users/macbook/Dev/PILLA-wt/web` | `agent/web` | `2773e6a` | 3 | 3 |
| `/Users/macbook/Dev/PILLA-wt/ai` | `agent/ai` | `fe191d2` | 0 | 0 |
| `/Users/macbook/Dev/PILLA-wt/_review` | detached | `c4da2e9` | 0 | 0 |
| Research worktree (`/private/tmp/.../wt-research-01`) | `research/milliy-sertifikat-formati` | `8bed465` | tekshirilmadi — egasi talabi bilan ichida hech qanday buyruq bajarilmaydi | — |

## 2. "10 000+ o'zgarish" qayerdan

VS Code ko'rsatayotgan 10 000+ o'zgarish **PILLA'ga tegishli emas**. Manbasi — uy papkasi `/Users/macbook`, u alohida git repozitoriy:
- remote: `github.com/shohruxshermirzayev/carlink.git`;
- commitlar yo'q, kuzatiladigan fayllar yo'q;
- 49 ta yuqori darajali kuzatilmagan papka.

VS Code shu papkani ochganda uning ichidagi barcha fayllarni "o'zgarish" deb ko'rsatadi. **Bu repozitoriyga tegilmadi va hech narsa yuklanmadi** — uy papkasida shaxsiy fayllar bo'lishi mumkin. Tavsiya: VS Code'da faqat `/Users/macbook/Dev/PILLA` papkasini oching.

PILLA bo'yicha jami commit qilinmagan o'zgarishlar: **7 ta fayl** (asosiy papkada 1, WEB worktree'da 6).

## 3. Branchlar va GitHub

| Branch | GitHub'da | `develop` ga nisbatan | Qaror |
|---|---|---|---|
| `develop` | `origin/develop` | — | Sinxron (7-bo'lim) |
| `agent/db`, `agent/ai`, `agent/web` | yo'q (D-57: agent branchlari lokal) | to'liq `develop` ichida | Yuklash shart emas |
| `research/milliy-sertifikat-formati` | yo'q | to'liq `develop` ichida | Egasining branchi — tegilmadi |
| `phase-1` | yo'q | 1 ta commit tashqarida: `2495f84` "wip(phase-1): o'zbek kirill va 2-versiya palitrasi — TUGALLANMAGAN, yig'ilmaydi" (2026-11-29) | **Yuklanmadi.** Mazmuni keyinroq `develop` ga ishlaydigan holda kirgan: `9726664` (transliteratsiya), `43faeb3` (4 til va dizayn). Commit yig'ilmaydi — yuklash zarar. O'chirilmadi, lokal qoladi |
| `f0-poydevor`, `migration/m0…m6`, `research/yopiq-video-saqlash` | bor | — | O'zgarishsiz |
| `main` | bor | — | **Tegilmagan** (`ab905be`) |
| Teg `f0-final` | bor | — | **Tegilmagan** (`600bc76`) |
| `_review` (`c4da2e9`) | yo'q | vaqtinchalik sinov merge'i, mazmuni `develop` da | Yuklanmadi |

## 4. O'zgarishlar guruhlari

| Guruh | Fayllar | Qaror |
|---|---|---|
| 1–2. Zarur yangi yoki o'zgartirilgan kod | WEB worktree'da 5 ta (`next.config.ts`, `[locale]/layout.tsx`, `site.e2e.test.ts`, `global-not-found.tsx`, `fonts.ts`) | **Yuklanmadi:** WEB-02 tugallanmagan, review va testdan o'tmagan. Worktree'da qoladi; zaxira: `/Users/macbook/Dev/PILLA-wt/_status/web-wip-2026-12-01/` |
| 3. Hujjatlar | `docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md` (egasining boshqa sessiyasi yozgan, tugallangan topshiriq, handoff unga tayanadi), shu audit fayli | **Commit qilindi** |
| 4. Testlar | — | — |
| 5. Migratsiya va konfiguratsiya | — (hammasi `develop` da) | — |
| 6. Vaqtinchalik va generated | `apps/web/tests/e2e/tmp-debug.e2e.test.ts` (WEB'ning vaqtinchalik fayli); `node_modules`, `.next`, `.venv`, `test-results` (`.gitignore` da) | **Yuklanmadi**, o'chirilmadi |
| 7. Maxfiy yoki xavfli | Agent worktree'larida `.env` yo'q; lokal kalitlar repozitoriyda yo'q; `/Users/macbook/Dev/PILLA-private/` (portfolio hujjatlari uchun, bo'sh) repozitoriydan tashqarida | Yuklanmadi |
| 8. Takroriy yoki keraksiz | `phase-1` WIP commit (yuqorida) | Yuklanmadi, saqlandi |

## 5. Maxfiylik va xavfsizlik tekshiruvi

- `node tools/ci/scan-secrets.mjs` — kalit topilmadi (commit oldidan).
- `bash tools/ci/guard-deletions.sh f0-final` — `f0-final` dagi 158 faylning barchasi saqlangan.
- `.gitignore` `.env`, `.env.*` (`.env.example` dan tashqari), `node_modules`, `.next`, `.venv`, `supabase/.temp`, `signing_keys.json` ni chiqarib tashlaydi.
- Tarixda kalit yo'qligi CI'dagi kalit skaneri bilan har push'da tekshiriladi. Tarixni to'liq skanerlaydigan maxsus vosita yo'q (M6 hisobotida qayd etilgan ochiq ish).
- Agent sessiyalarini to'xtatish fayllarga tegmaydi; hech qanday fayl, branch yoki baza o'chirilmadi. `reset`, force push va rebase ishlatilmadi.

## 6. Yangi commit va push

- Commit: shu audit fayli va `docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md` (hashi yakuniy hisobotda va `git log` da).
- Audit paytida GitHub'ga tarmoq ulanishi uzildi (`github.com:443` ga ulanib bo'lmadi). Push cheklangan qayta urinishlar bilan bajariladi; natija yakuniy hisobotda.

## 7. Sinxron holat va CI

Push va CI natijasi yakuniy hisobotda (chat) va `docs/CLAUDE_DESKTOP_HANDOFF.md` da qayd etiladi. Audit oldidagi holat: `develop` = `origin/develop` = `22e7269`, CI [46597260802](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46597260802) ✅.
