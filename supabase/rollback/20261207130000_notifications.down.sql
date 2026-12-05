-- Bildirishnomalar migratsiyasini orqaga qaytarish: 20261207130000_notifications.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261207130000_notifications.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261207130000'"
--
-- Ta'siri: barcha bildirishnomalar o'chadi. Qaytarib bo'lmaydi, lekin manba — audit jurnali — butun qoladi; modul
-- funksiyalari va audit yozuvi o'zgarmaydi (trigger olib tashlanadi, xolos).
drop trigger if exists audit_logs_notify on public.audit_logs;

drop function if exists public.notifications_mark_read(uuid);
drop function if exists public.notifications_unread_count();
drop function if exists public.notifications_list(integer, uuid);
drop function if exists private.notify_from_audit();

-- Siyosat va indekslar jadval bilan birga o'chadi.
drop table if exists public.notifications;
