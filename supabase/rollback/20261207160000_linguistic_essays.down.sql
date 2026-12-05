-- Orqaga qaytarish: 20261207160000_linguistic_essays.sql (yozma javoblar ham o'chadi — avval zaxira).
drop function if exists public.lg_review_essay(uuid, text, text);
drop function if exists public.lg_essay_queue(text, integer, uuid);
drop function if exists public.lg_submit_essay(uuid, text);
drop function if exists public.lg_set_essay_task_status(uuid, text);
drop function if exists public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer);
drop table if exists public.lg_essays;
drop table if exists public.lg_essay_tasks;
drop function if exists private.lg_word_count(text);
drop function if exists private.lg_can_review_essay(uuid);
