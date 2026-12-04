-- I moduli: reja versiyalarini orqaga qaytarish (20261204110000_il_lesson_versions.sql). Versiyalar tarixini
-- o'chiradi (rejalarning o'zi qoladi) — avval zaxira. 20261204100000 ni qaytarishdan OLDIN bajariladi:
--   psql -v ON_ERROR_STOP=1 -1 -f supabase/rollback/20261204110000_il_lesson_versions.down.sql
-- Keyin: delete from supabase_migrations.schema_migrations where version = '20261204110000';
drop trigger if exists il_lessons_record_version on public.il_lessons;
drop function if exists private.il_record_version();
drop table if exists public.il_lesson_versions;
