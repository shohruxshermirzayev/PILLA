-- Ro'yxatdan o'tish: email bir martalik kod bilan tasdiqlanadi (egasining 2026-12-05 tungi direktivasi, §3.2).
--
-- Oqim (D-45 saqlanadi: email — kirish identifikatori emas, kirish username + parol bilan):
--   1. Foydalanuvchi emailini kiritadi → server `signup_email_issue` dan 6 xonali kod oladi va uni emailga yuboradi
--      (serverning pochta qismi, Q-03). Kod faqat xesh ko'rinishida saqlanadi, 10 daqiqa amal qiladi.
--   2. Foydalanuvchi kodni kiritadi → `signup_email_verify`: to'g'ri bo'lsa bir martalik «chipta» (64 hex, 30 daqiqa)
--      beriladi; noto'g'ri urinishlar soni saqlanadi (5 tadan keyin kod yopiladi).
--   3. Ro'yxat arizasi `create_registration(..., p_signup_ticket)` bilan: chipta shu tranzaksiyada iste'mol qilinadi,
--      profilga email va `email_verified_at` yoziladi. Chiptasiz ariza ham bazada mumkin (Admin/sinov oqimlari) — veb
--      server chiptani majburiy qiladi.
--
-- Admin qo'lda tasdiqlashi shart emas: email egaligini kod isbotlaydi. Ariza (profil) esa avvalgidek Admin ko'rib
-- chiqishini kutadi (D-31).
--
-- Cheklovlar (bazada, server tezlik cheklovidan tashqari): bir email uchun yangi kod 60 soniyadan keyin, soatiga
-- ko'pi bilan 5 ta. Barcha funksiyalarni faqat server (service_role) chaqiradi; jadval RLS bilan yopiq, siyosat yo'q.
--
-- Orqaga qaytarish: supabase/rollback/20261208100000_signup_email_codes.down.sql.

create table private.signup_email_codes (
  id uuid primary key default private.uuidv7(),
  email text not null,
  -- sha256(id || ':' || kod), hex: har bir qatorning o'z «tuzi» bor, kodning o'zi saqlanmaydi.
  code_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  attempts smallint not null default 0,
  verified_at timestamptz,
  -- Tasdiqlangandan keyin beriladigan chipta (sha256 hex) va uning muddati.
  ticket_hash text,
  ticket_expires_at timestamptz,
  used_at timestamptz,
  revoked_at timestamptz,
  constraint signup_email_codes_email_format check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  constraint signup_email_codes_hash_format check (code_hash ~ '^[0-9a-f]{64}$'),
  constraint signup_email_codes_ticket_format check (ticket_hash is null or ticket_hash ~ '^[0-9a-f]{64}$'),
  constraint signup_email_codes_ticket_needs_verify check ((ticket_hash is null) = (verified_at is null) and (ticket_hash is null) = (ticket_expires_at is null)),
  constraint signup_email_codes_attempts check (attempts between 0 and 5),
  constraint signup_email_codes_expiry check (expires_at > created_at)
);

comment on table private.signup_email_codes is
  'Ro''yxatdan o''tishda email tasdiqlash kodlari (faqat xesh) va chiptalar. Faqat funksiyalar orqali.';

create index signup_email_codes_email_idx on private.signup_email_codes (email, created_at desc);
create unique index signup_email_codes_ticket_key on private.signup_email_codes (ticket_hash) where ticket_hash is not null;

alter table private.signup_email_codes enable row level security;

-- Email ko'rinishini tekshiradi va kichik harfga keltiradi; texnik domen (username identifikatorlari) qabul qilinmaydi.
create function private.normalize_signup_email(p_email text) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when lower(btrim(p_email)) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
      and char_length(btrim(p_email)) <= 254
      and lower(btrim(p_email)) !~ '@users\.pilla\.invalid$'
      then lower(btrim(p_email))
  end;
$$;

revoke all on function private.normalize_signup_email(text) from public;

