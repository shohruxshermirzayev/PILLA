-- Toshkent sanasi: «bugun» bazada server vaqti (UTC) emas, O'zbekiston sanasi bo'yicha.
--
-- Xato: quyidagi funksiyalar `current_date` (UTC) bilan solishtirardi. Toshkentda 00:00–05:00 oralig'ida (19:00–24:00 UTC)
-- «bugun» bir kun orqada edi:
--   * pp_save_entry, pp_save_lesson — talaba bugungi (Toshkent) sanali kundalik yozuvi yoki darsni saqlay olmasdi
--     («kelajakdagi sana»);
--   * pj_enter_competition — tanlov qabuli birinchi kuni 00:00–05:00 da yopiq, oxirgi kundan keyin 5 soat ochiq edi;
--   * pp_progress, pp_stats — muddati o'tgan vazifalar bir kun kech hisoblanardi.
-- Funksiyalar matni o'zgarishsiz, faqat `current_date` → `private.tashkent_today()` (imzolar o'zgarmaydi — `create or replace`,
-- ruxsatlar saqlanadi). Avvalroq xuddi shu xato pj_evaluate (20261207140000) va admin_overview (20261207180000) da tuzatilgan.
-- Orqaga qaytarish: supabase/rollback/20261207190000_tashkent_today.down.sql.

create function private.tashkent_today() returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Tashkent')::date;
$$;

comment on function private.tashkent_today() is 'O''zbekiston (Toshkent) sanasi bo''yicha bugun.';
revoke all on function private.tashkent_today() from public;

-- public.pj_enter_competition: 20261205130000_project_learning.sql dagi matn, `current_date` → `private.tashkent_today()`.
create or replace function public.pj_enter_competition(p_competition uuid, p_project uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_competition public.pj_competitions;
  v_project public.pj_projects;
  v_kind text;
  v_entry public.pj_competition_entries;
begin
  select * into v_project from public.pj_projects p where p.id = p_project and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_project) or v_project.owner_id <> (select auth.uid()) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_competition from public.pj_competitions c where c.id = p_competition and c.status <> 'draft' for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_competition.status <> 'open'
     or (v_competition.starts_on is not null and private.tashkent_today() < v_competition.starts_on)
     or (v_competition.ends_on is not null and private.tashkent_today() > v_competition.ends_on) then
    raise exception 'closed' using errcode = 'PL002', hint = 'closed';
  end if;
  if not v_project.listed or v_project.published_version is null then raise exception 'unpublished' using errcode = 'PL002', hint = 'unpublished'; end if;
  select v.kind into v_kind from public.pj_versions v where v.project_id = p_project and v.version_no = v_project.published_version;
  if cardinality(v_competition.kinds) > 0 and not (v_kind = any (v_competition.kinds)) then
    raise exception 'kind' using errcode = 'PL002', hint = 'kind';
  end if;

  select * into v_entry from public.pj_competition_entries e where e.competition_id = p_competition and e.project_id = p_project for update;
  if found and v_entry.withdrawn_at is null then raise exception 'entered' using errcode = 'PL002', hint = 'entered'; end if;
  if found then
    update public.pj_competition_entries e set withdrawn_at = null, version_no = v_project.published_version, entered_by = (select auth.uid()), entered_at = now()
    where e.id = v_entry.id;
  else
    insert into public.pj_competition_entries (competition_id, project_id, version_no, entered_by)
    values (p_competition, p_project, v_project.published_version, (select auth.uid()))
    returning * into v_entry;
  end if;
  perform private.pj_log(p_project, 'competition_entered', jsonb_build_object('competition_id', p_competition, 'version', v_project.published_version));
  perform private.audit('projects.competition_entered', 'project', p_project::text, jsonb_build_object('competition_id', p_competition));
  return v_entry.id;
end;
$$;

