-- Ta'lim shakli migratsiyasini orqaga qaytarish: 20261207110000_profile_study_form.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261207110000_profile_study_form.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261207110000'"
--
-- Ta'siri: profillardagi ta'lim shakli qiymatlari o'chadi (qaytarib bo'lmaydi: kerak bo'lsa avval zaxira oling).
-- `create_registration`, `resubmit_registration` va `anonymize_profile` avvalgi ko'rinishiga qaytadi
-- (20261130120000_registration.sql, 20261201100000_data_retention.sql). Veb ilovaning `p_study_form` yuboradigan
-- versiyasi bu holatda ishlamaydi: avval veb ilovani oldingi versiyaga qaytaring.

drop function if exists public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text);
drop function if exists public.resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text, text);

create function public.create_registration(
  p_user_id uuid,
  p_username text,
  p_phone text,
  p_first_name text,
  p_last_name text,
  p_patronymic text,
  p_institution_id uuid,
  p_institution_other text,
  p_faculty_name text,
  p_specialization_name text,
  p_course_year smallint,
  p_group_name text,
  p_birth_date date default null,
  p_birth_place text default null,
  p_email text default null,
  p_locale text default 'uz'
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_constraint text;
begin
  if not exists (
    select 1 from auth.users u where u.id = p_user_id and u.email = private.auth_identifier(p_username)
  ) then
    raise exception 'auth identity does not match the username' using errcode = 'PL005';
  end if;

  begin
    insert into public.profiles (
      id, username, phone, status, locale,
      first_name, last_name, patronymic,
      institution_id, institution_other, faculty_name, specialization_name, course_year, group_name,
      birth_date, birth_place, email
    ) values (
      p_user_id, lower(btrim(p_username)), p_phone, 'pending', p_locale,
      btrim(p_first_name), btrim(p_last_name), nullif(btrim(p_patronymic), ''),
      p_institution_id, nullif(btrim(p_institution_other), ''), nullif(btrim(p_faculty_name), ''),
      nullif(btrim(p_specialization_name), ''), p_course_year, nullif(btrim(p_group_name), ''),
      p_birth_date, nullif(btrim(p_birth_place), ''), nullif(lower(btrim(p_email)), '')
    );
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    perform private.raise_profile_conflict(v_constraint);
  end;

  -- Ariza egasi hali kirmagan: bajaruvchi sifatida uning o'zi yoziladi.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (p_user_id, 'registrations.submitted', 'profile', p_user_id::text);
end;
$$;

comment on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text) is
  'Ro''yxat arizasi: pending profil. Faqat server uchun.';

revoke all on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text) from public;
grant execute on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text) to service_role;

create function public.resubmit_registration(
  p_phone text,
  p_first_name text,
  p_last_name text,
  p_patronymic text,
  p_institution_id uuid,
  p_institution_other text,
  p_faculty_name text,
  p_specialization_name text,
  p_course_year smallint,
  p_group_name text,
  p_birth_date date default null,
  p_birth_place text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_constraint text;
begin
  begin
    update public.profiles
    set phone = p_phone,
        first_name = btrim(p_first_name),
        last_name = btrim(p_last_name),
        patronymic = nullif(btrim(p_patronymic), ''),
        institution_id = p_institution_id,
        institution_other = nullif(btrim(p_institution_other), ''),
        faculty_name = nullif(btrim(p_faculty_name), ''),
        specialization_name = nullif(btrim(p_specialization_name), ''),
        course_year = p_course_year,
        group_name = nullif(btrim(p_group_name), ''),
        birth_date = p_birth_date,
        birth_place = nullif(btrim(p_birth_place), ''),
        status = 'pending'
    where id = v_user_id and status = 'info_requested';

    if not found then
      raise exception 'registration is not awaiting more information' using errcode = 'PL002';
    end if;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    perform private.raise_profile_conflict(v_constraint);
  end;

  perform private.audit('registrations.resubmitted', 'profile', v_user_id::text);
end;
$$;

revoke all on function public.resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text) from public;
grant execute on function public.resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text) to authenticated;

-- Imzo o'zgarmaydi: ruxsatlar saqlanadi.
create or replace function public.anonymize_profile(p_user_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_status public.user_status;
begin
  if coalesce((select auth.role()), '') <> 'service_role' and not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_actor is not null and p_user_id = v_actor then
    raise exception 'own account' using errcode = 'PL003';
  end if;

  select status into v_status from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_status = 'deleted' then
    raise exception 'already anonymized' using errcode = 'PL002';
  end if;

  -- Avval holat: faol Admin bo'lsa va u oxirgisi bo'lsa trigger butun amalni rad etadi (PL004).
  update public.profiles set
    status = 'deleted',
    deleted_at = now(),
    username = 'deleted_' || substr(replace(p_user_id::text, '-', ''), 1, 20),
    phone = null,
    first_name = null,
    last_name = null,
    patronymic = null,
    institution_id = null,
    institution_other = null,
    faculty_name = null,
    specialization_name = null,
    course_year = null,
    group_name = null,
    birth_date = null,
    birth_place = null,
    email = null,
    email_verified_at = null
  where id = p_user_id;

  -- Rollar bekor qilinadi; vaqtinchalik to'liq kirish ruxsatlari (u subject yoki grantee bo'lsa) tugatiladi.
  update public.user_roles set revoked_at = now(), revoked_by = coalesce(v_actor, p_user_id)
  where user_id = p_user_id and revoked_at is null;
  update public.sensitive_access_grants set revoked_at = now(), revoked_by = coalesce(v_actor, p_user_id)
  where (subject_id = p_user_id or grantee_id = p_user_id) and revoked_at is null and expires_at > now();

  delete from auth.sessions where user_id = p_user_id;
  delete from private.known_devices where user_id = p_user_id;
  delete from private.email_tokens where user_id = p_user_id;
  delete from private.recovery_codes where user_id = p_user_id;

  update public.security_events set ip = null, user_agent = null, device_hash = null, metadata = '{}'::jsonb
  where user_id = p_user_id and (ip is not null or user_agent is not null or device_hash is not null or metadata <> '{}'::jsonb);

  perform private.audit('users.anonymized', 'profile', p_user_id::text);
end;
$$;

drop function if exists private.normalize_study_form(text);

alter table public.profiles drop constraint if exists profiles_study_form_known;
alter table public.profiles drop column if exists study_form;
