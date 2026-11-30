-- 2-versiya uchun yangi qiymatlar (docs/DATABASE_SCHEMA.md §3, docs/ROLE_PERMISSION_MATRIX.md §1).
--
-- Alohida migratsiya: PostgreSQL yangi enum qiymatini u qo'shilgan tranzaksiya ichida ishlatishga
-- ruxsat bermaydi, shuning uchun qiymatlar shu yerda qo'shiladi va keyingi migratsiyada ishlatiladi.

-- Ro'yxat arizasi holatlari: rad etilgan va qo'shimcha ma'lumot so'ralgan.
alter type public.user_status add value if not exists 'rejected' before 'blocked';
alter type public.user_status add value if not exists 'info_requested' before 'blocked';

-- Niqoblangan qamrov: barcha yozuvlar, lekin shaxsiy maydonlarsiz (Technical Administrator).
alter type public.permission_scope add value if not exists 'masked';
