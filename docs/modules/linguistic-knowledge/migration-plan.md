# L moduli — asosiy lokal bazaga migratsiya rejasi (egasining tasdig'i kerak)

**Holat (2026-12-04):** reja tayyor, L-1 + L-2 + L-3 repetitsiyasi ✅. **Asosiy bazaga hali hech narsa qo'llanmagan.**

## 1. Nima qo'llanadi

| Fayl | SHA-256 (boshi) | Nimani o'zgartiradi |
|---|---|---|
| `supabase/migrations/20261205100000_linguistic_knowledge.sql` | `b960cc15e992c55c` | 4 jadval (`lg_lectures`, `lg_exercises`, `lg_exercise_keys`, `lg_attempts`; hammasida RLS), 3 `SELECT` siyosati (kalitlar jadvalida siyosat ham, huquq ham yo'q), 10 ta `public.lg_*` funksiya, 7 ta `private.lg_*` yordamchi, 3 indeks. Seed ma'lumot, trigger, Storage — yo'q. Mavjud jadval yoki obyekt o'zgarmaydi |
| Orqaga qaytarish: `supabase/rollback/20261205100000_linguistic_knowledge.down.sql` | `fb16edea2a0d0bfc` | Yuqoridagilarni olib tashlaydi (L ma'lumoti bilan birga) |
| `supabase/migrations/20261205110000_linguistic_tests.sql` (L-2) | `e35cd3bec5c356cc` | 4 yangi jadval (`lg_tests`, `lg_test_items`, `lg_test_attempts`, `lg_test_answers`; RLS), `lg_exercises.audience` ustuni (standart `practice`) va `matching` turi, 9 yangi va 5 yangilangan `public.lg_*` funksiya. Mavjud L-1 qatorlari o'zgarmaydi |
| Orqaga qaytarish: `supabase/rollback/20261205110000_linguistic_tests.down.sql` | `d8d7a328cf4eccea` | L-2 ni olib tashlaydi, L-1 funksiyalarini tiklaydi. Moslashtirish yoki «faqat sinov» mashqlari bo'lsa to'xtaydi (ma'lumot yo'qolmasin) |

| `supabase/migrations/20261205120000_linguistic_topics.sql` (L-3) | `2b9de62cf026e5eb` | 1 yangi jadval (`lg_lecture_progress`; RLS, 1 siyosat), 3 bo'lim va 3 tur qo'shiladi (CHECK cheklovlari kengayadi), `lg_lectures`/`lg_exercises`/`lg_tests` ga ixtiyoriy ustunlar (maqsad, manba, kod, mavzu/bo'lim bog'lanishi; noyob kod indekslari), 5 yangi (`lg_mark_lecture`, `lg_topics`, `lg_admin_overview`, `lg_exercise_explanation`, `lg_my_attempts`) va 8 yangilangan `public.lg_*` funksiya (`lg_save_lecture`, `lg_save_exercise`, `lg_save_test`, `lg_set_test_status`, `lg_tests_overview`, `lg_answer`, `lg_test_attempt`, `lg_submit_test`), `private` yordamchilar (baholash, tekshiruv, kalit yashirish). `lg_exercises` o'qish huquqi ustun darajasiga o'tadi — `explanation` ustunisiz (izoh faqat funksiyalar orqali); `lg_test_attempts` — `score`/`total` siz, `lg_test_answers` — `correct` siz (yashirin natija faqat niqoblovchi funksiyalar orqali). Mavjud qatorlar o'zgarmaydi (yangi ustunlar `null`/standart) |
| Orqaga qaytarish: `supabase/rollback/20261205120000_linguistic_topics.down.sql` | `4a3ff44f386d57d3` | L-3 ni olib tashlaydi, L-2 funksiyalarini tiklaydi. L-3 ma'lumoti (yangi bo'lim/tur, mavzu maydonlari, mavzu/bo'lim testlari, «o'rganildi» belgilari) bo'lsa to'xtaydi |
Nishon: **asosiy lokal stek `pilla`** (`127.0.0.1:54322`). Sinov steki va production emas.

## 2b. L-1 + L-2 + L-3 repetitsiyasi (2026-12-04, ✅)

Asosiy baza faqat o'qildi (`pg_dump`); nusxa sinov stekidagi vaqtinchalik `l3_rehearsal` bazasida, keyin o'chirildi. Uchala migratsiya ketma-ket, keyin teskari tartibda uchta rollback.

| Tekshiruv | Natija |
|---|---|
| L-1, L-2, L-3 qo'llash | Xatosiz |
| Obyektlar | 9 `lg_` jadval, hammasida RLS; 8 siyosat; 23 public funksiya, SECURITY DEFINER'larning hammasida `search_path` qat'iy |
| Huquqlar | API rollarida `lg_` jadvallarga yozish huquqi 0 |
| Mavjud ma'lumot | `lg_` dan tashqari jadvallar qatorlari — farq 0 |
| Rollback himoyasi | L-3 ma'lumoti (yangi bo'limdagi mavzu) bor bazada L-3 rollback to'xtadi, hech narsa o'chmadi |
| Takroriy repetitsiya (izoh huquqi tuzatilgandan keyin, yangi SHA bilan) | Xuddi shu natijalar; 23 public funksiya |
| L-3 → L-2, L-2 → L-1, L-1 → asl | Xatosiz; har bosqichda sxema oldingi holat bilan farq 0; oxirida `public`/`private` sxemasi asl nusxa bilan farq 0, qatorlar farqi 0 |