-- ---------------------------------------------------------------------------------------------
-- 1. Kod berish. Holat: sent (kod qaytadi), throttled (retry_after soniya), taken (email band), invalid.
-- ---------------------------------------------------------------------------------------------
create function public.signup_email_issue(p_email text)
returns table (status text, code text, retry_after integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.normalize_signup_email(p_email);
  v_last timestamptz;
  v_hour_count integer;
  v_id uuid := private.uuidv7();
  v_code text;
begin
  if v_email is null then
    return query select 'invalid'::text, null::text, null::integer;
    return;
  end if;

  -- Bir email uchun so'rovlar navbat bilan: parallel so'rovlar cheklovni chetlab o'tmasin.
  -- Cheklov band emailga ham bir xil qo'llanadi (pastda): aks holda band manzilga cheksiz xat yuborish va
  -- «cheklov ishlamadi» belgisidan email ro'yxatda borligini bilish mumkin edi.
  perform pg_advisory_xact_lock(hashtextextended('signup_email:' || v_email, 0));

  select max(c.created_at), count(*) filter (where c.created_at > now() - interval '1 hour')
    into v_last, v_hour_count
  from private.signup_email_codes c
  where c.email = v_email;

  if v_last is not null and v_last > now() - interval '60 seconds' then
    return query select 'throttled'::text, null::text, greatest(1, ceil(extract(epoch from (v_last + interval '60 seconds' - now())))::integer);
    return;
  end if;
  if v_hour_count >= 5 then
    return query select 'throttled'::text, null::text, greatest(60, ceil(extract(epoch from (
      (select min(c.created_at) from private.signup_email_codes c where c.email = v_email and c.created_at > now() - interval '1 hour')
      + interval '1 hour' - now())))::integer);
    return;
  end if;

  -- Band email: kod berilmaydi, lekin so'rov cheklov hisobiga yoziladi (ishlatib bo'lmaydigan, darhol yopilgan yozuv).
  if exists (select 1 from public.profiles p where p.email = v_email) then
    insert into private.signup_email_codes (id, email, code_hash, expires_at, revoked_at)
    values (v_id, v_email, encode(sha256(convert_to(v_id::text || ':' || gen_random_uuid()::text, 'UTF8')), 'hex'), now() + interval '10 minutes', now());
    return query select 'taken'::text, null::text, null::integer;
    return;
  end if;

  -- Avvalgi tasdiqlanmagan kodlar yopiladi: amal qiladigani faqat oxirgisi. Tasdiqlangan (chipta berilgan) yozuvga
  -- tegilmaydi — begona odam emailni bilgani bilan egasining boshlangan ro'yxatdan o'tishini bekor qila olmaydi.
  update private.signup_email_codes c set revoked_at = now()
  where c.email = v_email and c.used_at is null and c.revoked_at is null and c.verified_at is null;

  -- 6 xonali kod: tasodifiy UUID ning 48 biti (kriptografik generator) → 000000–999999.
  v_code := lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))::bit(48)::bigint % 1000000)::text, 6, '0');

  insert into private.signup_email_codes (id, email, code_hash, expires_at)
  values (v_id, v_email, encode(sha256(convert_to(v_id::text || ':' || v_code, 'UTF8')), 'hex'), now() + interval '10 minutes');

  return query select 'sent'::text, v_code, null::integer;
end;
$$;

comment on function public.signup_email_issue(text) is
  'Ro''yxatdan o''tish: emailga yuboriladigan 6 xonali kod (10 daqiqa). Faqat server uchun.';

