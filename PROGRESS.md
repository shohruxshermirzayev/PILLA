# PILLA — ish holati

Bu fayl ishning joriy holatini saqlaydi: nima bajarilgan, nima qolgan va ish to'xtab qolsa qanday davom ettirish kerak. Har bir katta bosqichdan keyin yangilanadi va commit qilinadi.

**Oxirgi yangilanish:** 2026-11-30 · **Ish tarmog'i:** `develop` · **Ish tartibi:** egasining ko'rsatmasi D-44 ([docs/DECISIONS.md](docs/DECISIONS.md))

Yonidagi fayllar: [BLOCKERS.md](BLOCKERS.md) — egasining ishtiroki kerak bo'lgan to'siqlar · [TEST-STATUS.md](TEST-STATUS.md) — haqiqiy test natijalari · [docs/DECISIONS.md](docs/DECISIONS.md) — qarorlar · [docs/ROADMAP.md](docs/ROADMAP.md) — fazalar rejasi.

## 1. Ishni davom ettirish (yangi sessiya yoki uzilishdan keyin)

1. Shu faylni, [BLOCKERS.md](BLOCKERS.md) va [TEST-STATUS.md](TEST-STATUS.md) ni o'qing.
2. Holatni tekshiring:
   ```bash
   git status -sb && git log --oneline -8
   git fetch origin && git status -sb          # lokal va GitHub farqi
   ```
   Ishchi daraxtda commit qilinmagan o'zgarish bo'lsa: 3-bo'limdagi "Hozir bajarilayotgan ish" bilan solishtiring; tushunarsiz bo'lsa o'chirmang — avval `git diff` ni o'qing.