Asosiy bazada `lg_` jadval — 0 (tegilmagan).

## 2a. L-1 + L-2 repetitsiyasi (2026-12-04, ✅)

Asosiy baza faqat o'qildi (`pg_dump`); nusxa sinov stekidagi vaqtinchalik `l2_rehearsal` bazasida, keyin o'chirildi. Skript: har ikki migratsiya ketma-ket bitta tranzaksiyadan, keyin teskari tartibda ikki rollback.

| Tekshiruv | Natija |
|---|---|
| L-1, L-2 qo'llash | Xatosiz |
| Obyektlar | 8 `lg_` jadval, hammasida RLS; 7 siyosat; 19 public funksiya, SECURITY DEFINER'larning hammasida `search_path` qat'iy |
| Huquqlar | API rollarida `lg_` jadvallarga yozish huquqi 0; `lg_exercise_keys` ga huquq 0 |
| Mavjud ma'lumot | `lg_` dan tashqari jadvallar qatorlari — farq 0 |
| L-2 rollback | Xatosiz; sxema L-1 holati bilan farq 0 qator |
| L-1 rollback | Xatosiz; `public`/`private` sxemasi asl nusxa bilan farq 0 qator; qatorlar farqi 0 |

Repetitsiyada topilgan va tuzatilgan nuqson: L-2 rollback jadvallarni birma-bir o'chirardi, `lg_tests_select` siyosati `lg_test_attempts` ga bog'liq bo'lgani uchun to'xtardi — endi to'rt jadval bitta `drop table` bilan o'chiriladi.

## 2. L-1 repetitsiyasi — joriy asosiy bazaning nusxasida (2026-12-04, ✅)

Asosiy baza faqat o'qildi (`pg_dump`, P va I qo'llangan holati, 67 jadval); nusxa sinov stekidagi vaqtinchalik bazada, keyin o'chirildi.

| Tekshiruv | Natija |
|---|---|
| Qo'llash (bitta tranzaksiya) | Xatosiz |
| Obyektlar | 4 jadval (RLS), 3 siyosat, 10 public funksiya; SECURITY DEFINER funksiyalarida `search_path` qat'iy |
| Huquqlar | `lg_exercise_keys` — API rollariga huquq 0; API rollarida yozish huquqi 0 |
| Mavjud ma'lumot | O'zgarmadi — faqat 4 ta bo'sh jadval qo'shildi |
| Orqaga qaytarish | Xatosiz; qator sonlari oldingi bilan bir xil; `public`/`private` sxemasi asosiy baza bilan **bir xil** (farq 0 qator) |

## 3. Tartib (egasi tasdiqlagach)

L branchi `preview/p-i-local` ga birlashtirilgach (asosiy papka, 3000-port), migratsiya CLI bilan qo'llanadi — preview'da barcha migratsiya fayllari bor, bazada esa faqat L yo'q:

```bash
B=~/Dev/PILLA-backups/$(date +%Y-%m-%d-%H%M)-before-l && mkdir -p "$B" && chmod 700 "$B"
docker exec supabase_db_pilla pg_dump -U postgres -Fc postgres > "$B/postgres.dump"
docker exec supabase_db_pilla pg_dumpall -U postgres --globals-only > "$B/globals.sql"
(cd "$B" && shasum -a 256 postgres.dump globals.sql > SHA256SUMS)
cd ~/Dev/PILLA                                  # preview/p-i-local (L birlashtirilgan)
shasum -a 256 supabase/migrations/20261205100000_linguistic_knowledge.sql   # b960cc15e992c55c…
shasum -a 256 supabase/migrations/20261205110000_linguistic_tests.sql       # e35cd3bec5c356cc…
shasum -a 256 supabase/migrations/20261205120000_linguistic_topics.sql      # 2b9de62cf026e5eb…
supabase migration list                         # faqat 20261205100000, 20261205110000, 20261205120000 qo'llanmagan
supabase migration up
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from pg_tables where tablename like 'lg\_%' and rowsecurity"   # 9
```

## 4. Orqaga qaytarish

- **Kontent va javoblar yo'q bo'lsa:** avval L-3: `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261205120000_linguistic_topics.down.sql` va `delete from supabase_migrations.schema_migrations where version = '20261205120000'`; keyin L-2: `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261205110000_linguistic_tests.down.sql` va `delete from supabase_migrations.schema_migrations where version = '20261205110000'`; keyin L-1: `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261205100000_linguistic_knowledge.down.sql`, keyin `delete from supabase_migrations.schema_migrations where version = '20261205100000'`. Repetitsiyada sxema asl holiga qaytgani isbotlangan.
- **Kontent kiritilgan bo'lsa:** 3-bo'limdagi zaxiradan `pg_restore` (keyingi o'zgarishlar yo'qoladi — avval egasi qaror qiladi).

## 5. Kontent paketi (ixtiyoriy, migratsiyadan keyin)

`content/linguistics/` dagi qoralamalar asosiy bazaga **avtomatik kiritilmaydi**. Egasi xohlasa: Admin login/paroli bilan `cd apps/web && node --env-file-if-exists=.env.local scripts/linguistics-import.mts --dry-run` (tekshiruv), keyin `--dry-run` siz. Hammasi qoralama; nashr — ekspert tekshiruvidan keyin Admin UI orqali. Sinov stekida tekshirilgan: 53 yangi qoralama, qayta ishga tushirish — 0 yangi / 53 yangilangan.
