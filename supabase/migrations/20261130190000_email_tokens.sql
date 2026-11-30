-- Email tasdiqlash va email orqali parolni tiklash tokenlari (AUTH-05, AUTH-07).
--
-- Email — ixtiyoriy maydon (BR-02), kirish identifikatori emas (D-45). Tasdiqlangan email foydalanuvchiga parolni
-- Admin yordamisiz tiklash imkonini beradi. Baza faqat token beradi va tekshiradi; xatni serverning pochta qismi yuboradi
-- (Q-03). Token faqat xesh ko'rinishida saqlanadi, muddatli va bir martalik; barcha funksiyalarni faqat server chaqiradi.
--
-- Token: 64 belgili hex, ikkita tasodifiy UUID dan (kriptografik generator). U faqat chiqarilgan funksiyaning javobida bo'ladi.

create table private.email_tokens (
  id uuid primary key default private.uuidv7(),
  user_id uuid not null references public.profiles (id),
  purpose text not null,
  -- Token berilgandagi manzil: profil emaili keyin o'zgarsa, eski token yaroqsiz bo'ladi.
  email text not null,
  -- SHA-256 (hex). Tokenning o'zi hech qayerda saqlanmaydi.
  token_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  constraint email_tokens_purpose_known check (purpose in ('verify', 'recover')),
  constraint email_tokens_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint email_tokens_expiry check (expires_at > created_at)
);

comment on table private.email_tokens is 'Email tasdiqlash va tiklash tokenlari (faqat xesh). Faqat funksiyalar orqali.';

create unique index email_tokens_hash_key on private.email_tokens (token_hash);
create index email_tokens_active_idx on private.email_tokens (user_id, purpose) where used_at is null and revoked_at is null;

alter table private.email_tokens enable row level security;

create function private.new_email_token() returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

-- Token matnini xeshga aylantiradi. Format noto'g'ri bo'lsa bo'sh qaytadi: u hech qaysi tokenga mos kelmaydi.
create function private.email_token_hash(p_token text) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when lower(btrim(p_token, E' \t\r\n')) ~ '^[0-9a-f]{64}$'
      then encode(sha256(convert_to(lower(btrim(p_token, E' \t\r\n')), 'UTF8')), 'hex')
  end;
$$;

revoke all on function private.new_email_token() from public;
revoke all on function private.email_token_hash(text) from public;

