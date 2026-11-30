# M0 tayyorgarligi: tahlil, tarmoq va PR rejasi, himoya choralari

**Sana:** 2026-11-29, yangilangan 2026-11-30 · **Asos:** [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md), D-36 · **Holat:** tahlil yakunlangan; egasi M0–M7 ga ruxsat bergan (D-40, 2026-11-30). **M0 bajarildi:** [M0_REPORT.md](M0_REPORT.md)

M0 — migratsiyaning tayyorgarlik bosqichi: lokal Docker va Supabase CLI ishlashini tasdiqlash, Supabase PostgreSQL versiyasini aniqlash, orqaga qaytish nuqtasini (`f0-final` teg) yaratish. Bu hujjat M0 ni boshlashdan oldin nima tayyor va nima yo'qligini ko'rsatadi. Texnik takliflar egasi tasdiqlamaguncha PROPOSED.

## 1. M0 talablarining tayyorligi

| № | Talab | Holat | Dalil |
|---|---|---|---|
| 1 | Docker CLI | TAYYOR | `docker --version` → 29.10.1 (Homebrew) |
| 2 | Docker Compose | TAYYOR | `docker-compose version` → 5.8.1. Eslatma: `docker compose` plagini sozlanmagan; `docker-compose` buyrug'i ishlatiladi |
| 3 | Colima (Docker serveri) | TAYYOR | 2026-11-29 da ishga tushirildi: virtual mashina tasviri davom ettirish bilan yuklandi, sha512 mos; Docker serveri 29.5.2, Ubuntu 24.04.4, 4 CPU, 8 GB ([F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) §5) |
| 4 | Supabase CLI | TAYYOR | 3.4.0 o'rnatildi (Homebrew sha256 tekshiruvi o'tdi; `supabase --version` → 3.4.0), 2026-11-29 |
| 5 | Supabase konteynerlari | **QISMAN** | `supabase db start` uchun kerakli 4 ta tasvir yuklangan: postgres 17.12.0.002, gotrue 2.198.0, realtime 2.177.1, storage-api 1.98.8. To'liq `supabase start` uchun qolganlari (kong, postgrest, postgres-meta, studio, mailpit va boshqalar) yuklanmagan |
| 6 | Supabase PostgreSQL versiyasi | **ANIQLANDI (lokal)** | `select version()` → PostgreSQL **17.12**; `uuidv7()` yo'q (1a-bo'lim). Avvalgi statik dalil ham shuni ko'rsatgan: CLI binarida faqat `supabase/postgres` 14, 15 va 17 tasvirlari bor. CI'dagi tasdiq M0 `supabase-probe` ishida |
| 7 | `f0-final` orqaga qaytish tegi | **YO'Q** | `git tag -l` bo'sh; GitHub'da ham teg yo'q. M0 ning birinchi amali sifatida yaratiladi (D-40); K-07 tuzatilgan holatga qo'yiladi (D-41) |
| 8 | Eski tizim yashil holatda | TAYYOR | 1-bo'lim oxiridagi testlar; CI |
| 9 | Disk joyi | TAYYOR | ~337 GB bo'sh |
| 10 | Virtualizatsiya | TAYYOR | Apple Silicon, macOS 27.2.1; Colima `vz` (macOS Virtualization.Framework) rejimida ishlayapti |

**Texnik to'siq qolmadi.** 2026-11-29 kunduzi tarmoq ~49 KB/s edi va uzilib turardi; kechqurun tezlashdi va kerakli fayllar yuklandi. Egasining tasdig'i 2026-11-30 da olindi (D-40). Eslatma: kompyuter batareyada uyquga ketsa virtual mashina to'xtab qoladi (K-10).

## 1a. Supabase lokal tekshiruvi (2026-11-30)

Repozitoriydan tashqarida, vaqtinchalik papkada bajarildi (`supabase init`, `supabase db start`). Repozitoriyga hech narsa yozilmagan; baza oxirida o'chirilgan (`supabase stop --no-backup`).

