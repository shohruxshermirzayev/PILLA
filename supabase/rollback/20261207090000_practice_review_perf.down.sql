-- Orqaga qaytarish: 20261207090000_practice_review_perf.sql
-- Indeks olib tashlanadi va `pp_review_queue`, `pp_stats` migratsiyadan oldingi matniga qaytadi (sinov bazasidan
-- `pg_get_functiondef` bilan olingan; 20261206100000_practice_portfolio.sql dagi ta'rif bilan bir xil). Grant'lar o'zgarmaydi
-- (`create or replace` ularni saqlaydi).
drop index if exists public.pp_enrollments_period_supervisor_idx;

CREATE OR REPLACE FUNCTION public.pp_review_queue(p_period uuid DEFAULT NULL::uuid)
 RETURNS TABLE(target_type text, target_id uuid, enrollment_id uuid, student_name text, group_name text, title text, submitted_at timestamp with time zone, revision integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with mine as (
    select e.id, e.period_id, btrim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')) as student_name, s.group_name
    from public.pp_enrollments e join public.profiles s on s.id = e.student_id
    where (p_period is null or e.period_id = p_period) and e.student_id <> (select auth.uid()) and private.pp_can_review(e.id)
  )
  select * from (
    select 'entry'::text, x.id, m.id, m.student_name, m.group_name, to_char(x.entry_date, 'YYYY-MM-DD'), x.submitted_at, x.revision
    from public.pp_entries x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and x.deleted_at is null
    union all
    select 'lesson', x.id, m.id, m.student_name, m.group_name, x.topic, x.submitted_at, x.revision
    from public.pp_lessons x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and x.deleted_at is null
    union all
    select 'submission', x.id, m.id, m.student_name, m.group_name, t.title, x.submitted_at, x.revision
    from public.pp_submissions x join mine m on m.id = x.enrollment_id join public.pp_tasks t on t.id = x.task_id where x.status = 'submitted'
    union all
    select 'portfolio', x.id, m.id, m.student_name, m.group_name, x.title, x.submitted_at, x.revision
    from public.pp_portfolio_items x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and x.deleted_at is null
    union all
    select 'report', x.id, m.id, m.student_name, m.group_name, null, x.updated_at, x.revision
    from public.pp_reports x join mine m on m.id = x.enrollment_id where x.status = 'submitted'
    union all
    select 'assessment', x.id, m.id, m.student_name, m.group_name, null, x.submitted_at, x.revision
    from public.pp_assessments x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and private.pp_can_manage()
  ) q
  order by 7 asc nulls last
  limit 500;
$function$
;

CREATE OR REPLACE FUNCTION public.pp_stats(p_period uuid, p_export boolean DEFAULT false)
 RETURNS TABLE(enrollment_id uuid, student_id uuid, username text, student_name text, group_name text, course_year smallint, study_form text, place text, supervisor_name text, status text, entries_accepted bigint, entries_submitted bigint, observed_accepted bigint, taught_accepted bigint, tasks_required bigint, tasks_accepted bigint, tasks_overdue bigint, portfolio_accepted bigint, report_status text, assessment_status text, assessment_percent numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from public.pp_periods p where p.id = p_period) or not private.pp_can_see_period(p_period) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if coalesce(p_export, false) then
    perform private.audit('practice.exported', 'practice_period', p_period::text, '{}'::jsonb);
  end if;
  return query
    select e.id, e.student_id, case when private.pp_can_manage() then s.username::text end, btrim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')), s.group_name,
      s.course_year::smallint, e.study_form, coalesce(pl.name, nullif(e.place_other, '')),
      nullif(btrim(coalesce(sv.last_name, '') || ' ' || coalesce(sv.first_name, '')), ''), e.status,
      (select count(*) from public.pp_entries x where x.enrollment_id = e.id and x.deleted_at is null and x.status = 'accepted'),
      (select count(*) from public.pp_entries x where x.enrollment_id = e.id and x.deleted_at is null and x.status <> 'draft'),
      (select count(*) from public.pp_lessons x where x.enrollment_id = e.id and x.deleted_at is null and x.kind = 'observed' and x.status = 'accepted'),
      (select count(*) from public.pp_lessons x where x.enrollment_id = e.id and x.deleted_at is null and x.kind = 'taught' and x.status = 'accepted'),
      (select count(*) from public.pp_tasks t where t.period_id = e.period_id and t.required),
      (select count(distinct x.task_id) from public.pp_submissions x join public.pp_tasks t on t.id = x.task_id
        where x.enrollment_id = e.id and x.status = 'accepted' and t.required),
      (select count(*) from public.pp_tasks t where t.period_id = e.period_id and t.required and t.status = 'active' and t.due_on < current_date
        and not exists (select 1 from public.pp_submissions x where x.task_id = t.id and x.enrollment_id = e.id and x.status in ('submitted', 'accepted'))),
      (select count(*) from public.pp_portfolio_items x where x.enrollment_id = e.id and x.deleted_at is null and x.status = 'accepted'),
      (select r.status from public.pp_reports r where r.enrollment_id = e.id and r.current_version > 0),
      a.status, a.percent
    from public.pp_enrollments e
    join public.profiles s on s.id = e.student_id
    left join public.pp_places pl on pl.id = e.place_id
    left join public.profiles sv on sv.id = e.supervisor_id
    left join public.pp_assessments a on a.enrollment_id = e.id
    where e.period_id = p_period and e.student_id <> (select auth.uid()) and private.pp_can_review(e.id)
    order by s.group_name nulls last, 4;
end;
$function$
;