-- ---------------------------------------------------------------------------------------------
-- 1. Email tasdiqlash tokeni (24 soat). Foydalanuvchining emaili kiritilgan va hali tasdiqlanmagan bo'lishi kerak.
-- ---------------------------------------------------------------------------------------------
create function public.issue_email_verification(p_user_id uuid) returns table (token text, email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.user_status;
  v_email text;
  v_verified timestamptz;
  v_token text;
begin
  select p.status, p.email, p.email_verified_at into v_status, v_email, v_verified
  from public.profiles p where p.id = p_user_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_status not in ('active', 'pending', 'info_requested') or v_email is null or v_verified is not null then
    raise exception 'status does not allow verification' using errcode = 'PL002';
  end if;

  update private.email_tokens t set revoked_at = now()
  where t.user_id = p_user_id and t.purpose = 'verify' and t.used_at is null and t.revoked_at is null;

  v_token := private.new_email_token();
  insert into private.email_tokens (user_id, purpose, email, token_hash, expires_at)
  values (p_user_id, 'verify', v_email, private.email_token_hash(v_token), now() + interval '24 hours');

  return query select v_token, v_email;
end;
$$;

revoke all on function public.issue_email_verification(uuid) from public;
grant execute on function public.issue_email_verification(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 2. Emailni tasdiqlash. Yaroqsiz token (noto'g'ri, eskirgan, ishlatilgan, bekor qilingan yoki email o'zgargan) —
--    bir xil bo'sh javob: sababi aytilmaydi.
-- ---------------------------------------------------------------------------------------------
create function public.confirm_email(p_token text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token_id uuid;
  v_user_id uuid;
  v_email text;
begin
  select t.id, t.user_id, t.email into v_token_id, v_user_id, v_email
  from private.email_tokens t
  where t.token_hash = private.email_token_hash(p_token)
    and t.purpose = 'verify' and t.used_at is null and t.revoked_at is null and t.expires_at > now()
  for update;
  if v_token_id is null then
    return null;
  end if;

  update public.profiles p set email_verified_at = now()
  where p.id = v_user_id and p.email = v_email and p.email_verified_at is null
    and p.status in ('active', 'pending', 'info_requested');
  if not found then
    return null;
  end if;

  update private.email_tokens set used_at = now() where id = v_token_id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (v_user_id, 'users.email_verified', 'profile', v_user_id::text);
  return v_user_id;
end;
$$;

revoke all on function public.confirm_email(text) from public;
grant execute on function public.confirm_email(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Email orqali tiklash tokeni (1 soat). Kiritilgan qiymat — username yoki email ('@' bo'lsa email). Faqat
--    tasdiqlangan emailli hisobga beriladi; mos hisob bo'lmasa bo'sh natija (server har doim bir xil javob ko'rsatadi).
-- ---------------------------------------------------------------------------------------------
create function public.issue_email_recovery(p_identifier text) returns table (token text, email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_identifier text := lower(btrim(coalesce(p_identifier, '')));
  v_user_id uuid;
  v_email text;
  v_token text;
begin
  select p.id, p.email into v_user_id, v_email
  from public.profiles p
  where case when position('@' in v_identifier) > 0 then p.email = v_identifier else p.username = v_identifier end
    and p.email is not null and p.email_verified_at is not null
    and p.status in ('active', 'pending', 'info_requested')
  for update;
  if v_user_id is null then
    return;
  end if;

  update private.email_tokens t set revoked_at = now()
  where t.user_id = v_user_id and t.purpose = 'recover' and t.used_at is null and t.revoked_at is null;

  v_token := private.new_email_token();
  insert into private.email_tokens (user_id, purpose, email, token_hash, expires_at)
  values (v_user_id, 'recover', v_email, private.email_token_hash(v_token), now() + interval '1 hour');

  insert into public.security_events (user_id, event_type) values (v_user_id, 'email_recovery_requested');

  return query select v_token, v_email;
end;
$$;

revoke all on function public.issue_email_recovery(text) from public;
grant execute on function public.issue_email_recovery(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Tiklash tokenini ishlatish: token bir marta ishlaydi, email esa hanuz shu hisobga tegishli va tasdiqlangan
--    bo'lishi shart. Parolni o'rnatish va seanslarni tugatishni (revoke_user_sessions) server bajaradi.
-- ---------------------------------------------------------------------------------------------
create function public.consume_email_recovery(p_token text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token_id uuid;
  v_user_id uuid;
begin
  select t.id, t.user_id into v_token_id, v_user_id
  from private.email_tokens t
  join public.profiles p on p.id = t.user_id
  where t.token_hash = private.email_token_hash(p_token)
    and t.purpose = 'recover' and t.used_at is null and t.revoked_at is null and t.expires_at > now()
    and p.email = t.email and p.email_verified_at is not null
    and p.status in ('active', 'pending', 'info_requested')
  for update of t;
  if v_token_id is null then
    return null;
  end if;

  update private.email_tokens set used_at = now() where id = v_token_id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (v_user_id, 'users.password_recovered', 'profile', v_user_id::text, '{"method": "email"}');
  return v_user_id;
end;
$$;

revoke all on function public.consume_email_recovery(text) from public;
grant execute on function public.consume_email_recovery(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 5. Tokenni ishlatmasdan tekshirish (havola sahifasini ko'rsatishdan oldin). Urinishlar chegarasi serverda.
-- ---------------------------------------------------------------------------------------------
create function public.email_token_valid(p_token text, p_purpose text) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_purpose is null or p_purpose not in ('verify', 'recover') then
    raise exception 'unknown purpose' using errcode = 'invalid_parameter_value';
  end if;
  return exists (
    select 1
    from private.email_tokens t
    join public.profiles p on p.id = t.user_id
    where t.token_hash = private.email_token_hash(p_token)
      and t.purpose = p_purpose and t.used_at is null and t.revoked_at is null and t.expires_at > now()
      and p.email = t.email and p.status in ('active', 'pending', 'info_requested')
      and ((p_purpose = 'verify' and p.email_verified_at is null) or (p_purpose = 'recover' and p.email_verified_at is not null))
  );
end;
$$;

revoke all on function public.email_token_valid(text, text) from public;
grant execute on function public.email_token_valid(text, text) to service_role;
