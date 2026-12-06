-- Supabase muhitining test o'rnini bosuvchisi (D-32).
--
-- Jarayon ichidagi PostgreSQL (PGlite) da Supabase yo'q. Bu fayl migratsiyalar va testlar tayanadigan
-- eng kichik qismni yaratadi: API rollari, `auth` sxemasi, `auth.users` jadvali va `auth.uid()`,
-- `auth.role()`, `auth.jwt()` funksiyalari. Ular Supabase'dagi bilan bir xil ishlaydi.
--
-- Bu fayl faqat testlarda, migratsiyalardan OLDIN qo'llanadi; haqiqiy bazaga hech qachon qo'llanmaydi.
-- Haqiqiy Supabase bilan mosligi tests/environment.test.ts da tekshiriladi: o'sha testlar ikkala
-- muhitda (PGlite va CI'dagi haqiqiy Supabase) bir xil o'tishi shart.

-- API rollari. `service_role` RLS'ni chetlab o'tadi; `anon` va `authenticated` chetlab o'tmaydi.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

grant usage on schema public to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

-- Supabase Auth (GoTrue) jadvalining testlarga kerakli ustunlari.
create table auth.users (
  instance_id uuid,
  id uuid not null primary key,
  aud varchar(255),
  role varchar(255),
  email varchar(255),
  encrypted_password varchar(255),
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb,
  is_super_admin boolean,
  created_at timestamptz,
  updated_at timestamptz,
  phone text default null unique,
  banned_until timestamptz,
  deleted_at timestamptz,
  is_sso_user boolean not null default false,
  is_anonymous boolean not null default false
);

create type auth.aal_level as enum ('aal1', 'aal2', 'aal3');

-- Auth seanslari: parol tiklangach foydalanuvchining barcha seanslari o'chiriladi; seanslar ro'yxati
-- (AUTH-09) qurilma, manzil va faollik ustunlarini o'qiydi. Nom va turlar haqiqiy GoTrue jadvali bilan bir xil
-- (`refreshed_at` — vaqt zonasiz, UTC).
create table auth.sessions (
  id uuid not null primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz,
  updated_at timestamptz,
  aal auth.aal_level,
  not_after timestamptz,
  refreshed_at timestamp,
  user_agent text,
  ip inet
);

-- Auth jurnali (GoTrue): kirish, ro'yxatdan o'tish, seans yangilanishi — analitika faollikni shundan ham o'qiydi.
-- Nom va turlar haqiqiy jadval bilan bir xil (`payload` — json).
create table auth.audit_log_entries (
  instance_id uuid,
  id uuid not null primary key,
  payload json,
  created_at timestamptz,
  ip_address varchar(64) not null default ''
);

-- Ikki bosqichli kirish omillari: TOTP ixtiyoriy (D-67) — rol huquqlari omil TASDIQLANGAN foydalanuvchida aal2 talab
-- qiladi (`private.mfa_satisfied()`). Nom, tur va qiymatlar haqiqiy GoTrue jadvali bilan bir xil (kerakli ustunlar).
create type auth.factor_type as enum ('totp', 'webauthn', 'phone', 'recovery_code');
create type auth.factor_status as enum ('unverified', 'verified');
create table auth.mfa_factors (
  id uuid not null primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  friendly_name text,
  factor_type auth.factor_type not null,
  status auth.factor_status not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  secret text
);

-- Supabase Auth'da email yagona (SSO hisoblaridan tashqari). Username'ning yagonaligi ham shunga
-- tayanadi: har bir username bitta texnik manzilga aylanadi (D-45).
create unique index users_email_partial_key on auth.users (email) where (is_sso_user = false);

-- So'rov egasini PostgREST har bir so'rovda `request.jwt.claims` sozlamasiga yozadi.
create function auth.jwt() returns jsonb
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

create function auth.uid() returns uuid
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create function auth.role() returns text
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

grant execute on function auth.jwt(), auth.uid(), auth.role() to anon, authenticated, service_role;

-- Supabase Storage'ning testlarga kerakli qismi (yopiq video bucket'i va storage.objects siyosatlari uchun).
-- Ustun nomlari haqiqiy Storage jadvallari bilan bir xil; xizmatning o'zi (yuklash, imzolangan havola) bu yerda yo'q.
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id text not null primary key,
  name text not null unique,
  owner uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id uuid not null default gen_random_uuid() primary key,
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_accessed_at timestamptz default now(),
  metadata jsonb,
  owner_id text,
  unique (bucket_id, name)
);

alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant all on storage.buckets, storage.objects to anon, authenticated, service_role;

-- Haqiqiy Storage'dagi `protect_delete` triggerining nusxasi: storage jadvallaridan to'g'ridan-to'g'ri o'chirish taqiqlangan,
-- fayllar faqat Storage API orqali o'chiriladi (aks holda faylning o'zi bekor qolardi). API xizmati so'rov ichida
-- `storage.allow_delete_query` ni 'true' qiladi; testlar Storage API'ni shu sozlama bilan taqlid qiladi.
create function storage.protect_delete() returns trigger
language plpgsql
as $$
begin
  if coalesce(current_setting('storage.allow_delete_query', true), 'false') != 'true' then
    raise exception 'Direct deletion from storage tables is not allowed. Use the Storage API instead.'
      using hint = 'This prevents accidental data loss from orphaned objects.', errcode = '42501';
  end if;
  return null;
end;
$$;

create trigger protect_objects_delete before delete on storage.objects for each statement execute function storage.protect_delete();
create trigger protect_buckets_delete before delete on storage.buckets for each statement execute function storage.protect_delete();
