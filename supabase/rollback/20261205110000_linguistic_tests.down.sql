-- L-2 (20261205110000_linguistic_tests.sql) ni orqaga qaytarish: sinov jadvallari va funksiyalari olib tashlanadi,
-- mashq funksiyalari L-1 holatiga qaytadi. Sinov urinishlari va natijalari YO'QOLADI.
-- Xavfsizlik: moslashtirish turidagi yoki «faqat sinov» mashqlari bo'lsa, skript to'xtaydi — ular L-1 qoidalariga
-- sig'maydi (yoki talabaga ochilib qoladi). Avval egasi ular bilan nima qilishni hal qiladi.
-- Ishga tushirish: psql -v ON_ERROR_STOP=1 -1 < shu fayl; keyin
--   delete from supabase_migrations.schema_migrations where version = '20261205110000';
do $$
begin
  if exists (select 1 from public.lg_exercises where kind = 'matching' or audience = 'test') then
    raise exception 'L-2 kontenti bor (moslashtirish yoki faqat sinov mashqlari) — orqaga qaytarish to''xtatildi';
  end if;
end;
$$;

drop function public.lg_test_stats(uuid);
drop function public.lg_submit_test(uuid, jsonb);
drop function public.lg_save_test_answer(uuid, uuid, jsonb);
drop function public.lg_test_attempt(uuid);
drop function public.lg_start_test(uuid);
drop function public.lg_tests_overview();
drop function public.lg_delete_test(uuid);
drop function public.lg_set_test_status(uuid, text);
drop function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[]);
drop function private.lg_expire_attempts(uuid);
drop function private.lg_finalize_attempt(uuid);
-- Siyosatlar jadvallarga o'zaro bog'liq (lg_tests_select → lg_test_attempts): to'rttasi bitta buyruqda.
drop table public.lg_test_answers, public.lg_test_attempts, public.lg_test_items, public.lg_tests;

drop policy lg_exercises_select on public.lg_exercises;
create policy lg_exercises_select on public.lg_exercises for select to authenticated
  using ((status = 'published' and (select private.is_active())) or (select private.lg_can_edit()));

