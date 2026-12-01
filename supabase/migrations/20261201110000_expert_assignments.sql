-- Expert biriktirish (D-64, 06-A).
--
-- Expert barcha talabalarni ko'rmaydi: faqat unga biriktirilgan qamrovdagilarni. Qamrov — muassasa (institution_id),
-- ixtiyoriy guruh (group_name, hozircha matn) va modul kodi. Biriktirishni faqat Admin beradi va bekor qiladi; yozuv
-- o'chirilmaydi (tarix). Kelajakdagi topshiriq va baho jadvallari `private.is_assigned_expert()` ga tayanadi.
--
-- Modul kodlari (packages/shared/src/v2/access.ts, MODULES): pedagogical_observation (P), innovative_lessons (I),
-- linguistic_knowledge (birinchi L), project_learning (ikkinchi L), practice_portfolio (A).

create table public.expert_assignments (
  id uuid primary key default private.uuidv7(),
  expert_id uuid not null references public.profiles (id),
  institution_id uuid not null references public.institutions (id),
  -- Guruh nomi (talabaning profilidagi `group_name` bilan katta-kichik harfga qaramay solishtiriladi). Bo'sh — muassasadagi hamma guruh.
  group_name text,
  module_code text not null,
  assigned_by uuid not null references public.profiles (id),
  assigned_at timestamptz not null default now(),
  revoked_by uuid references public.profiles (id),
  revoked_at timestamptz,
  constraint expert_assignments_module_known check (
    module_code in ('pedagogical_observation', 'innovative_lessons', 'linguistic_knowledge', 'project_learning', 'practice_portfolio')
  ),
  constraint expert_assignments_group_length check (char_length(group_name) between 1 and 40),
  constraint expert_assignments_not_self check (expert_id <> assigned_by),
  constraint expert_assignments_revoke_pair check ((revoked_at is null) = (revoked_by is null))
);

comment on table public.expert_assignments is 'Expert biriktirishlari: muassasa, ixtiyoriy guruh va modul bo''yicha. O''chirilmaydi, bekor qilinadi.';

-- Bir xil faol biriktirish takrorlanmaydi.
create unique index expert_assignments_active_key on public.expert_assignments (
  expert_id, institution_id, coalesce(lower(group_name), ''), module_code
) where revoked_at is null;
create index expert_assignments_expert_idx on public.expert_assignments (expert_id) where revoked_at is null;

alter table public.expert_assignments enable row level security;
grant select on public.expert_assignments to authenticated;

-- Expert o'z biriktirishlarini (tarixi bilan) faqat ikki bosqichli kirishdan (aal2) keyin, Admin hammasini ko'radi.
create policy expert_assignments_select_own on public.expert_assignments
  for select to authenticated
  using (expert_id = (select auth.uid()) and (select private.has_permission('users.read', 'assigned')));

create policy expert_assignments_select_all on public.expert_assignments
  for select to authenticated
  using ((select private.has_permission('users.manage', 'all')));

