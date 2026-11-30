# PILLA

Pedagogika oliy ta'lim muassasalarining boshlang'ich ta'lim yo'nalishi talabalari uchun ta'lim va tadqiqot platformasi. Maqsadi: boshlang'ich ta'limda ona tili fanini o'qitish metodikasini takomillashtirish.

**Holat:** poydevor tayyor (migratsiya M0–M7); ro'yxatdan o'tish, kirish, Admin tasdig'i va ikki bosqichli kirish ishlaydi (Phase 1). O'quv modullari hali qurilmagan; platforma haqiqiy foydalanuvchilar uchun hali ochilmagan.

| Nima | Qayerda |
|---|---|
| Hozir nima bajarilmoqda, nima qolgan, ishni qanday davom ettirish | [PROGRESS.md](PROGRESS.md) |
| Umumiy holat hisoboti (2026-11-30) | [docs/STATUS_REPORT_2026-11-30.md](docs/STATUS_REPORT_2026-11-30.md) |
| Egasining ishtiroki kerak bo'lgan to'siqlar | [BLOCKERS.md](BLOCKERS.md) |
| Haqiqiy test natijalari | [TEST-STATUS.md](TEST-STATUS.md) |
| Qarorlar | [docs/DECISIONS.md](docs/DECISIONS.md) |
| Fazalar rejasi | [docs/ROADMAP.md](docs/ROADMAP.md) |
| Loyiha haqida | [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) |

## Arxitektura

Next.js (interfeys va server tomoni biznes amallari) · O'zbekistondagi serverda o'zimiz o'rnatgan Supabase (PostgreSQL + RLS, Auth, Storage, Realtime) · Python FastAPI (AI agentlar, RAG). Batafsil: [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md).

## Tuzilish

```
apps/
  web/                 Next.js: interfeys va server qatlami (/api/health)
  ai/                  Python FastAPI: AI xizmati skeleti (provayder qatlami, /ai/health)
  api/                 ESKIRGAN: 1-versiya serveri (NestJS + Drizzle). Saqlanadi; olib tashlash alohida tasdiq bilan
packages/
  shared/              Umumiy qoidalar: telefon, username, o'zbek matni, rollar (accessV2)
supabase/              Baza sxemasi: sozlama, SQL migratsiyalar, baza va rol testlari
tools/
  ci/                  CI skriptlari: himoyalar, tekshiruvlar, kalit skaneri
  content-templates/   Kontent shablonlarini yaratadigan skript
content-templates/     Mijoz to'ldiradigan Excel va Word shablonlari
infra/docker/          ESKIRGAN: 1-versiya lokal xizmatlari
docs/                  Hujjatlar (2-versiya); docs/v1 — 1-versiya tarixi
```

## Talablar

| Vosita | Versiya | Izoh |
|---|---|---|
| Node.js | 22+ | `.node-version` da 24 |
| pnpm | `package.json` dagi `packageManager` | `corepack enable pnpm` (bir marta) |
| Docker | Colima, OrbStack yoki Docker Desktop | Lokal Supabase uchun. Docker'siz ham ko'p ish qilsa bo'ladi (pastga qarang) |
| Supabase CLI | 3.4.0 | CI'dagi bilan bir xil. `supabase telemetry disable` (bir marta) |
| Python | 3.12 | Faqat AI xizmati uchun |

## Boshlash

```bash
corepack enable pnpm
pnpm install
pnpm build
pnpm test && pnpm test:e2e      # Docker kerak emas
```

### Veb-ilova, Supabase'siz

Ochiq sahifalar ustida ishlash uchun yetarli. Salomatlik manzili bu holatda 503 qaytaradi.

```bash
pnpm --filter @pilla/web dev    # http://localhost:3000
```

### Veb-ilova, lokal Supabase bilan

```bash
colima start                    # yoki boshqa Docker
supabase start                  # birinchi marta tasvirlarni yuklaydi; migratsiyalarni qo'llaydi

# Veb-server sozlamasi: lokal manzil, ochiq va maxfiy kalit (fayl repozitoriyga qo'shilmaydi).
# Maxfiy kalit ro'yxatdan o'tish va kirish uchun kerak; bu kalit faqat shu lokal to'plamniki.
supabase status -o env 2> /dev/null \
  | sed -n -e 's/^API_URL=/SUPABASE_URL=/p' -e 's/^PUBLISHABLE_KEY=/SUPABASE_PUBLISHABLE_KEY=/p' \
           -e 's/^SECRET_KEY=/SUPABASE_SECRET_KEY=/p' \
  > apps/web/.env.local

pnpm --filter @pilla/web dev    # http://localhost:3000/api/health → 200
```