drop function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text);
-- L-1 funksiyalari (20261205100000_linguistic_knowledge.sql dan aynan).
-- Mashq variantlari: 2–8 ta bo'sh bo'lmagan satr (≤ 300 belgi); matnli mashqda — bo'sh massiv.
create or replace function private.lg_options_valid(p_kind text, p_options jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
begin
  if p_options is null or jsonb_typeof(p_options) <> 'array' then
    return false;
  end if;
  if p_kind = 'text' then
    return jsonb_array_length(p_options) = 0;
  end if;
  if jsonb_array_length(p_options) not between 2 and 8 then
    return false;
  end if;
  for v_item in select value from jsonb_array_elements(p_options) loop
    if jsonb_typeof(v_item) <> 'string' or char_length(btrim(v_item #>> '{}')) not between 1 and 300 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- To'g'ri javob variantlarga mos: single — bitta indeks; multiple — kamida bitta, takrorsiz, o'sish tartibida;
-- text — 1–10 ta qabul qilinadigan javob (har biri 1–200 belgi).
create or replace function private.lg_answer_key_valid(p_kind text, p_options jsonb, p_key jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_count integer := coalesce(jsonb_array_length(p_options), 0);
  v_item jsonb;
  v_prev integer := -1;
  v_index integer;
begin
  if p_key is null then
    return false;
  end if;
  if p_kind = 'single' then
    return jsonb_typeof(p_key) = 'number' and (p_key #>> '{}')::numeric = trunc((p_key #>> '{}')::numeric)
      and (p_key #>> '{}')::integer between 0 and v_count - 1;
  end if;
  if jsonb_typeof(p_key) <> 'array' or jsonb_array_length(p_key) = 0 then
    return false;
  end if;
  if p_kind = 'multiple' then
    for v_item in select value from jsonb_array_elements(p_key) loop
      if jsonb_typeof(v_item) <> 'number' then
        return false;
      end if;
      v_index := (v_item #>> '{}')::integer;
      if v_index <= v_prev or v_index >= v_count then
        return false;
      end if;
      v_prev := v_index;
    end loop;
    return true;
  end if;
  if p_kind = 'text' then
    if jsonb_array_length(p_key) > 10 then
      return false;
    end if;
    for v_item in select value from jsonb_array_elements(p_key) loop
      if jsonb_typeof(v_item) <> 'string' or char_length(btrim(v_item #>> '{}')) not between 1 and 200 then
        return false;
      end if;
    end loop;
    return true;
  end if;
  return false;
end;
$$;

create function public.lg_save_exercise(
  p_id uuid,
  p_revision integer,
  p_section text,
  p_kind text,
  p_prompt text,
  p_options jsonb,
  p_answer jsonb,
  p_explanation text,
  p_difficulty integer,
  p_source_type text,
  p_source_ref text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_exercises;
  v_options jsonb := coalesce(p_options, '[]'::jsonb);
  v_ref text := btrim(coalesce(p_source_ref, ''));
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_section is null or not (p_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  if p_kind is null or p_kind not in ('single', 'multiple', 'text') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  if char_length(btrim(coalesce(p_prompt, ''))) not between 3 and 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'prompt';
  end if;
  if not private.lg_options_valid(p_kind, v_options) then
    raise exception 'invalid' using errcode = '22023', hint = 'options';
  end if;
  if not private.lg_answer_key_valid(p_kind, v_options, p_answer) then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  if char_length(coalesce(p_explanation, '')) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'explanation';
  end if;
  if coalesce(p_difficulty, 0) not between 1 and 3 then
    raise exception 'invalid' using errcode = '22023', hint = 'difficulty';
  end if;
  if p_source_type is null or not (p_source_type = any (private.lg_source_types())) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_type';
  end if;
  if char_length(v_ref) > 300 or (p_source_type in ('official_open', 'licensed') and char_length(v_ref) < 3) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_ref';
  end if;
  if p_id is null then
    insert into public.lg_exercises (section, kind, prompt, options, explanation, difficulty, source_type, source_ref, created_by, updated_by)
    values (p_section, p_kind, btrim(p_prompt), v_options, coalesce(p_explanation, ''), p_difficulty, p_source_type, v_ref, v_user, v_user)
    returning * into v_row;
    insert into public.lg_exercise_keys (exercise_id, answer) values (v_row.id, p_answer);
    perform private.audit('linguistics.exercise_created', 'lg_exercise', v_row.id::text, jsonb_build_object('section', p_section, 'source_type', p_source_type));
  else
    select * into v_row from public.lg_exercises e where e.id = p_id for update;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    if v_row.status <> 'draft' then
      raise exception 'invalid state' using errcode = 'PL002';
    end if;
    if p_revision is distinct from v_row.revision then
      raise exception 'stale' using errcode = 'PL002', hint = 'stale';
    end if;
    update public.lg_exercises e
       set section = p_section, kind = p_kind, prompt = btrim(p_prompt), options = v_options,
           explanation = coalesce(p_explanation, ''), difficulty = p_difficulty, source_type = p_source_type, source_ref = v_ref,
           updated_by = v_user, revision = e.revision + 1, updated_at = now()
     where e.id = p_id
     returning * into v_row;
    insert into public.lg_exercise_keys (exercise_id, answer) values (v_row.id, p_answer)
      on conflict (exercise_id) do update set answer = excluded.answer;
    perform private.audit('linguistics.exercise_updated', 'lg_exercise', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;

create or replace function public.lg_set_exercise_status(p_id uuid, p_status text) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_exercises;
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_exercises e where e.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'published')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status = 'draft')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  update public.lg_exercises e
     set status = p_status,
         published_by = case when p_status = 'published' then (select auth.uid()) else e.published_by end,
         published_at = case when p_status = 'published' then now() else e.published_at end,
         first_published_at = case when p_status = 'published' then coalesce(e.first_published_at, now()) else e.first_published_at end,
         revision = e.revision + 1, updated_at = now()
   where e.id = p_id
   returning * into v_row;
  perform private.audit('linguistics.exercise_status', 'lg_exercise', p_id::text, jsonb_build_object('status', p_status));
  return v_row.revision;
end;
$$;

-- Talabaning javobi: nashr qilingan mashqqa; natija — to'g'rimi, to'g'ri javob va izoh (javobdan keyin ko'rsatiladi).
-- Har javob saqlanadi (xatolar daftari va o'zlashtirish shu yozuvlardan). Bir mashqqa daqiqasiga ko'pi bilan 20 javob.
create or replace function public.lg_answer(p_exercise uuid, p_answer jsonb)
returns table (correct boolean, correct_answer jsonb, explanation text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ex public.lg_exercises;
  v_key jsonb;
  v_correct boolean := false;
  v_item jsonb;
  v_index integer;
  v_prev integer := -1;
  v_count integer;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_ex from public.lg_exercises e where e.id = p_exercise and e.status = 'published';
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_answer is null or octet_length(p_answer::text) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  if (select count(*) from public.lg_attempts a where a.student_id = v_user and a.exercise_id = p_exercise and a.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many attempts' using errcode = 'PL002', hint = 'rate';
  end if;
  v_count := jsonb_array_length(v_ex.options);
  -- Javob shakli mashq turiga mos bo'lishi shart (aks holda 22023, urinish yozilmaydi).
  if v_ex.kind = 'single' then
    if jsonb_typeof(p_answer) <> 'number' or (p_answer #>> '{}')::numeric <> trunc((p_answer #>> '{}')::numeric)
       or (p_answer #>> '{}')::integer not between 0 and v_count - 1 then
      raise exception 'invalid' using errcode = '22023', hint = 'answer';
    end if;
  elsif v_ex.kind = 'multiple' then
    if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) = 0 then
      raise exception 'invalid' using errcode = '22023', hint = 'answer';
    end if;
    for v_item in select value from jsonb_array_elements(p_answer) loop
      if jsonb_typeof(v_item) <> 'number' then
        raise exception 'invalid' using errcode = '22023', hint = 'answer';
      end if;
      v_index := (v_item #>> '{}')::integer;
      if v_index <= v_prev or v_index >= v_count then
        raise exception 'invalid' using errcode = '22023', hint = 'answer';
      end if;
      v_prev := v_index;
    end loop;
  else
    if jsonb_typeof(p_answer) <> 'string' or char_length(btrim(p_answer #>> '{}')) not between 1 and 200 then
      raise exception 'invalid' using errcode = '22023', hint = 'answer';
    end if;
  end if;
  select k.answer into v_key from public.lg_exercise_keys k where k.exercise_id = p_exercise;
  if v_ex.kind in ('single', 'multiple') then
    v_correct := p_answer = v_key;
  else
    v_correct := exists (
      select 1 from jsonb_array_elements_text(v_key) accepted
      where private.lg_normalize(accepted) = private.lg_normalize(p_answer #>> '{}')
    );
  end if;
  insert into public.lg_attempts (exercise_id, student_id, answer, correct) values (p_exercise, v_user, p_answer, v_correct);
  return query select v_correct, v_key, v_ex.explanation;
end;
$$;

-- O'zlashtirish: bo'lim bo'yicha nashr qilingan mashqlar, urinilganlari va oxirgi javobi to'g'ri bo'lganlari.
create or replace function public.lg_progress()
returns table (section text, published integer, attempted integer, mastered integer)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    join public.lg_exercises e on e.id = a.exercise_id and e.status = 'published'
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select s.section,
         (select count(*)::integer from public.lg_exercises e where e.section = s.section and e.status = 'published'),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section and l.correct)
  from unnest(private.lg_sections()) with ordinality as s(section, ord)
  where (select private.is_active())
  order by s.ord;
$$;

-- Xatolar daftari: oxirgi javobi noto'g'ri bo'lgan nashr qilingan mashqlar (to'g'ri javob berilgach daftardan chiqadi).
create or replace function public.lg_mistakes()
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
  join public.lg_exercises e on e.id = l.exercise_id and e.status = 'published'
  where not l.correct and (select private.is_active())
  order by l.created_at desc
  limit 200;
$$;

revoke all on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text) from public;
grant execute on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text) to authenticated;

drop function private.lg_grade(text, jsonb, jsonb);
drop function private.lg_answer_valid(text, jsonb, jsonb);
drop function private.lg_index_valid(jsonb, integer);

alter table public.lg_exercises drop constraint lg_exercises_kind;
alter table public.lg_exercises add constraint lg_exercises_kind check (kind in ('single', 'multiple', 'text'));
alter table public.lg_exercises drop constraint lg_exercises_audience;
alter table public.lg_exercises drop column audience;
