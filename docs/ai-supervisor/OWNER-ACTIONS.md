# Egasi bajaradigan amallar (tayyor buyruqlar)

**Yangilangan:** 2026-12-03. Claude bu amallarni bajarishga urindi (egasi ruxsat bergan), lekin Claude Code'ning avtomatik xavfsizlik tekshiruvi asosiy bazani o'zgartiradigan buyruqlarni rad etdi. Zaxira tayyor va tekshirilgan — quyidagi buyruqlarni terminalda o'zingiz bajaring (yoki Claude Code sozlamalarida shu buyruqlarga ruxsat qoidasi qo'shing).

## 0. Zaxira (bajarilgan, 2026-12-03)

`/Users/macbook/Dev/PILLA-backups/2026-12-03-before-q1/` — `postgres.dump` (butun asosiy lokal baza, `pg_dump -Fc`), `globals.sql` (rollar), `storage.tgz` (Storage fayllari, 29 ta), `SHA256SUMS`.
Tekshiruv: vaqtinchalik bazaga tiklandi — `auth.users` 28, `profiles` 27, `user_roles` 3, `portfolio_achievements` 13, `storage.objects` 29, `audit_logs` 72 (jonli baza bilan bir xil); vaqtinchalik baza o'chirildi.

## 1. 26 ta test qoldig'ini o'chirish

Faqat 2026-11-30 integratsiya testlaridan qolgan sun'iy hisoblar (`web_…`, `rc_…`). Haqiqiy 2 ta hisob (Admin; ekspert+talaba) tegilmaydi. Skript avval tekshiradi (aynan 26 ta, andozaga mos, faol rol yo'q, Storage fayli yo'q), keyin o'chiradi va boshqa yozuvlar o'zgarmaganini tekshiradi; shart bajarilmasa — hech narsa o'zgarmaydi.

```bash
R=~/Dev/PILLA-backups/2026-12-03-test-residue
# 1) Quruq ishga tushirish (hech narsa o'chmaydi, natijani ko'rsatadi):
docker exec -i supabase_db_pilla psql -U postgres -X -v ON_ERROR_STOP=1 < "$R/delete-test-residue.sql"
# 2) Haqiqiy o'chirish:
docker exec -i supabase_db_pilla psql -U postgres -X -v ON_ERROR_STOP=1 -v confirm=DELETE < "$R/delete-test-residue.sql"
# Tekshirish: 2 ta hisob qolishi kerak
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from auth.users"
```

Orqaga qaytarish: `docker exec -i supabase_db_pilla psql -U postgres -X -v ON_ERROR_STOP=1 -1 < "$R/restore.sql"`.

## 2. Q-1 — P migratsiyalarini asosiy lokal bazaga qo'llash

Faqat yangi obyektlar qo'shiladi (mavjud jadvallar o'zgarmaydi). Shartlar: asosiy papka P kodi bor branchda (`fix/p-upload-cancel` yoki `feat/p-pedagogical-observation`).

```bash
cd ~/Dev/PILLA
git branch --show-current                     # fix/p-upload-cancel yoki feat/p-pedagogical-observation
shasum -a 256 supabase/migrations/20261202100000_pedagogical_observation.sql supabase/migrations/20261202100100_po_seed_content.sql
#   49a25f26… va 39e22ee5… bo'lishi shart (migration-audit.md)
supabase migration list                       # faqat 20261202100000 va 20261202100100 qo'llanmagan
supabase migration up                         # faqat shu ikkitasi; db reset ishlatilmaydi
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from pg_tables where tablename like 'po\_%'"   # 7
docker exec supabase_db_pilla psql -U postgres -tAc "select code, version, status from public.po_maps union all select code, version, status from public.po_rubrics"   # 2 qator, draft
```

Keyin brauzerda (Admin bilan): `/uz/observation/manage` — statistika; `/manage/versions` — xarita v1 va rubrika v1 «Qoralama»; yangi dars qoralamasi va video. Talabalar kutubxonasi ekspert xulosasi va e'londan keyin to'ladi (D-69). To'liq ssenariylar: `docs/modules/pedagogical-observation/docs/launch-readiness.md` 6-bo'lim.

Orqaga qaytarish (faqat zarur bo'lsa, P ma'lumotlarini o'chiradi): `migration-audit.md` 5-bo'lim (`psql -v ON_ERROR_STOP=1 -1 -f supabase/rollback/20261202100000_pedagogical_observation.down.sql`, keyin `schema_migrations` dan ikki versiya); butun baza — `pg_restore` zaxiradan.

## 3. Pull request'lar (GitHub veb-interfeysi; Claude'da GitHub avtorizatsiyasi yo'q)

Tartib (har biri `develop` ga; avvalgisi merge bo'lgach keyingisi):

| № | Branch | Mazmun | CI |
|---|---|---|---|
| 1 | `feat/portfolio-launch` | Portfolio, ixtiyoriy TOTP (D-67), parol almashtirish, 2 migratsiya | Run 91 ✅ |
| 2 | `fix/p-upload-cancel` (P + J-22) | P moduli to'liq (`feat/p-pedagogical-observation` ning hamma commitlari + J-22). Hujjatlar `feat/p` da — undan keyin yoki birga | Run 130 ✅ |
| 3 | `fix/auth-session-isolation` | «Seans eskirgan», cookie doirasi, test bazasi himoyasi | Run 129 ✅ |
| 4 | `feat/i-integration` | I moduli MVP (PL ustida) | Run 132 ✅ |
| — | `docs/coordinator-audit` | Koordinator auditi (faqat hujjat) | Run 125 ✅ |

PR havolasi: `https://github.com/shohruxshermirzayev/PILLA/compare/develop...<branch>`. PR tavsifida: mazmun, migratsiyalar `develop` ga merge bilan bazaga qo'llanmasligi, CI run raqami; PR №1 da PL-1 (TOTP'siz Admin) va optional_mfa rollback ogohlantirishi (COORDINATOR-AUDIT 3.8).

**Konflikt kutiladigan umumiy fayllar** (2–4 PR'lar): `apps/web/messages/*.json`, `components/account/account-sections.tsx`, `supabase/tests/rls-defaults.test.ts`, `supabase/tests/support/{api,database}.ts`, `.github/workflows/ci.yml` (test chegaralari). Hal qilish: ikkala tomonning qo'shimchalarini saqlash; `pnpm i18n:cyrl`, `pnpm i18n:check`.

## 4. Sinov steki (doimiy joy)

`/Users/macbook/Dev/PILLA-sinov-steki/` — `supabase/` (konfiguratsiya, o'z JWT kaliti `signing_keys.json`), `env.sh`, `test-env.sh` (testlar uchun muhit), `env.local.iso` (dev serverni sinov stekiga ulash uchun `.env.local` nusxasi), `sinov-admin.txt` (sun'iy test Admin paroli). Hammasi 600/700 huquqli, repozitoriyga tushmaydi.
Ishga tushirish: `supabase start --workdir ~/Dev/PILLA-sinov-steki` (ma'lumot Docker hajmida saqlanadi).
