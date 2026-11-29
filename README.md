# PILLA

Pedagogika oliy ta'lim muassasalarining boshlang'ich ta'lim yo'nalishi talabalari uchun ta'lim va tadqiqot platformasi. Maqsadi: boshlang'ich ta'limda ona tili fanini o'qitish metodikasini takomillashtirish va natijani ilmiy jihatdan o'lchash.

**Holat:** Phase 1 (poydevor) boshlandi. Reja: [docs/ROADMAP.md](docs/ROADMAP.md). Loyiha haqida: [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md). Qarorlar: [docs/DECISIONS.md](docs/DECISIONS.md).

## Arxitektura (maqsad)

Next.js (interfeys va server amallari) · O'zbekistondagi serverda o'zimiz o'rnatgan Supabase (PostgreSQL + RLS, Auth, Storage, Realtime) · Python FastAPI (AI agentlar, RAG). Batafsil: [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md).

## Hozirgi tuzilish

```
apps/
  web/                 Next.js: bosh sahifa (uz, ru, en; yorug' va qorong'i mavzu)
  api/                 NestJS + Drizzle: 1-versiya baza poydevori (Phase 1 da supabase/ ga ko'chiriladi)
packages/
  shared/              Umumiy qoidalar: telefon, username, o'zbek matni, rollar
tools/
  content-templates/   Kontent shablonlarini yaratadigan skript
content-templates/     Mijoz to'ldiradigan Excel va Word shablonlari
infra/docker/          Mahalliy xizmatlar (sinovdan o'tmagan)
docs/                  Hujjatlar (2-versiya); docs/v1 — 1-versiya tarixi
```

## Talablar

| Vosita | Versiya | Izoh |
|---|---|---|
| Node.js | 22+ | `.node-version` da 24 |
| pnpm | `package.json` dagi `packageManager` | `corepack enable pnpm` (bir marta; `sudo` kerak bo'lishi mumkin) |
| Docker | OrbStack yoki Docker Desktop | Phase 1 dan majburiy: lokal Supabase |

## Boshlash (hozirgi holat)

```bash
corepack enable pnpm
pnpm install
pnpm build
pnpm dev                    # web: http://localhost:3000, api: http://localhost:4000/api/v1/health
pnpm test && pnpm test:e2e  # testlar Docker'siz ishlaydi
```

API'ni bazaga ulab ishga tushirish uchun Docker'siz mahalliy baza bor: `.env.example` ni `.env` ga nusxalang, izohdagi ikkinchi `DATABASE_URL` qatorini tanlang, so'ng alohida terminalda `pnpm db:dev`, keyin `pnpm db:migrate`. Bu 1-versiya poydevori uchun; Phase 1 da Supabase CLI bilan almashtiriladi.

## Buyruqlar

| Buyruq | Vazifa |
|---|---|
| `pnpm dev` | Ilovalarni kuzatuv rejimida ishga tushiradi |
| `pnpm build` | Hammasini yig'adi (veb yig'ish tarjima tekshiruvidan boshlanadi) |
| `pnpm test` | Birlik testlari |
| `pnpm test:e2e` | Baza va API testlari (jarayon ichidagi PostgreSQL) |
| `pnpm db:dev`, `pnpm db:generate`, `pnpm db:migrate` | 1-versiya mahalliy bazasi va migratsiyalari |
| `pnpm lint`, `pnpm typecheck` | Uslub va turlar |
| `pnpm templates` | Kontent shablonlarini qayta yaratadi |

## Avtomatik tekshiruv (CI)

`.github/workflows/ci.yml` har bir tarmoqqa har bir yuklashda: yig'ish, lint, turlar, birlik testlari, baza testlari (PGlite va haqiqiy PostgreSQL 18), sxema mosligi, server salomatligi. Baza testlarini lokal ravishda haqiqiy PostgreSQL ustida yuritish: `TEST_DATABASE_URL=postgresql://... pnpm test:e2e`.

## Qoidalar

- Repozitoriy **ochiq**: maxfiy kalit, haqiqiy foydalanuvchi ma'lumoti yoki talaba fayli hech qachon commit qilinmaydi. Kalitlar faqat serverdagi `.env` da.
- Tashqi telemetriya yo'q; ma'lumot O'zbekistondagi serverda.
- Interfeys matni barcha tillarga birga qo'shiladi.
- Ruxsat serverda va bazada (RLS) tekshiriladi.
- Ish tugallangan hisoblanishi uchun [docs/QA_TEST_PLAN.md](docs/QA_TEST_PLAN.md) §4 dagi mezonlar bajariladi.