-- ---------------------------------------------------------------------------------------------
-- RLS yordamchisi: so'rov egasi shu talabaning shu moduli bo'yicha biriktirilgan Expert'mi.
-- Shartlar: Expert roli faol va aal2 seansda (users.read: assigned), talaba tasdiqlangan (faol), faol biriktirish
-- talabaning muassasasiga mos (va guruh berilgan bo'lsa — guruhiga ham) va modul bir xil.
-- ---------------------------------------------------------------------------------------------
create function private.is_assigned_expert(p_student_id uuid, p_module text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('users.read', 'assigned')
    and exists (
      select 1
      from public.expert_assignments a
      join public.profiles s on s.id = p_student_id
      where a.expert_id = (select auth.uid())
        and a.revoked_at is null
        and a.module_code = p_module
        and s.status = 'active'
        and s.institution_id = a.institution_id
        and (a.group_name is null or lower(btrim(s.group_name)) = lower(a.group_name))
    );
$$;

comment on function private.is_assigned_expert(uuid, text) is
  'So''rov egasi (Expert, aal2) shu talabaning shu moduli bo''yicha biriktirilgan. Topshiriq va baho siyosatlari shunga tayanadi.';

revoke all on function private.is_assigned_expert(uuid, text) from public;
grant execute on function private.is_assigned_expert(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Expert uchun biriktirilgan talabalarning niqoblangan ro'yxati: id, ism-familiya, muassasa, guruh, kurs.
-- Telefon, email, tug'ilgan sana va joy, username yo'q. Ko'rinish egasi nomidan o'qiydi (RLS'ni chetlab o'tadi),
-- shuning uchun kirish WHERE sharti bilan cheklangan va security_barrier yoqilgan.
-- ---------------------------------------------------------------------------------------------
create view public.assigned_students
  with (security_barrier = true)
as
  select
    s.id as student_id,
    s.first_name,
    s.last_name,
    s.institution_id,
    i.name as institution_name,
    s.group_name,
    s.course_year,
    a.module_code
  from public.expert_assignments a
  join public.profiles s on s.institution_id = a.institution_id
  join public.institutions i on i.id = s.institution_id
  where a.expert_id = (select auth.uid())
    and a.revoked_at is null
    and s.status = 'active'
    and (a.group_name is null or lower(btrim(s.group_name)) = lower(a.group_name))
    and (select private.has_permission('users.read', 'assigned'));

comment on view public.assigned_students is 'Expert uchun biriktirilgan talabalar, shaxsiy maydonlarsiz (telefon, email, tug''ilgan sana yo''q).';

grant select on public.assigned_students to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Admin: biriktirish. Ruxsat: users.manage (Admin, aal2). Expert o'ziga o'zi biriktira olmaydi (PL003).
-- ---------------------------------------------------------------------------------------------
create function public.assign_expert(p_expert_id uuid, p_institution_id uuid, p_module_code text, p_group_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group text := nullif(btrim(coalesce(p_group_name, '')), '');
  v_id uuid;
begin
  if not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_expert_id = (select auth.uid()) then
    raise exception 'own account' using errcode = 'PL003';
  end if;
  if p_module_code is null or p_module_code not in ('pedagogical_observation', 'innovative_lessons', 'linguistic_knowledge', 'project_learning', 'practice_portfolio') then
    raise exception 'unknown module' using errcode = 'invalid_parameter_value';
  end if;
  if v_group is not null and char_length(v_group) > 40 then
    raise exception 'group name is too long' using errcode = 'invalid_parameter_value';
  end if;
  if not exists (select 1 from public.institutions where id = p_institution_id) or not exists (select 1 from public.profiles where id = p_expert_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Faqat faol Expert'ga biriktiriladi.
  if not exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    where p.id = p_expert_id and p.status = 'active'
      and ur.role_code = 'expert' and ur.revoked_at is null and ur.scope_type is null
  ) then
    raise exception 'not an active expert' using errcode = 'PL002';
  end if;

  begin
    insert into public.expert_assignments (expert_id, institution_id, group_name, module_code, assigned_by)
    values (p_expert_id, p_institution_id, v_group, p_module_code, (select auth.uid()))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'assignment already exists' using errcode = 'PL002';
  end;

  perform private.audit(
    'experts.assigned', 'profile', p_expert_id::text,
    jsonb_build_object('assignment_id', v_id, 'institution_id', p_institution_id, 'group_name', v_group, 'module_code', p_module_code)
  );
  return v_id;
end;
$$;

revoke all on function public.assign_expert(uuid, uuid, text, text) from public;
grant execute on function public.assign_expert(uuid, uuid, text, text) to authenticated;

create function public.revoke_expert_assignment(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expert uuid;
begin
  if not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  update public.expert_assignments set revoked_at = now(), revoked_by = (select auth.uid())
  where id = p_id and revoked_at is null
  returning expert_id into v_expert;
  if not found then
    if exists (select 1 from public.expert_assignments where id = p_id) then
      raise exception 'assignment is already revoked' using errcode = 'PL002';
    end if;
    raise exception 'not found' using errcode = 'PL001';
  end if;

  perform private.audit('experts.assignment_revoked', 'profile', v_expert::text, jsonb_build_object('assignment_id', p_id));
end;
$$;

revoke all on function public.revoke_expert_assignment(uuid) from public;
grant execute on function public.revoke_expert_assignment(uuid) to authenticated;
