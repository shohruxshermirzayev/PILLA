# F0 yakuniy holati — dalillar bilan

**Sana:** 2026-11-29, yangilangan 2026-11-30 · **Tarmoq:** `f0-poydevor` · **Qoida (D-36):** Docker bilan tekshirilmagan ish "bajarildi" deb belgilanmaydi.

F0 — 1-versiya rejasidagi poydevor fazasi ([v1/18-yol-xaritasi.md](v1/18-yol-xaritasi.md)). 2-versiya bilan ba'zi qismlar eskirgan; ular "CONFLICTING" deb ko'rsatilgan va [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) bo'yicha almashtiriladi.

## 1. Xulosa

| Holat | Soni | Bandlar |
|---|---|---|
| VERIFIED | 7 | Repozitoriy va CI, kontent shablonlari, umumiy qoidalar, server skeleti, baza poydevori, tarjima tizimi (3 til), bosh sahifa |
| QISMAN VERIFIED | 1 | Docker compose: PostgreSQL va Redis CI'da ham, lokal ham ishga tushgan; testlar ikkalasida 42/42 (lokal Docker'da K-07 tuzatilgandan keyin, 5a-bo'lim). MinIO ishlamaydi (K-04) — shu sababli band to'liq VERIFIED emas |
| VERIFIED, lekin 2-versiyaga zid | 4 | Server (NestJS), baza (Drizzle), palitra, 3 til (uz-Cyrl yo'q) |
| NOT VERIFIED | 0 | — (lokal Docker 2026-11-29 da ishga tushirildi, 5-bo'lim) |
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
| Docker compose muhiti | **QISMAN VERIFIED** | [infra/docker/compose.dev.yml](../infra/docker/compose.dev.yml). **PostgreSQL 18 va Redis — VERIFIED (CI'da va lokal):** `up --wait` bilan ishga tushgan, `pg_isready` va `PONG` javob bergan, migratsiyalar ikki marta qo'llangan. **Testlar:** CI'da compose PostgreSQL'ida 42/42 (run [46266581710](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266581710), [46277478418](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46277478418)); lokal Colima'da tuzatishdan oldin 41/42 (K-07), tuzatishdan keyin **42/42** (`a8121e0`, 5a-bo'lim). **MinIO — ishlamaydi:** tasvir Docker Hub'da yo'q (K-04) |
| Docker'siz mahalliy baza (`pnpm db:dev`) | VERIFIED | [dev-database.mjs](../apps/api/scripts/dev-database.mjs); migratsiya va server haqiqiy TCP ulanish orqali ishlagan (2026-11-29) |

## 3. Testlar (2026-11-29, `e03019e`, lokal)

| To'plam | Natija |
|---|---|
| `@pilla/shared` | 73/73 |
| `@pilla/api` birlik | 4/4 |
| `@pilla/api` baza va e2e (PGlite) | 42/42 |
| Xuddi shu 42 test `pg` drayveri orqali TCP serverda | 42/42 |
| CI: xuddi shu testlar haqiqiy PostgreSQL 18 serverida | O'tdi (yuqoridagi runlar) |
| CI: xuddi shu testlar compose PostgreSQL'ida (`9802686`) | 42/42 (run [46277478418](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46277478418)) |
| Lokal Docker (Colima), compose PostgreSQL 18.7 (`9802686`, 2026-11-29) | **41/42** — `updated_at` testi yiqiladi (K-07, 5a-bo'lim) |
| Xuddi shu, K-07 tuzatilgandan keyin (`a8121e0`, 2026-11-30) | **42/42**; shuningdek build, lint, typecheck, 73 + 4 birlik testi, PGlite'da 42/42 |
| Xuddi shu, `updated_at` vaqtinchalik baza soatiga o'tkazilganda (commit qilinmagan tajriba) | 42/42 (3 marta) |
| Lokal Supabase PostgreSQL 17.12, sof SQL `uuidv7()` bilan (2026-11-30, [M0_READINESS.md](M0_READINESS.md) §1a) | 41/42 (xuddi shu test); tajriba tuzatishi bilan 42/42 |

## 4. GitHub holati

| Narsa | Holat |
|---|---|
| `main` | Faqat 1-versiya hujjatlari (`ab905be`); D-36 bo'yicha hozircha birlashtirilmaydi |
| `f0-poydevor` | Ushbu hisobotdagi hamma narsa; pull request uchun tayyor |
| `f0-final` tegi | `f0-poydevor` ning `600bc76` commiti: migratsiyadan oldingi orqaga qaytish nuqtasi (D-40). O'chirilmaydi va ko'chirilmaydi |
| `migration/m0-prep` | M0: himoya tekshiruvlari va Supabase tekshiruvi ([M0_REPORT.md](M0_REPORT.md)) |
| Lokal `phase-1` | To'xtatilgan, tugallanmagan ish (`2495f84`); yig'ilmaydi; yuklanmagan |

## 5. Docker muammosi

| | |
|---|---|
| Muammo | Kompyuterda Docker yo'q edi (2026-11-29 da tekshirilgan). Shu sababli compose fayli ishga tushirilmagan va lokal Supabase (2-versiya) ishlatib bo'lmaydi |
| Ta'siri | 2026-11-29 kechgacha: compose bandi NOT VERIFIED edi va lokal Supabase ishlatib bo'lmas edi. Hal qilindi (quyidagi "Hozirgi holat") |
| Vaqtinchalik yechim | Baza testlari Docker'siz (PGlite) va CI'da haqiqiy PostgreSQL bilan tekshirilgan |
| Qilingan ish (2026-11-29) | Egasining so'rovi bilan Homebrew orqali o'rnatildi: **Colima 0.10.3, Docker CLI 29.10.1, Docker Compose 5.8.1**; keyinroq **Supabase CLI 3.4.0** (22 urinishda, davom ettirish bilan yuklandi; Homebrew sha256 tekshiruvi o'tdi) |
| Muvaffaqiyatsiz | Colima virtual mashina tasviri (317 MB) 12 daqiqa yuklangandan keyin uzildi ("unexpected EOF"). Supabase CLI (49 MB) yuklanishi ham uzildi ("HTTP/2 stream reset"). Sabab: internet tezligi ~49 KB/s va ulanish beqaror |
| Hozirgi holat (2026-11-30) | Docker serveri **ishlaydi**. Colima virtual mashina tasviri (332 354 401 bayt) uzilishlardan keyin qayta boshlanmasdan, davom ettirish bilan yuklandi; sha512 mos keldi. `colima start --cpu 4 --memory 8 --disk 60 --disk-image <fayl>` → Docker serveri 29.5.2, Ubuntu 24.04.4, macOS Virtualization.Framework. Tasvirning doimiy nusxasi `~/.colima/images/` da. Uzilishlarga chidamlilik uchun Docker'da `max-download-attempts: 50` sozlangan (`~/.colima/default/colima.yaml`; eski nusxasi `colima.yaml.bak`) |
| Lokal ishga tushirish (2026-11-29) | Compose fayli o'zgarishsiz, PostgreSQL va Redis bilan ishga tushirildi; natijalar 5a-bo'limda |
| Uyqu hodisasi (2026-11-30) | Kompyuter batareyada ishlayotganda uyquga ketdi va shu paytdagi bitta `supabase db start` urinishi `HealthCheckTimeoutError` bilan yiqildi (macOS uyqu jurnali bilan tasdiqlangan). `caffeinate -i` bilan qayta urinish 5 soniyada muvaffaqiyatli o'tdi. Xulosa: uzoq Docker ishlari paytida kompyuter quvvat manbaiga ulangan bo'lishi kerak (K-10) |
| Statik tekshiruv | `docker-compose config`: compose fayli sintaktik to'g'ri; majburiy parollar berilmasa to'xtaydi |
| CI'da ishga tushirish (internetga bog'liq emas) | `.github/workflows/ci.yml` dagi `compose` ishi. 1-urinish ([46264036051](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46264036051)): `compose up` yiqildi. Tashxis ([46266338214](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266338214)): hech qaysi konteyner yaratilmagan → sabab MinIO tasviri. 3-urinish ([46266581710](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266581710)): PostgreSQL va Redis bilan **muvaffaqiyatli**, MinIO yo'qligi ogohlantirish sifatida qayd etilgan |
| Yuklangan hajm (haqiqatda) | Colima tasviri 317 MB; `postgres:18-alpine` 426 MB va `redis:7-alpine` 59 MB (Docker ko'rsatgan hajm); Supabase'ning `db start` uchun kerakli 4 ta tasviri. Docker keshida jami 4,19 GB. To'liq `supabase start` uchun yana ~10 ta tasvir kerak — ular yuklanmagan |
| Yuklash hodisasi (Claude xatosi) | Birinchi davom ettirish skriptida curl'ning ichki `--retry` opsiyasi `-C -` bilan birga ishlatilgan; bu faylni eski joydan qayta yozib qisqartirdi (38,5 MB → 2,3 MB). Aniqlangach skript to'xtatildi va tuzatildi: qayta urinishni faqat tashqi sikl qiladi, fayl kichraysa skript to'xtaydi. Yo'qotilgan baytlarni kamaytirish uchun Homebrew'ning birinchi urinishidan qolgan 10,3 MB qismdan davom ettirildi. Yakuniy fayl Homebrew sha256 tekshiruvidan o'tadi |
| **Yangi topilma: MinIO** | `minio/minio:latest` tasviri (va `minio/minio` repozitoriysi) Docker Hub'da **mavjud emas** (2026-11-29, Docker Hub API: "object not found"). Shu sababli compose fayli yozilgan holida ishga tushmaydi: `docker compose up` birorta konteyner yaratmasdan yiqiladi. Buni statik tekshiruv aniqlay olmaydi; faqat CI'dagi haqiqiy ishga tushirish ko'rsatdi (run [46264036051](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46264036051), [46266338214](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266338214)) |

### O'rnatish bo'yicha ko'rsatma (Mac, Apple Silicon)

**Hozirgi kompyuterda** hammasi o'rnatilgan va virtual mashina yaratilgan. Kompyuter qayta yoqilgandan keyin yetarli:

```bash
colima start
docker version              # "Server" qismi ko'rinishi kerak
supabase --version          # 3.4.0
```

Eslatma: `docker compose` (bo'sh joy bilan) plagini sozlanmagan; `docker-compose` (chiziqcha bilan) ishlatiladi (K-03).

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

### 5a. Lokal Docker'da tekshiruv (2026-11-29, `9802686`)

Qadamlar CI'dagi `compose` ishi bilan bir xil; eski compose fayli o'zgartirilmagan. Muhit: Colima 0.10.3 (4 CPU, 8 GB), Docker serveri 29.5.2, Docker Compose 5.8.1.

```bash
docker-compose -f infra/docker/compose.dev.yml --env-file .env.example up -d --wait postgres redis
docker-compose -f infra/docker/compose.dev.yml --env-file .env.example ps     # postgres va redis "healthy"
DATABASE_URL=postgresql://pilla:change-me-local-only@127.0.0.1:5432/pilla pnpm db:migrate
TEST_DATABASE_URL=postgresql://pilla:change-me-local-only@127.0.0.1:5432/pilla pnpm --filter @pilla/api test:e2e
docker-compose -f infra/docker/compose.dev.yml --env-file .env.example down -v
```

| Qadam | Natija |
|---|---|
| `config` (statik tekshiruv) | O'tdi |
| `postgres:18-alpine`, `redis:7-alpine` tasvirlari | Yuklandi |
| `minio/minio:latest` | Yuklanmadi — ma'lum nuqson (K-04). Shu sababli `up` buyrug'ida xizmatlar nomi ko'rsatiladi |
| `up -d --wait postgres redis` | Ikkalasi "healthy" |
| `pg_isready`, `redis-cli ping` | O'tdi; `PostgreSQL 18.7 on aarch64-unknown-linux-musl` |
| Migratsiyalar (bo'sh bazaga, keyin takroran) | Ikkalasi ham o'tdi |
| 42 ta baza va API testi | **41 o'tdi, 1 yiqildi** |
| `down -v` | O'tdi |

**Yiqilgan test:** `users > yozuv o'zgarganda updated_at yangilanadi` — `expected 1795972943876 to be greater than 1795972943893`. Keyingi 3 ta urinishda ham aynan shu test yiqildi.

**Sababi (K-07).** [identity.ts](../apps/api/src/database/schema/identity.ts) da `updated_at` yozuv qo'shilganda baza soati bilan (`DEFAULT now()`), yozuv yangilanganda esa ilova soati bilan (`$onUpdate(() => new Date())`) to'ldiriladi. Colima'da baza virtual mashinada ishlaydi; uning soati kompyuter soatidan **10,0 ms oldinda** (9 ta o'lchov, so'rov davomiyligi 0,4 ms). Test 5 ms kutadi, shu sababli yangilangan vaqt qo'shilgan vaqtdan ~4 ms kichik chiqadi. CI'da va PGlite'da ilova va baza bitta soatdan foydalanadi, shuning uchun u yerda test o'tadi. Bu Docker nosozligi emas, eski sxemadagi nuqson: ishchi muhitda ilova va baza alohida serverlarda bo'lsa, `updated_at` oldingi qiymatdan kichik bo'lib qolishi mumkin.

**Tasdiqlovchi tajriba (commit qilinmagan, fayl qaytarilgan).** ``$onUpdate(() => sql`now()`)`` bilan: compose PostgreSQL'ida 42/42 (3 marta), PGlite'da 42/42, `tsc --noEmit` va `drizzle-kit check` toza. 

**Tuzatildi (2026-11-30, egasining qarori D-41).** Commit `a8121e0`: yangilanishda ham `now()` ishlatiladi. Sxema o'zgarmaydi (`drizzle-kit generate`: o'zgarish yo'q), yangi migratsiya kerak emas. Shu commit holatida lokal Docker'da to'liq tekshiruv qayta o'tkazildi: barcha qadamlar o'tdi, testlar **42/42**. 2-versiya sxemasida `updated_at` ni baza triggeri yuritadi (D-39).

MinIO xizmati K-04 hal qilinmaguncha ishga tushmaydi ([M0_READINESS.md](M0_READINESS.md) §5).
