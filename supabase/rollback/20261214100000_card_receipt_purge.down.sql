-- Orqaga qaytarish: 20261214100000_card_receipt_purge.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261214100000_card_receipt_purge.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261214100000'"
--
-- Ta'siri: avtomatik o'chirish to'xtaydi (avval `pilla-receipts-purge.timer` ni o'chiring), xato qaydlari yo'qoladi,
-- 20261213100000 dagi `pj_card_receipts_purge(integer)` qaytariladi. Chek yozuvlari va `purged_at` o'zgarmaydi.
-- 20261213100000_card_payments ni qaytarishdan OLDIN bajariladi.
drop function if exists public.pj_card_receipts_purge_failed(uuid[], text);
drop function if exists public.pj_card_receipts_purge_mark(uuid[]);
drop function if exists public.pj_card_receipts_purge_due(uuid, integer);
drop table if exists private.pj_card_receipt_purge_failures;
drop function if exists private.pj_card_receipt_retention();

create function public.pj_card_receipts_purge(p_days integer) returns table (object_path text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_days is null or p_days < 30 then raise exception 'invalid' using errcode = '22023', hint = 'days'; end if;
  return query
    update public.pj_card_receipts r set purged_at = now()
    where r.status in ('approved', 'rejected') and r.purged_at is null
      and r.reviewed_at < now() - make_interval(days => p_days)
    returning r.object_path;
end;
$$;

revoke all on function public.pj_card_receipts_purge(integer) from public, anon, authenticated;
grant execute on function public.pj_card_receipts_purge(integer) to service_role;