| Savol | Natija |
|---|---|
| Sozlama fayli | `supabase/config.jsonc` (498 qator). CLI 3.4.0 `config.toml` emas, shu faylni yaratadi (K-08) |
| PostgreSQL versiyasi | **17.12** (`server_version_num` 170012); tasvir `public.ecr.aws/supabase/postgres:17.12.0.002`; sozlamada `db.major_version: 17` |
| `uuidv7()` | **Yo'q.** `pg_uuidv7` kengaytmasi ham mavjud emas (jami 78 ta kengaytma mavjud). `gen_random_uuid()` bor |
| `postgres` roli | Superuser emas; `createdb` va `createrole` huquqlari bor |
| 2-versiyaga kerakli kengaytmalar | Mavjud: `vector` 0.8.2 (RAG uchun), `pg_cron` 1.6.4, `pg_net` 0.20.4, `pg_trgm` 1.6, `unaccent` 1.1, `pgaudit` 17.1, `moddatetime` 1.0, `pgtap` 1.3.3. Allaqachon o'rnatilgan: `pgcrypto` 1.3, `uuid-ossp` 1.1, `supabase_vault` 0.3.2, `pg_stat_statements` 1.11 |
| Sxemalar | `auth`, `storage`, `realtime`, `_realtime`, `extensions`, `graphql`, `graphql_public`, `vault`, `pgbouncer`, `supabase_functions`, `public` |
| Mavjud migratsiyalar o'zgarishsiz | **Qo'llanmaydi:** `ERROR: function uuidv7() does not exist` (`0000_identity_access_audit.sql`, 4-qator); 0 ta jadval (K-06) |
| Sof SQL `uuidv7()` bilan (D-38 ning sinovi; qaror shundan keyin, 2026-11-30 da tasdiqlangan) | Funksiya 1000 ta qiymatda tekshirildi: versiya 7 va variant bitlari to'g'ri, takrorlanish yo'q, millisekundlar orasida tartib saqlanadi, ichidagi vaqt hozirgi vaqtga mos. Migratsiyalar ikki marta qo'llandi, 6 ta jadval yaratildi |
| Eski 42 ta test Supabase PostgreSQL'ida (kod o'zgarishsiz) | 41/42 — yagona yiqilgan test K-07 (soatlar farqi) |
| Xuddi shu, `updated_at` vaqtinchalik baza soatida (commit qilinmagan tajriba) | 42/42 |
| `supabase db start` uchun tasvirlar | 4 ta: postgres (1,61 GB), storage-api (1,45 GB), realtime (585 MB), gotrue (90 MB). Keshdan qayta ishga tushirish ~5 soniya |
| Telemetriya | CLI foydalanish statistikasini tashqi xizmatga (PostHog) yuboradi. O'chirildi: `supabase telemetry disable`; skriptlarda `DO_NOT_TRACK=1` va `SUPABASE_TELEMETRY_DISABLED=1` (D-21, K-09) |

Cheklov: bu lokal CLI muhiti. Ishchi serverdagi self-hosted Supabase tasviri alohida tekshiriladi (X-05). PostgreSQL 18 dagi o'rnatilgan `uuidv7()` dan farqi: sinalgan sof SQL funksiya bir millisekund ichida yaratilgan qiymatlarning o'zaro tartibini kafolatlamaydi.

## 2. Taklif: avval CI, keyin lokal (PROPOSED)

GitHub Actions serverlarida Docker bor va internet tez. M0–M4 bosqichlarining Docker talab qiladigan tekshiruvlarini avval CI'da bajarish mumkin; lokal tekshiruv tezroq internet paydo bo'lganda qo'shiladi.

