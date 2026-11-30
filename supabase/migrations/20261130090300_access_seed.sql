-- Rollar va ruxsatlar: 1-versiya ro'yxatining aynan o'zi (apps/api/drizzle/0001).
--
-- Bu migratsiya eski holatni o'zgarishsiz ko'chiradi, shunda farqni eski fayl bilan qatorma-qator
-- solishtirish mumkin. 2-versiyaga o'tkazish (4 rol, yangi qamrov) keyingi migratsiyalarda.

insert into public.roles (code, description) values
  ('user', 'Ro''yxatdan o''tgan va tasdiqlangan foydalanuvchi'),
  ('mentor', 'Admin tayinlagan mentor: faqat biriktirilgan talabalar bilan ishlaydi'),
  ('admin', 'Asosiy boshqaruvchi');

insert into public.permissions (code, description) values
  ('users.read', 'Foydalanuvchilarni ko''rish'),
  ('users.manage', 'Bloklash, faollashtirish, rol berish'),
  ('content.manage', 'Dars va resurslarni boshqarish'),
  ('assessments.manage', 'Test va savollarni boshqarish'),
  ('assessments.grade', 'Qo''lda baholash'),
  ('projects.moderate', 'Loyihalarni moderatsiya qilish'),
  ('practice.review', 'Amaliyot ishlarini ko''rish va baholash'),
  ('stages.decide', 'Bosqichni tasdiqlash'),
  ('mentors.assign', 'Mentor biriktirish'),
  ('messages.admin', 'Barcha suhbatlarni yuritish'),
  ('notifications.broadcast', 'Ommaviy bildirishnoma yuborish'),
  ('payments.read', 'To''lov hisobotlarini ko''rish'),
  ('certificates.manage', 'Sertifikatlarni boshqarish'),
  ('research.manage', 'Tadqiqot guruhlari va ko''rsatkichlarini boshqarish'),
  ('research.export', 'Tadqiqot ma''lumotini eksport qilish'),
  ('audit.read', 'Audit jurnalini ko''rish'),
  ('settings.manage', 'Platforma sozlamalarini boshqarish');

insert into public.role_permissions (role_code, permission_code, scope)
  select 'admin', code, 'all' from public.permissions;

insert into public.role_permissions (role_code, permission_code, scope) values
  ('mentor', 'users.read', 'assigned'),
  ('mentor', 'assessments.grade', 'assigned'),
  ('mentor', 'practice.review', 'assigned'),
  ('mentor', 'stages.decide', 'assigned');
