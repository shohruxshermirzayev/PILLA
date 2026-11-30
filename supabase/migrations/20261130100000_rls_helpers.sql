-- RLS uchun yordamchi funksiyalar (docs/ROLE_PERMISSION_MATRIX.md, D-30).
--
-- Siyosatlar "kim so'rayapti" degan savolga shu funksiyalar orqali javob oladi. Ular SECURITY DEFINER:
-- o'zlari o'qiydigan jadvallardagi RLS'ga bog'liq emas (aks holda siyosat o'zini o'zi chaqirib qolardi).
-- API rollari ularni to'g'ridan-to'g'ri chaqira olmaydi (`private` sxemasi yopiq), faqat siyosat va
-- ko'rinishlar ichida bajariladi.

-- Ikki bosqichli kirish (TOTP) majburiy bo'lgan rollar: Admin va Expert (docs/ROLE_PERMISSION_MATRIX.md §3).
-- Ro'yxat manbai: packages/shared/src/v2/access.ts (ROLES_REQUIRING_MFA); test mosligini tekshiradi.
alter table public.roles add column requires_mfa boolean not null default false;

comment on column public.roles.requires_mfa is
  'Rol ruxsatlari faqat ikki bosqichli kirishdan (aal2) o''tgan seansda amal qiladi.';

update public.roles set requires_mfa = true where code in ('admin', 'expert');

-- ---------------------------------------------------------------------------------------------
-- is_active(): so'rov egasining hisobi Admin tomonidan tasdiqlangan va faolmi.
-- Tasdiqlanmagan, rad etilgan, bloklangan yoki o'chirilgan hisob hech qanday ma'lumot olmaydi.
-- ---------------------------------------------------------------------------------------------
create function private.is_active() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
  );
$$;

comment on function private.is_active() is 'So''rov egasining profili faol (status = active).';

-- ---------------------------------------------------------------------------------------------
-- has_permission(ruxsat, qamrov): so'rov egasida shu ruxsat aynan shu qamrov bilan bormi.
--
-- Shartlar:
--   * hisob faol;
--   * rol biriktirilgan va olib tashlanmagan;
--   * rol qamrovsiz biriktirilgan (qamrovli biriktirish, masalan bitta guruh doirasida, butun
--     platforma bo'yicha ruxsat bermaydi);
--   * rol ikki bosqichli kirishni talab qilsa, seans aal2 darajasida. Shu sababli Admin paroli
--     o'g'irlangan taqdirda ham TOTP'siz seans Admin ma'lumotiga kira olmaydi.
-- ---------------------------------------------------------------------------------------------
create function private.has_permission(permission text, scope public.permission_scope) returns boolean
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
  );
$$;

comment on function private.has_permission(text, public.permission_scope) is
  'So''rov egasida ko''rsatilgan ruxsat ko''rsatilgan qamrov bilan bor (faol hisob, faol rol, kerak bo''lsa aal2).';

-- Bu funksiyalar siyosat va ko'rinishlar ichida so'rov yuborgan rol nomidan bajariladi.
revoke all on function private.is_active() from public;
revoke all on function private.has_permission(text, public.permission_scope) from public;
grant execute on function private.is_active() to authenticated, service_role;
grant execute on function private.has_permission(text, public.permission_scope) to authenticated, service_role;
