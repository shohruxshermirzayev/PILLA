-- Xodimlar (Admin, Expert) uchun ikki bosqichli kirishni MAJBURIY qilish imkoniyati va TOTP tiklash kodlari.
--
-- Fon: 20261202090000_optional_mfa.sql (D-67) TOTP'ni ixtiyoriy qilgan. Production uchun talab (2026-12-07): Admin
-- panelga TOTP'siz kirish bo'lmasligi kerak. Shu migratsiya:
--
-- 1. `private.security_flags` jadvali va `staff_mfa_required` bayrog'i. Standart — O'CHIQ: migratsiya qo'llanganda mavjud
--    muhitlarning (lokal, sinov, CI) xatti-harakati o'zgarmaydi. Production'da bayroq birinchi Admin TOTP'ni yoqqandan
--    keyin yoqiladi (docs/deploy/ADMIN-MFA.md). Bayroqni faqat `service_role` o'zgartiradi (`set_staff_mfa_required`).
-- 2. `private.mfa_satisfied()`: bayroq yoqilgan bo'lsa, `roles.requires_mfa` rolli (Admin, Expert) foydalanuvchi TOTP
--    YOQMAGAN bo'lsa ham shart bajarilmaydi — rol huquqlari faqat `aal2` seansda. Bayroq o'chiq bo'lsa — avvalgidek.
--    Funksiya shu nom bilan qoladi: uni chaqiruvchi barcha ruxsat tekshiruvlari avtomatik yangi qoidani oladi.
-- 3. `private.mfa_recovery_codes` — TOTP qurilmasi yo'qolganda bir martalik tiklash kodlari. Faqat SHA-256 xeshi
--    saqlanadi (kod 64 bit tasodifiy: xeshdan terib topib bo'lmaydi). Kodlar faqat bir marta, berilgan paytda
--    ko'rsatiladi. Kod ishlatilsa: qolgan kodlar o'chiriladi, server TOTP omilini o'chiradi va seanslarni tugatadi;
--    foydalanuvchi TOTP'ni qayta sozlaydi (bayroq yoqilgan bo'lsa — majburan).
--
-- Orqaga qaytarish: supabase/rollback/20261212110000_staff_mfa_required.down.sql.

create table private.security_flags (
  name text primary key,
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  constraint security_flags_name_format check (name ~ '^[a-z_]{3,60}$')
);

comment on table private.security_flags is 'Platforma xavfsizlik bayroqlari (faqat service_role o''zgartiradi).';

alter table private.security_flags enable row level security;

insert into private.security_flags (name, enabled) values ('staff_mfa_required', false);

create function private.staff_mfa_required() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select f.enabled from private.security_flags f where f.name = 'staff_mfa_required'), false);
$$;

revoke all on function private.staff_mfa_required() from public;

-- Joriy foydalanuvchida TOTP talab qilinadigan faol rol bormi (qamrovidan qat'i nazar).
create function private.has_mfa_role() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.code = ur.role_code
    where ur.user_id = (select auth.uid()) and ur.revoked_at is null and r.requires_mfa
  );
$$;

revoke all on function private.has_mfa_role() from public;

create or replace function private.mfa_satisfied() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    or (
      not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.status = 'verified'
      )
      and not (private.staff_mfa_required() and private.has_mfa_role())
    );
$$;

comment on function private.mfa_satisfied() is
  'Ikki bosqichli kirish sharti: seans aal2, yoki TOTP yoqilmagan va (staff_mfa_required yoqilgan bo''lsa) TOTP talab qilinadigan roli yo''q.';