-- public.pp_save_entry: 20261206100000_practice_portfolio.sql dagi matn, `current_date` → `private.tashkent_today()`.
create or replace function public.pp_save_entry(
  p_enrollment uuid,
  p_id uuid,
  p_revision integer,
  p_entry_date date,
  p_place text,
  p_activities text,
  p_observations text,
  p_results text,
  p_reflection text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.pp_periods;
  v_row public.pp_entries;
begin
  v_period := private.pp_require_writer(p_enrollment);
  if p_entry_date is null or p_entry_date < v_period.starts_on or p_entry_date > least(v_period.ends_on, private.tashkent_today()) then
    raise exception 'invalid' using errcode = '22023', hint = 'entryDate';
  end if;
  if not private.pp_text_max(p_place, 200) then raise exception 'invalid' using errcode = '22023', hint = 'place'; end if;
  if not private.pp_text_max(p_activities, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'activities'; end if;
  if not private.pp_text_max(p_observations, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'observations'; end if;
  if not private.pp_text_max(p_results, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'results'; end if;
  if not private.pp_text_max(p_reflection, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'reflection'; end if;

  if p_id is null then
    begin
      insert into public.pp_entries (enrollment_id, entry_date, place, activities, observations, results, reflection)
      values (p_enrollment, p_entry_date, btrim(coalesce(p_place, '')), coalesce(p_activities, ''), coalesce(p_observations, ''),
        coalesce(p_results, ''), coalesce(p_reflection, ''))
      returning * into v_row;
    exception
      when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'entryDate';
    end;
    perform private.pp_log(p_enrollment, 'entry_created', 'entry', v_row.id);
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pp_entries x where x.id = p_id and x.enrollment_id = p_enrollment and x.deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  begin
    update public.pp_entries x set entry_date = p_entry_date, place = btrim(coalesce(p_place, '')), activities = coalesce(p_activities, ''),
      observations = coalesce(p_observations, ''), results = coalesce(p_results, ''), reflection = coalesce(p_reflection, ''),
      revision = x.revision + 1
    where x.id = p_id returning * into v_row;
  exception
    when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'entryDate';
  end;
  return query select v_row.id, v_row.revision;
end;
$$;

-- public.pp_save_lesson: 20261206100000_practice_portfolio.sql dagi matn, `current_date` → `private.tashkent_today()`.
create or replace function public.pp_save_lesson(
  p_enrollment uuid,
  p_id uuid,
  p_revision integer,
  p_kind text,
  p_lesson_date date,
  p_class text,
  p_subject text,
  p_topic text,
  p_teacher_role text,
  p_notes text,
  p_analysis text,
  p_mentor_feedback text,
  p_plan_ref uuid
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.pp_periods;
  v_row public.pp_lessons;
  v_plan_title text;
begin
  v_period := private.pp_require_writer(p_enrollment);
  if p_kind is null or p_kind not in ('observed', 'taught') then raise exception 'invalid' using errcode = '22023', hint = 'kind'; end if;
  if p_lesson_date is null or p_lesson_date < v_period.starts_on or p_lesson_date > least(v_period.ends_on, private.tashkent_today()) then
    raise exception 'invalid' using errcode = '22023', hint = 'lessonDate';
  end if;
  if not private.pp_text_max(p_class, 20) then raise exception 'invalid' using errcode = '22023', hint = 'classLabel'; end if;
  if not private.pp_text_ok(p_subject, 2, 100) then raise exception 'invalid' using errcode = '22023', hint = 'subject'; end if;
  if not private.pp_text_ok(p_topic, 2, 200) then raise exception 'invalid' using errcode = '22023', hint = 'topic'; end if;
  if not private.pp_text_max(p_teacher_role, 120) then raise exception 'invalid' using errcode = '22023', hint = 'teacherRole'; end if;
  if not private.pp_text_max(p_notes, 6000) then raise exception 'invalid' using errcode = '22023', hint = 'notes'; end if;
  if not private.pp_text_max(p_analysis, 6000) then raise exception 'invalid' using errcode = '22023', hint = 'analysis'; end if;
  if not private.pp_text_max(p_mentor_feedback, 2000) then raise exception 'invalid' using errcode = '22023', hint = 'mentorFeedback'; end if;
  if p_plan_ref is not null then
    if p_kind <> 'taught' then raise exception 'invalid' using errcode = '22023', hint = 'plan'; end if;
    select l.title into v_plan_title from public.il_lessons l where l.id = p_plan_ref and l.author_id = (select auth.uid());
    if v_plan_title is null then raise exception 'invalid' using errcode = '22023', hint = 'plan'; end if;
  end if;

  if p_id is null then
    insert into public.pp_lessons (enrollment_id, kind, lesson_date, class_label, subject, topic, teacher_role, notes, analysis, mentor_feedback,
      plan_module, plan_ref, plan_title)
    values (p_enrollment, p_kind, p_lesson_date, btrim(coalesce(p_class, '')), btrim(p_subject), btrim(p_topic), btrim(coalesce(p_teacher_role, '')),
      coalesce(p_notes, ''), coalesce(p_analysis, ''), coalesce(p_mentor_feedback, ''),
      case when p_plan_ref is not null then 'innovative_lessons' end, p_plan_ref, left(v_plan_title, 200))
    returning * into v_row;
    perform private.pp_log(p_enrollment, 'lesson_created', 'lesson', v_row.id, jsonb_build_object('kind', p_kind));
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pp_lessons x where x.id = p_id and x.enrollment_id = p_enrollment and x.deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  update public.pp_lessons x set kind = p_kind, lesson_date = p_lesson_date, class_label = btrim(coalesce(p_class, '')), subject = btrim(p_subject),
    topic = btrim(p_topic), teacher_role = btrim(coalesce(p_teacher_role, '')), notes = coalesce(p_notes, ''), analysis = coalesce(p_analysis, ''),
    mentor_feedback = coalesce(p_mentor_feedback, ''),
    plan_module = case when p_plan_ref is not null then 'innovative_lessons' end, plan_ref = p_plan_ref, plan_title = left(v_plan_title, 200),
    revision = x.revision + 1
  where x.id = p_id returning * into v_row;
  return query select v_row.id, v_row.revision;
end;
$$;

-- public.pp_progress: 20261206100000_practice_portfolio.sql dagi matn, `current_date` → `private.tashkent_today()`.
create or replace function public.pp_progress(p_enrollment uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner boolean;
  v_period public.pp_periods;
  v_result jsonb;
begin
  if not private.pp_can_see(p_enrollment) then raise exception 'not found' using errcode = 'PL001'; end if;
  v_owner := private.pp_is_owner(p_enrollment);
  select p.* into v_period from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id where e.id = p_enrollment;
  select jsonb_build_object(
    'requirements', v_period.requirements,
    'entries', (select jsonb_object_agg(s.status, s.n) from (
      select x.status, count(*) n from public.pp_entries x where x.enrollment_id = p_enrollment and x.deleted_at is null and (v_owner or x.status <> 'draft') group by x.status) s),
    'observed', (select jsonb_object_agg(s.status, s.n) from (
      select x.status, count(*) n from public.pp_lessons x where x.enrollment_id = p_enrollment and x.kind = 'observed' and x.deleted_at is null and (v_owner or x.status <> 'draft') group by x.status) s),
    'taught', (select jsonb_object_agg(s.status, s.n) from (
      select x.status, count(*) n from public.pp_lessons x where x.enrollment_id = p_enrollment and x.kind = 'taught' and x.deleted_at is null and (v_owner or x.status <> 'draft') group by x.status) s),
    'tasks_required', (select count(*) from public.pp_tasks t where t.period_id = v_period.id and t.required),
    'tasks_accepted', (select count(distinct s.task_id) from public.pp_submissions s join public.pp_tasks t on t.id = s.task_id
      where s.enrollment_id = p_enrollment and s.status = 'accepted' and t.required),
    'tasks_overdue', (select count(*) from public.pp_tasks t where t.period_id = v_period.id and t.required and t.status = 'active'
      and t.due_on < private.tashkent_today() and not exists (
        select 1 from public.pp_submissions s where s.task_id = t.id and s.enrollment_id = p_enrollment and s.status in ('submitted', 'accepted'))),
    'tasks_late', (select count(distinct s.task_id) from public.pp_submissions s join public.pp_tasks t on t.id = s.task_id
      where s.enrollment_id = p_enrollment and s.attempt = 1 and s.submitted_at is not null and t.due_on is not null
        and s.submitted_at::date > t.due_on),
    'portfolio', (select count(*) from public.pp_portfolio_items x where x.enrollment_id = p_enrollment and x.deleted_at is null and (v_owner or x.status <> 'draft')),
    'files', (select count(*) from public.pp_files f where f.enrollment_id = p_enrollment and f.removed_at is null),
    'report', (select r.status from public.pp_reports r where r.enrollment_id = p_enrollment and (v_owner or r.current_version > 0)),
    'assessment', (select jsonb_build_object('status', a.status, 'percent', a.percent) from public.pp_assessments a
      where a.enrollment_id = p_enrollment and (not v_owner or a.status = 'confirmed'))
  ) into v_result;
  return v_result;
end;
$$;

-- public.pp_stats: 20261207090000_practice_review_perf.sql dagi matn, `current_date` → `private.tashkent_today()`.
create or replace function public.pp_stats(p_period uuid, p_export boolean default false)
returns table (
  enrollment_id uuid, student_id uuid, username text, student_name text, group_name text, course_year smallint, study_form text,
  place text, supervisor_name text, status text, entries_accepted bigint, entries_submitted bigint, observed_accepted bigint,
  taught_accepted bigint, tasks_required bigint, tasks_accepted bigint, tasks_overdue bigint, portfolio_accepted bigint,
  report_status text, assessment_status text, assessment_percent numeric
)
language plpgsql
-- `volatile`: eksportda audit yoziladi; `stable` funksiyani PostgREST faqat o'qish tranzaksiyasida chaqiradi (25006).
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.pp_periods p where p.id = p_period) or not private.pp_can_see_period(p_period) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if coalesce(p_export, false) then
    perform private.audit('practice.exported', 'practice_period', p_period::text, '{}'::jsonb);
  end if;
  return query
    select e.id, e.student_id, case when (select private.pp_can_manage()) then s.username::text end, btrim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')), s.group_name,
      s.course_year::smallint, e.study_form, coalesce(pl.name, nullif(e.place_other, '')),
      nullif(btrim(coalesce(sv.last_name, '') || ' ' || coalesce(sv.first_name, '')), ''), e.status,
      (select count(*) from public.pp_entries x where x.enrollment_id = e.id and x.deleted_at is null and x.status = 'accepted'),
      (select count(*) from public.pp_entries x where x.enrollment_id = e.id and x.deleted_at is null and x.status <> 'draft'),
      (select count(*) from public.pp_lessons x where x.enrollment_id = e.id and x.deleted_at is null and x.kind = 'observed' and x.status = 'accepted'),
      (select count(*) from public.pp_lessons x where x.enrollment_id = e.id and x.deleted_at is null and x.kind = 'taught' and x.status = 'accepted'),
      (select count(*) from public.pp_tasks t where t.period_id = e.period_id and t.required),
      (select count(distinct x.task_id) from public.pp_submissions x join public.pp_tasks t on t.id = x.task_id
        where x.enrollment_id = e.id and x.status = 'accepted' and t.required),
      (select count(*) from public.pp_tasks t where t.period_id = e.period_id and t.required and t.status = 'active' and t.due_on < private.tashkent_today()
        and not exists (select 1 from public.pp_submissions x where x.task_id = t.id and x.enrollment_id = e.id and x.status in ('submitted', 'accepted'))),
      (select count(*) from public.pp_portfolio_items x where x.enrollment_id = e.id and x.deleted_at is null and x.status = 'accepted'),
      (select r.status from public.pp_reports r where r.enrollment_id = e.id and r.current_version > 0),
      a.status, a.percent
    from public.pp_enrollments e
    join public.profiles s on s.id = e.student_id
    left join public.pp_places pl on pl.id = e.place_id
    left join public.profiles sv on sv.id = e.supervisor_id
    left join public.pp_assessments a on a.enrollment_id = e.id
    where e.period_id = p_period and e.student_id <> (select auth.uid())
      and ((select private.pp_can_manage()) or e.supervisor_id = (select auth.uid()))
      and private.pp_can_review(e.id)
    order by s.group_name nulls last, 4;
end;
$$;
