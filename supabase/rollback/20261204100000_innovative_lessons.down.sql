-- I moduli migratsiyasini orqaga qaytarish (20261204100000_innovative_lessons.sql). Modulning barcha ma'lumotini
-- o'chiradi — avval zaxira. Faqat bitta tranzaksiyada:
--   psql -v ON_ERROR_STOP=1 -1 -f supabase/rollback/20261204100000_innovative_lessons.down.sql
-- Keyin: delete from supabase_migrations.schema_migrations where version = '20261204100000';
drop function if exists public.il_review_lesson(uuid, text, text);
drop function if exists public.il_delete_lesson(uuid);
drop function if exists public.il_submit_lesson(uuid, integer);
drop function if exists public.il_save_lesson(uuid, integer, text, integer, text[], text, text, text[], jsonb, jsonb);
drop table if exists public.il_lessons;
drop function if exists private.il_can_review(uuid);
drop function if exists private.il_competencies_valid(text[]);
drop function if exists private.il_subjects_valid(text[]);
drop function if exists private.il_materials_valid(jsonb);
drop function if exists private.il_stages_valid(jsonb);
drop function if exists private.il_text_ok(text, integer, integer);
drop function if exists private.il_methods();
drop function if exists private.il_subjects();
