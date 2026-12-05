# L-2 (Loyihalar) — asosiy lokal bazaga migratsiya rejasi (egasining tasdig'i kerak)

**Holat (2026-12-05):** repetitsiya ✅. Sinov stekiga (`pilla_iso`) qo'llangan. **Asosiy lokal bazaga (`pilla`, 54322) 2026-12-05 da egasining so'rovi bilan qo'llandi** (lokal ko'rish, `localhost:3000`): avval zaxira olindi (`pg_dump -Fc`, sessiya ishchi papkasida), joriy baza nusxasida repetitsiya qaytadan o'tdi, keyin 3-bo'lim tartibida qo'llandi. Tekshiruv: RLS 15/15, siyosat 15, `anon` uchun ochiq funksiya 0, bucket yopiq. Lokal ko'rish uchun sinov rejimi yoqildi (bazada va `PAYMENTS_TEST_MODE=on` bilan ishga tushirilgan dev serverda; manzil loopback). **Production'ga hech narsa qo'llanmagan.**

## 1. Nima qo'llanadi

| Fayl | SHA-256 (boshi) | Nimani o'zgartiradi |
|---|---|---|
| `supabase/migrations/20261205130000_project_learning.sql` | `def54b466d792928` | 15 ta `pj_` jadval (hammasida RLS, 15 ta `SELECT` siyosati), `private.pj_settings` (1 qator), `private.pj_uploads`, 42 ta `public.pj_*` va 22 ta `private.pj_*` funksiya, yopiq `project-files` bucket va unga 2 siyosat (o'qish, o'chirish). Mavjud jadval yoki qator o'zgarmaydi |
| Orqaga qaytarish: `supabase/rollback/20261205130000_project_learning.down.sql` | `9b64cce802c7dab0` | Yuqoridagilarni olib tashlaydi (L-2 ma'lumoti bilan birga). Bucket'da fayl bo'lsa to'xtaydi |

Nishon: **asosiy lokal stek `pilla`** (`127.0.0.1:54322`). Sinov steki va production emas.

## 2. Repetitsiya (2026-12-05, ✅)

Asosiy baza faqat o'qildi (`pg_dump`). Nusxa sinov stekidagi vaqtinchalik `pj_rehearsal` bazasida tiklandi, tekshiruvdan keyin o'chirildi. Skript: `pj/rehearse.sh` (sessiya ishchi papkasi).

| Tekshiruv | Natija |
|---|---|
| Qo'llash | Xatosiz (`ON_ERROR_STOP`, bitta tranzaksiya) |
| RLS | 15/15 jadvalda yoqilgan; 15 siyosat |
| `SECURITY DEFINER` funksiyalarda `search_path` qat'iy belgilanmagani | 0 |
| API rollarida `pj_` jadvallarga yozish huquqi | 0 |
| `anon` chaqira oladigan `pj_` funksiyalar | 0 |
| Bucket | `project-files`, `public = false` |
| Sozlama | narx 10 000, sinov rejimi o'chiq |
| Mavjud ma'lumot | `pj_` dan tashqari jadvallar qatorlari — farq 0 |
| Rollback | Xatosiz. Sxema (`public`, `private`, `storage`) boshlang'ich nusxa bilan farq 0, qatorlar farqi 0 |
| Qayta qo'llash | Xatosiz |

Xavfsizlik tuzatishidan keyin (Storage'ga faqat server yozadi) repetitsiya yangi fayllar bilan qaytadan o'tkazildi — natijalar yuqoridagidek.

## 3. Qo'llash tartibi (egasi ruxsat bergandan keyin)

1. Zaxira: `docker exec supabase_db_pilla pg_dump -U postgres -Fc postgres > pilla-before-pj.dump` (hajmi tekshiriladi).
2. Fayl o'zgarmaganini tekshirish: SHA-256 yuqoridagi jadval bilan bir xil bo'lishi kerak.
3. Qo'llash: `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/migrations/20261205130000_project_learning.sql`, keyin `supabase_migrations.schema_migrations` ga versiyani yozish.
4. `notify pgrst, 'reload schema'`.
5. Tekshiruv: 2-bo'limdagi so'rovlar (RLS, huquqlar, bucket, sozlama).
6. Sinov rejimi asosiy bazada **o'chiq qoladi**. Uni yoqish — alohida qaror (faqat lokal ko'rish uchun).

## 4. Orqaga qaytarish

1. Bucket'dagi fayllarni Storage API orqali o'chirish (SQL bilan o'chirilsa fayllar yetim qoladi).
2. `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261205130000_project_learning.down.sql`.
3. `delete from supabase_migrations.schema_migrations where version = '20261205130000'`.

Bu amal L-2 ning barcha ma'lumotini o'chiradi: loyihalar, versiyalar, buyurtmalar, to'lov yozuvlari, huquqlar. Haqiqiy to'lov bo'lgan bazada buyurtmalar avval alohida eksport qilinadi.
