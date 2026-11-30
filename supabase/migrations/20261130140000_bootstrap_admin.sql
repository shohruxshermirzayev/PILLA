-- Birinchi Admin (D-48): server tomonidagi buyruq bilan, bir marta.
--
-- Funksiyani faqat server (`service_role`) chaqiradi va u faqat tizimda faol Admin bo'lmaganda ishlaydi.
-- Birinchi Admin paydo bo'lgach keyingi Adminlarni faqat Admin tayinlaydi (`grant_role`, ruxsat va audit
-- bilan). Shu sababli maxfiy kalit sizib chiqqan taqdirda ham bu yo'l bilan yangi Admin yaratib bo'lmaydi.
--
-- Admin roli TOTP talab qiladi (`roles.requires_mfa`): Admin birinchi kirishda TOTP qo'shmaguncha
-- Admin huquqlari ishlamaydi.

create function public.bootstrap_admin(
  p_user_id uuid,
  p_username text,
  p_phone text,
  p_first_name text,
  p_last_name text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_constraint text;
begin
  -- Admin tarkibini o'zgartiradigan boshqa amallar bilan navbat: ikki buyruq bir vaqtda ikki Admin yarata olmaydi.
  perform private.lock_admin_membership();
  if private.active_admin_count() > 0 then
    raise exception 'an active admin already exists' using errcode = 'PL002';
  end if;
  if not exists (
    select 1 from auth.users u where u.id = p_user_id and u.email = private.auth_identifier(p_username)
  ) then
    raise exception 'auth identity does not match the username' using errcode = 'PL005';
  end if;

  begin
    insert into public.profiles (id, username, phone, status, first_name, last_name)
    values (p_user_id, lower(btrim(p_username)), p_phone, 'active', btrim(p_first_name), btrim(p_last_name));
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    perform private.raise_profile_conflict(v_constraint);
  end;

  insert into public.user_roles (user_id, role_code) values (p_user_id, 'admin');

  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (p_user_id, 'users.admin_bootstrapped', 'profile', p_user_id::text);
end;
$$;

comment on function public.bootstrap_admin(uuid, text, text, text, text) is
  'Birinchi faol Admin (D-48). Faqat server uchun va faqat faol Admin yo''q bo''lganda.';

revoke all on function public.bootstrap_admin(uuid, text, text, text, text) from public;
grant execute on function public.bootstrap_admin(uuid, text, text, text, text) to service_role;
