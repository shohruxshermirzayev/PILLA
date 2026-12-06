-- Orqaga qaytarish: 20261211100000_linguistic_scripts.sql.
-- DIQQAT: kirill va yangi lotin yozuvidagi kontent (ma'ruza, mashq, sinov, yozma topshiriq) va unga oid talaba
-- urinishlari/natijalari o'chadi — ular yozuv ustunisiz lotin kontent bilan aralashib ketmasligi uchun. Lotin kontent
-- va uning progressi o'zgarmaydi.

drop function if exists public.lg_script_coverage();
drop function if exists public.lg_mark_variant_manual(text, uuid);

-- Lotin bo'lmagan mavzuga biriktirilgan rasm/fayl (20261210110000) bo'lsa — to'xtaydi: fayl storage'da qolib ketmasligi
-- uchun avval Admin interfeysida o'chiriladi (SQL storage obyektini o'chirmaydi).
do $$
begin
  if exists (select 1 from public.lg_media m join public.lg_lectures l on l.id = m.lecture_id where l.script <> 'latn') then
    raise exception 'lg scripts rollback: lotin bo''lmagan mavzularda rasm yoki fayl bor — avval ularni Admin interfeysida o''chiring';
  end if;
end;
$$;

-- Lotin bo'lmagan kontent va unga oid ma'lumot.
delete from public.lg_test_answers a using public.lg_test_attempts t, public.lg_tests x
 where a.attempt_id = t.id and t.test_id = x.id and x.script <> 'latn';
delete from public.lg_test_attempts t using public.lg_tests x where t.test_id = x.id and x.script <> 'latn';
delete from public.lg_test_items i using public.lg_tests x where i.test_id = x.id and x.script <> 'latn';
delete from public.lg_test_answers a using public.lg_exercises e where a.exercise_id = e.id and e.script <> 'latn';
delete from public.lg_test_items i using public.lg_exercises e where i.exercise_id = e.id and e.script <> 'latn';
delete from public.lg_tests where script <> 'latn';
delete from public.lg_attempts a using public.lg_exercises e where a.exercise_id = e.id and e.script <> 'latn';
delete from public.lg_exercise_keys k using public.lg_exercises e where k.exercise_id = e.id and e.script <> 'latn';
delete from public.lg_exercises where script <> 'latn';
delete from public.lg_essays s using public.lg_essay_tasks t where s.task_id = t.id and t.script <> 'latn';
delete from public.lg_essay_tasks where script <> 'latn';
delete from public.lg_lecture_progress p using public.lg_lectures l where p.lecture_id = l.id and l.script <> 'latn';
delete from public.lg_lectures where script <> 'latn';
delete from public.lg_revisions r
 where not exists (select 1 from public.lg_lectures l where l.id = r.entity_id)
   and not exists (select 1 from public.lg_exercises e where e.id = r.entity_id)
   and not exists (select 1 from public.lg_essay_tasks t where t.id = r.entity_id)
   and not exists (select 1 from public.lg_tests t where t.id = r.entity_id);

-- Tartib: guruh tekshiruvi 20261210100000 dagi holatiga.
do $$
declare
  v_def text := pg_get_functiondef('public.lg_reorder(text, text[])'::regprocedure);
  v_new text;
begin
  v_new := replace(v_def, 'count(distinct (l.section, l.parent_id, l.script))', 'count(distinct (l.section, l.parent_id))');
  v_new := replace(v_new, 'count(distinct (e.section, e.lecture_id, e.script))', 'count(distinct (e.section, e.lecture_id))');
  if v_new = v_def then
    raise exception 'lg scripts rollback: lg_reorder guruh tekshiruvi topilmadi';
  end if;
  execute v_new;
end;
$$;

-- Talaba ro'yxatlari: avvalgi (yozuvsiz) ko'rinish (20261210100000 dagidek).
drop function if exists public.lg_tests_overview(text);
alter function private.lg_tests_overview_all() set schema public;
alter function public.lg_tests_overview_all() rename to lg_tests_overview;
revoke all on function public.lg_tests_overview() from public;
grant execute on function public.lg_tests_overview() to authenticated;

