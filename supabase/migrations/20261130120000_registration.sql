-- Ro'yxatdan o'tish va hisoblarni boshqarish (AUTH-01–AUTH-04, AUTH-12, BR-01–BR-05; D-45–D-47).
--
-- Qoidalar:
--   * Hisobni faqat server yaratadi (ochiq ro'yxatdan o'tish o'chiq): `create_registration` va
--     `username_available` faqat `service_role` uchun. Yangi hisob doim `pending` holatda.
--   * Imtiyozli o'zgarishlar (arizani ko'rib chiqish, bloklash, rol berish va olish) faqat shu fayldagi
--     funksiyalar orqali. Har bir funksiya chaqiruvchining ruxsatini tekshiradi va o'zgarish bilan audit
--     yozuvini bitta tranzaksiyada bajaradi (D-46). Jadvallarga bunday ustunlar uchun yozish huquqi berilmaydi.
--   * Funksiyalar xatoni maxsus kodlar bilan qaytaradi; matnni interfeys foydalanuvchi tilida ko'rsatadi:
--       PL001 — topilmadi yoki ruxsat yo'q (obyekt mavjudligi oshkor qilinmaydi);
--       PL002 — holat bu amalga mos emas (masalan, allaqachon tasdiqlangan ariza);
--       PL003 — o'z hisobi ustidan bajarib bo'lmaydigan amal;
--       PL004 — tizimda kamida bitta faol Admin qolishi kerak;
--       PL005 — ichki nomuvofiqlik: Auth hisobi username'ga mos emas (server xatosi);
--       PL010 — username band; PL011 — telefon band; PL012 — email band.

-- ---------------------------------------------------------------------------------------------
-- 1. Muassasalar ma'lumotnomasi. Ro'yxatdan o'tish formasida ko'rsatiladi, shuning uchun faol
--    yozuvlarni hamma (kirmagan foydalanuvchi ham) o'qiy oladi. Ro'yxatni Admin yuritadi; yozish
--    amallari Admin bo'limi bilan birga qo'shiladi.
-- ---------------------------------------------------------------------------------------------
create table public.institutions (
  id uuid primary key default private.uuidv7(),
  -- Ko'p tilli nom: {"uz": ..., "uz-Cyrl": ..., "ru": ..., "en": ...}; "uz" majburiy.
  name jsonb not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint institutions_name_uz check (jsonb_typeof(name) = 'object' and coalesce(btrim(name ->> 'uz'), '') <> ''),
  constraint institutions_status_known check (status in ('active', 'archived'))
);

comment on table public.institutions is 'Oliy ta''lim muassasalari ma''lumotnomasi (ko''p tilli nom). Admin yuritadi.';

create trigger institutions_set_updated_at
  before update on public.institutions
  for each row execute function private.set_updated_at();

alter table public.institutions enable row level security;
grant select on public.institutions to anon, authenticated;

create policy institutions_select_active on public.institutions
  for select to anon, authenticated
  using (status = 'active');

create policy institutions_select_all on public.institutions
  for select to authenticated
  using ((select private.has_permission('settings.manage', 'all')));

-- Loyiha shu universitet tadqiqoti doirasida yaratilgan; qolgan muassasalarni Admin qo'shadi.
insert into public.institutions (name) values (
  '{"uz": "Namangan davlat universiteti", "uz-Cyrl": "Наманган давлат университети", "ru": "Наманганский государственный университет", "en": "Namangan State University"}'
);

