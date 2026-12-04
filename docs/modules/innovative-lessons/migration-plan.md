# I moduli — asosiy lokal bazaga migratsiya rejasi (egasining tasdig'i kerak)

**Holat:** ✅ **asosiy lokal bazaga qo'llandi** — 2026-12-04 ~10:22, egasining tasdig'i bilan.
- Zaxira: `~/Dev/PILLA-backups/2026-12-04-1021-before-i/` (SHA256 to'g'ri; sinov stekida tiklanib tekshirildi — 65 jadval, qator sonlari bir xil).
- Xeshlar mos (`60c908319b19bb67`, `b885129babf203ee`); ikkala fayl bitta tranzaksiyada qo'llandi, `schema_migrations` ga yozildi.
- Tekshiruv: 2 jadval (RLS), 3 siyosat, 1 trigger, 4 public funksiya, `search_path` qat'iy, anon va API yozish huquqi yo'q; mavjud ma'lumot o'zgarmagan (faqat 2 bo'sh jadval qo'shildi); PostgREST yangi jadvallarni ko'radi (anonimga `42501`).
- Ko'rish: `http://localhost:3001/uz/integration` (5-bo'limdagi usul, koordinator papkasi `feat/i-integration` da).
Quyidagi reja tarix sifatida saqlanadi.

## 1. Nima qo'llanadi

| Fayl | SHA-256 (boshi) | Nimani o'zgartiradi |
|---|---|---|
| `supabase/migrations/20261204100000_innovative_lessons.sql` (faqat `feat/i-integration` branchida) | `60c908319b19bb67` | 1 jadval `public.il_lessons` (RLS yoqilgan); 2 ta `SELECT` siyosati (`il_lessons_select_own` — muallif o'zinikini, `il_lessons_select_reviewer` — Admin yoki I ga biriktirilgan Expert topshirilganlarini); yozish faqat 4 ta `SECURITY DEFINER` funksiya orqali (`il_save_lesson`, `il_submit_lesson`, `il_delete_lesson`, `il_review_lesson`) va 8 ta `private.il_*` tekshiruv funksiyasi; 3 ta indeks; audit yozuvlari (`integration.lesson_*`). Trigger, seed ma'lumot, Storage — yo'q. Mavjud jadval yoki obyekt o'zgarmaydi |
| `supabase/migrations/20261204110000_il_lesson_versions.sql` | `b885129babf203ee` | 1 jadval `public.il_lesson_versions` (RLS; 1 `SELECT` siyosati — muallif yoki ko'rib chiquvchi, rejaning o'zidek); 1 trigger `il_lessons_record_version` (`il_lessons.status` o'zgarganda: topshirildi → yangi versiya, ko'rib chiqildi → qaror oxirgi versiyaga); `private.il_record_version()`; mavjud topshirilgan rejalar uchun 1-versiya (asosiy bazada rejalar yo'q — 0 qator). API rollarida yozish huquqi yo'q |
| Orqaga qaytarish: `supabase/rollback/20261204110000_il_lesson_versions.down.sql` (avval), `supabase/rollback/20261204100000_innovative_lessons.down.sql` (keyin) | `68056b6378fbb199`, `aa92c058c94bdacf` | Yuqoridagilarni olib tashlaydi |

Nishon: **asosiy lokal stek `pilla`** (`127.0.0.1:54322`). Sinov steki (5562x) va production emas.

## 2. Repetitsiya — joriy asosiy bazaning nusxasida (2026-12-04, ✅; versiyalar migratsiyasi bilan qayta — ✅)

Asosiy baza faqat o'qildi (`pg_dump`, P qo'llangan holati); nusxa sinov stekida vaqtinchalik bazaga tiklandi (65 jadval, qator sonlari bir xil), keyin o'chirildi.

| Tekshiruv | Natija |
|---|---|
| Qo'llash (bitta tranzaksiya) | Xatosiz |
| Mavjud ma'lumot | O'zgarmadi — faqat yangi `il_lessons` (0 qator) qo'shildi |
| RLS va huquqlar | `anon` — «permission denied»; API rollarida yozish huquqi yo'q; barcha SECURITY DEFINER funksiyalarda `search_path` qat'iy |
| Xulq | Talaba o'z rejasini saqlaydi va faqat uni ko'radi; talaba `il_review_lesson` chaqirsa — `PL001` («not found») |
| Orqaga qaytarish | Xatosiz; qator sonlari oldingi holat bilan bir xil; `public`/`private` sxemasi joriy asosiy baza bilan **bir xil** (farq 0 qator) |
| Versiyalar migratsiyasi bilan (ikkalasi, keyin teskari tartibda orqaga) | Qo'llash xatosiz; 2 jadval (RLS), 3 siyosat, 1 trigger, API yozish huquqi 0; orqaga qaytarishdan keyin sxema farqi 0 qator |

## 3. Xavflar

| Xavf | Daraja | Chora |
|---|---|---|
| `supabase migration up` ishlatib bo'lmaydi: asosiy papka P branchida (I fayli yo'q), I branchida esa P migratsiya fayllari yo'q (`supabase migration list` I branchidan: `20261202100000` va `20261202100100` bazada bor, lokal fayli yo'q — 2026-12-04 tekshirildi; bunday nomuvofiqlikda `migration up` to'xtaydi) | — | `psql` bilan bitta tranzaksiyada qo'llash va `schema_migrations` ga CLI yozadigan qatorni qo'shish (4-bo'lim). Branchlar birlashtirilganda CLI bu versiyani «qo'llangan» deb ko'radi |
| Mavjud ma'lumotga ta'sir | Past | Faqat yangi jadval; repetitsiyada isbotlangan |
| Orqaga qaytarish ma'lumotni yo'qotadi | Foydalanish boshlangach yuqori | `down.sql` barcha I rejalarini o'chiradi — foydalanish boshlangach faqat zaxiradan |
| I interfeysi 3000-portda ko'rinmaydi | — | Dev server P kodidan ishlaydi; I kodi `feat/i-integration` da. Birlashtirish taqiqlangan — shuning uchun I alohida dev server bilan (5-bo'lim) yoki PR'lar birlashtirilgach |

