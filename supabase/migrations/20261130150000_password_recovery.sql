-- Parolni Admin yordamida tiklash (AUTH-07, BR-06; D-55).
--
-- Admin parolni ko'rmaydi va o'rnatmaydi: u foydalanuvchi uchun bir martalik kod yaratadi, foydalanuvchi
-- kod bilan yangi parolni o'zi o'rnatadi. Bazada kodning faqat xeshi saqlanadi; kod bir marta ishlatiladi va
-- 24 soatdan keyin eskiradi. Yangi parol o'rnatilgach foydalanuvchining barcha seanslari tugatiladi.

create table private.recovery_codes (
  id uuid primary key default private.uuidv7(),
  user_id uuid not null references public.profiles (id),
  -- SHA-256 (hex). Kodning o'zi hech qayerda saqlanmaydi.
  code_hash text not null,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  -- Admin yangi kod yaratganda avvalgi ishlatilmagan kod bekor qilinadi.
  revoked_at timestamptz,
  constraint recovery_codes_hash_format check (code_hash ~ '^[0-9a-f]{64}$'),
  constraint recovery_codes_expiry check (expires_at > created_at)
);

comment on table private.recovery_codes is 'Parolni tiklash uchun bir martalik kodlar (faqat xesh). Faqat funksiyalar orqali.';

create index recovery_codes_active_idx on private.recovery_codes (user_id) where used_at is null and revoked_at is null;

alter table private.recovery_codes enable row level security;

-- Kod: 12 belgi, adashtiriladigan belgilarsiz (0/O va 1/I yo'q), XXXX-XXXX-XXXX ko'rinishida (taxminan 60 bit).
-- Tasodifiylik manbai — gen_random_uuid() (kriptografik generator); har bir belgi bir baytdan olinadi:
-- alifbo 32 belgi, 256 ga qoldiqsiz bo'linadi, shuning uchun taqsimot tekis.
create function private.new_recovery_code() returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_code text := '';
begin
  for i in 0..11 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4);
end;
$$;

-- Kodni solishtirish uchun ko'rinish: katta harf, faqat harf va raqam.
create function private.recovery_code_hash(p_code text) returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex');
$$;

revoke all on function private.new_recovery_code() from public;
revoke all on function private.recovery_code_hash(text) from public;

-- ---------------------------------------------------------------------------------------------
-- Admin: tiklash kodi. Ruxsat: users.manage (Admin, aal2). Avvalgi ishlatilmagan kodlar bekor bo'ladi.
-- Kod faqat shu javobda qaytadi — Admin uni foydalanuvchiga xavfsiz yo'l bilan beradi.
-- ---------------------------------------------------------------------------------------------
create function public.create_recovery_code(p_user_id uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.user_status;
  v_code text;
begin
  if not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'own account' using errcode = 'PL003';
  end if;
  select status into v_status from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Bloklangan, rad etilgan yoki o'chirilgan hisob uchun kod berilmaydi.
  if v_status not in ('active', 'pending', 'info_requested') then
    raise exception 'status does not allow recovery' using errcode = 'PL002';
  end if;

  update private.recovery_codes set revoked_at = now()
  where user_id = p_user_id and used_at is null and revoked_at is null;

  v_code := private.new_recovery_code();
  insert into private.recovery_codes (user_id, code_hash, created_by, expires_at)
  values (p_user_id, private.recovery_code_hash(v_code), (select auth.uid()), now() + interval '24 hours');

  perform private.audit('users.recovery_code_created', 'profile', p_user_id::text);
  return v_code;
end;
$$;

revoke all on function public.create_recovery_code(uuid) from public;
grant execute on function public.create_recovery_code(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Server: kodni ishlatish. To'g'ri, eskirmagan va ishlatilmagan bo'lsa — kod ishlatilgan deb belgilanadi va
-- foydalanuvchi kaliti qaytadi; aks holda bo'sh (sababi aytilmaydi). Faqat server chaqiradi.
-- ---------------------------------------------------------------------------------------------
create function public.consume_recovery_code(p_username text, p_code text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_code_id uuid;
begin
  select p.id into v_user_id
  from public.profiles p
  where p.username = lower(btrim(p_username)) and p.status in ('active', 'pending', 'info_requested');
  if v_user_id is null then
    return null;
  end if;

  select c.id into v_code_id
  from private.recovery_codes c
  where c.user_id = v_user_id
    and c.used_at is null
    and c.revoked_at is null
    and c.expires_at > now()
    and c.code_hash = private.recovery_code_hash(p_code)
  for update;
  if v_code_id is null then
    return null;
  end if;

  update private.recovery_codes set used_at = now() where id = v_code_id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (v_user_id, 'users.password_recovered', 'profile', v_user_id::text);
  return v_user_id;
end;
$$;

revoke all on function public.consume_recovery_code(text, text) from public;
grant execute on function public.consume_recovery_code(text, text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Server: foydalanuvchining barcha seanslarini tugatadi (parol o'zgargach). Yangilash tokenlari seans bilan
-- birga o'chadi; kirish tokenining qolgan muddatida ham baza holatni har so'rovda tekshiradi.
-- ---------------------------------------------------------------------------------------------
create function public.revoke_user_sessions(p_user_id uuid) returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_user_id;
$$;

revoke all on function public.revoke_user_sessions(uuid) from public;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
