-- Technical Administrator uchun vaqtinchalik to'liq kirish (RBAC-04; docs/ROLE_PERMISSION_MATRIX.md §3.2).
--
-- Technical Administrator shaxsiy ma'lumotni standart holatda niqoblangan ko'radi (`profiles_masked`). To'liq kirishni
-- faqat Admin beradi: bitta foydalanuvchi (subject) bo'yicha, bitta Technical Administrator (grantee) uchun, sabab bilan
-- va muddatli (1 soatdan 7 kungacha). Niqobsiz o'qish siyosat orqali emas, funksiya orqali: har bir o'qish auditga yoziladi
-- (siyosat orqali o'qishni audit qilib bo'lmaydi). Muddat o'tishi chaqiruv paytida tekshiriladi.

create table public.sensitive_access_grants (
  id uuid primary key default private.uuidv7(),
  grantee_id uuid not null references public.profiles (id),
  subject_id uuid not null references public.profiles (id),
  reason text not null,
  granted_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id),
  constraint sensitive_access_grants_not_self check (grantee_id <> subject_id),
  constraint sensitive_access_grants_reason_length check (char_length(reason) between 10 and 500),
  constraint sensitive_access_grants_expiry check (expires_at > created_at and expires_at <= created_at + interval '7 days'),
  constraint sensitive_access_grants_revocation check ((revoked_at is null) = (revoked_by is null))
);

comment on table public.sensitive_access_grants is 'Technical Administrator uchun vaqtinchalik to''liq kirish ruxsatlari. Yozish — faqat funksiyalar orqali.';

create index sensitive_access_grants_grantee_idx on public.sensitive_access_grants (grantee_id, expires_at);
create index sensitive_access_grants_subject_idx on public.sensitive_access_grants (subject_id);

alter table public.sensitive_access_grants enable row level security;

grant select on public.sensitive_access_grants to authenticated;

-- Admin hammasini ko'radi; Technical Administrator faqat o'ziga berilganini.
create policy sensitive_access_grants_select_all on public.sensitive_access_grants
  for select to authenticated
  using ((select private.has_permission('users.manage', 'all')));

create policy sensitive_access_grants_select_own on public.sensitive_access_grants
  for select to authenticated
  using (grantee_id = (select auth.uid()) and (select private.is_active()));

-- ---------------------------------------------------------------------------------------------
-- 1. Admin: ruxsat berish.
-- ---------------------------------------------------------------------------------------------
create function public.grant_sensitive_access(p_grantee_id uuid, p_subject_id uuid, p_reason text, p_hours integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_id uuid;
  v_expires timestamptz;
begin
  if not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if char_length(v_reason) not between 10 and 500 then
    raise exception 'reason must be 10 to 500 characters' using errcode = 'invalid_parameter_value';
  end if;
  if p_hours is null or p_hours not between 1 and 168 then
    raise exception 'duration must be 1 to 168 hours' using errcode = 'invalid_parameter_value';
  end if;
  if p_grantee_id = p_subject_id then
    raise exception 'own account' using errcode = 'PL003';
  end if;
  if not exists (select 1 from public.profiles where id = p_subject_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Ruxsat faqat faol Technical Administrator'ga beriladi.
  if not exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    where p.id = p_grantee_id and p.status = 'active'
      and ur.role_code = 'tech_admin' and ur.revoked_at is null and ur.scope_type is null
  ) then
    raise exception 'grantee is not an active technical administrator' using errcode = 'PL002';
  end if;
  -- Shu juftlik uchun faol ruxsat bo'lsa yangisi berilmaydi: avval bekor qilinadi (ruxsatlar yig'ilib ketmasligi uchun).
  if exists (
    select 1 from public.sensitive_access_grants g
    where g.grantee_id = p_grantee_id and g.subject_id = p_subject_id and g.revoked_at is null and g.expires_at > now()
  ) then
    raise exception 'access already granted' using errcode = 'PL002';
  end if;

  v_expires := now() + make_interval(hours => p_hours);
  insert into public.sensitive_access_grants (grantee_id, subject_id, reason, granted_by, expires_at)
  values (p_grantee_id, p_subject_id, v_reason, (select auth.uid()), v_expires)
  returning id into v_id;

  perform private.audit(
    'sensitive_access.granted', 'profile', p_subject_id::text,
    jsonb_build_object('grant_id', v_id, 'grantee_id', p_grantee_id, 'expires_at', v_expires, 'reason', v_reason)
  );
  return v_id;
end;
$$;

revoke all on function public.grant_sensitive_access(uuid, uuid, text, integer) from public;
grant execute on function public.grant_sensitive_access(uuid, uuid, text, integer) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Admin: ruxsatni muddatidan oldin bekor qilish.
-- ---------------------------------------------------------------------------------------------
create function public.revoke_sensitive_access(p_grant_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject uuid;
  v_grantee uuid;
begin
  if not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  update public.sensitive_access_grants g
  set revoked_at = now(), revoked_by = (select auth.uid())
  where g.id = p_grant_id and g.revoked_at is null and g.expires_at > now()
  returning g.subject_id, g.grantee_id into v_subject, v_grantee;
  if not found then
    if exists (select 1 from public.sensitive_access_grants where id = p_grant_id) then
      raise exception 'grant is no longer active' using errcode = 'PL002';
    end if;
    raise exception 'not found' using errcode = 'PL001';
  end if;

  perform private.audit(
    'sensitive_access.revoked', 'profile', v_subject::text, jsonb_build_object('grant_id', p_grant_id, 'grantee_id', v_grantee)
  );
end;
$$;

revoke all on function public.revoke_sensitive_access(uuid) from public;
grant execute on function public.revoke_sensitive_access(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Technical Administrator: ruxsat berilgan foydalanuvchining to'liq profili. Har bir chaqiruv auditga yoziladi.
--    Ruxsat yo'q, muddati o'tgan yoki bekor qilingan bo'lsa — PL001 (obyekt mavjudligi oshkor bo'lmaydi).
-- ---------------------------------------------------------------------------------------------
create function public.read_sensitive_profile(p_subject_id uuid) returns public.profiles
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_grant uuid;
  v_profile public.profiles;
begin
  -- Faol Technical Administrator roli chaqiruv paytida ham tekshiriladi (rol olib tashlangan bo'lsa, ruxsat ishlamaydi).
  if not private.has_permission('users.read', 'masked') or private.has_permission('users.read', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  select g.id into v_grant
  from public.sensitive_access_grants g
  where g.grantee_id = (select auth.uid()) and g.subject_id = p_subject_id
    and g.revoked_at is null and g.expires_at > now()
  order by g.expires_at desc
  limit 1;
  if v_grant is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  select * into v_profile from public.profiles where id = p_subject_id;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  perform private.audit('sensitive_access.profile_viewed', 'profile', p_subject_id::text, jsonb_build_object('grant_id', v_grant));
  return v_profile;
end;
$$;

revoke all on function public.read_sensitive_profile(uuid) from public;
grant execute on function public.read_sensitive_profile(uuid) to authenticated;
