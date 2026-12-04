# L moduli — asosiy lokal bazaga migratsiya rejasi (egasining tasdig'i kerak)

**Holat (2026-12-04):** reja tayyor, repetitsiya ✅. **Asosiy bazaga hali hech narsa qo'llanmagan.**

## 1. Nima qo'llanadi

| Fayl | SHA-256 (boshi) | Nimani o'zgartiradi |
|---|---|---|
| `supabase/migrations/20261205100000_linguistic_knowledge.sql` | `b960cc15e992c55c` | 4 jadval (`lg_lectures`, `lg_exercises`, `lg_exercise_keys`, `lg_attempts`; hammasida RLS), 3 `SELECT` siyosati (kalitlar jadvalida siyosat ham, huquq ham yo'q), 10 ta `public.lg_*` funksiya, 7 ta `private.lg_*` yordamchi, 3 indeks. Seed ma'lumot, trigger, Storage — yo'q. Mavjud jadval yoki obyekt o'zgarmaydi |
| Orqaga qaytarish: `supabase/rollback/20261205100000_linguistic_knowledge.down.sql` | `fb16edea2a0d0bfc` | Yuqoridagilarni olib tashlaydi (L ma'lumoti bilan birga) |

Nishon: **asosiy lokal stek `pilla`** (`127.0.0.1:54322`). Sinov steki va production emas.

## 2. Repetitsiya — joriy asosiy bazaning nusxasida (2026-12-04, ✅)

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
supabase migration list                         # faqat 20261205100000 qo'llanmagan
supabase migration up
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from pg_tables where tablename like 'lg\_%' and rowsecurity"   # 4
```

## 4. Orqaga qaytarish

- **Kontent va javoblar yo'q bo'lsa:** `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261205100000_linguistic_knowledge.down.sql`, keyin `delete from supabase_migrations.schema_migrations where version = '20261205100000'`. Repetitsiyada sxema asl holiga qaytgani isbotlangan.
- **Kontent kiritilgan bo'lsa:** 3-bo'limdagi zaxiradan `pg_restore` (keyingi o'zgarishlar yo'qoladi — avval egasi qaror qiladi).
