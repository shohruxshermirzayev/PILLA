-- RLS siyosatlari va aniq huquqlar: hisob, rollar va audit (docs/ROLE_PERMISSION_MATRIX.md).
--
-- Qoidalar:
--   * har bir huquq aniq GRANT bilan beriladi (D-30); kutilgan huquqlar ro'yxati testda
--     (supabase/tests/rls-defaults.test.ts) va undan tashqari har qanday huquq testni yiqitadi;
--   * anonim so'rov (anon) hech narsaga kira olmaydi;
--   * tasdiqlanmagan hisob faqat o'z profilini (ariza holatini) ko'radi;
--   * bu bosqichda API orqali yozish faqat bitta: foydalanuvchi o'z tili va mavzusini o'zgartiradi.
--     Admin amallari (tasdiqlash, bloklash, rol berish) tegishli funksiyalar bilan birga qo'shiladi;
--   * service_role ga hozircha hech qanday huquq berilmagan: server amallari qurilganda aniq beriladi.

-- ---------------------------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------------------------
grant select on public.profiles to authenticated;
-- Ustun darajasidagi huquq: holat, username va telefonni API orqali o'zgartirib bo'lmaydi.
grant update (locale, theme) on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_all on public.profiles
  for select to authenticated
  using ((select private.has_permission('users.read', 'all')));

create policy profiles_update_own_preferences on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- roles, permissions, role_permissions: ma'lumotnoma. Faol hisoblar o'qiydi.
-- (Ro'yxat maxfiy emas: u ochiq repozitoriyda; tasdiqlanmagan hisobga esa hech narsa berilmaydi.)
-- ---------------------------------------------------------------------------------------------
grant select on public.roles, public.permissions, public.role_permissions to authenticated;

create policy roles_select_active on public.roles
  for select to authenticated
  using ((select private.is_active()));

create policy permissions_select_active on public.permissions
  for select to authenticated
  using ((select private.is_active()));

create policy role_permissions_select_active on public.role_permissions
  for select to authenticated
  using ((select private.is_active()));

-- ---------------------------------------------------------------------------------------------
-- user_roles: faol foydalanuvchi o'z rollarini, Admin hammasini ko'radi.
-- ---------------------------------------------------------------------------------------------
grant select on public.user_roles to authenticated;

create policy user_roles_select_own on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()));

create policy user_roles_select_all on public.user_roles
  for select to authenticated
  using ((select private.has_permission('users.read', 'all')));

-- ---------------------------------------------------------------------------------------------
-- audit_logs: faqat Admin o'qiydi. Yozish API orqali yo'q.
-- ---------------------------------------------------------------------------------------------
grant select on public.audit_logs to authenticated;

create policy audit_logs_select_all on public.audit_logs
  for select to authenticated
  using ((select private.has_permission('audit.read', 'all')));

-- ---------------------------------------------------------------------------------------------
-- Niqoblangan ko'rinishlar: Technical Administrator shaxsiy maydonlarsiz ko'radi.
--
-- Ko'rinish egasi nomidan o'qiydi (RLS'ni chetlab o'tadi), kirish esa WHERE shartidagi ruxsat
-- tekshiruvi bilan cheklanadi. Shaxsiy maydonlar (username, telefon, IP, brauzer, amal tafsiloti)
-- ko'rinishda umuman yo'q.
-- ---------------------------------------------------------------------------------------------
create view public.profiles_masked
  with (security_barrier = true)
as
  select p.id, p.status, p.is_test_account, p.created_at, p.updated_at, p.deleted_at
  from public.profiles p
  where (select private.has_permission('users.read', 'masked'))
     or (select private.has_permission('users.read', 'all'));

comment on view public.profiles_masked is 'Profillar shaxsiy maydonlarsiz (username, telefon yo''q). users.read: masked yoki all.';

create view public.audit_logs_masked
  with (security_barrier = true)
as
  select a.id, a.actor_id, a.action, a.entity_type, a.entity_id, a.created_at
  from public.audit_logs a
  where (select private.has_permission('audit.read', 'masked'))
     or (select private.has_permission('audit.read', 'all'));

comment on view public.audit_logs_masked is 'Audit jurnali shaxsiy maydonlarsiz (IP, brauzer, tafsilot yo''q). audit.read: masked yoki all.';

grant select on public.profiles_masked, public.audit_logs_masked to authenticated;