drop function if exists public.lg_topics(text);
create function public.lg_topics()
returns table (
  lecture_id uuid, section text, title text, objective text, sort_order integer,
  done boolean, exercises integer, attempted integer, mastered integer, tests integer, parent_id uuid
)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select l.id, l.section, l.title, l.objective, l.position,
         exists (select 1 from public.lg_lecture_progress p where p.student_id = (select auth.uid()) and p.lecture_id = l.id),
         (select count(*)::integer from public.lg_exercises e where e.lecture_id = l.id and e.status = 'published' and e.audience = 'practice'),
         (select count(*)::integer from latest x join public.lg_exercises e on e.id = x.exercise_id
           where e.lecture_id = l.id and e.status = 'published' and e.audience = 'practice'),
         (select count(*)::integer from latest x join public.lg_exercises e on e.id = x.exercise_id
           where e.lecture_id = l.id and e.status = 'published' and e.audience = 'practice' and x.correct),
         (select count(*)::integer from public.lg_tests t where t.lecture_id = l.id and t.status = 'published'),
         l.parent_id
    from public.lg_lectures l
    left join public.lg_lectures p on p.id = l.parent_id
    join unnest(private.lg_sections()) with ordinality as s(section, ord) on s.section = l.section
   where l.status = 'published' and (select private.is_active())
   order by s.ord, coalesce(p.position, l.position), coalesce(p.created_at, l.created_at), coalesce(p.id, l.id), l.parent_id is not null, l.position, l.created_at;
$$;

drop function if exists public.lg_progress(text);
create function public.lg_progress()
returns table (section text, published integer, attempted integer, mastered integer)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    join public.lg_exercises e on e.id = a.exercise_id and e.status = 'published' and e.audience = 'practice'
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select s.section,
         (select count(*)::integer from public.lg_exercises e where e.section = s.section and e.status = 'published' and e.audience = 'practice'),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section and l.correct)
  from unnest(private.lg_sections()) with ordinality as s(section, ord)
  where (select private.is_active())
  order by s.ord;
$$;

drop function if exists public.lg_mistakes(text);
create function public.lg_mistakes()
returns table (exercise_id uuid, section text, prompt text, last_answer jsonb, answered_at timestamptz, wrong_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct, a.answer, a.created_at
    from public.lg_attempts a
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select l.exercise_id, e.section, e.prompt, l.answer, l.created_at,
         (select count(*)::integer from public.lg_attempts a where a.student_id = (select auth.uid()) and a.exercise_id = l.exercise_id and not a.correct)
  from latest l
  join public.lg_exercises e on e.id = l.exercise_id and e.status = 'published' and e.audience = 'practice'
  where not l.correct and (select private.is_active())
  order by l.created_at desc
  limit 200;
$$;

drop function if exists public.lg_my_attempts(text);
create function public.lg_my_attempts()
returns table (id uuid, test_id uuid, title text, purpose text, submitted_at timestamptz, score integer, total integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, t.id, t.title, t.purpose, a.submitted_at,
         case when h.hidden then null else a.score end,
         case when h.hidden then null else a.total end
    from public.lg_test_attempts a
    join public.lg_tests t on t.id = a.test_id
    cross join lateral (select private.lg_result_hidden(a.student_id, a.test_id) as hidden) h
   where a.student_id = (select auth.uid()) and a.status = 'submitted' and private.is_active()
   order by a.submitted_at desc
   limit 50;
$$;

revoke all on function public.lg_topics() from public;
revoke all on function public.lg_progress() from public;
revoke all on function public.lg_mistakes() from public;
revoke all on function public.lg_my_attempts() from public;
grant execute on function public.lg_topics() to authenticated;
grant execute on function public.lg_progress() to authenticated;
grant execute on function public.lg_mistakes() to authenticated;
grant execute on function public.lg_my_attempts() to authenticated;

-- Saqlash funksiyalari: o'ram o'chadi, asosiy funksiya avvalgi nomi va joyiga qaytadi (kod tekshiruvi — butun jadval).
drop function if exists public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid, text, uuid, text);
drop function if exists public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text, text, uuid, text);
drop function if exists public.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text, text, uuid, text);
drop function if exists public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer, text, uuid, text);
drop function if exists private.lg_prepare_script(text, uuid, text, uuid, text);
drop function if exists private.lg_reset_script();