-- Veb-ilova uchun: bayroq holati (UI xodimni TOTP sozlashga yo'naltiradi). Asosiy himoya — `mfa_satisfied()`.
create function public.staff_mfa_required() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.staff_mfa_required();
$$;

revoke all on function public.staff_mfa_required() from public;
grant execute on function public.staff_mfa_required() to authenticated, service_role;

-- Bayroqni o'zgartirish: faqat server (service_role) yoki DB egasi. Har o'zgarish xavfsizlik jurnaliga yoziladi.
create function public.set_staff_mfa_required(p_enabled boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_enabled is null then raise exception 'p_enabled is null' using errcode = '22004'; end if;
  update private.security_flags set enabled = p_enabled, updated_at = now() where name = 'staff_mfa_required';
  insert into public.security_events (user_id, event_type, metadata)
  values (null, case when p_enabled then 'staff_mfa_required_on' else 'staff_mfa_required_off' end, '{}'::jsonb);
end;
$$;

revoke all on function public.set_staff_mfa_required(boolean) from public;
grant execute on function public.set_staff_mfa_required(boolean) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Tiklash kodlari
-- ---------------------------------------------------------------------------------------------------------------

create table private.mfa_recovery_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  constraint mfa_recovery_codes_hash_format check (code_hash ~ '^[0-9a-f]{64}$'),
  constraint mfa_recovery_codes_unique unique (user_id, code_hash)
);

comment on table private.mfa_recovery_codes is
  'TOTP tiklash kodlari: faqat SHA-256 xeshi. Ishlatilgan kod (va shu foydalanuvchining qolgan kodlari) o''chiriladi.';

alter table private.mfa_recovery_codes enable row level security;

-- Kodni bir xil shaklga keltirib xeshlaydi: katta-kichik harf, bo'sh joy va tire e'tiborsiz. Shakli noto'g'ri — null.
create function private.mfa_recovery_code_hash(p_code text) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when regexp_replace(lower(coalesce(p_code, '')), '[^0-9a-f]', '', 'g') ~ '^[0-9a-f]{16}$'
      and lower(coalesce(p_code, '')) ~ '^[0-9a-f\s-]+$'
      then encode(sha256(convert_to(regexp_replace(lower(p_code), '[^0-9a-f]', '', 'g'), 'UTF8')), 'hex')
  end;
$$;

revoke all on function private.mfa_recovery_code_hash(text) from public;

-- Yangi 10 ta kod (eskilari bekor qilinadi). Kodlar faqat shu javobda ochiq ko'rinishda qaytadi.
-- Faqat server chaqiradi va faqat foydalanuvchi TOTP bilan tasdiqlangan (aal2) seansda ekanini tekshirgandan keyin.
create function public.issue_mfa_recovery_codes(p_user_id uuid) returns setof text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_issued int := 0;
begin
  if not exists (
    select 1 from auth.mfa_factors f where f.user_id = p_user_id and f.factor_type = 'totp' and f.status = 'verified'
  ) then
    raise exception 'totp not enabled' using errcode = '55000';
  end if;
  delete from private.mfa_recovery_codes where user_id = p_user_id;
  while v_issued < 10 loop
    -- 64 bit tasodif: ikki UUID v4 ning to'liq tasodifiy dastlabki 8 belgisi (gen_random_uuid — kriptografik manba).
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    insert into private.mfa_recovery_codes (user_id, code_hash)
    values (p_user_id, private.mfa_recovery_code_hash(v_code))
    on conflict do nothing;
    if found then
      v_issued := v_issued + 1;
      return next substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9, 4) || '-' || substr(v_code, 13, 4);
    end if;
  end loop;
  insert into public.security_events (user_id, event_type) values (p_user_id, 'mfa_recovery_codes_issued');
end;
$$;

revoke all on function public.issue_mfa_recovery_codes(uuid) from public;
grant execute on function public.issue_mfa_recovery_codes(uuid) to service_role;

-- Kodni ishlatish. To'g'ri bo'lsa: shu foydalanuvchining BARCHA kodlari o'chiriladi (TOTP qayta sozlangach yangilari
-- beriladi), voqea yoziladi va true qaytadi. Omilni o'chirish va seanslarni tugatish — server vazifasi (Auth admin API).
create function public.consume_mfa_recovery_code(p_user_id uuid, p_code text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := private.mfa_recovery_code_hash(p_code);
begin
  if v_hash is null then return false; end if;
  if not exists (select 1 from private.mfa_recovery_codes c where c.user_id = p_user_id and c.code_hash = v_hash) then
    insert into public.security_events (user_id, event_type) values (p_user_id, 'mfa_recovery_code_failed');
    return false;
  end if;
  delete from private.mfa_recovery_codes where user_id = p_user_id;
  insert into public.security_events (user_id, event_type) values (p_user_id, 'mfa_recovery_code_used');
  return true;
end;
$$;

revoke all on function public.consume_mfa_recovery_code(uuid, text) from public;
grant execute on function public.consume_mfa_recovery_code(uuid, text) to service_role;

-- Hisob sahifasi uchun: o'zimning qolgan kodlarim soni (kodlarning o'zi emas).
create function public.my_mfa_recovery_codes_remaining() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from private.mfa_recovery_codes where user_id = (select auth.uid());
$$;

revoke all on function public.my_mfa_recovery_codes_remaining() from public;
grant execute on function public.my_mfa_recovery_codes_remaining() to authenticated;
