-- Ikki bosqichli kirish (TOTP) Admin va Expert uchun IXTIYORIY (egasining qarori, 2026-12-02; D-67).
--
-- Avval: `roles.requires_mfa` bo'lgan rol huquqlari faqat `aal2` seansda ishlardi — TOTP'siz Admin hech narsa qila
-- olmasdi (D-42, D-48, D-53). Endi: TOTP yoqmagan foydalanuvchining rol huquqlari parol bilan kirgan (`aal1`)
-- seansda ham ishlaydi. TOTP YOQGAN foydalanuvchi uchun esa talab o'zgarmaydi: kod kiritilmagan (`aal1`) seansda
-- rol huquqlari ishlamaydi — aks holda yoqilgan omilning ma'nosi qolmasdi (o'g'irlangan parol yetarli bo'lardi).
--
-- `roles.requires_mfa` endi "omil yoqilgan bo'lsa, rol huquqlari uchun u tasdiqlangan bo'lishi shart" degani.
-- Seansga bog'liqlik (`private.session_active()`) o'zgarmaydi.
-- Orqaga qaytarish: supabase/rollback/20261202090000_optional_mfa.down.sql.

-- Ikki bosqichli kirish sharti bajarilganmi: seans aal2, yoki foydalanuvchida tasdiqlangan omil yo'q.
create function private.mfa_satisfied() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    );
$$;

comment on function private.mfa_satisfied() is
  'Ikki bosqichli kirish sharti: seans aal2 yoki foydalanuvchida tasdiqlangan omil yo''q (TOTP ixtiyoriy, D-67).';

-- Faqat ruxsat tekshiruvchisi (security definer) ichidan chaqiriladi: API rollariga ochilmaydi.
revoke all on function private.mfa_satisfied() from public;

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
      and (not r.requires_mfa or private.mfa_satisfied())
  ) and private.session_active();
$$;

comment on function private.has_permission(text, public.permission_scope) is
  'So''rov egasida ko''rsatilgan ruxsat ko''rsatilgan qamrov bilan bor (faol hisob, faol rol, faol seans; TOTP yoqilgan bo''lsa aal2).';

comment on column public.roles.requires_mfa is
  'TOTP yoqilgan foydalanuvchida bu rol huquqlari faqat aal2 seansda amal qiladi. TOTP o''zi ixtiyoriy (D-67).';
