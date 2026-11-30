-- Ruxsatlar seansga bog'lanadi (AUTH-09 tuzatmasi).
--
-- Muammo: `auth.sessions` dan seans o'chirilsa ham, o'sha seansning kirish tokeni (JWT) amal qilish muddati
-- (`jwt_expiry`, 1 soat) tugaguncha yaroqli bo'lib qoladi, chunki PostgREST tokenning imzosi va muddatini tekshiradi,
-- seans mavjudligini emas. Natijada tugatilgan seans (masalan, o'g'irlangan qurilma) bir soat davomida RLS orqali
-- ma'lumot o'qiy va funksiyalarni chaqira olardi.
--
-- Tuzatma: `private.is_active()` va `private.has_permission()` endi tokendagi `session_id` seansi hali borligini ham
-- tekshiradi. Shu ikki funksiyaga tayanadigan hamma narsa (RLS siyosatlari, ko'rinishlar, Admin funksiyalari)
-- seans tugatilishi bilan darhol to'xtaydi. `session_id` da'vosi bo'lmagan token (server kalitlari va ilgari
-- chiqarilgan tokenlar) avvalgidek ishlaydi.
--
-- Nima to'xtamaydi: bu funksiyalarga tayanmaydigan yo'llar. Supabase Auth'ning o'z `/auth/v1/user` manzili tokenni
-- o'zi tekshiradi (u seans o'chganini biladi, ammo bu bazadan tashqarida); egalik bo'yicha tekshiriladigan
-- funksiyalar (`list_my_sessions`, `end_my_session`, `list_my_security_events`) faqat `auth.uid()` ga tayanadi va
-- tugatilgan seansning tokeni bilan ham o'z foydalanuvchisi uchun ishlayveradi — ular faqat foydalanuvchining o'z
-- ma'lumotini ko'rsatadi, ruxsatli ma'lumotga kirish bermaydi. Tugatilgan seansning yangilash tokeni seans bilan
-- birga o'chadi, shuning uchun token muddati tugagach qurilma kira olmaydi.

-- Tokendagi seans hali mavjudmi. `session_id` bo'lmasa — true; noto'g'ri formatdagi qiymat — false.
create function private.session_active() returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_claim text := nullif((select auth.jwt()) ->> 'session_id', '');
  v_session uuid;
begin
  if v_claim is null then
    return true;
  end if;
  begin
    v_session := v_claim::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  return exists (
    select 1 from auth.sessions s where s.id = v_session and s.user_id = (select auth.uid())
  );
end;
$$;

comment on function private.session_active() is
  'Tokendagi seans (session_id) hali mavjud. Da''vo bo''lmasa true. Tugatilgan seans tokeni ruxsat olmaydi.';

revoke all on function private.session_active() from public;

create or replace function private.is_active() returns boolean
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
  ) and private.session_active();
$$;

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