## 4. Tartib (egasi tasdiqlagach)

```bash
B=~/Dev/PILLA-backups/$(date +%Y-%m-%d-%H%M)-before-i && mkdir -p "$B" && chmod 700 "$B"
docker exec supabase_db_pilla pg_dump -U postgres -Fc postgres > "$B/postgres.dump"
docker exec supabase_db_pilla pg_dumpall -U postgres --globals-only > "$B/globals.sql"
(cd "$B" && shasum -a 256 postgres.dump globals.sql > SHA256SUMS)
cd ~/Dev/PILLA-KOORDINATOR            # feat/i-integration
shasum -a 256 supabase/migrations/20261204100000_innovative_lessons.sql   # 60c908319b19bb67…
docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/migrations/20261204100000_innovative_lessons.sql
docker exec supabase_db_pilla psql -U postgres -c "insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261204100000', 'innovative_lessons', '{}')"
shasum -a 256 supabase/migrations/20261204110000_il_lesson_versions.sql   # b885129babf203ee…
docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/migrations/20261204110000_il_lesson_versions.sql
docker exec supabase_db_pilla psql -U postgres -c "insert into supabase_migrations.schema_migrations (version, name, statements) values ('20261204110000', 'il_lesson_versions', '{}')"
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from pg_tables where tablename like 'il\_%' and rowsecurity"   # 2
```

## 5. I'ni brauzerda ko'rish (birlashtirishsiz)

Asosiy papka va 3000-port P'da qoladi. I kodi koordinator papkasidan alohida portda, asosiy stek muhiti bilan (`.env.local` o'zgartirilmaydi va nusxalanmaydi — o'zgaruvchilar jarayonga beriladi):

```bash
cd ~/Dev/PILLA-KOORDINATOR/apps/web
set -a; . ~/Dev/PILLA/apps/web/.env.local; set +a
corepack pnpm exec next dev -p 3001
```

`http://localhost:3001/uz/integration` — xuddi shu hisoblar bilan kiriladi (bir xil Supabase).

## 6. Orqaga qaytarish

- **Rejalar yo'q bo'lsa:** avval `supabase/rollback/20261204110000_il_lesson_versions.down.sql`, keyin `supabase/rollback/20261204100000_innovative_lessons.down.sql` (har biri `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < …`), so'ng `delete from supabase_migrations.schema_migrations where version in ('20261204110000', '20261204100000')`. Repetitsiyada sxema asl holiga qaytgani isbotlangan.
- **Rejalar bor bo'lsa:** 4-bo'limdagi zaxiradan `pg_restore` (keyingi o'zgarishlar yo'qoladi — avval egasi qaror qiladi).