Manzillar, baza testlari va qoidalar: [supabase/README.md](supabase/README.md).

Birinchi Admin hisobi (bir marta; tizimda faol Admin bo'lmasa ishlaydi, D-48):

```bash
pnpm --filter @pilla/web admin:create   # foydalanuvchi nomi, ism, familiya, telefon va parol so'raladi
```

Admin kirgach ikki bosqichli kirishni (TOTP) sozlaydi: busiz Admin huquqlari ishlamaydi.

### AI xizmati

```bash
cd apps/ai
python3.12 -m venv .venv && . .venv/bin/activate
pip install --no-deps -r requirements-lock.txt
pytest
PYTHONPATH=src python -m pilla_ai     # http://127.0.0.1:8000/ai/health
```

Kalitsiz ishga tushadi, lekin AI so'rovlariga tayyor emas. Batafsil: [apps/ai/README.md](apps/ai/README.md).

## Buyruqlar

| Buyruq | Vazifa |
|---|---|
| `pnpm build` | Hammasini yig'adi (veb yig'ish tarjima tekshiruvidan boshlanadi) |
| `pnpm lint`, `pnpm typecheck` | Uslub va turlar |
| `pnpm test` | Birlik testlari va baza testlari (jarayon ichidagi PostgreSQL) |
| `pnpm test:e2e` | Yig'ilgan veb-server testlari; eski server testlari |
| `pnpm --filter @pilla/supabase test` | Baza va rol testlari; `SUPABASE_DB_URL` berilsa haqiqiy Supabase'da |
| `node tools/ci/supabase-stack-check.mjs` | Lokal Supabase sozlamalari amal qilishini tekshiradi |
| `bash tools/ci/web-health-check.sh` | Veb-server va Supabase birga: butun zanjir |
| `node tools/ci/scan-secrets.mjs` | Fayllarda maxfiy kalit yo'qligini tekshiradi |
| `pnpm templates` | Kontent shablonlarini qayta yaratadi |

To'liq tekshiruvlar ro'yxati: [PROGRESS.md](PROGRESS.md) §5.

## Avtomatik tekshiruv (CI)

`.github/workflows/ci.yml` har bir tarmoqqa har bir yuklashda 7 ta ishni bajaradi: yig'ish, lint, turlar va testlar; eski tizim testlari PostgreSQL 18 va Docker Compose'da; Supabase lokal muhiti (sozlamalar, baza va rol testlari, veb-server bilan butun zanjir); Supabase PostgreSQL tekshiruvi; AI xizmati; himoyalar (eski fayllar o'chirilmagan, test soni kamaymagan, eski testlarning yangi tizimdagi o'rni, maxfiy kalit yo'q).

## Eskirgan yo'l (1-versiya)

`apps/api` (NestJS + Drizzle), `infra/docker/compose.dev.yml` va `pnpm db:dev`, `pnpm db:generate`, `pnpm db:migrate` buyruqlari 1-versiyaga tegishli. Ular **ishlaydi va CI'da tekshiriladi**, lekin yangi ish ularga qo'shilmaydi. Yangi tizim ularning har bir vazifasini bajaradi: [docs/M7_PARITY_REPORT.md](docs/M7_PARITY_REPORT.md). Olib tashlash egasining alohida tasdig'i bilan ([BLOCKERS.md](BLOCKERS.md) B-02).

`pnpm dev` barcha ilovalarni, jumladan eski serverni ham ishga tushiradi; yangi ish uchun `pnpm --filter @pilla/web dev` ishlating.

## Qoidalar

- Repozitoriy **ochiq**: maxfiy kalit, haqiqiy foydalanuvchi ma'lumoti yoki talaba fayli hech qachon commit qilinmaydi. Kalitlar faqat server muhitida.
- Tashqi telemetriya yo'q; ma'lumot O'zbekistondagi serverda.
- Interfeys matni barcha tillarga birga qo'shiladi.
- Ruxsat serverda va bazada (RLS) tekshiriladi.
- Faqat haqiqatan ishlaydigan va testdan o'tgan narsa "tayyor" deb belgilanadi.
- Ish tugallangan hisoblanishi uchun [docs/QA_TEST_PLAN.md](docs/QA_TEST_PLAN.md) §4 dagi mezonlar bajariladi.