3. Oxirgi push yetib borganini tekshiring (takror push qilishdan oldin): `git ls-remote origin refs/heads/develop`.
4. Oxirgi CI natijasini ko'ring: https://github.com/shohruxshermirzayev/PILLA/actions?query=branch%3Adevelop
5. Tekshiruvlarni ishga tushiring (5-bo'lim). Yashil bo'lsa — 3-bo'limdagi keyingi vazifadan davom eting.
6. Internet uzilgan bo'lsa: lokal ishni davom ettiring va commit qiling; push va CI kutishni tarmoq tiklangach, ortib boruvchi oraliq bilan qayta urinib bajaring. Uzilish ishni tugatish uchun sabab emas.

## 2. Bajarilgan

| Bosqich | Mazmuni | Dalil |
|---|---|---|
| F0 | Monorepo, bosh sahifa (3 til), umumiy qoidalar, eski server va baza poydevori, CI | [docs/F0_FINAL_REPORT.md](docs/F0_FINAL_REPORT.md); teg `f0-final` |
| M0 | Orqaga qaytish tegi, o'chirishdan va test soni kamayishidan himoya, Supabase tekshiruvi | [docs/M0_REPORT.md](docs/M0_REPORT.md) |
| M1 | Supabase lokal va CI muhiti; sozlamalar haqiqiy so'rovlar bilan tekshiriladi | [docs/M1_REPORT.md](docs/M1_REPORT.md) |
| M2 | Hisob, ruxsatlar, audit sxemasi Supabase migratsiyalarida; 4 rol; API rollarining ortiqcha huquqlari olib tashlandi (K-11) | [docs/M2_REPORT.md](docs/M2_REPORT.md) |
| M3 | Ikki muhitda yuradigan test infratuzilmasi; paritet tekshiruvi | [docs/M3_REPORT.md](docs/M3_REPORT.md) |
| M4 | RLS siyosatlari, aniq huquqlar, rol testlari (baza darajasida va REST API orqali); Admin uchun TOTP bazada tekshiriladi | [docs/M4_REPORT.md](docs/M4_REPORT.md) |
| M5 | Next.js server qatlami: muhit tekshiruvi, Supabase mijozlari, `/api/health`; paritet to'liq | [docs/M5_REPORT.md](docs/M5_REPORT.md) |
| M6 | AI xizmati skeleti (FastAPI): provayder qatlami, shlyuz, `/ai/health`; kalit skaneri | [docs/M6_REPORT.md](docs/M6_REPORT.md) |

Migratsiya tarmoqlari (`migration/m0-prep` … `migration/m6-fastapi`) GitHub'da, birin-ketin bir-birining ustiga qurilgan; `develop` ularning oxirgisidan boshlangan. `main` tegilmagan.

## 3. Hozir bajarilayotgan va navbatdagi ishlar

Belgilar: ✅ bajarildi · 🔄 bajarilmoqda · ⏳ navbatda · ⛔ BLOCKED ([BLOCKERS.md](BLOCKERS.md)).

**Hozir bajarilayotgan ish:** parallel ishga tayyorgarlik (D-57–D-59, [docs/PARALLEL_AGENTS_PLAN.md](docs/PARALLEL_AGENTS_PLAN.md) 14-bo'lim). Vazifalar: [TASK_BOARD.md](TASK_BOARD.md) · agentlar: [AGENT_STATUS.md](AGENT_STATUS.md) · umumiy progress: [PROJECT_STATUS.md](PROJECT_STATUS.md). Parolni tiklash sahifasi — WEB-01.

| № | Vazifa | Holat |
|---|---|---|
| 1 | Holat fayllari va D-44 ni qayd etish | ✅ |
| 2 | M7: paritet hisoboti, lokal yo'riqnoma, eski yo'lni "eskirgan" deb belgilash | ✅ [docs/M7_PARITY_REPORT.md](docs/M7_PARITY_REPORT.md) |
| 3 | M8: eski kodni olib tashlash | ⛔ B-02 (alohida tasdiq) |
| 4 | Phase 1: `phase-1` tarmog'idagi tugallanmagan ishni (transliteratsiya, yangi ranglar) `develop` ga olib o'tish va yig'iladigan holatga keltirish | ✅ |
| 5 | Phase 1: 4 til (uz, uz-Cyrl, ru, en) | ✅ bosh sahifa; yangi sahifalar ham 4 tilda yoziladi. Kirill matnini mutaxassis ko'rishi kerak (B-14) |
| 6 | Phase 1: ro'yxatdan o'tish maydonlari va jadvallari (profil, muassasa, ariza ko'rib chiqish) | ✅ baza: [supabase/migrations/20261130120000_registration.sql](supabase/migrations/20261130120000_registration.sql); D-49, D-50 |
| 7 | Phase 1: ro'yxatdan o'tish, username bilan kirish, chiqish, seansni yangilash | ✅ server (D-51) va sahifalar (D-52), brauzer testlari bilan |
| 8 | Phase 1: Admin tasdig'i (ariza navbati, tasdiqlash, rad etish, ma'lumot so'rash), audit bilan | ✅ D-53 (`/{til}/admin`) |
| 9 | Phase 1: rol boshqaruvi, bloklash; "kamida bitta Admin" qoidasi | ✅ D-53 (`/{til}/admin/users`) |
| 10 | Phase 1: Admin va Expert uchun TOTP (qo'shish, kirishda tekshirish) | ✅ D-53 |
| 11 | Phase 1: parolni tiklash (lokal pochta tutqich bilan; haqiqiy email — ⛔ B-06) | ⏳ |
| 12 | Phase 1: xavfsizlik sarlavhalari, urinishlar chegarasi | ✅ urinishlar chegarasi (D-51), xavfsizlik sarlavhalari (D-54); ⏳ tiklash chegarasi (11-vazifa bilan) |
| 13 | Phase 2 va keyingilar | ⏳ [docs/ROADMAP.md](docs/ROADMAP.md) |

### Phase 1 kirish qismining loyihasi (D-45–D-48)

| Qadam | Mazmuni | Holat |
|---|---|---|
| 1 | Baza: `institutions`, profilga ro'yxat maydonlari, `registration_reviews`; funksiyalar: ariza yaratish (faqat server), arizani ko'rib chiqish, bloklash, rol berish va olish; RLS va huquqlar; testlar ikki muhitda | ✅ 250 test (jarayon ichidagi PostgreSQL) va 281 test (haqiqiy Supabase: haqiqiy Auth, TOTP, REST API, ikki ulanishli poyga testlari); 35 ta ataylab buzish tekshiruvi ([TEST-STATUS.md](TEST-STATUS.md)) |
| 2 | Server: username → Auth identifikatori, ro'yxatdan o'tish amali (maxfiy kalit bilan), kirish, chiqish, seansni `proxy.ts` da yangilash; testlar haqiqiy Supabase bilan | ✅ `apps/web/src/lib/auth/`, `proxy.ts`, `GET /api/auth/username-available`; birlik 194, yig'ilgan server 39, haqiqiy Supabase bilan 20 test; 30 ta ataylab buzish tekshiruvi. Server amallarining o'zi forma bilan 3-qadamda |
| 3 | Interfeys: ro'yxatdan o'tish, kirish, ariza holati, talaba bosh sahifasi; 4 til; brauzer testlari (Playwright) | ✅ D-52; brauzer testlari 30 ta (oqimlar, axe, 360 px). Rozilik bandi matni — ⛔ B-05 |
| 4 | Admin: arizalar navbati va qaror; foydalanuvchilar, rollar, bloklash; TOTP qo'shish va kirishda tekshirish | ✅ D-53; brauzer testlari bilan. Muassasalar ma'lumotnomasini tahrirlash — keyinroq |
| 5 | Parolni tiklash: Admin yaratgan bir martalik kod; email orqali (lokal pochta tutqich bilan) | ⏳ |
| 6 | Urinishlar chegarasi, xavfsizlik sarlavhalari, `security_events` | ✅ chegara va sarlavhalar (D-51, D-54); ⏳ `security_events` (yangi qurilma, shubhali faollik — AUTH-10) |
| 7 | Birinchi Adminni yaratish buyrug'i (D-48) | ✅ `pnpm --filter @pilla/web admin:create`; baza funksiyasi `bootstrap_admin` faqat faol Admin yo'q bo'lganda ishlaydi |

Phase 1 yakuni (ROADMAP): talaba ro'yxatdan o'tadi → Admin tasdiqlaydi → talaba kiradi va faqat o'z ma'lumotini ko'radi; 4 tilda; testlar CI'da haqiqiy Supabase ustida.

**Ro'yxatdan o'tishning butun zanjiri brauzerda ishlaydi:** talaba ro'yxatdan o'tadi → Admin (TOTP bilan) arizani ko'rib chiqadi → talaba kiradi va o'z sahifasini ko'radi. Qolgan: parolni tiklash, xavfsizlik sarlavhalari, muassasalar ma'lumotnomasini tahrirlash. Ro'yxatdan o'tish formasida shaxsiy ma'lumotlarga rozilik bandi yo'q — matn huquqshunosdan kutilmoqda (B-05); haqiqiy foydalanuvchilar uchun ochishdan oldin shart. Butun zanjir (hisob yaratish → ariza → Admin qarori → kirish → seansni yangilash → chiqish) haqiqiy Supabase'da sinalgan: baza funksiyalari REST API orqali, server kodi esa to'g'ridan-to'g'ri (`apps/web/tests/integration`).

Keyingi qadamlarda hisobga olinadigan narsalar:

- ✅ "Yetim" Auth hisobi (ariza yaratilmay qolgan) keyingi ro'yxatdan o'tishda aniqlanib o'chiriladi (D-51).
- Bloklashda baza darhol kirishni yopadi (har bir so'rovda holat tekshiriladi); server qo'shimcha ravishda Auth seanslarini ham tugatishi kerak.
- Muassasalar ma'lumotnomasini Admin tahrirlashi (qo'shish, arxivlash) 4-qadamda.
- Band telefon haqidagi javob telefon egasi platformada borligini oshkor qiladi — matn va urinishlar chegarasi 6-qadamda hal qilinadi.

## 4. Ish qoidalari (D-44 dan)

- Ish `develop` tarmog'ida, kichik va tushunarli commitlar bilan. `main` ga tegilmaydi.
- Force push, tarmoqni o'chirish, bazani tozalash va qaytarib bo'lmaydigan migratsiya — faqat egasining alohida tasdig'i bilan.
- Eski fayllar o'chirilmaydi (D-36); CI buni tekshiradi (`guard` ishi).
- Faqat haqiqatan ishlaydigan narsa "tayyor" deb belgilanadi; soxta (mock) narsa haqiqiy deb ko'rsatilmaydi; testlar o'chirilmaydi va zaiflashtirilmaydi.
- Push'dan oldin: kalit skaneri va `.env` fayllari yo'qligi tekshiriladi (repozitoriy ochiq).
- Egasini kutish kerak bo'lgan holatlar [BLOCKERS.md](BLOCKERS.md) ga yoziladi va boshqa mustaqil vazifaga o'tiladi.
- Jarayonlarni to'xtatishda faqat o'zim ishga tushirgan jarayon PID bo'yicha to'xtatiladi; nom bo'yicha (`pkill`) to'xtatilmaydi. (2026-11-30 da shunday buyruq egasining 3000-portdagi dev serverini ham to'xtatib qo'ygan; server qayta ishga tushirilgan.)
- Next.js 16 bitta papkada faqat bitta `next dev` ga ruxsat beradi: 3000-portda server ishlab turgan bo'lsa, tekshiruvlar o'sha serverda yoki yig'ilgan ilovada (`next start`, boshqa port) bajariladi.

## 5. Tekshiruvlar (har bir bosqichda)

```bash
pnpm install --frozen-lockfile
pnpm build && pnpm lint && pnpm typecheck
pnpm test && pnpm test:e2e                      # Docker kerak emas
pnpm --filter @pilla/api db:check
bash tools/ci/guard-deletions.sh f0-final        # eski fayllar o'chirilmagan
node tools/ci/scan-secrets.mjs                   # kalit yo'q

# AI xizmati (Python 3.12)
cd apps/ai && . .venv/bin/activate && ruff check . && ruff format --check . && pytest && cd ../..

# Haqiqiy Supabase bilan (Docker kerak; uzoq ishlar uchun kompyuter quvvatga ulangan bo'lsin).
# Testlar toza bazani talab qiladi: bazada profil bo'lsa avval `supabase db reset` (lokal ma'lumot o'chadi).
colima start && supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta
node tools/ci/supabase-stack-check.mjs
eval "$(supabase status -o env 2> /dev/null | sed 's/^/export /')"
SUPABASE_DB_URL="$DB_URL" SUPABASE_API_URL="$API_URL" SUPABASE_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" SUPABASE_SECRET_KEY="$SECRET_KEY" pnpm --filter @pilla/supabase test
bash tools/ci/web-health-check.sh
supabase stop --no-backup && colima stop
```

CI har bir push'da shularning hammasini bajaradi (7 ta ish).
