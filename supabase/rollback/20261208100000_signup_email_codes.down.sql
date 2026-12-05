-- Orqaga qaytarish: 20261208100000_signup_email_codes.sql (email kodi bilan ro'yxatdan o'tish).
-- `create_registration` 20261207110000_profile_study_form.sql dagi 17 argumentli ko'rinishga qaytadi.
drop function if exists public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text);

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
  p_locale text default 'uz',
  p_study_form text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_constraint text;
  v_study_form text := private.normalize_study_form(p_study_form);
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
      institution_id, institution_other, faculty_name, specialization_name, course_year, group_name, study_form,
      birth_date, birth_place, email
    ) values (
      p_user_id, lower(btrim(p_username)), p_phone, 'pending', p_locale,
      btrim(p_first_name), btrim(p_last_name), nullif(btrim(p_patronymic), ''),
      p_institution_id, nullif(btrim(p_institution_other), ''), nullif(btrim(p_faculty_name), ''),
      nullif(btrim(p_specialization_name), ''), p_course_year, nullif(btrim(p_group_name), ''), v_study_form,
      p_birth_date, nullif(btrim(p_birth_place), ''), nullif(lower(btrim(p_email)), '')
    );
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    perform private.raise_profile_conflict(v_constraint);
  end;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (p_user_id, 'registrations.submitted', 'profile', p_user_id::text);
end;
$$;

revoke all on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text) from public;
grant execute on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text) to service_role;

drop function if exists public.signup_ticket_email(text);
drop function if exists public.signup_email_verify(text, text);
drop function if exists public.signup_email_issue(text);
drop function if exists private.normalize_signup_email(text);
drop table if exists private.signup_email_codes;
