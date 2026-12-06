-- 20261210100000_linguistic_admin_content qaytarish. Asl funksiyalar matni oldingi holatdan aynan tiklanadi.
-- Diqqat: yangi (11 tadan tashqari) bo'limlarda kontent bo'lsa, qaytarish to'xtaydi — avval u kontentni ko'chiring.
-- «Ekspert ko'rigida» holatidagi kontent qoralamaga qaytadi; kichik mavzular yuqori darajaga chiqadi; test tarixi o'chadi.

do $$
begin
  if exists (select 1 from public.lg_sections s where s.code <> all (array['alphabet', 'phonetics', 'orthography', 'lexicology', 'morphemics',
       'word_formation', 'morphology', 'syntax', 'punctuation', 'text', 'methodology'])
       and (exists (select 1 from public.lg_lectures l where l.section = s.code) or exists (select 1 from public.lg_exercises e where e.section = s.code)
            or exists (select 1 from public.lg_tests t where t.section = s.code) or exists (select 1 from public.lg_essay_tasks t where t.section = s.code))) then
    raise exception 'yangi bo''limlarda kontent bor — qaytarishdan oldin ko''chiring';
  end if;
end;
$$;

drop function public.lg_reorder(text, text[]);
drop function public.lg_sections_manage();
drop function public.lg_delete_section(text);
drop function public.lg_set_section_status(text, text);
drop function public.lg_save_section(text, jsonb, jsonb, integer, boolean);
drop function public.lg_restore_revision(text, uuid, integer, integer);
drop function public.lg_delete_essay_task(uuid);

-- Test tarixi
drop trigger lg_tests_forget_revisions on public.lg_tests;
delete from public.lg_revisions r where r.entity_kind = 'test';
alter table public.lg_revisions drop constraint lg_revisions_kind,
  add constraint lg_revisions_kind check (entity_kind in ('lecture', 'exercise', 'essay_task'));