-- ---------------------------------------------------------------------------------------------
-- 2. Profil: ro'yxatdan o'tish maydonlari (BR-01, BR-02; D-47).
--    Ism va familiya har bir (o'chirilmagan) hisob uchun majburiy. O'quv maydonlari formada majburiy,
--    bazada esa yo'q: xodim hisoblarida ular bo'lmaydi.
-- ---------------------------------------------------------------------------------------------
alter table public.profiles
  add column first_name text,
  add column last_name text,
  add column patronymic text,
  add column institution_id uuid references public.institutions (id),
  -- Ma'lumotnomada yo'q muassasa: foydalanuvchi nomini o'zi yozadi (BR-10: har qanday OTM talabasi).
  add column institution_other text,
  add column faculty_name text,
  add column specialization_name text,
  add column course_year smallint,
  add column group_name text,
  add column birth_date date,
  add column birth_place text,
  -- Haqiqiy email (ixtiyoriy). Kirish identifikatori emas (D-45); alohida tasdiqlanadi (BR-04).
  add column email text,
  add column email_verified_at timestamptz;

alter table public.profiles
  add constraint profiles_name_required check (status = 'deleted' or (first_name is not null and last_name is not null)),
  add constraint profiles_first_name_length check (char_length(btrim(first_name)) between 1 and 80),
  add constraint profiles_last_name_length check (char_length(btrim(last_name)) between 1 and 80),
  add constraint profiles_patronymic_length check (char_length(btrim(patronymic)) between 1 and 80),
  add constraint profiles_institution_single check (institution_id is null or institution_other is null),
  add constraint profiles_institution_other_length check (char_length(btrim(institution_other)) between 2 and 200),
  add constraint profiles_faculty_name_length check (char_length(btrim(faculty_name)) between 2 and 200),
  add constraint profiles_specialization_name_length check (char_length(btrim(specialization_name)) between 2 and 200),
  add constraint profiles_course_year_range check (course_year between 1 and 6),
  add constraint profiles_group_name_length check (char_length(btrim(group_name)) between 1 and 40),
  add constraint profiles_birth_date_range check (birth_date >= date '1930-01-01'),
  add constraint profiles_birth_place_length check (char_length(btrim(birth_place)) between 2 and 200),
  add constraint profiles_email_format check (
    email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(email) <= 254 and email = lower(email)
  ),
  add constraint profiles_email_verified_needs_email check (email_verified_at is null or email is not null);

-- Bitta email — bitta hisob (email kichik harflarda saqlanadi).
create unique index profiles_email_key on public.profiles (email) where email is not null;
create index profiles_institution_idx on public.profiles (institution_id) where institution_id is not null;

-- ---------------------------------------------------------------------------------------------
-- 3. Arizani ko'rib chiqish tarixi. Faqat qo'shiladi: qaror o'zgartirilmaydi, yangi qaror yoziladi.
-- ---------------------------------------------------------------------------------------------
create type public.registration_decision as enum ('approved', 'rejected', 'info_requested');

create table public.registration_reviews (
  id uuid primary key default private.uuidv7(),
  profile_id uuid not null references public.profiles (id),
  decision public.registration_decision not null,
  -- Rad etish va ma'lumot so'rashda sabab majburiy: foydalanuvchi uni ko'radi.
  reason text,
  decided_by uuid not null references public.profiles (id),
  decided_at timestamptz not null default now(),
  constraint registration_reviews_reason_required check (decision = 'approved' or coalesce(btrim(reason), '') <> ''),
  constraint registration_reviews_reason_length check (char_length(reason) <= 1000),
  constraint registration_reviews_not_self check (profile_id <> decided_by)
);

comment on table public.registration_reviews is 'Ro''yxat arizalari bo''yicha qarorlar tarixi. Faqat qo''shiladi.';

create index registration_reviews_profile_idx on public.registration_reviews (profile_id, decided_at);

create trigger registration_reviews_forbid_change
  before update or delete on public.registration_reviews
  for each row execute function private.forbid_mutation();

create trigger registration_reviews_forbid_truncate
  before truncate on public.registration_reviews
  for each statement execute function private.forbid_mutation();

alter table public.registration_reviews enable row level security;
grant select on public.registration_reviews to authenticated;

-- To'liq tarixni (kim qaror qilgani bilan) faqat arizalarni ko'rib chiquvchi ko'radi.
create policy registration_reviews_select_all on public.registration_reviews
  for select to authenticated
  using ((select private.has_permission('registrations.review', 'all')));

-- Ariza egasi o'z arizasi bo'yicha qaror va sababni ko'radi (hisob tasdiqlanmagan bo'lsa ham).
-- Kim qaror qilgani ko'rsatilmaydi. Ko'rinish egasi nomidan o'qiydi; kirish WHERE sharti bilan cheklanadi.
create view public.my_registration_reviews
  with (security_barrier = true)
as
  select r.id, r.decision, r.reason, r.decided_at
  from public.registration_reviews r
  where r.profile_id = (select auth.uid());

comment on view public.my_registration_reviews is 'So''rov egasining arizasi bo''yicha qarorlar: qaror, sabab, vaqt.';

grant select on public.my_registration_reviews to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Yordamchi funksiyalar (faqat shu fayldagi funksiyalar va triggerlar ichidan chaqiriladi).
-- ---------------------------------------------------------------------------------------------

