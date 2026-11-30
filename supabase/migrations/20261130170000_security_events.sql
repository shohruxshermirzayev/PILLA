-- Xavfsizlik hodisalari va tanish qurilmalar (AUTH-10).
--
-- `security_events` — kirish urinishlari, yangi qurilmadan kirish va shubhali faollik jurnali (faqat qo'shiladi).
-- Hodisani faqat server yozadi (`service_role`): foydalanuvchining o'zi yozolmaydi, aks holda soxta hodisalar bilan
-- jurnalni to'ldirib yuborishi mumkin edi. Foydalanuvchi faqat o'z hodisalarini ko'radi.
--
-- Tanish qurilmalar `private.known_devices` da: qurilma belgisi (xesh) serverda hisoblanadi, bazada brauzer matnining
-- o'zi emas, xeshi saqlanadi. Yangi qurilma — foydalanuvchining boshqa tanish qurilmasi bor-u, bu qurilma ular orasida
-- yo'q holat; birinchi qurilma ogohlantirishsiz saqlanadi (aks holda har yangi hisob o'z birinchi kirishida ogohlantirilardi).

create table public.security_events (
  id uuid primary key default private.uuidv7(),
  -- Noma'lum hisobga urinishda bo'sh (username bu yerda saqlanmaydi: keraksiz shaxsiy ma'lumot yig'ilmaydi).
  user_id uuid references public.profiles (id),
  -- Ma'lum turlar: login_failed, new_device_login, rate_limited, suspicious_activity. Yangi tur migratsiyasiz qo'shiladi.
  event_type text not null,
  -- Server hisoblagan qurilma xeshi (SHA-256, hex).
  device_hash text,
  user_agent text,
  ip inet,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  -- Yozilish tartibi (audit_logs.seq kabi): bir xil vaqtli hodisalarni tartiblash uchun.
  seq bigint generated always as identity,
  constraint security_events_type_format check (event_type ~ '^[a-z_]{3,40}$'),
  constraint security_events_device_hash_format check (device_hash is null or device_hash ~ '^[0-9a-f]{64}$'),
  constraint security_events_user_agent_length check (user_agent is null or char_length(user_agent) <= 512),
  constraint security_events_metadata_object check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 2048)
);

comment on table public.security_events is 'Xavfsizlik hodisalari (faqat qo''shiladi). Yozish — faqat server funksiyasi orqali.';

create unique index security_events_seq_key on public.security_events (seq);
create index security_events_user_idx on public.security_events (user_id, created_at desc);
create index security_events_type_idx on public.security_events (event_type, created_at);

create trigger security_events_forbid_change
  before update or delete on public.security_events
  for each row execute function private.forbid_mutation();

create trigger security_events_forbid_truncate
  before truncate on public.security_events
  for each statement execute function private.forbid_mutation();

alter table public.security_events enable row level security;

-- To'g'ridan-to'g'ri o'qish — faqat Admin (audit.read). Foydalanuvchi o'z hodisalarini list_my_security_events() bilan
-- ko'radi: u qurilma xeshi va ichki tafsilotni bermaydi. Yozish huquqi API rollariga berilmaydi.
grant select on public.security_events to authenticated;

create policy security_events_select_all on public.security_events
  for select to authenticated
  using ((select private.has_permission('audit.read', 'all')));

-- Technical Administrator uchun niqoblangan ko'rinish (audit_logs_masked kabi): IP, brauzer, xesh va tafsilot yo'q.
create view public.security_events_masked
  with (security_barrier = true)
as
  select e.id, e.user_id, e.event_type, e.created_at, e.seq
  from public.security_events e
  where (select private.has_permission('audit.read', 'masked'))
     or (select private.has_permission('audit.read', 'all'));

comment on view public.security_events_masked is 'Xavfsizlik hodisalari shaxsiy maydonlarsiz (IP, brauzer, tafsilot yo''q). audit.read: masked yoki all.';

grant select on public.security_events_masked to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Tanish qurilmalar.
-- ---------------------------------------------------------------------------------------------
create table private.known_devices (
  user_id uuid not null references public.profiles (id),
  device_hash text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, device_hash),
  constraint known_devices_hash_format check (device_hash ~ '^[0-9a-f]{64}$')
);

comment on table private.known_devices is 'Foydalanuvchining tanish qurilmalari (xesh). Bitta foydalanuvchiga 50 tagacha. Faqat funksiyalar orqali.';

alter table private.known_devices enable row level security;