| Narsa | CI'da | Lokal |
|---|---|---|
| Compose muhiti (F0) | `compose` ishi: PostgreSQL va Redis bilan **o'tdi** (run [46266581710](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266581710)); MinIO tasviri yo'q (K-04) | Bajarildi (2026-11-29): xizmatlar va migratsiyalar o'tdi, testlar 41/42 (K-07) |
| Supabase versiyasini aniqlash (M0) | Qotirilgan CLI (sha256 bilan) + vaqtinchalik papkada `supabase db start` + `select version()` — qoralama tayyor, ishga tushirilmagan | Bajarildi (2026-11-30, 1a-bo'lim) |
| Supabase migratsiyalari va RLS testlari (M1–M4) | Har bir push'da | Ixtiyoriy |

Kamchiligi: har bir tekshiruv uchun push kerak, fikr-mulohaza sekinroq (~5 daqiqa).

## 3. M0 uchun tarmoq va PR rejasi (PROPOSED)

| Narsa | Reja |
|---|---|
| Tarmoq | `migration/m0-prep`, `f0-poydevor` ning oxirgi commitidan |
| PR asosi | `f0-poydevor` (zanjirli PR), chunki F0 hali `main` ga birlashtirilmagan. F0 birlashtirilgach asos `main` ga o'zgartiriladi |
| 1-amal | `f0-final` tegini `f0-poydevor` ning oxirgi commitiga qo'yish va GitHub'ga yuklash (orqaga qaytish nuqtasi). Teg keyin o'chirilmaydi |
| 2-amal | CI'ga **o'chirishdan himoya**: `git diff --diff-filter=D f0-final...HEAD` bo'sh bo'lmasa CI yiqiladi (M8 gacha). Ko'chirish (rename) ruxsat etiladi |
| 3-amal | CI'ga **test sonidan himoya**: eski baza va API testlari soni 42 dan kamaysa CI yiqiladi (Vitest JSON hisoboti asosida) |
| 4-amal | CI'ga `supabase-probe` ishi: Supabase CLI versiyasi qotirilgan, vaqtinchalik papkada ishga tushiriladi, PostgreSQL versiyasi va `uuidv7()` mavjudligi chop etiladi. Repozitoriyga Supabase fayllari qo'shilmaydi (bu M1 ishi) |
| 5-amal | `docs/M0_REPORT.md`: barcha natijalar va dalillar |
| Qabul sharti | CI'dagi barcha ishlar yashil: `check`, `postgres`, `compose`, `supabase-probe`, ikkala himoya qadami; hech qaysi fayl o'chirilmagan; X-01 bo'yicha qaror hujjatlangan |
| Orqaga qaytish | PR `git revert` bilan; teg saqlanadi |
| Kod o'zgarishi | Yo'q: faqat CI va hujjat |

**Qoralama holati (2026-11-30).** 2–4-amallar uchun fayllar repozitoriydan tashqarida tayyorlandi va lokal sinaldi; repozitoriyga qo'shilmagan.

| Qoralama | Sinov natijasi |
|---|---|
| `tools/ci/guard-deletions.sh` | Hozirgi commitga nisbatan: 158 ta faylning barchasi saqlangan. `main` ga nisbatan: 21 ta fayl saqlangan (1-versiya hujjatlari ko'chirish deb aniqlanadi). Teskari yo'nalishda 137 ta o'chirishni aniqlaydi. Teg bo'lmasa xato beradi |
| `tools/ci/assert-test-count.mjs` | 42/42 va 73/73 da o'tadi; chegara 43 qilib berilsa yoki hisobot bo'lmasa xato beradi |
| `tools/ci/supabase-probe.sh`, `uuidv7-probe.sql` | Lokal variantining natijalari 1a-bo'limda |
| `ci.yml` o'zgarishi | +2 ish (`guard`, `supabase-probe`); 3 ta ishda test soni tekshiruvi; mavjud qadamlar o'chirilmaydi. YAML sintaksisi tekshirilgan; GitHub'da ishga tushirilmagan |

**M0 ning boshlanishi tarixi.** 2026-11-29 da Claude egasining "davom et, dastur to'liq yakunlanmaguncha to'xtama" ko'rsatmasini M0 ga ruxsat deb talqin qilib, `f0-final` tegi va `migration/m0-prep` tarmog'ini yaratishga urindi. Asbobning avtomatik ruxsat nazorati bu amalni rad etdi; Claude uni aylanib o'tmadi. Hech narsa yaratilmagan: lokalda ham, GitHub'da ham teg va yangi tarmoq yo'q. Shundan keyin egasidan aniq so'raldi va 2026-11-30 da tasdiq olindi (D-40).

## 4. M0 dan oldin himoya choralari tekshiruvi

| Himoya qilinadigan narsa | Chora | Hozirgi holat | Dalil | Bo'shliq va tuzatish |
|---|---|---|---|---|
| Mavjud tizim (kod) | Yangi tizim alohida tarmoqlarda; eski kod M8 gacha tegilmaydi; har bir PR'da eski CI ishlari | **Bajarilmoqda** | `e03019e` dan beri `apps`, `packages`, `tools`, `infra` da o'zgarish yo'q (`git diff --stat` bo'sh) | Avtomatik o'chirish himoyasi yo'q → M0 2-amali |
| Ma'lumotlar | Haqiqiy ma'lumot yo'q; lokal va CI bazalari vaqtinchalik | **Tasdiqlangan** | `apps/api/.data` yo'q, `.env` yo'q; CI har safar toza baza yaratadi va o'chiradi | Ishga tushirishgacha haqiqiy ma'lumot paydo bo'lsa — migratsiya rejasi §5 |
| 42 ta test | Har bir push'da 3 CI ishida: PGlite, PostgreSQL 18 xizmati, compose PostgreSQL'i | **Ishlaydi** | Lokal PGlite: 42/42 (`database` 38, `health` 4), 2026-11-30; CI run [46277478418](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46277478418) | Test soni kamayishiga avtomatik himoya yo'q → M0 3-amali. K-07 tuzatilgan (`a8121e0`): lokal Docker'da ham 42/42. Migratsiyada har biriga mos yangi test (paritet ro'yxati) |
| Orqaga qaytish | Teg, tarmoqlar, revert | **Qisman** | To'liq tarix GitHub'da (`f0-poydevor` lokal = GitHub); `main` tegilmagan (`ab905be`) | `f0-final` tegi yo'q → M0 1-amali (D-40) |
| `main` | Birlashtirish faqat egasi tomonidan | **Tasdiqlangan** | `main` = `ab905be`; PR ochilmagan (`refs/pull/*` yo'q) | `main` uchun branch protection (PR va yashil CI talabi) egasining GitHub sozlamalarida yoqilishi tavsiya etiladi; menda bunga kirish yo'q |
| Lokal tugallanmagan ish | Alohida lokal tarmoq | **Saqlangan** | `phase-1` → `2495f84`; GitHub'ga yuklanmagan | Kompyuter yo'qolsa ish yo'qoladi; yuklash F1 ruxsatidan keyin |
| Maxfiy kalitlar | `.env` git'da yo'q; repozitoriy ochiq | **Tasdiqlangan** | Butun tarix skaneri (2026-11-29): kalit topilmagan | CI'da kalit skaneri yo'q edi → M6 da qo'shildi ([M6_REPORT.md](M6_REPORT.md)) |

## 5. Topilgan qo'shimcha kamchiliklar

| ID | Kamchilik | Ta'siri | Taklif |
|---|---|---|---|
| K-01 | `compose.dev.yml` da `minio/minio:latest` — versiya qotirilmagan | Turli vaqtda turli versiya; takrorlanmaslik | Eski faylni o'zgartirmaslik uchun hozircha qoldiriladi; migratsiyada Supabase Storage bilan almashtiriladi |
| K-02 | Supabase CLI versiyasi hali hech qayerda qotirilmagan | CI va lokal farq qilishi mumkin | Lokal 3.4.0 o'rnatilgan (2026-11-24 da chiqqan; lokal arxivning sha256 qiymati GitHub nashridagi bilan mos). M0 4-amalida CI'da ham 3.4.0 sha256 bilan qotiriladi (qoralamada bor) |
| K-06 | Mavjud migratsiyalar `DEFAULT uuidv7()` ishlatadi, Supabase PostgreSQL 17.12 da bu funksiya yo'q — **lokal tasdiqlandi** (1a-bo'lim) | Migratsiyani Supabase'ga 1:1 ko'chirib bo'lmaydi (M2) | Qaror D-38 (egasi tasdiqlagan, 2026-11-30): migratsiyaga sof SQL `uuidv7()` funksiyasi qo'shiladi — sinovda migratsiyalar va testlar shu bilan ishladi. Muqobil: `gen_random_uuid()` (v4, vaqt bo'yicha tartiblanmagan). `pg_uuidv7` kengaytmasi Supabase tasvirida yo'q — bu yo'l yopiq |
| K-07 | `updated_at` qo'shishda baza soati, yangilashda ilova soati bilan yoziladi ([identity.ts](../apps/api/src/database/schema/identity.ts)) | Ilova va baza soatlari farq qilsa `updated_at` orqaga ketadi; lokal Docker'da 1 ta test yiqiladi (41/42). CI'da ko'rinmaydi | **Tuzatildi** (`a8121e0`, D-41): eski kodda yangilanishda ham `now()`. 2-versiya sxemasida `updated_at` ni baza triggeri yuritadi (D-39, egasi tasdiqlagan; `moddatetime` mavjud) |
| K-08 | Supabase CLI 3.4.0 sozlama faylini `supabase/config.jsonc` nomi bilan yaratadi; migratsiya rejasida `config.toml` deyilgan edi | Reja va hujjatlardagi fayl nomi noto'g'ri | Reja tuzatildi ([ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) M1) |
| K-09 | Supabase CLI foydalanish statistikasini tashqi xizmatga yuboradi | D-21 ga zid (tashqi telemetriya yo'q) | Lokal o'chirildi; CI qoralamasida muhit o'zgaruvchilari bilan o'chirilgan. M1 da hujjatga yoziladi |
| K-11 | Supabase API rollariga yangi jadvalda TRUNCATE va boshqa huquqlarni avtomatik beradi | Tuzatildi: [M2_REPORT.md](M2_REPORT.md) §4 | — |
| K-12 | Python paketlari uchun "yangi versiya kutadi" qoidasi (D-22) va nazorat yig'indilari yo'q | Paketlar `requirements-lock.txt` da qotirilgan, lekin yangi chiqqan versiya ham o'rnatilishi mumkin edi | PROPOSED (D-43): nazorat yig'indili va sana chegarali vositaga o'tish ([M6_REPORT.md](M6_REPORT.md) §7) |
| K-10 | Kompyuter batareyada uyquga ketsa Colima virtual mashinasi to'xtab qoladi | Uzoq yuklash va testlar yiqiladi (bir marta sodir bo'ldi) | Uzoq ishlar paytida quvvat manbaiga ulash; skriptlarda `caffeinate -i` |
| K-03 | `docker compose` plagini sozlanmagan (Homebrew) | Hujjatdagi `docker compose ...` buyruqlari lokal ishlamaydi | `docker-compose` ishlatish yoki `~/.docker/config.json` ga plagin yo'lini qo'shish (foydalanuvchi sozlamasi — o'zim o'zgartirmadim) |
| K-04 | `minio/minio:latest` Docker Hub'da yo'q — compose fayli yozilgan holida ishga tushmaydi | Lokal muhitda fayl ombori yo'q (hozircha hech qanday kod uni ishlatmaydi) | PROPOSED: eski faylni tuzatmaslik; fayl ombori migratsiyada Supabase Storage bilan almashtiriladi (D-26). Agar migratsiyagacha kerak bo'lsa — mavjud, qotirilgan S3-mos tasvir tanlash (egasining qarori) |
| K-05 | Yuklash skriptidagi xato (curl `--retry` + `-C -`) faylni qisqartirgan | ~36 MB qayta yuklashga to'g'ri keldi | Tuzatildi: tashqi sikl, kichrayish himoyasi ([F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) §5) |

## 6. Xulosa

M0 ni boshlash uchun hamma narsa tayyor: lokal Docker ishlaydi, Supabase CLI o'rnatilgan, Supabase PostgreSQL versiyasi aniqlangan, himoya skriptlarining qoralamasi sinalgan, egasining tasdig'i olingan (D-40). M0 da birinchi bajariladigan ishlar: `f0-final` tegi, o'chirish va test soni himoyalari, CI'da `supabase-probe`. Natijalar `docs/M0_REPORT.md` ga yoziladi (`migration/m0-prep` tarmog'ida).

Migratsiya uchun kerakli texnik qarorlar egasi tomonidan tasdiqlangan (2026-11-30): D-29, D-30, D-31, D-32, D-38, D-39.
