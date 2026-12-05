-- Admin hisob ochadi (emailsiz foydalanuvchilar).
--
-- Ba'zi talaba va ekspertlarda email yo'q yoki ular o'zi ro'yxatdan o'tmaydi: hisobni Admin ochadi.
--   1. Server (Admin ruxsati `can_manage_users` bilan oldindan tekshirilgach) Supabase Auth'da hisob yaratadi:
--      identifikator — username'dan hosil qilingan texnik manzil (D-45), parol — hech kimga ko'rsatilmaydigan tasodifiy qiymat
--      (saqlanmaydi). Bu parol bilan hech kim kira olmaydi.
--   2. `admin_create_account` — Adminning o'z seansi bilan: ruxsat (`users.manage`, aal2), faol profil, rol (Admin emas),
--      bir martalik faollashtirish kodi va audit — bitta tranzaksiyada.
--   3. Foydalanuvchi birinchi marta kirishdan oldin parolni o'zi o'rnatadi: mavjud «parolni tiklash» sahifasida
--      (username + kod + yangi parol; `consume_recovery_code`, D-56). Admin parolni ko'rmaydi va o'rnatmaydi (D-56):
--      «vaqtinchalik parol» yo'q, shuning uchun uni almashtirishga majburlash ham kerak emas.
--
-- Kod — D-56 kodlari jadvalida (faqat xesh, bir martalik), faollashtirish uchun 7 kun amal qiladi (topshirish vaqti
-- kerak). Kod yo'qolsa yoki eskirsa — Admin odatdagi «Tiklash kodi» bilan yangisini beradi (avvalgisi bekor bo'ladi).
-- Mavjud hisoblarga ta'sir yo'q.

-- ---------------------------------------------------------------------------------------------
-- 1. Chaqiruvchi foydalanuvchilarni boshqara oladimi. Server Auth hisobini yaratishdan oldin so'raydi: ruxsatsiz
--    chaqiruvda Auth'da ortiqcha hisob paydo bo'lmasin. Yakuniy tekshiruv baribir `admin_create_account` ning o'zida.
-- ---------------------------------------------------------------------------------------------
create function public.can_manage_users() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('users.manage', 'all');
$$;

comment on function public.can_manage_users() is 'So''rov egasi foydalanuvchilarni boshqara oladimi (users.manage, aal2).';

revoke all on function public.can_manage_users() from public;
grant execute on function public.can_manage_users() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Hisob profili va faollashtirish kodi. Auth yozuvi shu username'ning texnik manzili bilan, 10 daqiqadan yosh va
--    profilsiz bo'lishi shart: boshqa (mavjud) Auth hisobiga profil yopishtirib bo'lmaydi.
-- ---------------------------------------------------------------------------------------------
create function public.admin_create_account(
  p_user_id uuid,
  p_username text,
  p_phone text,
  p_first_name text,
  p_last_name text,
  p_patronymic text,
  p_role text,
  p_locale text default 'uz'
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_constraint text;
  v_code text;
begin
  perform private.authorize_membership_change('users.manage');

  if p_role is null or p_role not in ('student', 'expert', 'tech_admin') then
    raise exception 'role is not allowed here' using errcode = 'PL002', hint = 'role';
  end if;
  if p_locale is null or p_locale not in ('uz', 'ru', 'en') then
    raise exception 'unknown locale' using errcode = '22023', hint = 'locale';
  end if;

  if not exists (
    select 1 from auth.users u
    where u.id = p_user_id
      and u.email = private.auth_identifier(p_username)
      and u.created_at > now() - interval '10 minutes'
  ) or exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'auth identity does not match the username' using errcode = 'PL005';
  end if;

  begin
    insert into public.profiles (id, username, phone, status, locale, first_name, last_name, patronymic)
    values (
      p_user_id, lower(btrim(p_username)), p_phone, 'active', p_locale,
      btrim(p_first_name), btrim(p_last_name), nullif(btrim(p_patronymic), '')
    );
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    perform private.raise_profile_conflict(v_constraint);
  end;

  insert into public.user_roles (user_id, role_code, granted_by) values (p_user_id, p_role, (select auth.uid()));

  v_code := private.new_recovery_code();
  insert into private.recovery_codes (user_id, code_hash, created_by, expires_at)
  values (p_user_id, private.recovery_code_hash(v_code), (select auth.uid()), now() + interval '7 days');

  perform private.audit('users.created', 'profile', p_user_id::text, jsonb_build_object('role', p_role, 'without_email', true));
  return v_code;
end;
$$;

comment on function public.admin_create_account(uuid, text, text, text, text, text, text, text) is
  'Admin hisob ochadi (emailsiz): faol profil, rol (Admin emas), bir martalik faollashtirish kodi (7 kun), audit.';

revoke all on function public.admin_create_account(uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.admin_create_account(uuid, text, text, text, text, text, text, text) to authenticated;
