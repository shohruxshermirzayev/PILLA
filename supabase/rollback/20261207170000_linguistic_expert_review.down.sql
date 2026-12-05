-- Orqaga qaytarish: 20261207170000_linguistic_expert_review.sql (ekspert ko'rigi belgilari o'chadi).
drop function if exists public.lg_set_expert_review(text, uuid, boolean);
drop function if exists private.lg_is_expert();
drop trigger if exists lg_lectures_clear_expert_review on public.lg_lectures;
drop trigger if exists lg_exercises_clear_expert_review on public.lg_exercises;
drop trigger if exists lg_tests_clear_expert_review on public.lg_tests;
drop trigger if exists lg_essay_tasks_clear_expert_review on public.lg_essay_tasks;
drop function if exists private.lg_clear_expert_review();
alter table public.lg_lectures drop column if exists expert_reviewed_by, drop column if exists expert_reviewed_at;
alter table public.lg_exercises drop column if exists expert_reviewed_by, drop column if exists expert_reviewed_at;
alter table public.lg_tests drop column if exists expert_reviewed_by, drop column if exists expert_reviewed_at;
alter table public.lg_essay_tasks drop column if exists expert_reviewed_by, drop column if exists expert_reviewed_at;