CREATE OR REPLACE FUNCTION private.lg_forget_revisions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  delete from public.lg_revisions r
   where r.entity_id = old.id
     and r.entity_kind = case tg_table_name when 'lg_lectures' then 'lecture' when 'lg_exercises' then 'exercise' else 'essay_task' end;
  return null;
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_save_test(p_id uuid, p_revision integer, p_title text, p_description text, p_purpose text, p_time_limit integer, p_items uuid[], p_section text, p_lecture uuid, p_code text)
 RETURNS TABLE(id uuid, revision integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_tests;
  v_items uuid[] := coalesce(p_items, '{}'::uuid[]);
  v_section text := nullif(btrim(coalesce(p_section, '')), '');
  v_lecture public.lg_lectures;
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 200 then
    raise exception 'invalid' using errcode = '22023', hint = 'title';
  end if;
  if char_length(coalesce(p_description, '')) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'description';
  end if;
  if p_purpose is null or p_purpose not in ('practice', 'diagnostic', 'pre', 'post') then
    raise exception 'invalid' using errcode = '22023', hint = 'purpose';
  end if;
  if p_time_limit is not null and p_time_limit not between 1 and 300 then
    raise exception 'invalid' using errcode = '22023', hint = 'time_limit';
  end if;
  if v_section is not null and not (v_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  -- Mavzu testi: bo'lim mavzudan olinadi (berilgan bo'lim boshqa bo'lsa — xato).
  if p_lecture is not null then
    select * into v_lecture from public.lg_lectures l where l.id = p_lecture;
    if not found then
      raise exception 'invalid' using errcode = '22023', hint = 'lecture';
    end if;
    if v_section is not null and v_section <> v_lecture.section then
      raise exception 'invalid' using errcode = '22023', hint = 'section';
    end if;
    v_section := v_lecture.section;
  end if;
  if not private.lg_code_valid(v_code) or exists (
    select 1 from public.lg_tests t where t.code = v_code and t.id is distinct from p_id
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'code';
  end if;
  if cardinality(v_items) > 100 or array_position(v_items, null) is not null
     or (select count(distinct item) from unnest(v_items) item) <> cardinality(v_items)
     or (select count(*) from public.lg_exercises e where e.id = any (v_items) and e.status = 'published') <> cardinality(v_items) then
    raise exception 'invalid' using errcode = '22023', hint = 'items';
  end if;
  -- Kirish/chiqish sinovi savollari — faqat `test` doirasidagi mashqlar: bo'lim mashqi sifatida talaba ularning kalitini
  -- sinovdan oldin bilib olmasligi kerak.
  if p_purpose in ('pre', 'post') and exists (
    select 1 from public.lg_exercises e where e.id = any (v_items) and e.audience <> 'test'
  ) then
    raise exception 'pre/post items must be test-only exercises' using errcode = 'PL002', hint = 'test_audience';
  end if;
  if p_id is null then
    insert into public.lg_tests (title, description, purpose, time_limit_minutes, section, lecture_id, code, created_by, updated_by)
    values (btrim(p_title), coalesce(p_description, ''), p_purpose, p_time_limit, v_section, p_lecture, v_code, v_user, v_user)
    returning * into v_row;
    perform private.audit('linguistics.test_created', 'lg_test', v_row.id::text, jsonb_build_object('purpose', p_purpose, 'items', cardinality(v_items)));
  else
    select * into v_row from public.lg_tests t where t.id = p_id for update;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    if v_row.status <> 'draft' then
      raise exception 'invalid state' using errcode = 'PL002';
    end if;
    if p_revision is distinct from v_row.revision then
      raise exception 'stale' using errcode = 'PL002', hint = 'stale';
    end if;
    update public.lg_tests t
       set title = btrim(p_title), description = coalesce(p_description, ''), purpose = p_purpose, time_limit_minutes = p_time_limit,
           section = v_section, lecture_id = p_lecture, code = v_code,
           updated_by = v_user, revision = t.revision + 1, updated_at = now()
     where t.id = p_id
     returning * into v_row;
    delete from public.lg_test_items i where i.test_id = v_row.id;
    perform private.audit('linguistics.test_updated', 'lg_test', v_row.id::text, jsonb_build_object('revision', v_row.revision, 'items', cardinality(v_items)));
  end if;
  insert into public.lg_test_items (test_id, exercise_id, position)
  select v_row.id, item.exercise_id, item.ord::integer from unnest(v_items) with ordinality as item(exercise_id, ord);
  return query select v_row.id, v_row.revision;
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_revision_history(p_kind text, p_id uuid, p_limit integer DEFAULT 20)
 RETURNS TABLE(revision integer, content jsonb, changed text[], status text, edited_at timestamp with time zone, edited_by_name text, expert_reviewed_at timestamp with time zone, expert_name text, replaced_at timestamp with time zone, replaced_by_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
#variable_conflict use_column
declare
  v_current jsonb;
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_kind is null or p_kind not in ('lecture', 'exercise', 'essay_task') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  v_current := case p_kind
    when 'lecture' then (select private.lg_revision_content(to_jsonb(l)) from public.lg_lectures l where l.id = p_id)
    when 'exercise' then (
      select private.lg_revision_content(to_jsonb(e)) || jsonb_build_object('answer', (select k.answer from public.lg_exercise_keys k where k.exercise_id = e.id))
        from public.lg_exercises e where e.id = p_id)
    else (select private.lg_revision_content(to_jsonb(t)) from public.lg_essay_tasks t where t.id = p_id)
  end;
  return query
    with h as (
      select r.*, coalesce(lag(r.content) over (order by r.revision desc), v_current, '{}'::jsonb) as newer
        from public.lg_revisions r
       where r.entity_kind = p_kind and r.entity_id = p_id
    )
    select h.revision, h.content,
           array(
             select f.key from (select jsonb_object_keys(h.content) as key union select jsonb_object_keys(h.newer)) f
              where h.content -> f.key is distinct from h.newer -> f.key
              order by f.key
           ),
           h.status, h.edited_at,
           nullif(btrim(concat_ws(' ', e.last_name, e.first_name)), ''),
           h.reviewed_at,
           nullif(btrim(concat_ws(' ', x.last_name, x.first_name)), ''),
           h.replaced_at,
           nullif(btrim(concat_ws(' ', b.last_name, b.first_name)), '')
      from h
      left join public.profiles e on e.id = h.edited_by
      left join public.profiles x on x.id = h.reviewer_id
      left join public.profiles b on b.id = h.replaced_by
     order by h.revision desc
     limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;
drop function private.lg_test_content(uuid);

-- Holatlar
alter table public.lg_lectures disable trigger lg_lectures_record_revision;
alter table public.lg_exercises disable trigger lg_exercises_record_revision;
alter table public.lg_essay_tasks disable trigger lg_essay_tasks_record_revision;
update public.lg_lectures set status = 'draft' where status = 'review';
alter table public.lg_lectures drop constraint lg_lectures_status,
  add constraint lg_lectures_status check (status in ('draft', 'published', 'archived'));
update public.lg_exercises set status = 'draft' where status = 'review';
alter table public.lg_exercises drop constraint lg_exercises_status,
  add constraint lg_exercises_status check (status in ('draft', 'published', 'archived'));
update public.lg_essay_tasks set status = 'draft' where status = 'review';
alter table public.lg_essay_tasks drop constraint lg_essay_tasks_status,
  add constraint lg_essay_tasks_status check (status in ('draft', 'published', 'archived'));
update public.lg_tests set status = 'draft' where status = 'review';
alter table public.lg_tests drop constraint lg_tests_status,
  add constraint lg_tests_status check (status in ('draft', 'published', 'archived'));
CREATE OR REPLACE FUNCTION public.lg_set_lecture_status(p_id uuid, p_status text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_row public.lg_lectures;
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_lectures l where l.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'published')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status = 'draft')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  update public.lg_lectures l
     set status = p_status,
         published_by = case when p_status = 'published' then (select auth.uid()) else l.published_by end,
         published_at = case when p_status = 'published' then now() else l.published_at end,
         first_published_at = case when p_status = 'published' then coalesce(l.first_published_at, now()) else l.first_published_at end,
         revision = l.revision + 1, updated_at = now()
   where l.id = p_id
   returning * into v_row;
  perform private.audit('linguistics.lecture_status', 'lg_lecture', p_id::text, jsonb_build_object('status', p_status));
  return v_row.revision;
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_set_exercise_status(p_id uuid, p_status text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  if v_row.status = 'published' and exists (
    select 1 from public.lg_test_items i join public.lg_tests t on t.id = i.test_id
    where i.exercise_id = p_id and t.status <> 'draft'
  ) then
    raise exception 'used in test' using errcode = 'PL002', hint = 'in_test';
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
CREATE OR REPLACE FUNCTION public.lg_set_test_status(p_id uuid, p_status text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_row public.lg_tests;
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Nashrlar ketma-ket: ikki sinov bir vaqtda nashr qilinsa, `shared` tekshiruvi bir-birining qoralamasini ko'rib o'tib ketmasin
  -- (READ COMMITTED: qulfdan keyingi so'rovlar oldingi tranzaksiya natijasini ko'radi).
  if p_status = 'published' then
    perform pg_advisory_xact_lock(hashtext('public.lg_set_test_status:publish'));
  end if;
  select * into v_row from public.lg_tests t where t.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'published')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status in ('draft', 'published'))) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  if p_status = 'published' and (
    not exists (select 1 from public.lg_test_items i where i.test_id = p_id)
    or exists (select 1 from public.lg_test_items i join public.lg_exercises e on e.id = i.exercise_id where i.test_id = p_id and e.status <> 'published')
  ) then
    raise exception 'test has no publishable items' using errcode = 'PL002', hint = 'items';
  end if;
  if p_status = 'published' and v_row.purpose in ('pre', 'post') and exists (
    select 1 from public.lg_test_items i join public.lg_exercises e on e.id = i.exercise_id where i.test_id = p_id and e.audience <> 'test'
  ) then
    raise exception 'pre/post items must be test-only exercises' using errcode = 'PL002', hint = 'test_audience';
  end if;
  if p_status = 'published' and exists (
    select 1 from public.lg_test_items i
    join public.lg_test_items j on j.exercise_id = i.exercise_id and j.test_id <> i.test_id
    join public.lg_tests o on o.id = j.test_id and o.status <> 'draft'
    where i.test_id = p_id and (v_row.purpose in ('pre', 'post')) <> (o.purpose in ('pre', 'post'))
  ) then
    raise exception 'items shared with a retakeable test' using errcode = 'PL002', hint = 'shared';
  end if;
  if p_status = 'draft' and exists (select 1 from public.lg_test_attempts a where a.test_id = p_id) then
    raise exception 'test has attempts' using errcode = 'PL002', hint = 'attempts';
  end if;
  update public.lg_tests t
     set status = p_status,
         published_by = case when p_status = 'published' then (select auth.uid()) else t.published_by end,
         published_at = case when p_status = 'published' then now() else t.published_at end,
         first_published_at = case when p_status = 'published' then coalesce(t.first_published_at, now()) else t.first_published_at end,
         revision = t.revision + 1, updated_at = now()
   where t.id = p_id
   returning * into v_row;
  perform private.audit('linguistics.test_status', 'lg_test', p_id::text, jsonb_build_object('status', p_status));
  return v_row.revision;
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_set_essay_task_status(p_id uuid, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_essay_tasks;
begin
  if v_user is null or not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status is null or p_status not in ('draft', 'published', 'archived') then
    raise exception 'invalid' using errcode = '22023', hint = 'status';
  end if;
  select * into v_row from public.lg_essay_tasks t where t.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status = p_status then
    return v_row.status;
  end if;
  if p_status = 'draft' and exists (select 1 from public.lg_essays e where e.task_id = p_id) then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'has_answers';
  end if;
  update public.lg_essay_tasks t
     set status = p_status,
         published_by = case when p_status = 'published' then v_user else t.published_by end,
         published_at = case when p_status = 'published' then now() else t.published_at end,
         revision = t.revision + 1, updated_by = v_user, updated_at = now()
   where t.id = p_id;
  perform private.audit('linguistics.essay_task_status', 'lg_essay_task', p_id::text, jsonb_build_object('from', v_row.status, 'to', p_status));
  return p_status;
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_admin_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return jsonb_build_object(
    'sections', (
      select jsonb_agg(jsonb_build_object(
        'section', s.section,
        'lectures_published', (select count(*) from public.lg_lectures l where l.section = s.section and l.status = 'published'),
        'lectures_draft', (select count(*) from public.lg_lectures l where l.section = s.section and l.status = 'draft'),
        'exercises_published', (select count(*) from public.lg_exercises e where e.section = s.section and e.status = 'published'),
        'exercises_draft', (select count(*) from public.lg_exercises e where e.section = s.section and e.status = 'draft'),
        'tests_published', (select count(*) from public.lg_tests t where t.section = s.section and t.status = 'published'),
        'answers', (select count(*) from public.lg_attempts a join public.lg_exercises e on e.id = a.exercise_id where e.section = s.section),
        'correct', (select count(*) from public.lg_attempts a join public.lg_exercises e on e.id = a.exercise_id where e.section = s.section and a.correct),
        'learners', (select count(distinct a.student_id) from public.lg_attempts a join public.lg_exercises e on e.id = a.exercise_id where e.section = s.section)
      ) order by s.ord)
      from unnest(private.lg_sections()) with ordinality as s(section, ord)
    ),
    'totals', jsonb_build_object(
      'learners', (select count(*) from (
        select a.student_id from public.lg_attempts a
        union select p.student_id from public.lg_lecture_progress p
        union select t.student_id from public.lg_test_attempts t
      ) u),
      'active_7d', (select count(*) from (
        select a.student_id from public.lg_attempts a where a.created_at > now() - interval '7 days'
        union select p.student_id from public.lg_lecture_progress p where p.completed_at > now() - interval '7 days'
        union select t.student_id from public.lg_test_attempts t where t.started_at > now() - interval '7 days'
      ) u),
      'tests_submitted', (select count(*) from public.lg_test_attempts t where t.status = 'submitted'),
      'average_test_percent', (select round(avg(t.score * 100.0 / t.total)) from public.lg_test_attempts t where t.status = 'submitted' and t.total > 0)
    ),
    'students', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.last_active desc nulls last)
      from (
        select p.id, p.username, p.is_test_account,
               (select count(distinct a.exercise_id) from public.lg_attempts a where a.student_id = p.id) as answered,
               (select count(*) from (
                  select distinct on (a.exercise_id) a.correct from public.lg_attempts a where a.student_id = p.id order by a.exercise_id, a.seq desc
                ) l where l.correct) as mastered,
               (select round(avg(case when a.correct then 100.0 else 0 end)) from public.lg_attempts a where a.student_id = p.id) as accuracy,
               (select count(*) from public.lg_lecture_progress lp where lp.student_id = p.id) as topics_done,
               (select count(*) from public.lg_test_attempts t where t.student_id = p.id and t.status = 'submitted') as tests_submitted,
               (select round(avg(t.score * 100.0 / t.total)) from public.lg_test_attempts t where t.student_id = p.id and t.status = 'submitted' and t.total > 0) as test_percent,
               greatest(
                 (select max(a.created_at) from public.lg_attempts a where a.student_id = p.id),
                 (select max(lp.completed_at) from public.lg_lecture_progress lp where lp.student_id = p.id),
                 (select max(t.started_at) from public.lg_test_attempts t where t.student_id = p.id)
               ) as last_active
          from public.profiles p
         where p.id in (
           select a.student_id from public.lg_attempts a
           union select lp.student_id from public.lg_lecture_progress lp
           union select t.student_id from public.lg_test_attempts t
         )
         order by last_active desc nulls last
         limit 500
      ) x
    ), '[]'::jsonb)
  );
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_delete_lecture(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_row public.lg_lectures;
begin
  if not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_lectures l where l.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status <> 'draft' or v_row.first_published_at is not null then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  delete from public.lg_lectures l where l.id = p_id;
  perform private.audit('linguistics.lecture_deleted', 'lg_lecture', p_id::text, jsonb_build_object('section', v_row.section));
end;
$$;

-- Kichik mavzular
update public.lg_lectures set parent_id = null where parent_id is not null;
drop function public.lg_topics();
CREATE OR REPLACE FUNCTION public.lg_topics()
 RETURNS TABLE(lecture_id uuid, section text, title text, objective text, sort_order integer, done boolean, exercises integer, attempted integer, mastered integer, tests integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
         (select count(*)::integer from public.lg_tests t where t.lecture_id = l.id and t.status = 'published')
    from public.lg_lectures l
    join unnest(private.lg_sections()) with ordinality as s(section, ord) on s.section = l.section
   where l.status = 'published' and (select private.is_active())
   order by s.ord, l.position, l.created_at;
$$;
revoke all on function public.lg_topics() from public;
grant execute on function public.lg_topics() to authenticated;
drop function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid);
CREATE OR REPLACE FUNCTION public.lg_save_lecture(p_id uuid, p_revision integer, p_section text, p_title text, p_body text, p_position integer, p_objective text, p_source_type text, p_source_ref text, p_code text)
 RETURNS TABLE(id uuid, revision integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_lectures;
  v_ref text := btrim(coalesce(p_source_ref, ''));
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_section is null or not (p_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 200 then
    raise exception 'invalid' using errcode = '22023', hint = 'title';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 50000 then
    raise exception 'invalid' using errcode = '22023', hint = 'body';
  end if;
  if coalesce(p_position, 0) not between 0 and 999 then
    raise exception 'invalid' using errcode = '22023', hint = 'position';
  end if;
  if char_length(btrim(coalesce(p_objective, ''))) > 1000 then
    raise exception 'invalid' using errcode = '22023', hint = 'objective';
  end if;
  if p_source_type is null or not (p_source_type = any (private.lg_source_types())) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_type';
  end if;
  if char_length(v_ref) > 300 or (p_source_type in ('official_open', 'licensed') and char_length(v_ref) < 3) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_ref';
  end if;
  if not private.lg_code_valid(v_code) or exists (
    select 1 from public.lg_lectures l where l.code = v_code and l.id is distinct from p_id
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'code';
  end if;
  if p_id is null then
    insert into public.lg_lectures (section, title, body, position, objective, source_type, source_ref, code, created_by, updated_by)
    values (p_section, btrim(p_title), btrim(p_body), coalesce(p_position, 0), btrim(coalesce(p_objective, '')), p_source_type, v_ref, v_code, v_user, v_user)
    returning * into v_row;
    perform private.audit('linguistics.lecture_created', 'lg_lecture', v_row.id::text, jsonb_build_object('section', p_section, 'source_type', p_source_type));
  else
    select * into v_row from public.lg_lectures l where l.id = p_id for update;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    if v_row.status <> 'draft' then
      raise exception 'invalid state' using errcode = 'PL002';
    end if;
    if p_revision is distinct from v_row.revision then
      raise exception 'stale' using errcode = 'PL002', hint = 'stale';
    end if;
    -- Bo'limi o'zgarsa, unga bog'langan mashqlar ham shu bo'limda bo'lishi kerak.
    if p_section <> v_row.section and exists (select 1 from public.lg_exercises e where e.lecture_id = p_id) then
      raise exception 'invalid' using errcode = '22023', hint = 'section';
    end if;
    update public.lg_lectures l
       set section = p_section, title = btrim(p_title), body = btrim(p_body), position = coalesce(p_position, 0),
           objective = btrim(coalesce(p_objective, '')), source_type = p_source_type, source_ref = v_ref, code = v_code,
           updated_by = v_user, revision = l.revision + 1, updated_at = now()
     where l.id = p_id
     returning * into v_row;
    perform private.audit('linguistics.lecture_updated', 'lg_lecture', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;
revoke all on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text) from public;
grant execute on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text) to authenticated;
drop index public.lg_lectures_parent_idx;
alter table public.lg_lectures drop constraint lg_lectures_parent_not_self, drop column parent_id;

-- Arxivdagi bo'limga chop etish taqiqi
drop trigger lg_lectures_section_active on public.lg_lectures;
drop trigger lg_exercises_section_active on public.lg_exercises;
drop trigger lg_tests_section_active on public.lg_tests;
drop trigger lg_essay_tasks_section_active on public.lg_essay_tasks;
drop function private.lg_section_publish_guard();

-- Mashqlar tartibi
drop trigger lg_exercises_position on public.lg_exercises;
drop function private.lg_exercise_position();
drop index public.lg_exercises_order_idx;
alter table public.lg_exercises drop column position;
CREATE OR REPLACE FUNCTION private.lg_revision_content(p_row jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $$
  select p_row - array[
    'id', 'status', 'revision', 'created_by', 'updated_by', 'published_by', 'first_published_at', 'published_at',
    'created_at', 'updated_at', 'expert_reviewed_by', 'expert_reviewed_at'
  ];
$$;
create or replace function private.lg_clear_expert_review() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.revision is distinct from old.revision and new.status = old.status then
    new.expert_reviewed_by := null;
    new.expert_reviewed_at := null;
  end if;
  return new;
end;
$$;
alter table public.lg_lectures enable trigger lg_lectures_record_revision;
alter table public.lg_exercises enable trigger lg_exercises_record_revision;
alter table public.lg_essay_tasks enable trigger lg_essay_tasks_record_revision;

-- Bo'limlar: CHECK cheklovlari qaytadi
create or replace function private.lg_sections() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['alphabet', 'phonetics', 'orthography', 'lexicology', 'morphemics', 'word_formation', 'morphology', 'syntax', 'punctuation', 'text', 'methodology']::text[];
$$;
drop index public.lg_tests_section_idx;
alter table public.lg_lectures drop constraint lg_lectures_section_fkey,
  add constraint lg_lectures_section check (section = any (private.lg_sections()));
alter table public.lg_exercises drop constraint lg_exercises_section_fkey,
  add constraint lg_exercises_section check (section = any (private.lg_sections()));
alter table public.lg_essay_tasks drop constraint lg_essay_tasks_section_fkey,
  add constraint lg_essay_tasks_section check (section = any (private.lg_sections()));
alter table public.lg_tests drop constraint lg_tests_section_fkey,
  add constraint lg_tests_section check ((section is null) or (section = any (private.lg_sections())));
drop table public.lg_sections;
drop function private.lg_i18n_clean(jsonb);
drop function private.lg_i18n_valid(jsonb, integer, boolean);
