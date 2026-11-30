-- 2-versiya rollari va ruxsatlari (docs/ROLE_PERMISSION_MATRIX.md; tasdiqlangan talab: 4 rol).
--
-- Ro'yxat manbai: packages/shared/src/v2/access.ts. Test bazadagi yozuvlar shu ro'yxat bilan bir
-- xilligini tekshiradi; keyingi o'zgarish yangi migratsiya bilan kiritiladi.

-- 1. Rollar: user → student, mentor → expert; Technical Administrator qo'shiladi.
--    Kodni o'zgartirish role_permissions va user_roles ga ON UPDATE CASCADE orqali o'tadi.
update public.roles
  set code = 'student', description = 'Talaba: o''z o''quv ma''lumoti bilan ishlaydi'
  where code = 'user';

update public.roles
  set code = 'expert', description = 'Ekspert: faqat Admin biriktirgan talabalar bilan ishlaydi'
  where code = 'mentor';

update public.roles
  set description = 'Admin: platformani boshqaradi'
  where code = 'admin';

insert into public.roles (code, description) values
  ('tech_admin', 'Texnik administrator: infratuzilmani kuzatadi; shaxsiy ma''lumotni niqoblangan ko''radi');

-- 2. Ruxsatlar.
--    `stages.decide` olib tashlanadi: 2-versiyada bosqich tushunchasi yo'q (role_permissions dan ham
--    ON DELETE CASCADE orqali o'chadi). `mentors.assign` → `experts.assign`.
delete from public.permissions where code = 'stages.decide';

update public.permissions
  set code = 'experts.assign', description = 'Ekspertga talaba biriktirish'
  where code = 'mentors.assign';

insert into public.permissions (code, description) values
  ('registrations.review', 'Ro''yxat arizalarini ko''rish, tasdiqlash, rad etish'),
  ('infrastructure.read', 'Infratuzilma, zaxira va xatolar holatini ko''rish');

-- 3. Rol ruxsatlari.
--    Admin: hamma ruxsat, to'liq qamrov.
insert into public.role_permissions (role_code, permission_code, scope)
  select 'admin', code, 'all' from public.permissions
  on conflict (role_code, permission_code) do nothing;

--    Expert (eski mentor): `users.read`, `assessments.grade`, `practice.review` — biriktirilganlar
--    uchun; bu yozuvlar rol kodi bilan birga ko'chgan, shu yerda o'zgarmaydi.

--    Technical Administrator: shaxsiy ma'lumot niqoblangan; infratuzilma holati to'liq.
insert into public.role_permissions (role_code, permission_code, scope) values
  ('tech_admin', 'users.read', 'masked'),
  ('tech_admin', 'audit.read', 'masked'),
  ('tech_admin', 'infrastructure.read', 'all');

--    Student: ruxsat kodi yo'q — o'z ma'lumoti ustidagi amallar egalik tekshiruvi bilan boshqariladi.

-- 4. Interfeys tillari: o'zbek kirill qo'shiladi (uz, uz-Cyrl, ru, en).
alter table public.profiles drop constraint profiles_locale_known;
alter table public.profiles
  add constraint profiles_locale_known check (locale in ('uz', 'uz-Cyrl', 'ru', 'en'));
