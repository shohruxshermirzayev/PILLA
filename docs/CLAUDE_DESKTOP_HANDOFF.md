# PILLA — Claude Desktop uchun topshirish hujjati

Kim uchun: PILLA'ni bitta Claude Desktop sessiyasida davom ettiradigan Claude va loyiha egasi. Sana: 2026-12-01. Parallel agentlar tizimi (4 sessiya) shu hujjat bilan yopiladi.

**Birinchi o'qish tartibi:** shu hujjat → [PROGRESS.md](../PROGRESS.md) → [BLOCKERS.md](../BLOCKERS.md) → [TASK_BOARD.md](../TASK_BOARD.md) → [docs/DECISIONS.md](DECISIONS.md) (D-44 va D-57…D-66).

---

## 1. Loyiha maqsadi va arxitektura

PILLA — pedagogika oliy ta'limi talabalari uchun ona tili o'qitish metodikasi platformasi va dissertatsiya tadqiqoti vositasi. Beshta modul, AI yordamchilari, ilmiy tadqiqot (rozilik, tajriba va nazorat guruhlari), to'lov. Tafsilot: [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md), [MODULE_SPECIFICATIONS.md](MODULE_SPECIFICATIONS.md), [ROADMAP.md](ROADMAP.md).

| Qism | Joy | Texnologiya |
|---|---|---|
| Veb-ilova va server qatlami | `apps/web` | Next.js 16 (App Router, server amallari, `proxy.ts`), next-intl (uz, uz-Cyrl, ru, en) |
| Baza, Auth, Storage, RLS | `supabase/` (23 migratsiya) | Supabase (o'z serverimizda bo'ladi), PostgreSQL 17 |
| AI xizmati | `apps/ai` | Python FastAPI; Claude, OpenAI, Gemini adapterlari; `fake` provayder |
| Umumiy qoidalar | `packages/shared` | parol, username, telefon, transliteratsiya, rollar, xato kodlari, modul kodlari |
| Eski tizim (M8 gacha saqlanadi) | `apps/api`, `infra/`, `docs/v1` | NestJS + Drizzle — **o'chirilmaydi**, M8 egasining tasdig'i bilan |
| CI | `.github/workflows/ci.yml` | 7 ish: yig'ish/testlar, haqiqiy PostgreSQL, Supabase lokal muhiti (haqiqiy Supabase + brauzer), AI, compose, probe, o'chirish himoyasi |

Batafsil arxitektura: [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md), [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md), [M0_REPORT.md](M0_REPORT.md)…[M7_PARITY_REPORT.md](M7_PARITY_REPORT.md).

## 2. Repozitoriy va branch holati