-- Audit yozuvi; bajaruvchi — so'rov egasi.
create function private.audit(action text, entity_type text, entity_id text, metadata jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values ((select auth.uid()), audit.action, audit.entity_type, audit.entity_id, audit.metadata);
$$;

-- Username'dan hosil qilingan Supabase Auth identifikatori (D-45). Manba: packages/shared
-- (authIdentifier); test ikkalasi bir xil natija berishini tekshiradi.
create function private.auth_identifier(username text) returns text
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(username)) || '@users.pilla.invalid';
$$;

-- Admin tarkibiga ta'sir qiladigan amallar (rol berish va olish, bloklash) navbat bilan bajariladi:
-- qulf tranzaksiya oxirigacha ushlanadi. Qulfsiz ikki Admin bir vaqtda bir-birining rolini olib
-- tashlab, tizimni Adminsiz qoldirishi mumkin edi. Kafolat READ COMMITTED darajasida amal qiladi
-- (PostgreSQL va PostgREST standarti): navbat kutgan tranzaksiya oldingisining natijasini ko'radi.
create function private.lock_admin_membership() returns void
language sql
set search_path = ''
as $$
  select pg_advisory_xact_lock(7305001);
$$;

-- Chaqiruvchida ruxsat borligini tekshiradi, navbatga turadi va ruxsatni qayta tekshiradi
-- (navbat kutilgan vaqtda ruxsat olib tashlangan bo'lishi mumkin).
create function private.authorize_membership_change(permission text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_permission(permission, 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lock_admin_membership();
  if not private.has_permission(permission, 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
end;
$$;

-- Yagonalik buzilishini foydalanuvchiga tushunarli kodga aylantiradi.
create function private.raise_profile_conflict(constraint_name text) returns void
language plpgsql
set search_path = ''
as $$
begin
  case constraint_name
    when 'profiles_username_key' then raise exception 'username is taken' using errcode = 'PL010';
    when 'profiles_phone_key' then raise exception 'phone is taken' using errcode = 'PL011';
    when 'profiles_email_key' then raise exception 'email is taken' using errcode = 'PL012';
    else raise exception 'duplicate value: %', constraint_name using errcode = 'unique_violation';
  end case;
end;
$$;

revoke all on function private.audit(text, text, text, jsonb) from public;
revoke all on function private.auth_identifier(text) from public;
revoke all on function private.lock_admin_membership() from public;
revoke all on function private.authorize_membership_change(text) from public;
revoke all on function private.raise_profile_conflict(text) from public;

-- ---------------------------------------------------------------------------------------------
-- 5. Username bandligi (ro'yxatdan o'tish formasi uchun). Faqat "band" yoki "bo'sh" degan javob.
--    Faqat server chaqiradi: urinishlar chegarasi serverda qo'llanadi (AUTH-11).
-- ---------------------------------------------------------------------------------------------
create function public.username_available(p_username text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.profiles p where p.username = lower(btrim(p_username)));
$$;

comment on function public.username_available(text) is 'Username band emasligini bildiradi. Faqat server uchun.';

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 6. Ariza yaratish: faqat server (service_role). Auth hisobi allaqachon yaratilgan va uning
--    identifikatori username'ga mos bo'lishi shart; profil `pending` holatda qo'shiladi.
--    Qiymatlarni jadval cheklovlari tekshiradi.
-- ---------------------------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------------------------
-- 7. Arizani ko'rib chiqish (BR-03): tasdiqlash, rad etish yoki qo'shimcha ma'lumot so'rash.
--    Ruxsat: registrations.review (Admin, TOTP'dan o'tgan seans).
--    Rad etilgan ariza qayta ko'rib chiqilishi mumkin: yangi qaror tarixga qo'shiladi.
-- ---------------------------------------------------------------------------------------------
create function public.review_registration(
  p_profile_id uuid,
  p_decision public.registration_decision,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.user_status;
  v_review_id uuid;
begin
  if not private.has_permission('registrations.review', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_profile_id = (select auth.uid()) then
    raise exception 'own registration' using errcode = 'PL003';
  end if;

  select status into v_status from public.profiles where id = p_profile_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_status not in ('pending', 'info_requested', 'rejected') or (v_status = 'rejected' and p_decision = 'rejected') then
    raise exception 'registration is not awaiting this decision' using errcode = 'PL002';
  end if;

  insert into public.registration_reviews (profile_id, decision, reason, decided_by)
  values (p_profile_id, p_decision, nullif(btrim(p_reason), ''), (select auth.uid()))
  returning id into v_review_id;

  update public.profiles
  set status = case p_decision
    when 'approved' then 'active'::public.user_status
    when 'rejected' then 'rejected'::public.user_status
    else 'info_requested'::public.user_status
  end
  where id = p_profile_id;

  -- Tasdiqlangan hisobga Student roli beriladi (agar unga oldindan boshqa rol berilmagan bo'lsa).
  if p_decision = 'approved' and not exists (
    select 1 from public.user_roles where user_id = p_profile_id and revoked_at is null
  ) then
    insert into public.user_roles (user_id, role_code, granted_by)
    values (p_profile_id, 'student', (select auth.uid()));
  end if;

  perform private.audit(
    'registrations.' || p_decision::text, 'profile', p_profile_id::text,
    jsonb_build_object('review_id', v_review_id)
  );
end;
$$;

revoke all on function public.review_registration(uuid, public.registration_decision, text) from public;
grant execute on function public.review_registration(uuid, public.registration_decision, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 8. Arizani to'ldirib qayta yuborish: faqat Admin qo'shimcha ma'lumot so'ragan hisob egasi.
--    Username o'zgarmaydi (u kirish identifikatori, D-45).
-- ---------------------------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------------------------
-- 9. Bloklash va blokdan chiqarish. Ruxsat: users.manage.
-- ---------------------------------------------------------------------------------------------
create function public.set_profile_blocked(p_profile_id uuid, p_blocked boolean, p_reason text default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.user_status;
begin
  perform private.authorize_membership_change('users.manage');
  if p_profile_id = (select auth.uid()) then
    raise exception 'own account' using errcode = 'PL003';
  end if;

  select status into v_status from public.profiles where id = p_profile_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if (p_blocked and v_status <> 'active') or (not p_blocked and v_status <> 'blocked') then
    raise exception 'status does not allow this change' using errcode = 'PL002';
  end if;

  update public.profiles
  set status = case when p_blocked then 'blocked'::public.user_status else 'active'::public.user_status end
  where id = p_profile_id;

  perform private.audit(
    case when p_blocked then 'users.blocked' else 'users.unblocked' end, 'profile', p_profile_id::text,
    case when nullif(btrim(p_reason), '') is null then '{}'::jsonb else jsonb_build_object('reason', btrim(p_reason)) end
  );
end;
$$;

revoke all on function public.set_profile_blocked(uuid, boolean, text) from public;
grant execute on function public.set_profile_blocked(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 10. Rol berish va olish. Ruxsat: users.manage. Faqat faol hisobga; qamrovsiz (butun platforma).
-- ---------------------------------------------------------------------------------------------
create function public.grant_role(p_user_id uuid, p_role_code text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.authorize_membership_change('users.manage');
  if not exists (select 1 from public.profiles where id = p_user_id and status = 'active') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not exists (select 1 from public.roles where code = p_role_code) then
    raise exception 'unknown role' using errcode = 'PL002';
  end if;
  if exists (
    select 1 from public.user_roles
    where user_id = p_user_id and role_code = p_role_code and revoked_at is null and scope_type is null
  ) then
    raise exception 'role already granted' using errcode = 'PL002';
  end if;

  insert into public.user_roles (user_id, role_code, granted_by)
  values (p_user_id, p_role_code, (select auth.uid()));

  perform private.audit('users.role_granted', 'profile', p_user_id::text, jsonb_build_object('role', p_role_code));
end;
$$;

create function public.revoke_role(p_user_id uuid, p_role_code text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.authorize_membership_change('users.manage');
  -- Admin o'z Admin rolini olib tashlay olmaydi (docs/ROLE_PERMISSION_MATRIX.md §3, 4-qoida).
  if p_user_id = (select auth.uid()) and p_role_code = 'admin' then
    raise exception 'own admin role' using errcode = 'PL003';
  end if;

  update public.user_roles
  set revoked_at = now(), revoked_by = (select auth.uid())
  where user_id = p_user_id and role_code = p_role_code and revoked_at is null and scope_type is null;

  if not found then
    raise exception 'role is not granted' using errcode = 'PL002';
  end if;

  perform private.audit('users.role_revoked', 'profile', p_user_id::text, jsonb_build_object('role', p_role_code));
end;
$$;

revoke all on function public.grant_role(uuid, text) from public;
revoke all on function public.revoke_role(uuid, text) from public;
grant execute on function public.grant_role(uuid, text) to authenticated;
grant execute on function public.revoke_role(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 11. Tizimda kamida bitta faol Admin qoladi (docs/ROLE_PERMISSION_MATRIX.md §3, 4-qoida).
--     Qoida trigger bilan: o'zgarish qaysi yo'l bilan kiritilishidan qat'i nazar ishlaydi (yuqoridagi
--     funksiyalar, server yoki to'g'ridan-to'g'ri SQL). "Faol Admin" — faol hisobga qamrovsiz
--     biriktirilgan va olib tashlanmagan Admin roli. Birinchi Admin paydo bo'lgunga qadar cheklov yo'q:
--     trigger faqat faol Admin kamayganda tekshiradi.
-- ---------------------------------------------------------------------------------------------
create function private.active_admin_count() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id
  where ur.role_code = 'admin' and ur.revoked_at is null and ur.scope_type is null and p.status = 'active';
$$;

-- Rol biriktirishi o'zgarganda yoki o'chirilganda: o'zgarishgacha u faol Adminni bildirgan bo'lsa.
create function private.keep_one_admin_on_role_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role_code = 'admin' and old.revoked_at is null and old.scope_type is null
     and exists (select 1 from public.profiles where id = old.user_id and status = 'active') then
    perform private.lock_admin_membership();
    if private.active_admin_count() = 0 then
      raise exception 'the last active admin cannot be removed' using errcode = 'PL004';
    end if;
  end if;
  return null;
end;
$$;

create trigger user_roles_keep_one_admin
  after update or delete on public.user_roles
  for each row execute function private.keep_one_admin_on_role_change();

-- Faol hisob boshqa holatga o'tganda (bloklash, o'chirish): agar u Admin bo'lsa.
create function private.keep_one_admin_on_status_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.user_roles
    where user_id = new.id and role_code = 'admin' and revoked_at is null and scope_type is null
  ) then
    perform private.lock_admin_membership();
    if private.active_admin_count() = 0 then
      raise exception 'the last active admin cannot be removed' using errcode = 'PL004';
    end if;
  end if;
  return null;
end;
$$;

create trigger profiles_keep_one_admin
  after update of status on public.profiles
  for each row
  when (old.status = 'active' and new.status <> 'active')
  execute function private.keep_one_admin_on_status_change();

revoke all on function private.active_admin_count() from public;
revoke all on function private.keep_one_admin_on_role_change() from public;
revoke all on function private.keep_one_admin_on_status_change() from public;

-- ---------------------------------------------------------------------------------------------
-- 12. Audit yozuvlarining qat'iy tartibi.
--     Bir tranzaksiyada yozilgan yozuvlarning vaqti (`created_at`) bir xil, identifikatordagi vaqt esa
--     millisekund aniqligida (D-38), shuning uchun bunday yozuvlarning o'zaro tartibini aniqlab bo'lmas
--     edi. `seq` — yozilish tartibi: jurnal `created_at`, so'ng `seq` bo'yicha tartiblanadi.
--     (Tranzaksiya bekor qilinsa raqam bo'sh qoladi: raqamlar orasidagi bo'shliq yozuv o'chirilganini bildirmaydi.)
-- ---------------------------------------------------------------------------------------------
alter table public.audit_logs add column seq bigint generated always as identity;

comment on column public.audit_logs.seq is 'Yozilish tartibi. Bir xil vaqtli yozuvlarni tartiblash uchun.';

create unique index audit_logs_seq_key on public.audit_logs (seq);

-- Niqoblangan ko'rinishga ham qo'shiladi (shaxsiy ma'lumot emas). Ko'rinish sozlamasi qayta ko'rsatiladi:
-- CREATE OR REPLACE ko'rsatilmagan sozlamani olib tashlaydi.
create or replace view public.audit_logs_masked
  with (security_barrier = true)
as
  select a.id, a.actor_id, a.action, a.entity_type, a.entity_id, a.created_at, a.seq
  from public.audit_logs a
  where (select private.has_permission('audit.read', 'masked'))
     or (select private.has_permission('audit.read', 'all'));