revoke all on function public.signup_email_issue(text) from public;
grant execute on function public.signup_email_issue(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 2. Kodni tekshirish. Holat: ok (chipta qaytadi), wrong (attempts_left), expired, locked.
--    Xato istisno bilan emas, holat bilan qaytadi: urinishlar soni saqlanib qolishi kerak.
-- ---------------------------------------------------------------------------------------------
create function public.signup_email_verify(p_email text, p_code text)
returns table (status text, ticket text, attempts_left integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := private.normalize_signup_email(p_email);
  v_code text := btrim(coalesce(p_code, ''));
  v_row private.signup_email_codes%rowtype;
  v_ticket text;
begin
  if v_email is null then
    return query select 'expired'::text, null::text, null::integer;
    return;
  end if;

  select * into v_row
  from private.signup_email_codes c
  where c.email = v_email and c.used_at is null and c.revoked_at is null and c.verified_at is null
  order by c.created_at desc
  limit 1
  for update;

  if not found or v_row.expires_at <= now() then
    return query select 'expired'::text, null::text, null::integer;
    return;
  end if;
  if v_row.attempts >= 5 then
    return query select 'locked'::text, null::text, 0;
    return;
  end if;

  if v_code !~ '^[0-9]{6}$' or encode(sha256(convert_to(v_row.id::text || ':' || v_code, 'UTF8')), 'hex') <> v_row.code_hash then
    update private.signup_email_codes c set attempts = c.attempts + 1 where c.id = v_row.id;
    if v_row.attempts + 1 >= 5 then
      return query select 'locked'::text, null::text, 0;
    else
      return query select 'wrong'::text, null::text, 5 - (v_row.attempts + 1);
    end if;
    return;
  end if;

  v_ticket := private.new_email_token();
  update private.signup_email_codes c
  set verified_at = now(),
      ticket_hash = encode(sha256(convert_to(v_ticket, 'UTF8')), 'hex'),
      ticket_expires_at = now() + interval '30 minutes'
  where c.id = v_row.id;

  return query select 'ok'::text, v_ticket, null::integer;
end;
$$;

comment on function public.signup_email_verify(text, text) is
  'Ro''yxatdan o''tish: emailga kelgan kodni tekshiradi, to''g''ri bo''lsa bir martalik chipta beradi. Faqat server uchun.';

revoke all on function public.signup_email_verify(text, text) from public;
grant execute on function public.signup_email_verify(text, text) to service_role;

-- Chipta holati (formani ko'rsatishdan oldin): yaroqli bo'lsa tasdiqlangan email, aks holda null. Iste'mol qilmaydi.
create function public.signup_ticket_email(p_ticket text) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select c.email
  from private.signup_email_codes c
  where c.ticket_hash = encode(sha256(convert_to(lower(btrim(coalesce(p_ticket, ''))), 'UTF8')), 'hex')
    and c.used_at is null and c.revoked_at is null and c.ticket_expires_at > now();
$$;

comment on function public.signup_ticket_email(text) is 'Chipta yaroqli bo''lsa tasdiqlangan emailni qaytaradi. Faqat server uchun.';

revoke all on function public.signup_ticket_email(text) from public;
grant execute on function public.signup_ticket_email(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Ariza yaratish: 20261207110000_profile_study_form.sql dagi mantiq, qo'shimcha — `p_signup_ticket`.
--    Chipta berilsa: u shu tranzaksiyada iste'mol qilinadi, email va `email_verified_at` profilga yoziladi
--    (`p_email` e'tiborga olinmaydi). Yaroqsiz chipta — PL001, hint = 'ticket'.
-- ---------------------------------------------------------------------------------------------
drop function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text);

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
  p_signup_ticket text default null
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
      birth_date, birth_place, email, email_verified_at
    ) values (
      p_user_id, lower(btrim(p_username)), p_phone, 'pending', p_locale,
      btrim(p_first_name), btrim(p_last_name), nullif(btrim(p_patronymic), ''),
      p_institution_id, nullif(btrim(p_institution_other), ''), nullif(btrim(p_faculty_name), ''),
      nullif(btrim(p_specialization_name), ''), p_course_year, nullif(btrim(p_group_name), ''), v_study_form,
      p_birth_date, nullif(btrim(p_birth_place), ''), v_email, v_verified_at
    );
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    perform private.raise_profile_conflict(v_constraint);
  end;

  -- Ariza egasi hali kirmagan: bajaruvchi sifatida uning o'zi yoziladi.
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_user_id, 'registrations.submitted', 'profile', p_user_id::text,
          case when v_verified_at is not null then jsonb_build_object('email_verified', true) else '{}'::jsonb end);
end;
$$;

comment on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text) is
  'Ro''yxat arizasi: pending profil (ta''lim shakli, ixtiyoriy tasdiqlangan email chiptasi bilan). Faqat server uchun.';

revoke all on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text) from public;
grant execute on function public.create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text) to service_role;
