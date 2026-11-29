# M0 tayyorgarligi: tahlil, tarmoq va PR rejasi, himoya choralari

**Sana:** 2026-11-29 · **Asos:** [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md), D-36 · **Holat:** tahlil; **M0 boshlanmagan**

M0 — migratsiyaning tayyorgarlik bosqichi: lokal Docker va Supabase CLI ishlashini tasdiqlash, Supabase PostgreSQL versiyasini aniqlash, orqaga qaytish nuqtasini (`f0-final` teg) yaratish. Bu hujjat M0 ni boshlashdan oldin nima tayyor va nima yo'qligini ko'rsatadi. Texnik takliflar egasi tasdiqlamaguncha PROPOSED.

## 1. M0 talablarining tayyorligi

| № | Talab | Holat | Dalil |
|---|---|---|---|
| 1 | Docker CLI | TAYYOR | `docker --version` → 29.10.1 (Homebrew) |
| 2 | Docker Compose | TAYYOR | `docker-compose version` → 5.8.1. Eslatma: `docker compose` plagini sozlanmagan; `docker-compose` buyrug'i ishlatiladi |
| 3 | Colima (Docker serveri) | **TAYYOR EMAS** | Colima 0.10.3 o'rnatilgan, lekin virtual mashina tasviri (317 MB) yuklanmagan; birinchi urinish 12 daqiqada uzilgan ("unexpected EOF"). Docker serveri ishlamaydi |
| 4 | Supabase CLI | TAYYOR | 3.4.0 o'rnatildi (Homebrew sha256 tekshiruvi o'tdi; `supabase --version` → 3.4.0), 2026-11-29 |
| 5 | Supabase konteynerlari (~2–3 GB) | **TAYYOR EMAS** | Yuklash boshlanmagan (Docker serveri yo'q); ~49 KB/s da 12–17 soat. Kerakli tasvirlar (CLI 3.4.0): postgres 17.12, gotrue 2.198, postgrest 16.6, realtime 2.177, storage-api 1.98, studio, kong 2.8.1 va boshqalar |
| 6 | Supabase PostgreSQL versiyasi | **QISMAN ANIQLANDI (statik)** | O'rnatilgan CLI binari ichidagi tasvir nomlari (`strings`): faqat `supabase/postgres` 14, 15 va 17 (eng yangisi `17.12.0.002`); **18 yo'q**. Demak `uuidv7()` (PostgreSQL 18+) Supabase'da bo'lmaydi — X-01 xavfi tasdiqlanmoqda. Qat'iy dalil M0 dagi `supabase-probe` (`select version()`) bilan |
| 7 | `f0-final` orqaga qaytish tegi | **YO'Q** | `git tag -l` bo'sh. M0 ning birinchi amali sifatida yaratiladi |
| 8 | Eski tizim yashil holatda | TAYYOR | 1-bo'lim oxiridagi testlar; CI |
| 9 | Disk joyi | TAYYOR | ~337 GB bo'sh |
| 10 | Virtualizatsiya | TAYYOR (kutilmoqda) | Apple Silicon, macOS 27.2.1; Colima `vz` rejimi qo'llanadi. Haqiqiy ishga tushirish 3-band hal bo'lgach tekshiriladi |

**Asosiy to'siq — tarmoq:** taxminan 49 KB/s va GitHub CDN bilan ulanish uzilib turadi. Lokal Supabase muhiti uchun jami ~3 GB kerak.

## 2. Taklif: avval CI, keyin lokal (PROPOSED)

GitHub Actions serverlarida Docker bor va internet tez. M0–M4 bosqichlarining Docker talab qiladigan tekshiruvlarini avval CI'da bajarish mumkin; lokal tekshiruv tezroq internet paydo bo'lganda qo'shiladi.

| Narsa | CI'da | Lokal |
|---|---|---|
| Compose muhiti (F0) | `compose` ishi: PostgreSQL va Redis bilan **o'tdi** (run [46266581710](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46266581710)); MinIO tasviri yo'q (K-04) | Colima tayyor bo'lgach |
| Supabase versiyasini aniqlash (M0) | `supabase/setup-cli` amali + vaqtinchalik papkada `supabase start` + `select version()` | Supabase CLI va konteynerlar yuklangach |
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

## 4. M0 dan oldin himoya choralari tekshiruvi

| Himoya qilinadigan narsa | Chora | Hozirgi holat | Dalil | Bo'shliq va tuzatish |
|---|---|---|---|---|
| Mavjud tizim (kod) | Yangi tizim alohida tarmoqlarda; eski kod M8 gacha tegilmaydi; har bir PR'da eski CI ishlari | **Bajarilmoqda** | `e03019e` dan beri `apps`, `packages`, `tools`, `infra` da o'zgarish yo'q (`git diff --stat` bo'sh) | Avtomatik o'chirish himoyasi yo'q → M0 2-amali |
| Ma'lumotlar | Haqiqiy ma'lumot yo'q; lokal va CI bazalari vaqtinchalik | **Tasdiqlangan** | `apps/api/.data` yo'q, `.env` yo'q; CI har safar toza baza yaratadi va o'chiradi | Ishga tushirishgacha haqiqiy ma'lumot paydo bo'lsa — migratsiya rejasi §5 |
| 42 ta test | Har bir push'da 3 CI ishida: PGlite, PostgreSQL 18 xizmati, compose PostgreSQL'i | **Ishlaydi** | Lokal: 42/42 (`database` 38, `health` 4), 2026-11-29; CI runlari | Test soni kamayishiga avtomatik himoya yo'q → M0 3-amali. Migratsiyada har biriga mos yangi test (paritet ro'yxati) |
| Orqaga qaytish | Teg, tarmoqlar, revert | **Qisman** | To'liq tarix GitHub'da (`f0-poydevor` lokal = GitHub); `main` tegilmagan (`ab905be`) | `f0-final` tegi yo'q → M0 1-amali |
| `main` | Birlashtirish faqat egasi tomonidan | **Tasdiqlangan** | `main` = `ab905be`; PR ochilmagan (`refs/pull/*` yo'q) | `main` uchun branch protection (PR va yashil CI talabi) egasining GitHub sozlamalarida yoqilishi tavsiya etiladi; menda bunga kirish yo'q |
| Lokal tugallanmagan ish | Alohida lokal tarmoq | **Saqlangan** | `phase-1` → `2495f84`; GitHub'ga yuklanmagan | Kompyuter yo'qolsa ish yo'qoladi; yuklash F1 ruxsatidan keyin |
| Maxfiy kalitlar | `.env` git'da yo'q; repozitoriy ochiq | **Tasdiqlangan** | Butun tarix skaneri (2026-11-29): kalit topilmagan | CI'da kalit skaneri yo'q → M1 da qo'shish taklif qilinadi |

## 5. Topilgan qo'shimcha kamchiliklar

| ID | Kamchilik | Ta'siri | Taklif |
|---|---|---|---|
| K-01 | `compose.dev.yml` da `minio/minio:latest` — versiya qotirilmagan | Turli vaqtda turli versiya; takrorlanmaslik | Eski faylni o'zgartirmaslik uchun hozircha qoldiriladi; migratsiyada Supabase Storage bilan almashtiriladi |
| K-02 | Supabase CLI versiyasi hali hech qayerda qotirilmagan | CI va lokal farq qilishi mumkin | Lokal 3.4.0 o'rnatilgan; M0 4-amalida CI'da ham 3.4.0 qotiriladi |
| K-06 | Mavjud migratsiyalar `DEFAULT uuidv7()` ishlatadi, Supabase PostgreSQL 17 da bu funksiya yo'q | Migratsiyani Supabase'ga 1:1 ko'chirib bo'lmaydi (M2) | PROPOSED (D-38): migratsiyaga sof SQL `uuidv7()` funksiyasi qo'shish — vaqt bo'yicha tartiblangan identifikator saqlanadi, PostgreSQL 17 va 18 da bir xil ishlaydi. Muqobillar: `gen_random_uuid()` (v4, tartiblanmagan) yoki kengaytma (Supabase tasvirida borligi tekshirilmagan) |
| K-03 | `docker compose` plagini sozlanmagan (Homebrew) | Hujjatdagi `docker compose ...` buyruqlari lokal ishlamaydi | `docker-compose` ishlatish yoki `~/.docker/config.json` ga plagin yo'lini qo'shish (foydalanuvchi sozlamasi — o'zim o'zgartirmadim) |
| K-04 | `minio/minio:latest` Docker Hub'da yo'q — compose fayli yozilgan holida ishga tushmaydi | Lokal muhitda fayl ombori yo'q (hozircha hech qanday kod uni ishlatmaydi) | PROPOSED: eski faylni tuzatmaslik; fayl ombori migratsiyada Supabase Storage bilan almashtiriladi (D-26). Agar migratsiyagacha kerak bo'lsa — mavjud, qotirilgan S3-mos tasvir tanlash (egasining qarori) |
| K-05 | Yuklash skriptidagi xato (curl `--retry` + `-C -`) faylni qisqartirgan | ~36 MB qayta yuklashga to'g'ri keldi | Tuzatildi: tashqi sikl, kichrayish himoyasi ([F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) §5) |

## 6. Xulosa

M0 ni **lokal** boshlash hozir mumkin emas: Docker serveri ishlamaydi, Supabase CLI va konteynerlar yuklanmagan. M0 ni **CI orqali** boshlash texnik jihatdan tayyor; buning uchun egasining ruxsati kerak. M0 da birinchi bajariladigan ishlar: `f0-final` tegi, o'chirish va test soni himoyalari.
