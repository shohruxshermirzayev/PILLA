# PILLA — `main` ga jamlash tartibi va serverga joylash rejasi (2026-12-11)

Kim uchun: loyiha egasi va serverni o'rnatadigan IT mutaxassis.

Holat belgilari: **DONE** — bajarilgan va tekshirilgan; **NOT DONE** — bajarilmagan (sababi yozilgan).
Faqat lokalda bajarilgan ish "GitHub'ga yuklangan" yoki "serverga joylangan" deb hisoblanmaydi.

## 1. Ish tartibi (egasining 2026-12-11 ko'rsatmasi)

1. Har bir yangi vazifa uchun `origin/main` dan alohida branch ochiladi.
2. Ish tugagach: build, lint, typecheck va testlar o'tadi, keyin GitHub CI yashil bo'ladi.
3. Faqat shundan keyin branch `main` ga birlashtiriladi va `main` GitHub'ga push qilinadi.
4. Quyidagilar `main` ga **qo'shilmaydi**:
   * tasdiqlanmagan ish;
   * testdan o'tmagan yoki xatoli kod;
   * xavfsizlik muammosi bor kod.
5. `.env`, API kalitlari, parollar va boshqa sirlar GitHub'ga yuborilmaydi. Repozitoriy **ochiq** (public).
   Har bir push oldidan `origin/main` sirlarga tekshiriladi (§3).
6. `AI_PRIMARY_PROVIDER=ollama` saqlanadi. 9 ta mentor prompti Expert tasdig'isiz Gemini'ga o'tkazilmaydi.
7. Production bazasiga migratsiya va production deploy faqat egasining alohida ruxsati bilan bajariladi.
   Har doim avval zaxira olinadi.

Bu tartib `BLOCKERS.md` dagi B-03 ni ("`main` ga tegilmaydi") almashtiradi.

## 2. Branchlar tekshiruvi (2026-12-11, `origin/main` = `1050016`)

Tekshirish usuli: har bir lokal va GitHub branchi uchun `git rev-list --count origin/main..<branch>`, ya'ni
`main` da yo'q commitlar soni hisoblandi.

