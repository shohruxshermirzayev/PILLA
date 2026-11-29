# F0 yakuniy holati — dalillar bilan

**Sana:** 2026-11-29 · **Tarmoq:** `f0-poydevor` · **Qoida (D-36):** Docker bilan tekshirilmagan ish "bajarildi" deb belgilanmaydi.

F0 — 1-versiya rejasidagi poydevor fazasi ([v1/18-yol-xaritasi.md](v1/18-yol-xaritasi.md)). 2-versiya bilan ba'zi qismlar eskirgan; ular "CONFLICTING" deb ko'rsatilgan va [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) bo'yicha almashtiriladi.

## 1. Xulosa

| Holat | Soni | Bandlar |
|---|---|---|
| VERIFIED | 7 | Repozitoriy va CI, kontent shablonlari, umumiy qoidalar, server skeleti, baza poydevori, tarjima tizimi (3 til), bosh sahifa |
| QISMAN VERIFIED | 1 | Docker compose: PostgreSQL va Redis CI'da ishga tushgan; MinIO ishlamaydi; lokal tekshirilmagan (5-bo'lim) |
| VERIFIED, lekin 2-versiyaga zid | 4 | Server (NestJS), baza (Drizzle), palitra, 3 til (uz-Cyrl yo'q) |
| NOT VERIFIED | 1 | Lokal Docker (Colima): virtual mashina tasviri yuklanmagan (5-bo'lim) |
| NOT IMPLEMENTED | 1 | 6 asosiy ekrandan 5 tasi |

## 2. Bandlar va dalillar

| Band | Holat | Dalil |
|---|---|---|
| Monorepo, yig'ish, lint, turlar | VERIFIED | [package.json](../package.json), [pnpm-workspace.yaml](../pnpm-workspace.yaml); `pnpm build`, `pnpm lint`, `pnpm typecheck` — chiqish kodi 0 (`e03019e`, 2026-11-29) |
| Avtomatik tekshiruv (CI) | VERIFIED | [ci.yml](../.github/workflows/ci.yml); muvaffaqiyatli runlar: [46254951584](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46254951584), [46253930402](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46253930402), [46253796396](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46253796396). Birinchi run ([46253547667](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46253547667)) CI sozlamasidagi xato bilan yiqilgan va `6cb848e` da tuzatilgan |
| Kontent shablonlari | VERIFIED | [content-templates/](../content-templates): 4 ta `.xlsx`, 1 ta `.docx`, [README](../content-templates/README.md); `pnpm templates` qayta yaratadi. Ochib ko'rilgan va skrinshot bilan tekshirilgan. 2-versiyaga qisman mos (audit C-08) |
| Umumiy qoidalar: telefon, username, o'zbek apostroflari, rollar | VERIFIED | [packages/shared/src](../packages/shared/src); 73 ta birlik testi o'tadi. Rollar 3 ta — 2-versiyaga zid (C-04) |
| Server skeleti va salomatlik manzili | VERIFIED, CONFLICTING | [apps/api/src/health](../apps/api/src/health); 4 birlik + 4 e2e test; haqiqiy jarayon sifatida ishga tushirilib `curl` bilan tekshirilgan (200, baza yo'q bo'lsa 503, parol oshkor bo'lmaydi). NestJS — 2-versiyaga zid (C-01) |
| Baza poydevori: 6 jadval, faqat qo'shiladigan audit | VERIFIED, CONFLICTING | [apps/api/drizzle](../apps/api/drizzle) (2 migratsiya); 42 ta test PGlite'da va CI'da haqiqiy PostgreSQL 18'da o'tadi; `drizzle-kit check` toza. Drizzle — 2-versiyaga zid (C-01, D-29) |
| Tarjima tizimi | VERIFIED, CONFLICTING | [apps/web/messages](../apps/web/messages) (uz, ru, en; 67 kalit), [i18n-check.mjs](../apps/web/scripts/i18n-check.mjs) yig'ishda ishlaydi. uz-Cyrl yo'q (C-05) |
| Bosh sahifa, 2 mavzu, mavzu va til almashtirgich | VERIFIED, CONFLICTING | [apps/web/src/app/[locale]/(site)](../apps/web/src/app/%5Blocale%5D/(site)); brauzerda tekshirilgan: 360 px da gorizontal toshish yo'q, telefonda barcha tugmalar ≥ 44 px, mavzu almashinuvi ishlaydi, shriftlarda `oʻ`/`gʻ` va kirill bor. Skrinshotlar: [v1/design/](v1/design). 1-versiya palitrasi va matni (C-06, C-07) |
| 6 asosiy ekran | NOT IMPLEMENTED (1/6) | Faqat bosh sahifa. Ro'yxatdan o'tish, boshqaruv paneli, dars sahifasi, yo'l sahifasi, Admin paneli — yo'q |
| Docker compose muhiti | **QISMAN VERIFIED** | [infra/docker/compose.dev.yml](../infra/docker/compose.dev.yml). **PostgreSQL 18 va Redis — VERIFIED (GitHub Actions'da):** `docker compose up --wait` bilan ishga tushgan, `pg_isready` va `PONG` javob bergan, migratsiyalar qo'llangan, 42 ta baza testi compose PostgreSQL'ida o'tgan (run [46266581710](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266581710)). **MinIO — ishlamaydi:** tasvir Docker Hub'da yo'q. **Lokal — NOT VERIFIED:** Docker serveri ishlamaydi (5-bo'lim) |
| Docker'siz mahalliy baza (`pnpm db:dev`) | VERIFIED | [dev-database.mjs](../apps/api/scripts/dev-database.mjs); migratsiya va server haqiqiy TCP ulanish orqali ishlagan (2026-11-29) |

## 3. Testlar (2026-11-29, `e03019e`, lokal)

| To'plam | Natija |
|---|---|
| `@pilla/shared` | 73/73 |
| `@pilla/api` birlik | 4/4 |
| `@pilla/api` baza va e2e (PGlite) | 42/42 |
| Xuddi shu 42 test `pg` drayveri orqali TCP serverda | 42/42 |
| CI: xuddi shu testlar haqiqiy PostgreSQL 18 serverida | O'tdi (yuqoridagi runlar) |

## 4. GitHub holati

| Narsa | Holat |
|---|---|
| `main` | Faqat 1-versiya hujjatlari (`ab905be`); D-36 bo'yicha hozircha birlashtirilmaydi |
| `f0-poydevor` | Ushbu hisobotdagi hamma narsa; pull request uchun tayyor |
| Lokal `phase-1` | To'xtatilgan, tugallanmagan ish (`2495f84`); yig'ilmaydi; yuklanmagan |

## 5. Docker muammosi

| | |
|---|---|
| Muammo | Kompyuterda Docker yo'q edi (2026-11-29 da tekshirilgan). Shu sababli compose fayli ishga tushirilmagan va lokal Supabase (2-versiya) ishlatib bo'lmaydi |
| Ta'siri | F0: compose bandi NOT VERIFIED. Migratsiya (M0) Docker'siz boshlanmaydi |
| Vaqtinchalik yechim | Baza testlari Docker'siz (PGlite) va CI'da haqiqiy PostgreSQL bilan tekshirilgan |
| Qilingan ish (2026-11-29) | Egasining so'rovi bilan Homebrew orqali o'rnatildi: **Colima 0.10.3, Docker CLI 29.10.1, Docker Compose 5.8.1**; keyinroq **Supabase CLI 3.4.0** (22 urinishda, davom ettirish bilan yuklandi; Homebrew sha256 tekshiruvi o'tdi) |
| Muvaffaqiyatsiz | Colima virtual mashina tasviri (317 MB) 12 daqiqa yuklangandan keyin uzildi ("unexpected EOF"). Supabase CLI (49 MB) yuklanishi ham uzildi ("HTTP/2 stream reset"). Sabab: internet tezligi ~49 KB/s va ulanish beqaror |
| Hozirgi holat | Colima virtual mashina tasviri (317 MB) fonda, davom ettirish bilan yuklanmoqda; tugagach sha512 tekshiriladi va `colima start --disk-image` bilan ishga tushiriladi. Docker serveri **ishlamayapti** |
| Statik tekshiruv | `docker-compose config`: compose fayli sintaktik to'g'ri; majburiy parollar berilmasa to'xtaydi |
| CI'da ishga tushirish (internetga bog'liq emas) | `.github/workflows/ci.yml` dagi `compose` ishi. 1-urinish ([46264036051](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46264036051)): `compose up` yiqildi. Tashxis ([46266338214](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266338214)): hech qaysi konteyner yaratilmagan → sabab MinIO tasviri. 3-urinish ([46266581710](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266581710)): PostgreSQL va Redis bilan **muvaffaqiyatli**, MinIO yo'qligi ogohlantirish sifatida qayd etilgan |
| Kerakli yuklash hajmi | Colima tasviri 317 MB + compose konteynerlari ~200 MB + Supabase konteynerlari ~2–3 GB. ~49 KB/s da bu 15 soatdan ortiq; tezroq internetda (masalan, 10 MB/s) 5–10 daqiqa |
| Yuklash hodisasi (Claude xatosi) | Birinchi davom ettirish skriptida curl'ning ichki `--retry` opsiyasi `-C -` bilan birga ishlatilgan; bu faylni eski joydan qayta yozib qisqartirdi (38,5 MB → 2,3 MB). Aniqlangach skript to'xtatildi va tuzatildi: qayta urinishni faqat tashqi sikl qiladi, fayl kichraysa skript to'xtaydi. Yo'qotilgan baytlarni kamaytirish uchun Homebrew'ning birinchi urinishidan qolgan 10,3 MB qismdan davom ettirildi. Yakuniy fayl Homebrew sha256 tekshiruvidan o'tadi |
| **Yangi topilma: MinIO** | `minio/minio:latest` tasviri (va `minio/minio` repozitoriysi) Docker Hub'da **mavjud emas** (2026-11-29, Docker Hub API: "object not found"). Shu sababli compose fayli yozilgan holida ishga tushmaydi: `docker compose up` birorta konteyner yaratmasdan yiqiladi. Buni statik tekshiruv aniqlay olmaydi; faqat CI'dagi haqiqiy ishga tushirish ko'rsatdi (run [46264036051](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46264036051), [46266338214](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266338214)) |

### O'rnatish bo'yicha ko'rsatma (Mac, Apple Silicon)

**Hozirgi kompyuterda** Colima va Docker CLI allaqachon o'rnatilgan. Tezroq internetga ulangach yetarli:

```bash
colima start --cpu 4 --memory 6 --disk 60
docker version              # "Server" qismi ko'rinishi kerak
brew install supabase/tap/supabase
```

**Variant A — Colima, noldan (grafik oynasiz, administrator paroli kerak emas):**

```bash
brew install colima docker docker-compose
brew install supabase/tap/supabase
colima start --cpu 4 --memory 8 --disk 60
docker version              # "Server" qismi ko'rinishi kerak
docker run --rm hello-world
supabase --version
```

Kompyuter qayta yoqilgandan keyin: `colima start`.

**Variant B — Docker Desktop:** https://www.docker.com/products/docker-desktop dan Apple Silicon versiyasini o'rnating, ilovani oching, litsenziya shartlarini qabul qiling. Keyin `docker version` va `brew install supabase/tap/supabase`.

**Variant C — OrbStack:** `brew install --cask orbstack`, ilovani bir marta oching. Keyin `docker version`.

### Docker o'rnatilgach F0 ni yakunlash uchun tekshiruv

```bash
cp .env.example .env
docker compose -f infra/docker/compose.dev.yml --env-file .env up -d
docker compose -f infra/docker/compose.dev.yml --env-file .env ps     # postgres va redis "healthy"
pnpm db:migrate
TEST_DATABASE_URL=postgresql://pilla:change-me-local-only@127.0.0.1:5432/pilla pnpm test:e2e
docker compose -f infra/docker/compose.dev.yml --env-file .env down
```

Natija shu hisobotga yoziladi; shundan keyingina compose bandi lokal ham VERIFIED bo'ladi. MinIO xizmati K-04 hal qilinmaguncha ishga tushmaydi ([M0_READINESS.md](M0_READINESS.md) §5).
