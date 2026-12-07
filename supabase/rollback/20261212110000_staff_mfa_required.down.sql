-- Orqaga qaytarish: 20261212110000_staff_mfa_required.sql (egasining ruxsati bilan, qo'lda). Tiklash kodlari o'chadi;
-- TOTP yana ixtiyoriy (D-67) bo'ladi — `private.mfa_satisfied()` 20261202090000_optional_mfa.sql dagi ko'rinishga qaytadi.
drop function if exists public.my_mfa_recovery_codes_remaining();
drop function if exists public.consume_mfa_recovery_code(uuid, text);
drop function if exists public.issue_mfa_recovery_codes(uuid);
drop function if exists private.mfa_recovery_code_hash(text);
drop table if exists private.mfa_recovery_codes;
drop function if exists public.set_staff_mfa_required(boolean);
drop function if exists public.staff_mfa_required();

create or replace function private.mfa_satisfied() returns boolean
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

drop function if exists private.has_mfa_role();
drop function if exists private.staff_mfa_required();
drop table if exists private.security_flags;