| Guruh | Soni | Qaror |
|---|---|---|
| To'liq `main` ichida (qo'shilmagan commit yo'q) | 118 | Birlashtirish shart emas |
| `docs/user-guides` (lokal, 3 commit) | 1 | Birlashtirilmaydi. Uning 6 ta fayli `main` da **aynan bir xil** (`git diff` bo'sh): mazmuni allaqachon `main` da |
| `phase-1` (lokal, 1 commit, "TUGALLANMAGAN, yig'ilmaydi") | 1 | Birlashtirilmaydi: tugallanmagan, build buziladi |
| `wip/web-02` (lokal, 1 commit, "tugallanmagan ish zaxirasi") | 1 | Birlashtirilmaydi: tugallanmagan |
| Dependabot (GitHub, har biri 1 commit) | 14 | Hozircha birlashtirilmaydi (pastda) |

**Dependabot branchlari.** CI natijasini ko'rib bo'lmadi: autentifikatsiyasiz GitHub API soatiga 60 so'rov
chegarasiga yetdi, `gh` CLI o'rnatilmagan. Tavsiya:

| Branch | Turi | Tavsiya |
|---|---|---|
| `pip/apps/ai/fastapi-0.165.2`, `pip/apps/ai/httpcore2-2.18.0` | patch | CI yashil bo'lsa — birlashtirish |
| `pip/apps/ai/anthropic-2.17.0`, `pip/apps/ai/opentelemetry-api-1.46.1` | minor | CI yashil bo'lsa — birlashtirish |
| `npm_and_yarn/minor-and-patch-…` (14 paket) | minor/patch | CI yashil bo'lsa va lokal build o'tsa — birlashtirish |
| `typescript-7.0.2`, `eslint-10.16.0`, `vitest-5.1.2`, `types/node-26.6.11` | **major** | Alohida vazifa: lokal build, typecheck va testlar bilan tekshirish. Ko'r-ko'rona birlashtirilmaydi |
| `actions/checkout-7`, `setup-node-7`, `setup-python-7`, `upload-artifact-7` | **major** (CI) | CI yashil bo'lsa — birlashtirish. Ular faqat CI ni o'zgartiradi |

Ikkinchi worktree `PILLA-KOORDINATOR` (`feat/guide-videos`): branch `main` da bor, saqlanmagan o'zgarish yo'q.

## 3. Sirlar tekshiruvi (`origin/main`)

* Kalitga o'xshash qatorlar (Google `AQ.`/`AIza`, Anthropic, OpenAI, GitHub token, private key) qidirildi. Faqat
  `apps/ai/tests/test_gemini_free.py` dagi soxta sinov kaliti `AIza-FAQAT-SINOV-UCHUN-…` topildi.
* JWT ko'rinishidagi satrlar: yo'q.
* Kuzatilayotgan `.env` fayllar: faqat `.env.example`, qiymatlari bo'sh.
* Egasining Gemini kalitlari Git tarixida (`git log --all -S`): yo'q.

Lokal Gemini kaliti faqat `apps/ai/.env` da turadi. Bu fayl `.gitignore` bilan yopilgan (`git check-ignore` tasdiqladi).

## 4. Serverda `GEMINI_API_KEY` ni xavfsiz sozlash

Batafsil: [AI-GEMINI-FREE.md](AI-GEMINI-FREE.md). Qisqa tartib:

1. Kalit faqat serverdagi `/opt/pilla/.env.production` faylida turadi:
   * egasi `root` yoki joylovchi foydalanuvchi;
   * huquqi `chmod 600`;
   * repozitoriy papkasidan tashqarida.
2. Faylni tahrirlashda kalitni terminal tarixiga yozmang. `nano`/`vim` bilan kiriting, `echo KEY=... >>` ishlatmang.
3. Kalit faqat `ai` konteyneriga beriladi (`compose.yml`: `GEMINI_API_KEY: ${GEMINI_API_KEY:-}`). `web` uni ko'rmaydi.
4. Tekshirish: `dc exec ai python -c "import os;print(bool(os.environ.get('GEMINI_API_KEY')))"` → `True`.
   Qiymatni ekranga chiqarmang.
5. Kalit chatda, tiketda yoki skrinshotda ko'rinib qolgan bo'lsa, Google AI Studio'da uni o'chirib, yangisini yarating.
   **Eslatma:** 2026-12-11 dagi kalit chatda ochiq yozilgan — serverga qo'yishdan oldin yangilash tavsiya etiladi.

**Muhim: serverda hozir mentor ishlamaydi** — na Gemini, na Ollama bilan:

* `infra/production/compose.yml` da `AI_ALLOW_DRAFT_PROMPTS: "false"` qat'iy yozilgan. 9 ta promptning hammasi
  qoralama, shuning uchun har bir agent `PromptNotApproved` qaytaradi (2026-12-11 da tekshirildi).
* Production compose'da Ollama xizmati **yo'q**. `qwen3.5:9b` modeli 7.6 GB. Minimal server (8 GB RAM, §2 runbook)
  uni boshqa xizmatlar bilan birga ko'tara olmaydi.
* Shuning uchun serverda `AI_PRIMARY_PROVIDER` **bo'sh** qoldiriladi. AI xizmati ishga tushadi, lekin
  `ready: false` bo'ladi va mentor "hozir javob bera olmadi" deydi. Bu ataylab qilingan holat.
* Mentorni serverda yoqish uchun ikki yo'l bor:
  * Expert 9 ta promptni tasdiqlaydi → `approved` → Gemini Free.
  * Yoki: Ollama uchun alohida GPU/RAM'li server yoki konteyner (egasining qarori, resurs kerak).

`AI_PRIMARY_PROVIDER=ollama` hozir faqat lokal ishlab chiqish muhitida ishlatiladi (`apps/ai/.env`).

## 5. Serverga joylash talablari — tayyorlik tekshiruvi

| Talab | Repozitoriyda tayyor | Serverda | Izoh |
|---|---|---|---|
| Docker (Engine + Compose plagini) | DONE: `infra/production/compose.yml`, Dockerfile'lar | NOT DONE | Server yo'q (B-04) |
| Web/API (Next.js standalone, `/api/health`) | DONE | NOT DONE | Ishga tushganda `deploy-check` sozlamani tekshiradi |
| AI xizmati (`ai`, faqat Gemini Free) | DONE | NOT DONE | Mentor promptlar tasdiqlanmaguncha `ready: false` (§4) |
| Supabase (db, auth, rest, storage, gateway) | DONE: 60 ta migratsiya, `tools/deploy/migrate.sh` | NOT DONE | Supabase bulutidan emas, o'z serverda |
| Domen (DNS `A`/`AAAA`) | — | NOT DONE | B-12: domen sotib olinmagan |
| SSL (Caddy + Let's Encrypt avtomatik) | DONE: `infra/production/Caddyfile` | NOT DONE | Domensiz sertifikat olinmaydi |
| Zaxira (shifrlangan, serverdan tashqarida) | DONE: [BACKUP.md](BACKUP.md), `backup` profili | NOT DONE | Tashqi saqlash joyi tanlanmagan |
| Email (Gmail SMTP App Password) | DONE: [EMAIL-GMAIL.md](EMAIL-GMAIL.md) | NOT DONE | B-06 |
| Huquqiy: ma'lumot joylashuvi, AI'ga uzatish | — | NOT DONE | B-05: server mamlakatini tanlashdan oldin |

Lokal tekshiruv natijasi (2026-12-07, Docker/colima): [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §7.

## 6. `main` yangilangandan keyin serverni yangilash rejasi

Bu reja server paydo bo'lgandan keyin bajariladi. Har bir qadamda to'xtash nuqtasi bor.

1. **Versiyani belgilash.** `main` dagi CI yashil commit uchun teg qo'yiladi, masalan `v2026.12.11`. Serverga faqat
   teg joylanadi.
2. **Zaxira (majburiy).**
   ```bash
   dc --profile ops run --rm backup
   ```
   Zaxira fayli serverdan tashqariga yetib borganini tekshiring ([BACKUP.md](BACKUP.md)).
3. **Kodni olish va yig'ish.**
   ```bash
   cd /opt/pilla && git fetch --tags && git checkout v2026.12.11
   export PILLA_VERSION=$(git rev-parse --short HEAD)
   dc build web ai
   ```
4. **Migratsiyalarni tekshirish (faqat ro'yxat, bazaga yozmaydi).**
   ```bash
   dc --profile ops run --rm migrate
   ```
   Yangi migratsiya bo'lsa — **TO'XTASH**: ro'yxat egasiga yuboriladi. Har bir migratsiya
   `supabase/migrations/` da o'qiladi: qaytarib bo'lmaydigan amal (`drop`, ustun o'chirish) bormi?
5. **Egasining ruxsati bilan** migratsiyani qo'llash:
   ```bash
   dc --profile ops run --rm migrate --apply
   ```
6. **Ishga tushirish.**
   ```bash
   dc up -d web ai
   dc ps                                  # hammasi (healthy)
   dc logs web | grep deploy_check        # [error] yo'q
   curl -fsS https://<domen>/api/health   # "database":"up"
   ```
7. **Qaytarish (rollback).** Kod uchun: `PILLA_VERSION=<oldingi> dc up -d web ai`. Migratsiyadan keyin sxema mos
   kelmasa, bazani 2-qadamdagi zaxiradan tiklash kerak bo'ladi ([DISASTER-RECOVERY.md](DISASTER-RECOVERY.md)).

## 7. Qolgan ishlar va kim hal qiladi

| Ish | Kim | Bog'liq |
|---|---|---|
| Server sotib olish yoki universitet serveri (4 vCPU, 8 GB RAM, 80 GB SSD) | Egasi | B-04 |
| Domen sotib olish va DNS yozuvi | Egasi | B-12 |
| 9 ta mentor promptini Expert tasdiqlashi | Expert / egasi | §4 |
| Gemini kalitini yangilash (chatda ochiq yozilgan) | Egasi | §4 |
| Dependabot CI natijalarini ko'rish va patch/minor'larni birlashtirish | Claude (GitHub tokeni yoki `gh` bo'lsa) | §2 |
| Major yangilanishlar (TypeScript 7, ESLint 10, Vitest 5, @types/node 26) | Claude, alohida vazifa | §2 |
| `main` uchun GitHub himoya qoidasi (CI yashil bo'lmasa merge yo'q) | Egasi | B-13 |
| Huquqshunos xulosasi | Egasi | B-05 |
