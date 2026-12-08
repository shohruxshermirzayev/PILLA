-- Orqaga qaytarish: 20261213100000_card_payments.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261213100000_card_payments.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261213100000'"
--
-- Ta'siri: karta orqali to'lov va cheklar yo'qoladi. Karta buyurtmasi (provider = 'card') yoki chek fayli bo'lsa skript
-- to'xtaydi: bu moliyaviy yozuvlar — avval eksport qiling va fayllarni Storage API orqali o'chiring.
-- L-2 ni (20261205130000_project_learning) qaytarishdan OLDIN bajariladi. Audit yozuvlari va bildirishnomalar qoladi.
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'payment-receipts') then
    raise exception 'payment-receipts bucket is not empty: remove files through the Storage API first';
  end if;
  if exists (select 1 from public.pj_orders where provider = 'card') then
    raise exception 'card orders exist: export them before rolling back';
  end if;
end;
$$;

drop policy if exists payment_receipts_select on storage.objects;
set local storage.allow_delete_query = 'true';
delete from storage.buckets where id = 'payment-receipts';
reset storage.allow_delete_query;

drop function if exists public.pj_card_receipts_purge(integer);
drop function if exists public.pj_card_receipt_reject(uuid, text);
drop function if exists public.pj_card_receipt_approve(uuid, text, boolean);
drop function if exists public.pj_card_receipt_file(uuid);
drop function if exists public.pj_card_receipts_admin(text, uuid);
drop function if exists public.pj_card_receipt_ai_result(uuid, jsonb);
drop function if exists public.pj_card_receipt_register(uuid, uuid, text, text, text, bigint);
drop function if exists public.pj_card_payment_state(uuid);
drop function if exists public.pj_card_order_open(uuid, text);
drop function if exists public.pj_card_payments_enabled();
drop function if exists public.pj_set_card_payments(boolean);
drop function if exists private.pj_person_name(uuid);
drop function if exists private.pj_project_title(uuid);
drop function if exists private.pj_can_read_receipt(text);

drop table if exists public.pj_card_receipts;

delete from public.role_permissions where permission_code = 'payments.manage';
delete from public.permissions where code = 'payments.manage';

alter table public.pj_orders drop constraint pj_orders_provider_known;
alter table public.pj_orders add constraint pj_orders_provider_known check (provider in ('test', 'click', 'payme'));

alter table private.pj_settings drop column if exists card_payments_enabled;
