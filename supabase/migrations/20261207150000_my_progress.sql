-- Talabaning bosh sahifasi uchun umumiy progress (beshala modul bir so'rovda).
--
-- Faqat chaqiruvchining o'z yozuvlari (auth.uid()); hisob faol va MFA talabi bajarilgan bo'lishi shart
-- (private.is_active_mfa) — aks holda null. Hech qanday baho, ball yoki boshqa foydalanuvchi ma'lumoti qaytmaydi:
-- faqat sonlar. Ma'lumot o'zgarmaydi (stable, faqat o'qish).

create function public.my_progress()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select (select auth.uid()) as id
    where (select private.is_active_mfa())
  ),
  lg_latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    join public.lg_exercises e on e.id = a.exercise_id and e.status = 'published' and e.audience = 'practice'
    where a.student_id = (select id from me)
    order by a.exercise_id, a.seq desc
  ),
  my_projects as (
    select p.id, p.status
    from public.pj_projects p
    where p.deleted_at is null
      and (p.owner_id = (select id from me)
           or exists (select 1 from public.pj_members m
                      where m.project_id = p.id and m.user_id = (select id from me) and m.status = 'active'))
  ),
  my_enrollments as (
    select e.id, e.status from public.pp_enrollments e where e.student_id = (select id from me) and e.status <> 'withdrawn'
  )
  select jsonb_build_object(
    'observation', jsonb_build_object(
      'available', (select count(*) from public.po_lessons l where l.status = 'published'),
      'started', (select count(*) from public.po_observations o where o.student_id = me.id),
      'submitted', (select count(*) from public.po_observations o where o.student_id = me.id and o.status in ('submitted', 'graded')),
      'graded', (select count(*) from public.po_observations o where o.student_id = me.id and o.status = 'graded')
    ),
    'integration', jsonb_build_object(
      'lessons', (select count(*) from public.il_lessons l where l.author_id = me.id),
      'submitted', (select count(*) from public.il_lessons l where l.author_id = me.id and l.status in ('submitted', 'approved')),
      'approved', (select count(*) from public.il_lessons l where l.author_id = me.id and l.status = 'approved')
    ),
    'linguistics', jsonb_build_object(
      'exercises', (select count(*) from public.lg_exercises e where e.status = 'published' and e.audience = 'practice'),
      'mastered', (select count(*) from lg_latest where correct),
      'lectures', (select count(*) from public.lg_lectures l where l.status = 'published'),
      'lectures_done', (select count(*) from public.lg_lecture_progress p
                        join public.lg_lectures l on l.id = p.lecture_id and l.status = 'published'
                        where p.student_id = me.id)
    ),
    'projects', jsonb_build_object(
      'projects', (select count(*) from my_projects),
      'approved', (select count(*) from my_projects where status = 'approved')
    ),
    'practice', jsonb_build_object(
      'enrolled', exists (select 1 from my_enrollments),
      'completed', exists (select 1 from my_enrollments where status = 'completed'),
      'entries', (select count(*) from public.pp_entries x join my_enrollments e on e.id = x.enrollment_id where x.deleted_at is null),
      'entries_accepted', (select count(*) from public.pp_entries x join my_enrollments e on e.id = x.enrollment_id
                           where x.deleted_at is null and x.status = 'accepted'),
      'tasks_accepted', (select count(*) from public.pp_submissions s join my_enrollments e on e.id = s.enrollment_id where s.status = 'accepted')
    )
  )
  from me;
$$;

revoke all on function public.my_progress() from public, anon;
grant execute on function public.my_progress() to authenticated;

comment on function public.my_progress() is
  'Bosh sahifa: chaqiruvchining beshala moduldagi progressi (faqat sonlar). Faol + MFA bo''lmasa null.';
