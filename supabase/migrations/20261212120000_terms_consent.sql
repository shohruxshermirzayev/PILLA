-- Ro'yxatdan o'tishda Foydalanish shartlari va Maxfiylik siyosatiga rozilik (docs/legal/README.md).
--
-- `profiles.terms_version` — foydalanuvchi rozilik bergan hujjatlar versiyasi (masalan `2026-12-07-draft`),
-- `profiles.terms_accepted_at` — qachon. Ikkalasi birga bor yoki birga yo'q. Rozilik ro'yxatdan o'tish formasida
-- majburiy: web server belgisiz arizani qabul qilmaydi (`registration-schema.ts`). Baza parametrni majburiy qilmaydi:
-- avval ro'yxatdan o'tganlar va Admin yaratgan hisoblarda qiymat yo'q (ular keyingi kirishda alohida so'raladi —
-- egasi qarori, hozir amalga oshirilmagan).
-- Audit jurnaliga ham versiya yoziladi (`registrations.submitted`, metadata.terms_version).
--
-- Orqaga qaytarish: supabase/rollback/20261212120000_terms_consent.down.sql.

alter table public.profiles
  add column terms_version text,
  add column terms_accepted_at timestamptz,
  add constraint profiles_terms_pair check ((terms_version is null) = (terms_accepted_at is null)),
  add constraint profiles_terms_version_format check (terms_version is null or terms_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]{1,20})?$');

comment on column public.profiles.terms_version is 'Rozilik berilgan Foydalanish shartlari va Maxfiylik siyosati versiyasi.';
comment on column public.profiles.terms_accepted_at is 'Rozilik berilgan vaqt.';

drop function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text);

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
  p_study_form text default null,
  p_signup_ticket text default null,
  p_terms_version text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_constraint text;
  v_study_form text := private.normalize_study_form(p_study_form);
  v_email text := nullif(lower(btrim(p_email)), '');
  v_verified_at timestamptz;
  v_ticket_id uuid;
  v_terms text := nullif(btrim(p_terms_version), '');
begin
  if not exists (
    select 1 from auth.users u where u.id = p_user_id and u.email = private.auth_identifier(p_username)
  ) then
    raise exception 'auth identity does not match the username' using errcode = 'PL005';
  end if;

  if p_signup_ticket is not null then
    select c.id, c.email into v_ticket_id, v_email
    from private.signup_email_codes c
    where c.ticket_hash = encode(sha256(convert_to(lower(btrim(p_signup_ticket)), 'UTF8')), 'hex')
      and c.used_at is null and c.revoked_at is null and c.ticket_expires_at > now()
    for update;
    if v_ticket_id is null then
      raise exception 'signup ticket is not valid' using errcode = 'PL001', hint = 'ticket';
    end if;
    update private.signup_email_codes c set used_at = now() where c.id = v_ticket_id;
    v_verified_at := now();
  end if;

  begin
    insert into public.profiles (
      id, username, phone, status, locale,
      first_name, last_name, patronymic,
      institution_id, institution_other, faculty_name, specialization_name, course_year, group_name, study_form,
      birth_date, birth_place, email, email_verified_at, terms_version, terms_accepted_at
    ) values (
      p_user_id, lower(btrim(p_username)), p_phone, 'pending', p_locale,
      btrim(p_first_name), btrim(p_last_name), nullif(btrim(p_patronymic), ''),
      p_institution_id, nullif(btrim(p_institution_other), ''), nullif(btrim(p_faculty_name), ''),
      nullif(btrim(p_specialization_name), ''), p_course_year, nullif(btrim(p_group_name), ''), v_study_form,
      p_birth_date, nullif(btrim(p_birth_place), ''), v_email, v_verified_at,
      v_terms, case when v_terms is not null then now() end
    );
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    perform private.raise_profile_conflict(v_constraint);
  end;

  -- Ariza egasi hali kirmagan: bajaruvchi sifatida uning o'zi yoziladi.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_user_id, 'registrations.submitted', 'profile', p_user_id::text,
          jsonb_strip_nulls(jsonb_build_object(
            'email_verified', case when v_verified_at is not null then true end,
            'terms_version', v_terms
          )));
end;
$$;

comment on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text, text) is
  'Ro''yxat arizasi: pending profil (ta''lim shakli, ixtiyoriy tasdiqlangan email chiptasi, shartlarga rozilik versiyasi bilan). Faqat server uchun.';

revoke all on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text, text) from public;
grant execute on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text, text) to service_role;
