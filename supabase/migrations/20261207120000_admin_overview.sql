-- Admin umumiy ko'rinishi (dashboard): foydalanuvchilar, rollar, modullar faolligi, ichki chat va so'nggi 14 kunlik
-- faollik — bitta so'rovda, faqat sonlar (shaxsiy ma'lumot yo'q). Ruxsat: users.read (all) — Admin.
-- Har modul jadvali holat bo'yicha guruhlanadi: yangi holat qo'shilsa ham funksiya o'zgarmaydi.

-- So'nggi kunlar faolligi audit jurnalidan vaqt bo'yicha o'qiladi (mavjud indekslar actor/action bilan boshlanadi).
create index if not exists audit_logs_created_idx on public.audit_logs (created_at);

create function public.admin_overview() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.has_permission('users.read', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'users', jsonb_build_object(
      'by_status', coalesce((select jsonb_object_agg(s.status, s.n) from (select p.status::text as status, count(*) as n from public.profiles p where p.deleted_at is null group by 1) s), '{}'::jsonb),
      'test_accounts', (select count(*) from public.profiles p where p.is_test_account and p.deleted_at is null),
      'new_7d', (select count(*) from public.profiles p where p.created_at > now() - interval '7 days'),
      'active_7d', (select count(distinct a.actor_id) from public.audit_logs a where a.created_at > now() - interval '7 days' and a.actor_id is not null),
      'by_role', coalesce((select jsonb_object_agg(r.role_code, r.n) from (select ur.role_code, count(distinct ur.user_id) as n from public.user_roles ur where ur.revoked_at is null group by 1) r), '{}'::jsonb)
    ),
    'institutions', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'students', i.n) order by i.n desc, i.id)
      from (
        select inst.id, inst.name, count(p.id) as n
        from public.institutions inst
        join public.profiles p on p.institution_id = inst.id and p.status = 'active' and p.deleted_at is null and not p.is_test_account
        group by inst.id, inst.name
        order by count(p.id) desc
        limit 10
      ) i
    ), '[]'::jsonb),
    'modules', jsonb_build_object(
      'observation', jsonb_build_object(
        'observations', coalesce((select jsonb_object_agg(s.status, s.n) from (select o.status, count(*) as n from public.po_observations o group by 1) s), '{}'::jsonb),
        'submissions', (select count(*) from public.po_submissions)
      ),
      'integration', jsonb_build_object(
        'lessons', coalesce((select jsonb_object_agg(s.status, s.n) from (select l.status, count(*) as n from public.il_lessons l group by 1) s), '{}'::jsonb)
      ),
      'linguistics', jsonb_build_object(
        'students', (select count(distinct a.student_id) from public.lg_attempts a),
        'attempts', (select count(*) from public.lg_attempts),
        'correct', (select count(*) from public.lg_attempts a where a.correct),
        'lectures_completed', (select count(*) from public.lg_lecture_progress),
        'tests', coalesce((select jsonb_object_agg(s.status, s.n) from (select t.status, count(*) as n from public.lg_test_attempts t group by 1) s), '{}'::jsonb)
      ),
      'projects', jsonb_build_object(
        'projects', coalesce((select jsonb_object_agg(s.status, s.n) from (select p.status, count(*) as n from public.pj_projects p where p.deleted_at is null group by 1) s), '{}'::jsonb),
        -- Haqiqiy va sinov to'lovlari alohida: sinov rejimidagi buyurtma tushum hisoblanmaydi.
        'orders', coalesce((select jsonb_object_agg(s.status, s.n) from (select o.status, count(*) as n from public.pj_orders o where not o.is_test group by 1) s), '{}'::jsonb),
        'test_orders', (select count(*) from public.pj_orders o where o.is_test),
        'competition_entries', (select count(*) from public.pj_competition_entries e where e.withdrawn_at is null)
      ),
      'practice', jsonb_build_object(
        'enrollments', coalesce((select jsonb_object_agg(s.status, s.n) from (select e.status, count(*) as n from public.pp_enrollments e group by 1) s), '{}'::jsonb),
        'submissions', coalesce((select jsonb_object_agg(s.status, s.n) from (select x.status, count(*) as n from public.pp_submissions x group by 1) s), '{}'::jsonb)
      )
    ),
    'chat', jsonb_build_object(
      'threads', coalesce((select jsonb_object_agg(s.status, s.n) from (select t.status, count(*) as n from public.ch_threads t group by 1) s), '{}'::jsonb),
      'messages_7d', (select count(*) from public.ch_messages m where m.created_at > now() - interval '7 days')
    ),
    'activity_14d', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'events', coalesce(c.n, 0), 'actors', coalesce(c.actors, 0)) order by d.day)
      from (select (current_date - g)::date as day from generate_series(0, 13) g) d
      left join (
        select (a.created_at at time zone 'Asia/Tashkent')::date as day, count(*) as n, count(distinct a.actor_id) as actors
        from public.audit_logs a
        where a.created_at > now() - interval '15 days'
        group by 1
      ) c on c.day = d.day
    )
  ) into v_result;
  return v_result;
end;
$$;

comment on function public.admin_overview() is 'Admin dashboard: sonlar (shaxsiy ma''lumotsiz). Ruxsat: users.read/all.';

revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
