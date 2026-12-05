# Yuklama sinovi (NFR-01, NFR-02)

> Maqsad: 2000 talabali platformada asosiy sahifalar bir vaqtda ishlatilganda javob vaqtini o'lchash.
> NFR-02: API javoblarining 95 % i 500 ms dan tez. Sinov faqat lokal **sinov stekida** o'tkaziladi (asosiy baza va
> production emas); skriptlar masofaviy manzilga ulanmaydi (`tools/load/support.mjs`).

## Nima o'lchanadi

- **Ma'lumot** (`tools/load/seed.mjs`): 1 Admin, 20 rahbar (Expert), 2000 talaba (20 guruh × 100), bitta ochiq amaliyot
  davri, har talabaga biriktirish va 5 ta kundalik yozuvi (10 000). Hamma hisob `ld_` prefiksli, `is_test_account = true`,
  ismi «FAQAT SINOV». Ma'lumot ilova yo'li bilan — baza funksiyalari foydalanuvchi nomidan (RLS va tekshiruvlar bilan) — yoziladi.
- **Seanslar** (`tools/load/sessions.mjs`): 300 talaba va 20 rahbar haqiqiy parol bilan kiradi; cookie ilovadagi bilan
  aynan bir xil (`@supabase/ssr`, `pilla-session`). Har so'rovda bazadagi seansga bog'liq kirish tekshiruvi ishlaydi.
- **Ssenariy** (`tools/load/k6/journey.js`, k6):
  - talaba: bosh sahifa → «Mening amaliyotlarim» → amaliyot ish maydoni → lingvistika → kuzatish → loyihalar → innovatsion
    darslar; har sahifadan keyin 1–3 s «o'ylash»;
  - rahbar (talabalarning ~7 %): bosh sahifa → tekshiruv navbati → statistika;
  - `ramp` profili: 50 → 150 → 300 bir vaqtdagi talaba (har bosqich 2 daqiqa), rahbarlar mos ravishda 3 → 10 → 20.
- Har sahifa — to'liq server render (barcha ma'lumot so'rovlari bilan, oqim tugaguncha). Statik fayllar (JS, CSS) o'lchanmaydi.

## Ishga tushirish

```sh
# Sinov steki muhit o'zgaruvchilari: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_DB_URL
node tools/load/seed.mjs <papka>            # ~1 daqiqa; <papka>/accounts.json (parol bilan — repoga qo'shilmaydi)
node tools/load/sessions.mjs <papka> 300     # <papka>/sessions.json (tokenlar — repoga qo'shilmaydi)

# Ilova: production build, sinov stekiga ulangan
cd apps/web && pnpm build && NODE_ENV=production SUPABASE_URL=... next start -p 3300 -H 0.0.0.0

# k6 (Docker; tizimga o'rnatish shart emas). Seanslar vaqtinchalik volume orqali beriladi.
docker run -i --rm --user root -v pilla-load-sessions:/data --entrypoint sh grafana/k6 -c 'cat > /data/sessions.json' < <papka>/sessions.json
docker run --rm -v "$PWD/tools/load/k6:/scripts:ro" -v pilla-load-sessions:/data:ro \
  -e PROFILE=ramp -e BASE=http://host.docker.internal:3300 grafana/k6 run /scripts/journey.js

# Tozalash
docker volume rm pilla-load-sessions
node tools/load/cleanup.mjs
```

## Natijalar (2026-12-05)

**Muhit.** Bitta noutbuk (Apple M2 Pro, 10 yadro, 16 GB): izolyatsiyalangan sinov Supabase steki (`supabase_db_pilla_iso`,
asosiy lokal bazadan alohida), ilova production build (`next start`), k6 Docker ichida. Hammasi bitta mashinada
raqobatlashadi — bu production quvvatini emas, kodning eng sekin joylarini va bitta nusxaning chegarasini ko'rsatadi.

