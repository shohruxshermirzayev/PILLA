-- Orqaga qaytarish: 20261202090000_optional_mfa.sql (egasining ruxsati bilan, qo'lda). TOTP yana majburiy bo'ladi:
-- TOTP'siz Admin va Expert rol huquqlarini darhol yo'qotadi (Admin bo'limiga kira olmaydi).
--
--   docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261202090000_optional_mfa.down.sql
--   docker exec supabase_db_pilla psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261202090000'"

-- 20261130210000_session_bound_access.sql dagi ko'rinish.
create or replace function private.has_permission(permission text, scope public.permission_scope) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id
    join public.roles r on r.code = ur.role_code
    join public.role_permissions rp on rp.role_code = ur.role_code
    where p.id = (select auth.uid())
      and p.status = 'active'
      and ur.revoked_at is null
      and ur.scope_type is null
      and rp.permission_code = has_permission.permission
      and rp.scope = has_permission.scope
      and (not r.requires_mfa or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2')
  ) and private.session_active();
$$;

comment on function private.has_permission(text, public.permission_scope) is
  'So''rov egasida ko''rsatilgan ruxsat ko''rsatilgan qamrov bilan bor (faol hisob, faol rol, kerak bo''lsa aal2).';
comment on column public.roles.requires_mfa is
  'Rol ruxsatlari faqat ikki bosqichli kirishdan (aal2) o''tgan seansda amal qiladi.';

drop function private.mfa_satisfied();
