-- L moduli migratsiyasini orqaga qaytarish (20261205100000_linguistic_knowledge.sql). Modulning barcha ma'lumotini
-- (ma'ruzalar, mashqlar, javoblar) o'chiradi — avval zaxira. Faqat bitta tranzaksiyada:
--   psql -v ON_ERROR_STOP=1 -1 -f supabase/rollback/20261205100000_linguistic_knowledge.down.sql
-- Keyin: delete from supabase_migrations.schema_migrations where version = '20261205100000';
drop function if exists public.lg_mistakes();
drop function if exists public.lg_progress();
drop function if exists public.lg_answer(uuid, jsonb);
drop function if exists public.lg_exercise_key(uuid);
drop function if exists public.lg_delete_exercise(uuid);
drop function if exists public.lg_set_exercise_status(uuid, text);
drop function if exists public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text);
drop function if exists public.lg_delete_lecture(uuid);
drop function if exists public.lg_set_lecture_status(uuid, text);
drop function if exists public.lg_save_lecture(uuid, integer, text, text, text, integer);
drop table if exists public.lg_attempts;
drop table if exists public.lg_exercise_keys;
drop table if exists public.lg_exercises;
drop table if exists public.lg_lectures;
drop function if exists private.lg_answer_key_valid(text, jsonb, jsonb);
drop function if exists private.lg_options_valid(text, jsonb);
drop function if exists private.lg_normalize(text);
drop function if exists private.lg_can_edit();
drop function if exists private.lg_can_manage();
drop function if exists private.lg_source_types();
drop function if exists private.lg_sections();
