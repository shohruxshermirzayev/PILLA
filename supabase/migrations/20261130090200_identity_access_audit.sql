-- Hisob, ruxsatlar va audit: 1-versiya poydevorining (apps/api/drizzle/0000, 0001) Supabase'ga ko'chirilishi.
--
-- Eski sxemadan farqlar (docs/M2_REPORT.md §2):
--   * `users` o'rniga `profiles`: kalit `auth.users.id` bilan bir xil; parol Supabase Auth'da saqlanadi,
--     shu sababli `password_hash`, `verified_at`, `last_login_at` ustunlari yo'q;
--   * `stage_number` yo'q: 2-versiyada bosqich tushunchasi yo'q;
--   * `updated_at` ni baza triggeri yuritadi (D-39);
--   * identifikatorlar `private.uuidv7()` bilan (D-38);
--   * har bir jadvalda RLS yoqilgan. Siyosatlar keyingi bosqichda (M4) qo'shiladi; ungacha jadvallar
--     API rollari uchun yopiq (docs/DATABASE_SCHEMA.md §1: siyosatsiz jadval hech kimga ochiq emas).

create type public.user_status as enum ('pending', 'active', 'blocked', 'deleted');
create type public.permission_scope as enum ('own', 'assigned', 'all');

-- ---------------------------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------------------------
create table public.profiles (
  -- Supabase Auth foydalanuvchisi bilan bir xil kalit. Auth yozuvi profil bor ekan o'chirilmaydi:
  -- hisob "yumshoq" o'chiriladi (status = 'deleted'), audit izi saqlanadi.
  id uuid primary key references auth.users (id) on delete restrict,
  username text not null,
  phone text,
  status public.user_status not null default 'pending',
  locale text not null default 'uz',
  theme text not null default 'system',
  -- Sinov hisoblari tadqiqot eksportiga standart holatda kirmaydi.
  is_test_account boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint profiles_username_format check (username ~ '^[a-z][a-z0-9_.]{2,29}$'),
  constraint profiles_phone_format check (phone ~ '^\+998[1-9][0-9]{8}$'),
  constraint profiles_phone_required check (phone is not null or status = 'deleted'),
  constraint profiles_locale_known check (locale in ('uz', 'ru', 'en')),
  constraint profiles_theme_known check (theme in ('system', 'light', 'dark'))
);

comment on table public.profiles is 'Foydalanuvchi profili; kalit auth.users.id bilan bir xil.';

create unique index profiles_username_key on public.profiles (username);
create unique index profiles_phone_key on public.profiles (phone);
create index profiles_status_idx on public.profiles (status);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- roles, permissions, role_permissions
-- Ro'yxat manbai: packages/shared (test bazadagi yozuvlar shu ro'yxat bilan bir xilligini tekshiradi).
-- ---------------------------------------------------------------------------------------------
create table public.roles (
  code text primary key,
  description text not null,
  created_at timestamptz not null default now()
);

create table public.permissions (
  code text primary key,
  description text not null,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_code text not null references public.roles (code) on delete cascade on update cascade,
  permission_code text not null references public.permissions (code) on delete cascade on update cascade,
  scope public.permission_scope not null,
  primary key (role_code, permission_code)
);

-- ---------------------------------------------------------------------------------------------
-- user_roles: rol biriktirish tarixi bilan. Olib tashlangan yozuv o'chirilmaydi, `revoked_at` qo'yiladi.
-- ---------------------------------------------------------------------------------------------
create table public.user_roles (
  id uuid primary key default private.uuidv7(),
  user_id uuid not null references public.profiles (id),
  role_code text not null references public.roles (code) on update cascade,
  scope_type text,
  scope_id uuid,
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now(),
  revoked_by uuid references public.profiles (id),
  revoked_at timestamptz,
  constraint user_roles_scope_pair check ((scope_type is null) = (scope_id is null)),
  constraint user_roles_revoke_pair check (revoked_by is null or revoked_at is not null)
);

-- Bir rol bir foydalanuvchida (bir qamrovda) bir vaqtda faqat bir marta faol.
create unique index user_roles_active_key on public.user_roles (
  user_id,
  role_code,
  coalesce(scope_type, ''),
  coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid)
) where revoked_at is null;
create index user_roles_user_idx on public.user_roles (user_id);

-- ---------------------------------------------------------------------------------------------
-- audit_logs: faqat qo'shiladi.
-- ---------------------------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default private.uuidv7(),
  -- Tizim amalida bajaruvchi bo'sh bo'lishi mumkin.
  actor_id uuid references public.profiles (id),
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip inet,
  user_agent text,
  created_at timestamptz not null default now(),
  constraint audit_logs_action_format check (action ~ '^[a-z_]+(\.[a-z_]+)+$')
);

create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_action_idx on public.audit_logs (action, created_at);

create trigger audit_logs_forbid_change
  before update or delete on public.audit_logs
  for each row execute function private.forbid_mutation();

create trigger audit_logs_forbid_truncate
  before truncate on public.audit_logs
  for each statement execute function private.forbid_mutation();

-- ---------------------------------------------------------------------------------------------
-- RLS: har bir jadvalda yoqilgan. Siyosatlar M4 da.
-- ---------------------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_logs enable row level security;