do $$
declare
  v_fn record;
  v_def text;
  v_new text;
begin
  for v_fn in
    select * from (values
      ('private.lg_save_lecture_core(uuid, integer, text, text, text, integer, text, text, text, text, uuid)', 'lg_lectures', 'l'),
      ('private.lg_save_exercise_core(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text)', 'lg_exercises', 'e'),
      ('private.lg_save_test_core(uuid, integer, text, text, text, integer, uuid[], text, uuid, text)', 'lg_tests', 't')
    ) as f(signature, tbl, alias)
  loop
    v_def := pg_get_functiondef(v_fn.signature::regprocedure);
    v_new := replace(
      v_def,
      format(' and %1$s.script = coalesce((select x.script from public.%2$I x where x.id = p_id), private.lg_new_script())', v_fn.alias, v_fn.tbl),
      ''
    );
    if v_new = v_def then
      raise exception 'lg scripts rollback: % kod tekshiruvi topilmadi', v_fn.signature;
    end if;
    execute v_new;
  end loop;
end;
$$;

alter function private.lg_save_lecture_core(uuid, integer, text, text, text, integer, text, text, text, text, uuid) rename to lg_save_lecture;
alter function private.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid) set schema public;
alter function private.lg_save_exercise_core(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) rename to lg_save_exercise;
alter function private.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) set schema public;
alter function private.lg_save_test_core(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) rename to lg_save_test;
alter function private.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) set schema public;
alter function private.lg_save_essay_task_core(uuid, integer, text, uuid, text, text, text, integer, integer) rename to lg_save_essay_task;
alter function private.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer) set schema public;
grant execute on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid) to authenticated;
grant execute on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) to authenticated;
grant execute on function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) to authenticated;
grant execute on function public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer) to authenticated;

-- Aralashmaslik triggerlari.
drop trigger if exists lg_test_items_script on public.lg_test_items;
drop trigger if exists lg_lectures_script_guard on public.lg_lectures;
drop trigger if exists lg_exercises_script_guard on public.lg_exercises;
drop trigger if exists lg_tests_script_guard on public.lg_tests;
drop trigger if exists lg_essay_tasks_script_guard on public.lg_essay_tasks;
drop function if exists private.lg_test_item_script();
drop function if exists private.lg_script_guard();

create or replace function private.lg_revision_content(p_row jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_row - array[
    'id', 'status', 'revision', 'created_by', 'updated_by', 'published_by', 'first_published_at', 'published_at',
    'created_at', 'updated_at', 'expert_reviewed_by', 'expert_reviewed_at', 'position'
  ];
$$;

-- Ustunlar va indekslar.
drop index if exists public.lg_lectures_code_idx;
drop index if exists public.lg_exercises_code_idx;
drop index if exists public.lg_tests_code_idx;
alter table public.lg_lectures drop column if exists script, drop column if exists variant_of, drop column if exists origin;
alter table public.lg_exercises drop column if exists script, drop column if exists variant_of, drop column if exists origin;
alter table public.lg_tests drop column if exists script, drop column if exists variant_of, drop column if exists origin;
alter table public.lg_essay_tasks drop column if exists script, drop column if exists variant_of, drop column if exists origin;
create unique index lg_lectures_code_idx on public.lg_lectures (code) where code is not null;
create unique index lg_exercises_code_idx on public.lg_exercises (code) where code is not null;
create unique index lg_tests_code_idx on public.lg_tests (code) where code is not null;

drop function if exists private.lg_new_script();
drop function if exists private.lg_new_variant_of();
drop function if exists private.lg_new_origin();
drop function if exists private.lg_scripts();
