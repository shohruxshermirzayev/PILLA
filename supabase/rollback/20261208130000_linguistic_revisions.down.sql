-- Orqaga qaytarish: 20261208130000_linguistic_revisions.sql (kontent tarixi o'chadi; joriy kontent o'zgarmaydi).
drop function if exists public.lg_revision_history(text, uuid, integer);
drop trigger if exists lg_lectures_forget_revisions on public.lg_lectures;
drop trigger if exists lg_exercises_forget_revisions on public.lg_exercises;
drop trigger if exists lg_essay_tasks_forget_revisions on public.lg_essay_tasks;
drop trigger if exists lg_lectures_record_revision on public.lg_lectures;
drop trigger if exists lg_exercises_record_revision on public.lg_exercises;
drop trigger if exists lg_essay_tasks_record_revision on public.lg_essay_tasks;
drop function if exists private.lg_forget_revisions();
drop function if exists private.lg_record_revision();
drop function if exists private.lg_revision_content(jsonb);
drop table if exists public.lg_revisions;