-- ---------------------------------------------------------------------------------------------
-- Server: hodisa yozish. `p_user_id` bo'sh bo'lishi mumkin (noma'lum hisobga urinish).
-- ---------------------------------------------------------------------------------------------
create function public.record_security_event(
  p_user_id uuid,
  p_event_type text,
  p_device_hash text default null,
  p_user_agent text default null,
  p_ip text default null,
  p_metadata jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_user_id is not null and not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Noto'g'ri qiymatlar jadvaldagi cheklovlar bilan rad etiladi; ip matni esa shu yerda tekshiriladi.
  begin
    insert into public.security_events (user_id, event_type, device_hash, user_agent, ip, metadata)
    values (p_user_id, p_event_type, p_device_hash, p_user_agent, p_ip::inet, coalesce(p_metadata, '{}'::jsonb))
    returning id into v_id;
  exception
    when check_violation or invalid_text_representation or not_null_violation then
      raise exception 'invalid security event' using errcode = 'invalid_parameter_value';
  end;
  return v_id;
end;
$$;

comment on function public.record_security_event(uuid, text, text, text, text, jsonb) is 'Xavfsizlik hodisasini yozadi. Faqat server uchun.';

revoke all on function public.record_security_event(uuid, text, text, text, text, jsonb) from public;
grant execute on function public.record_security_event(uuid, text, text, text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Server: qurilmani ro'yxatga olish. Yangi qurilma (foydalanuvchining boshqa tanish qurilmasi bor) bo'lsa — `true`
-- qaytadi va `new_device_login` hodisasi yoziladi; tanish yoki birinchi qurilma uchun `false`.
-- Foydalanuvchi bo'yicha navbat: ikki bir vaqtli kirish "birinchi qurilma" ni ikki marta aniqlamasligi uchun.
-- ---------------------------------------------------------------------------------------------
create function public.register_device(
  p_user_id uuid,
  p_device_hash text,
  p_user_agent text default null,
  p_ip text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ip inet;
  v_has_others boolean;
begin
  if p_device_hash is null or p_device_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid device hash' using errcode = 'invalid_parameter_value';
  end if;
  begin
    v_ip := p_ip::inet;
  exception when invalid_text_representation then
    raise exception 'invalid ip' using errcode = 'invalid_parameter_value';
  end;
  if p_user_id is null or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('known_devices:' || p_user_id::text, 0));

  update private.known_devices set last_seen_at = now()
  where user_id = p_user_id and device_hash = p_device_hash;
  if found then
    return false;
  end if;

  select exists (select 1 from private.known_devices where user_id = p_user_id) into v_has_others;
  insert into private.known_devices (user_id, device_hash) values (p_user_id, p_device_hash);

  -- Bitta foydalanuvchiga 50 tagacha qurilma: eng eskisi chiqariladi.
  delete from private.known_devices d
  where d.user_id = p_user_id
    and d.device_hash in (
      select k.device_hash from private.known_devices k
      where k.user_id = p_user_id
      order by k.last_seen_at desc, k.first_seen_at desc, k.device_hash
      offset 50
    );

  if v_has_others then
    insert into public.security_events (user_id, event_type, device_hash, user_agent, ip)
    values (p_user_id, 'new_device_login', p_device_hash, left(p_user_agent, 512), v_ip);
  end if;
  return v_has_others;
end;
$$;

comment on function public.register_device(uuid, text, text, text) is 'Qurilmani ro''yxatga oladi; yangi qurilma bo''lsa true qaytaradi va hodisa yozadi. Faqat server uchun.';

revoke all on function public.register_device(uuid, text, text, text) from public;
grant execute on function public.register_device(uuid, text, text, text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Foydalanuvchi: o'z xavfsizlik hodisalari (yangisi birinchi). Qurilma xeshi va ichki tafsilot qaytarilmaydi.
-- ---------------------------------------------------------------------------------------------
create function public.list_my_security_events(p_limit integer default 50)
returns table (
  id uuid,
  event_type text,
  created_at timestamptz,
  user_agent text,
  ip text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.event_type, e.created_at, e.user_agent, host(e.ip) as ip
  from public.security_events e
  where e.user_id = (select auth.uid())
  order by e.created_at desc, e.seq desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

comment on function public.list_my_security_events(integer) is 'Chaqiruvchining o''z xavfsizlik hodisalari. Faqat o''ziniki.';

revoke all on function public.list_my_security_events(integer) from public;
grant execute on function public.list_my_security_events(integer) to authenticated;