**Ma'lumot.** 2 000 sinov talabasi (20 guruh, `is_test_account`), 20 rahbar (Expert, har biri bir guruh), 1 Admin; amaliyot
davri ochiq, har talabada 5 ta kundalik yozuvi (10 000 yozuv). Seanslar: 300 talaba + 20 rahbar (haqiqiy kirish, cookie).

**Ssenariy.** Talaba: bosh sahifa → amaliyot → ish maydoni → L-1 → P → L-2 → I (har sahifa orasida 1–3 s). Rahbar
(talabalarning ~7 %): bosh sahifa → ko'rib chiqish navbati → statistika. «VU» — bir vaqtda faol foydalanuvchi.

### 1-bosqich: dastlabki holat (tuzatishdan oldin)

| O'lchov | So'rovlar | Xato | req/s | median | p95 | p99 | NFR-02 (p95 < 500 ms) |
|---|---:|---:|---:|---:|---:|---:|---|
| Bosqichli 50 → 150 → 300 VU, 1 nusxa | 33 594 | 0 % | 57,9 | 159 ms | 2,62 s | 3,09 s | ✗ (300 VU da web jarayoni CPU 100 %) |
| Doimiy 50 VU, 1 nusxa | 3 514 | 0 % | 22,8 | 33 ms | 82 ms | 654 ms | ✗ faqat rahbar sahifalari |
| Doimiy 150 VU, 1 nusxa | 10 318 | 0 % | 66,2 | 72 ms | 410 ms | 886 ms | ✗ faqat rahbar sahifalari |
| Doimiy 150 VU, 3 nusxa | 10 688 | 0 % | 67,9 | 32 ms | 90 ms | 746 ms | ✗ faqat rahbar sahifalari |
| Doimiy 300 VU, 3 nusxa | 16 067 | 0 % | 101,5 | 562 ms | 2,22 s | 3,17 s | ✗ (mashina to'yingan: 3 ilova + baza + k6) |

Sahifalar bo'yicha (50 VU): talaba sahifalari p95 60–90 ms; **ko'rib chiqish navbati 535 ms, statistika 703 ms**.
Sabab: `pp_review_queue` va `pp_stats` 2 000 yozilgan talabaning har biri uchun `pp_can_review()` ni chaqirardi
(SQL: 100 talabali rahbar uchun statistika 705 ms).

**Tuzatish** — `supabase/migrations/20261207090000_practice_review_perf.sql`: rahbar o'z talabalarini oldindan filtrlaydi
(`supervisor_id = auth.uid()`), ruxsat funksiyasi faqat shu qatorlar uchun; `pp_enrollments (period_id, supervisor_id)` indeksi.
Natija va ruxsat qoidasi o'zgarmagan (A moduli testlari 54/54).

### 2-bosqich: tuzatishdan keyin

| O'lchov | So'rovlar | Xato | req/s | median | p95 | p99 | NFR-02 |
|---|---:|---:|---:|---:|---:|---:|---|
| Doimiy 50 VU, 1 nusxa | 3 532 | 0 % | 22,9 | 36 ms | 88 ms | 133 ms | ✓ barcha sahifalar |
| Doimiy 150 VU, 1 nusxa | 10 550 | 0 % | 67,4 | 65 ms | 207 ms | 298 ms | ✓ barcha sahifalar |

| Sahifa (150 VU, 1 nusxa) | p95 oldin | p95 keyin |
|---|---:|---:|
| Ko'rib chiqish navbati | 766 ms | 270 ms |
| Statistika | 1,29 s | 317 ms |
| Bosh sahifa | 231 ms | 177 ms |
| Ish maydoni | 297 ms | 226 ms |

### 3-bosqich: 3 nusxa, tuzatishdan keyin (qayta o'lchov, 2026-12-05 kechqurun)

Avvalgi 3 nusxali qayta o'lchov hisobga olinmadi (o'sha vaqtda lokal AI modeli ishlagan, yuklama o'rtacha 9+). Qayta
o'lchov Ollama bo'sh turganda (CPU 0 %), yangi seanslar bilan, 3 ta `next start` (3300–3302) va k6 nusxalar orasida
navbat bilan taqsimlab. Kod: `50b1607` (chat, bildirishnomalar, L-2 tanlovlar bilan).

| O'lchov | So'rovlar | Xato | req/s | median | p95 | p99 | NFR-02 |
|---|---:|---:|---:|---:|---:|---:|---|
| Doimiy 50 VU, 1 nusxa (nazorat) | 1 968 (1 min) | 0 % | 20,7 | 40 ms | 92 ms | 133 ms | ✓ |
| Doimiy 150 VU, 1 nusxa (nazorat) | 10 300 | 0 % | 65,8 | 108 ms | 295 ms | 403 ms | ✓ |
| **Doimiy 150 VU, 3 nusxa** | 10 733 | 0 % | 68,5 | 34 ms | **90 ms** | 130 ms | ✓ barcha sahifalar |
| **Doimiy 300 VU, 3 nusxa** | 20 986 | 0 % | 133,5 | 80 ms | **232 ms** | 346 ms | ✓ barcha sahifalar |

300 VU, 3 nusxa: eng sekin sahifalar — rahbar statistikasi p95 397 ms, ko'rib chiqish navbati p95 350 ms (oldin 2,22 s
umumiy p95). Mashina yuklamasi o'rtacha 4 → 9,7 (3 ilova + baza + k6 bitta noutbukda). Baza tomonida (pg_stat_statements,
50 VU) eng og'ir chaqiriqlar — A statistikasi va eksport funksiyalari (~74 ms, rahbar sahifasida), qolganlari < 3 ms.