- **GitHub:** https://github.com/shohruxshermirzayev/PILLA — **ochiq repozitoriy**: kalit, shaxsiy ma'lumot, hujjat fayllari hech qachon commit qilinmaydi.
- **Ish branchi:** `develop`. Oxirgi commit — shu hujjat commit'i (7-bo'limdagi yakuniy hisobotda hashi bilan).
- **`main`** — tegilmagan (`ab905be`, 2026-11-29). `main` ga birlashtirish — egasining alohida tasdig'i (B-03).
- **`f0-final`** tegi — eski tizimning orqaga qaytish nuqtasi. CI uning fayllari o'chirilmaganini tekshiradi.
- **Research worktree** (`research/milliy-sertifikat-formati`, `/private/tmp/.../wt-research-01`) — egasining boshqa sessiyasiniki: **tegilmaydi**, `git worktree prune/remove/repair` bajarilmaydi.
- Agent worktree'lari `/Users/macbook/Dev/PILLA-wt/{db,web,ai,_review}` va `agent/*` branchlari diskda qoladi. DB va AI branchlarining hamma ishi `develop` da; WEB'da tugallanmagan ish bor (9-bo'lim). Olib tashlash — egasining roziligi bilan.

## 3. Bajarilgan ishlar (develop'da, CI yashil)

**Poydevor:** F0, M0–M7 (arxitektura migratsiyasi, RLS, ikki muhitli testlar, paritet).

**Phase 1 — kirish va hisob** (brauzerda ishlaydi, 4 tilda):
- ro'yxatdan o'tish, username bilan kirish, chiqish;
- Admin tasdig'i (tasdiqlash, ma'lumot so'rash, rad etish);
- Admin va Expert uchun TOTP;
- foydalanuvchilarni boshqarish (rollar, bloklash);
- parolni Admin bergan kod bilan tiklash (WEB-01);
- xavfsizlik sarlavhalari, JavaScript'siz formalar.

**Parallel ish natijalari** ([NIGHT_REPORT_2026-12-01.md](NIGHT_REPORT_2026-12-01.md), [REMAINING_WORK_COMPLETION_REPORT.md](REMAINING_WORK_COMPLETION_REPORT.md)):

| Vazifa | Mazmuni | Holat |
|---|---|---|
| DB-01 | Seanslar ro'yxati va tugatish; ruxsatlar seansga bog'langan (tugatilgan seans tokeni darhol ruxsatsiz) | MERGED |
| DB-02 | Xavfsizlik hodisalari, tanish qurilmalar | MERGED |
| DB-03 | Muassasalarni Admin yuritishi | MERGED |
| DB-04 | Email tasdiqlash va tiklash tokenlari (faqat xesh, tasdiqlangan emailga) | MERGED |
| DB-05 | Tech Admin vaqtinchalik to'liq kirishi (sabab, muddat, audit) | MERGED |
| DB-06 | Sinov tozalagichi ixtiyoriy jadvallarsiz | MERGED |
| DB-07 | Yopiq video saqlash (D-66): bucket, RLS, yuklash bayrog'i **standart o'chiq**, sozlanadigan chegaralar | MERGED |
| DB-08 | IP tozalash (muddat — parametr) va hisobni anonimlashtirish | MERGED |
| DB-09 | Expert biriktirish (D-64): muassasa/guruh × modul, niqoblangan ro'yxat | MERGED |
| DB-10 | Maktab o'qituvchisi bahosi hujjati (D-65): yopiq bucket, xesh, Expert ko'rib chiqishi, audit | MERGED |
| WEB-01 | Parolni tiklash sahifasi, Admin "tiklash kodi" tugmasi | MERGED |
| AI-01…AI-05 | Ichki HMAC autentifikatsiya; budjet va chegaralar; matn yaratish (oddiy va SSE); promptlar ro'yxati; shaxsiy ma'lumot almashtirish (o'chiq) | MERGED |
| AI-06 | Tana hajmi chegarasi (ASGI middleware), budjetni band qilish | MERGED |
| AI-07 | 8 vazifa uchun prompt **DRAFT**lari — ishchi chaqiruvda ishlatilmaydi | MERGED |
| AI-08 | Adapterlar rasmiy hujjatga muvofiqligi, shartnoma testlari | MERGED |
| AI-09 | Manba va iqtibos talabi (`citations`, `grounded`), Retriever interfeysi | MERGED |

**Hujjatlar:**
- egasi tasdiqlagan qarorlar D-57…D-66;
- [MODULE_DECISIONS_PENDING.md](MODULE_DECISIONS_PENDING.md) (11 ta modul qarorining ta'siri, video chegaralari tavsiyasi);
- [CLIENT_CONTENT_QUESTIONNAIRE.md](CLIENT_CONTENT_QUESTIONNAIRE.md);
- [research/MILLIY_SERTIFIKAT_ONA_TILI_FORMAT.md](research/MILLIY_SERTIFIKAT_ONA_TILI_FORMAT.md) (egasi tasdiqlamagan).

## 4. Tugallanmagan vazifalar

| Vazifa | Holat |
|---|---|
| WEB-02 — 404 sahifa JavaScript'siz | Boshlangan, commit qilinmagan. WEB sessiyasi lokal `curl` ruxsat so'rovida to'xtagan; egasi kutishni tanladi. Ish `PILLA-wt/web` da va zaxirada (9-bo'lim) |
| WEB-03…WEB-07 — seanslar, xavfsizlik hodisalari, muassasalar, email, Tech Admin sahifalari | Boshlanmagan. Baza funksiyalari tayyor; shartnomalar `PILLA-wt/_status/db.md` da |
| Veb ↔ AI ulanishi | Boshlanmagan. AI-01 shartnomasi `apps/ai/src/pilla_ai/internal_auth.py` hujjatida |
| Video va hujjat yuklash sahifalari, server imzolagan havola | Boshlanmagan (DB-07, DB-10 tayyor) |

## 5. Bloklangan va egasi qarorini kutayotganlar

| Masala | Kerak bo'lgan narsa |
|---|---|
| WEB agenti ruxsat so'rovi | Siz kutishni tanladingiz. Yangi sessiyada WEB ishi to'g'ridan-to'g'ri davom ettiriladi (9-bo'lim) |
| Q-1: 9 ta yangi migratsiyani (`20261130160000`…`20261201120000`) lokal bazaga qo'llash | Egasining ruxsati. Busiz lokal integratsiya va brauzer testlari ishlamaydi (`pilla-supabase-tests` himoyasi); CI'da yuradi |
| Lokal bazadagi 26 ta sinov hisobi (`web_*_22a7f68d25`, `rc_*_43c5293519`) | O'chirish uchun egasining ruxsati (Q-2 faqat avvalgi 10 tasiga edi) |
| `~/pnpm-lock.yaml`, `~/node_modules` (2026-11-30 23:02 dagi agent xatosi) | Tiklash rejasi: zaxiraga ko'chirish + `npm ci` (asl `package-lock.json` o'zgarmagan) — egasining ruxsati bilan |
| 01-A tadqiqot natijasi | Egasining tasdig'i va 7 ta savolga javobi (hujjatning 6-bo'limi) |
| 03 — mijoz javoblari | Savollar ro'yxati mijozga yuboriladi |
| Modul qarorlari 09, 10, 11, 12 (04–08 tasdiqlangan, lekin amalga oshirish 10 ga bog'liq) | Egasi ([MODULE_DECISIONS_PENDING.md](MODULE_DECISIONS_PENDING.md)) |
| Video chegaralari (hajm, son, kvota) | Egasi; tavsiya — MODULE_DECISIONS_PENDING §5 |
| Pedagogik promptlar (DRAFT → APPROVED) | Expert yoki egasi |
| B-04 server, B-05 huquqshunos, B-06 SMTP, B-07 AI kalitlari, B-08 video yechimi, B-09 Click/Payme, B-10 tadqiqot, B-11 kontent, B-12 domen, B-14 kirill matni | [BLOCKERS.md](../BLOCKERS.md) |
| M8 (eski kodni olib tashlash), `main` ga birlashtirish | Egasining alohida tasdig'i |

## 6. Muhim texnik qarorlar (to'liq ro'yxat — DECISIONS.md)

- **D-44:** avtonom ish tartibi; egasini kutish holatlari. **D-45:** username bilan kirish (texnik email). **D-46:** imtiyozli amallar faqat baza funksiyalari orqali, audit bilan. **D-48:** birinchi Admin buyrug'i. **D-49:** baza xato kodlari `PL001`–`PL013`.
- **D-51–D-56:** kirish qismi: urinishlar chegarasi bazada (kalit — xesh); HttpOnly cookie `pilla-session`; xavfsizlik sarlavhalari; JavaScript'siz formalar; Admin kodi bilan tiklash.
- **D-57–D-59:** parallel agentlar tartibi, to'rt qatlamli himoya, baza qoidalari. Lokal `db reset` taqiqlangan.
- **D-60–D-66:** modul qarorlari (01-A tadqiqot, 03-A savollar, 04-A kontent kiritish, 05-A AI'siz dars rejasi, 06-A Expert biriktirish, 07-A maktab bahosi hujjati, 08-A yopiq video).

## 7. Baza, Supabase, Auth, Storage va RLS holati

- **Har bir jadvalda RLS.** Ruxsatlar `private.has_permission()` va `private.is_active()` orqali. Ikkalasi seansga bog'langan (`private.session_active()`). Admin va Expert ruxsatlari faqat `aal2` (TOTP) seansda.
- **Auth:** Supabase GoTrue; ochiq ro'yxat o'chiq (server maxfiy kalit bilan yaratadi); TOTP; email tasdiqlash tokenlari tayyor, lekin SMTP yo'q.
- **Storage:** `private-videos` (MP4, yuklash standart o'chiq) va `practice-documents` (PDF/JPEG/PNG). Ikkalasi yopiq; yo'l `<user_id>/<uuid>.<ext>`; RLS; to'g'ridan-to'g'ri o'chirish Storage'ning `protect_delete` trigger'i bilan taqiqlangan — PGlite shim'da ham bor.
- **Audit:** `audit_logs` faqat qo'shiladi (`seq` tartibi); `security_events` — faqat shaxsiy maydonlarni tozalashga ruxsat.
- **Shaxsiy ma'lumot:** `anonymize_profile`, `purge_security_events(interval)`. Saqlash muddati egasi va huquqshunos qarori (B-05); `pg_cron` yoqilmagan.
- **Lokal Supabase** (Colima): eski migratsiyalar holatida; 9 ta yangisi qo'llanmagan (Q-1). CI har run'da migratsiyalarni bo'sh bazaga qo'llaydi.

Batafsil: [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md), [ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md), [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

## 8. Yo'nalishlarning yakuniy holati

| Yo'nalish | Holat |
|---|---|
| DB | Topshirilgan hamma vazifa (DB-01…DB-10) MERGED. Keyingisi — umumiy yadro (ticket 10 qarori kerak) |
| WEB | WEB-01 MERGED. WEB-02 tugallanmagan; WEB-03…07 baza tayyor, sahifalar yo'q |
| AI | AI-01…AI-09 MERGED. Faqat `fake` provayder bilan ishlaydi; jonli sinov B-07; promptlar DRAFT; bilim bazasi (`kb_*`, embedding) yo'q |

## 9. WEB-02 dagi tugallanmagan ish (yo'qolmasligi uchun)

- **Joyi:** `/Users/macbook/Dev/PILLA-wt/web` (`agent/web` @ `2773e6a`).
- **O'zgargan fayllar:** `apps/web/next.config.ts`, `apps/web/src/app/[locale]/layout.tsx`, `apps/web/tests/e2e/site.e2e.test.ts`.
- **Yangi fayllar:** `apps/web/src/app/global-not-found.tsx`, `apps/web/src/lib/fonts.ts`, `apps/web/tests/e2e/tmp-debug.e2e.test.ts` (vaqtinchalik — commit qilinmasin).
- **Zaxira:** `/Users/macbook/Dev/PILLA-wt/_status/web-wip-2026-12-01/` (`tracked.patch`, `untracked/`, `status.txt`).
- **Muhim:** `[...rest]/page.tsx` tiklangan — fayl o'chirishga ruxsat yo'q. Ish review va testdan o'tmagan.

## 10. Testlar va CI

Oxirgi yashil CI (shu hujjatdan oldin): [run 46593492340](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46593492340), `b974788`.

| To'plam | Son |
|---|---|
| Umumiy paket | 208 |
| Baza — PGlite / haqiqiy Supabase | 529 / 560 |
| Veb — birlik / yig'ilgan server / haqiqiy Supabase / brauzer | 213 / 45 / 30 / 42 |
| AI | 281 |
| Eski tizim | 42 |

CI test soni chegaralari shu sonlarga teng — kamaysa, CI yiqiladi. Yiqilgan test nomi va xato matni CI annotatsiyalarida ochiq ko'rinadi (Vitest `github-actions` reporter). Run jurnalini yuklash administrator huquqini talab qiladi.

**Lokal tekshiruvlar:**
- `pnpm build && pnpm lint && pnpm typecheck && pnpm test`;
- PGlite: `pnpm --filter @pilla/supabase test`;
- AI: `apps/ai/.venv/bin/python -m pytest`;
- himoyalar: `node tools/ci/scan-secrets.mjs`, `bash tools/ci/guard-deletions.sh f0-final`.

`pnpm` tizimda global o'rnatilmagan: `corepack pnpm …` yoki `/Users/macbook/Dev/PILLA-wt/_config/bin` (`pnpm` havolasi) ishlatiladi.

## 11. Xavfsizlik cheklovlari (egasining doimiy shartlari)

- `main`, `f0-final`, research worktree'ga tegilmaydi. Force push, `reset --hard`, rebase, branch o'chirish, baza tozalash yo'q.
- Migratsiyani lokal yoki boshqa bazaga qo'llash — har safar egasining alohida ruxsati bilan (Q-1). Sinov hisoblarini o'chirish ham shunday.
- `.env`, kalitlar, tokenlar o'qilmaydi va chiqarilmaydi; GitHub hisob ma'lumotlari o'qilmaydi.
- Haqiqiy shaxsiy ma'lumot va hujjat fayllari repozitoriyga tushmaydi (repo ochiq).
- Production deploy, pullik xizmat, qaytarib bo'lmaydigan amal — egasining ruxsati bilan.
- Faqat ishlaydigan narsa "tayyor"; mock haqiqiy deb ko'rsatilmaydi; testlar zaiflashtirilmaydi; iqtibos, test natijasi yoki rasmiy BMBA savoli o'ylab topilmaydi; AI rasmiy baho qo'ymaydi.
- Pedagogik va ilmiy mazmun — egasi, mijoz va Expert'niki.
- Uy papkasidagi fayllar o'zgartirilmaydi.
- Javoblar o'zbek lotin yozuvida; modullar to'liq nomi bilan (`GLOSSARY.md`).

## 12. Keyingi ustuvor vazifalar

Ruxsatsiz bajariladiganlar, tavsiya etilgan tartibda:
1. **WEB-02** ni zaxiradan davom ettirish (fayl o'chirmasdan), testlar, merge.
2. **WEB-03, WEB-05, WEB-07, WEB-04, WEB-06** — sahifalar va server qatlami. Integratsiya va brauzer testlari CI'da yuradi (lokal baza Q-1 ni kutadi). Har merge oldidan rpc kontrakt tekshiruvi (`/Users/macbook/Dev/PILLA-wt/_config/bin/pilla-rpc-contracts.mjs`).
3. **Video va hujjat yuklash:** server imzolagan havola, fayl xeshini serverda hisoblash (DB-07, DB-10 shartnomalari).
4. **Veb ↔ AI ulanishi** (AI-01 HMAC shartnomasi).

Egasining qarori kerak bo'lganlar — 5-bo'lim.

## 13. Admin Professional Portfolio va PDF'ni rasm ko'rinishida ko'rsatish

**Holat:** talab qayd etilgan, kod yo'q, **BLOCKED (egasining qarorlari)**. Bu talab tasdiqlangan spetsifikatsiyada yo'q — yangi funksiya.

Batafsil topshiriq egasining boshqa sessiyasi yozgan [ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md](ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md) faylida. 2026-12-01 holatiga u **commit qilinmagan** — egasi saqlashni hal qiladi.

**Talablar** (egasining so'zlari bo'yicha):
- portfolio'dagi sertifikat, diplom va boshqa hujjatlar PDF belgisi emas, **hujjat rasmi** ko'rinishida;
- PDF yuklanganda sahifalaridan yuqori sifatli rasm avtomatik yaratiladi;
- asl PDF o'zgarmasdan saqlanadi;
- galereya ko'rinishi, kattalashtirib ko'rish, ko'p sahifali PDF sahifalab ko'rinadi;
- Admin asl PDF'ni yuklab oladi, almashtiradi va o'chiradi;
- hujjatlardan ma'lumot ajratiladi, lekin **hech narsa to'qilmaydi**;
- pasport ma'lumotlari berilmaydi va olinmaydi;
- Admin tasdiqlamaguncha hech narsa ommaga e'lon qilinmaydi.

**Tayyorlik:**
- Hujjatlar uchun yopiq papka repozitoriydan tashqarida: `/Users/macbook/Dev/PILLA-private/admin-portfolio/{originals,extracted}` (`700`). Hozircha bo'sh — egasi hujjatlarni yuboradi.
- Kompyuterda PDF vositalari (`pdftoppm`, `pdftotext`, `qpdf`) o'rnatilmagan. Claude PDF'ni o'qish vositasi bilan o'qiy oladi.
- Platformada sahifadan rasm yasash usuli (server tomonida yoki brauzerda pdf.js), saqlash joyi (DB-07/DB-10 ga o'xshash yopiq bucket) va ommaviy sahifa — egasining qarori bilan.

## 14. Claude Desktop ishni qanday davom ettiradi

1. `cd /Users/macbook/Dev/PILLA`. Tekshiruv:
   - `git status -sb && git log --oneline -5`;
   - `git fetch origin && git status -sb`;
   - oxirgi CI: https://github.com/shohruxshermirzayev/PILLA/actions?query=branch%3Adevelop
2. Bitta sessiya ishlaydi: `develop` da kichik commitlar → push → CI.
   - Agent worktree'lari va `pilla-*` skriptlari ixtiyoriy.
   - `.git/hooks/pre-push` va `reference-transaction` faqat `/Users/macbook/Dev/PILLA-wt/*` papkalariga ta'sir qiladi; asosiy papkada ular hech narsa qilmaydi.
3. **CI natijasi:**
   - hisobsiz GitHub API kvotasi umumiy IP sababli tez tugaydi;
   - Actions sahifasini o'qing yoki `/Users/macbook/Dev/PILLA-wt/_config/bin/pilla-ci-watch <commit>` ni ishlating — u veb-sahifadagi JSON'dan o'qiydi.
4. **Holat fayllari:** `PROGRESS.md`, `TASK_BOARD.md`, `PROJECT_STATUS.md`, `TEST-STATUS.md`, `BLOCKERS.md`, `docs/DECISIONS.md` — har bosqichdan keyin yangilanadi.
5. **WEB ishidan boshlash:** 12-bo'limning 1-bandi.
6. **Egasining qarori kerak bo'lsa:** `BLOCKERS.md` ga yoziladi va mustaqil ish davom etadi.
