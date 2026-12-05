-- 20261208110000_admin_created_accounts orqaga qaytarish. Admin ochgan hisoblar, ularning rollari va kodlari qoladi
-- (ma'lumot o'chirilmaydi); faqat funksiyalar olib tashlanadi.
drop function if exists public.admin_create_account(uuid, text, text, text, text, text, text, text);
drop function if exists public.can_manage_users();