**Sovuq ishga tushish.** Birinchi urinishda yangi ishga tushirilgan nusxalar «isitilmagan» edi: 3×150 da p95 5 s (yuklama
o'rtacha 11). Nusxalar qisqa isitilgach (5 VU, 20 s) natija yuqoridagidek. Production'da: deploydan keyin trafikni
nusxaga sog'liq tekshiruvi va qisqa isitishdan keyin berish (rolling deploy).

### Xulosa (o'lchangan, taxmin emas)

- **Bitta ilova nusxasi bitta noutbukda 150 bir vaqtdagi faol foydalanuvchini (67 so'rov/s) NFR-02 ichida, 0 % xato bilan
  ko'taradi.** 300 bir vaqtdagi foydalanuvchida bitta jarayonning protsessori to'yinadi (p95 2,6 s, xato yo'q).
- **3 nusxa bitta noutbukda 300 bir vaqtdagi faol foydalanuvchini (133 so'rov/s) NFR-02 ichida ko'taradi: p95 232 ms,
  0 % xato, barcha sahifalar < 500 ms.** Bu gorizontal kengayish ishlashini ko'rsatadi; production serverlari alohida.
- 2 000 ro'yxatdagi foydalanuvchi ≠ 2 000 bir vaqtdagi foydalanuvchi. Odatiy faollikda (ro'yxatdagilarning 5–15 % i bir
  vaqtda) bu 100–300 VU. 300 VU uchun 3 nusxa yetarli ekani
  shu noutbukda o'lchandi; production'da alohida serverlar va boshqariladigan Postgres — egasining qarori (BLOCKED).
- Baza tomonida topilgan yagona sekin joy (rahbar navbati/statistikasi) tuzatildi. Ichki chat, Admin dashboard so'rovlari
  sahifalangan va indekslangan; ular hali yuklama ostida o'lchanmagan.
- **2 000 foydalanuvchiga tayyor deb aytilmaydi**: o'lchangan — 300 bir vaqtdagi faol foydalanuvchi (3 nusxa, bitta
  mashina). 2 000 bir vaqtdagi foydalanuvchi, chat va bildirishnoma so'rovlari (polling) yuklamasi va production
  muhitidagi tarmoq kechikishi o'lchanmagan — production muhitida qayta o'lchash sharti.
