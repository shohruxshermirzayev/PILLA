-- Profil: ta'lim shakli (kunduzgi, sirtqi, kechki). Ro'yxatdan o'tish formasida so'raladi.
--
-- Kodlar A modulidagi (`pp_enrollments.study_form`, apps/web/src/lib/practice/shared.ts STUDY_FORMS) bilan bir xil:
--   full_time — kunduzgi; part_time — sirtqi; evening — kechki.
-- Bazada ustun ixtiyoriy: mavjud hisoblar va xodim hisoblarida qiymat yo'q (null). Yangi arizada formada majburiy.
--
-- O'zgarishlar:
--   1. `profiles.study_form` ustuni va cheklov.
--   2. `create_registration` — oxirida yangi `p_study_form` argumenti (standart null). Eski 16 argumentli funksiya
--      o'chiriladi: PostgREST nomli argumentlar bo'yicha bitta funksiyani topishi kerak (ikki xil imzo noaniqlik beradi).
--   3. `resubmit_registration` — xuddi shunday, oxirida `p_study_form` (arizani to'ldirib qayta yuborishda ham tahrirlanadi).
--   4. `anonymize_profile` — ta'lim shakli ham tozalanadi (boshqa o'quv maydonlari kabi).
--
-- Noma'lum kod: 22023 (invalid_parameter_value), hint = 'studyForm' — server uni maydon xatosiga aylantiradi.
-- Orqaga qaytarish: supabase/rollback/20261207110000_profile_study_form.down.sql.

-- ---------------------------------------------------------------------------------------------
-- 1. Ustun
-- ---------------------------------------------------------------------------------------------
alter table public.profiles
  add column study_form text;

alter table public.profiles
  add constraint profiles_study_form_known check (study_form is null or study_form in ('full_time', 'part_time', 'evening'));

comment on column public.profiles.study_form is 'Ta''lim shakli: full_time (kunduzgi), part_time (sirtqi), evening (kechki). Ixtiyoriy.';

-- Ta'lim shakli kodini tekshiradi: bo'sh — null; noma'lum kod — 22023.
create function private.normalize_study_form(p_study_form text) returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_value text := nullif(btrim(p_study_form), '');
begin
  if v_value is not null and v_value not in ('full_time', 'part_time', 'evening') then
    raise exception 'unknown study form' using errcode = '22023', hint = 'studyForm';
  end if;
  return v_value;
end;
$$;

revoke all on function private.normalize_study_form(text) from public;

-- ---------------------------------------------------------------------------------------------
-- 2. Ariza yaratish: faqat server (service_role). Mantiq 20261130120000_registration.sql dagidek, qo'shimcha —
--    ta'lim shakli.
-- ---------------------------------------------------------------------------------------------
drop function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text);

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

  -- Ariza egasi hali kirmagan: bajaruvchi sifatida uning o'zi yoziladi.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (p_user_id, 'registrations.submitted', 'profile', p_user_id::text);
end;
$$;

comment on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text) is
  'Ro''yxat arizasi: pending profil (ta''lim shakli bilan). Faqat server uchun.';

revoke all on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text) from public;
grant execute on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Arizani to'ldirib qayta yuborish: faqat Admin qo'shimcha ma'lumot so'ragan hisob egasi. Ta'lim shakli ham
--    boshqa maydonlar kabi yangi qiymat bilan almashtiriladi.
-- ---------------------------------------------------------------------------------------------
drop function public.resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text);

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
  p_birth_place text default null,
  p_study_form text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_constraint text;
  v_study_form text := private.normalize_study_form(p_study_form);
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
        study_form = v_study_form,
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

comment on function public.resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text, text) is
  'Qo''shimcha ma''lumot so''ralgan arizani egasi to''ldirib qayta yuboradi (ta''lim shakli bilan).';

revoke all on function public.resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text, text) from public;
grant execute on function public.resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Anonimlashtirish: 20261201100000_data_retention.sql dagi mantiq, qo'shimcha — ta'lim shakli tozalanadi.
--    Imzo o'zgarmaydi (`create or replace`): ruxsatlar saqlanadi.
-- ---------------------------------------------------------------------------------------------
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
    study_form = null,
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
