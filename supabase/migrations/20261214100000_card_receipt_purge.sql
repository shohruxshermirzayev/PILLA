-- Karta orqali to'lov cheklari: qarordan 180 kun o'tgach faylni Storage'dan avtomatik o'chirish
-- (docs/payments/CARD-RECEIPT-PAYMENTS.md §6).
--
-- Nega yangi migratsiya: 20261213100000_card_payments sinov stekida qo'llangan, shuning uchun u tahrirlanmaydi.
-- Undagi `pj_card_receipts_purge(integer)` faylni o'chirishdan OLDIN `purged_at` qo'yardi: Storage'dan o'chirish
-- muvaffaqiyatsiz bo'lsa fayl yetim qolar va qayta urinilmasdi. U olib tashlanadi va o'rniga uch bosqich keladi:
--
--   1. `pj_card_receipts_purge_due(p_after, p_limit)` — o'chirish navbati: FAQAT tasdiqlangan yoki rad etilgan, qarordan
--      180 kun o'tgan, hali o'chirilmagan cheklar. Bir chaqiruvda ko'pi bilan 100 ta, `id` bo'yicha tartiblangan
--      (`p_after` — kursor: muvaffaqiyatsiz cheklar katta navbatni to'sib qo'ymaydi).
--   2. Ishga tushiruvchi (apps/web/scripts/purge-receipts.mts) fayllarni Storage API orqali o'chiradi.
--   3. `pj_card_receipts_purge_mark(p_ids)` — `purged_at` FAQAT fayl Storage'da haqiqatan yo'q bo'lganda qo'yiladi;
--      `pj_card_receipts_purge_failed(p_ids, p_error)` — qolganlari xato kodi bilan qayd etiladi va keyingi ishga
--      tushishda yana navbatga tushadi.
--
-- Muddat bitta joyda: `private.pj_card_receipt_retention()` (180 kun). Hamma funksiya faqat `service_role` uchun:
-- foydalanuvchi ham, Admin ham o'chirishni boshqara olmaydi. Mavjud yozuvlar o'zgartirilmaydi.
--
-- Orqaga qaytarish: supabase/rollback/20261214100000_card_receipt_purge.down.sql.

-- ---------------------------------------------------------------------------------------------
-- 1. Muddat va xatolar jadvali.
-- ---------------------------------------------------------------------------------------------
create function private.pj_card_receipt_retention() returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '180 days';
$$;

-- O'chirish urinishlari muvaffaqiyatsiz bo'lgan cheklar. Faqat xato KODI (yo'l, ism, kalit yo'q). Fayl o'chirilgach
-- qator olib tashlanadi. Jadvalga to'g'ridan-to'g'ri hech kim kira olmaydi — faqat funksiyalar orqali.
create table private.pj_card_receipt_purge_failures (
  receipt_id uuid primary key references public.pj_card_receipts (id) on delete cascade,
  attempts integer not null default 1,
  last_error text not null,
  first_failed_at timestamptz not null default clock_timestamp(),
  last_failed_at timestamptz not null default clock_timestamp(),
  constraint pj_card_receipt_purge_failures_attempts check (attempts > 0),
  constraint pj_card_receipt_purge_failures_error check (last_error ~ '^[a-z0-9_]{3,40}$')
);

comment on table private.pj_card_receipt_purge_failures is
  'Chek faylini Storage''dan o''chirish urinishlari muvaffaqiyatsiz bo''lgan cheklar: urinishlar soni va oxirgi xato kodi.';

alter table private.pj_card_receipt_purge_failures enable row level security;
revoke all on private.pj_card_receipt_purge_failures from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- 2. Eski, xavfli funksiya olib tashlanadi.
-- ---------------------------------------------------------------------------------------------
drop function public.pj_card_receipts_purge(integer);

-- ---------------------------------------------------------------------------------------------
-- 3. Navbat, belgilash va xatoni qayd etish.
-- ---------------------------------------------------------------------------------------------
create function public.pj_card_receipts_purge_due(p_after uuid default null, p_limit integer default 100)
returns table (id uuid, object_path text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then raise exception 'invalid' using errcode = '22023', hint = 'limit'; end if;
  return query
    select r.id, r.object_path
    from public.pj_card_receipts r
    where r.status in ('approved', 'rejected')
      and r.purged_at is null
      and r.reviewed_at <= now() - private.pj_card_receipt_retention()
      and (p_after is null or r.id > p_after)
    order by r.id
    limit p_limit;
end;
$$;

create function public.pj_card_receipts_purge_mark(p_ids uuid[])
returns table (id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_ids is null or cardinality(p_ids) > 100 then raise exception 'invalid' using errcode = '22023', hint = 'ids'; end if;
  -- Faqat muddati yetgan va fayli Storage'da YO'Q cheklar: fayl hali bor bo'lsa belgi qo'yilmaydi. Belgilanganlarning
  -- xato qaydi shu bayonotda olib tashlanadi.
  with marked as (
    update public.pj_card_receipts r set purged_at = now()
    where r.id = any(p_ids)
      and r.purged_at is null
      and r.status in ('approved', 'rejected')
      and r.reviewed_at <= now() - private.pj_card_receipt_retention()
      and not exists (select 1 from storage.objects o where o.bucket_id = 'payment-receipts' and o.name = r.object_path)
    returning r.id
  ), cleared as (
    delete from private.pj_card_receipt_purge_failures f where f.receipt_id in (select m.id from marked m)
  )
  select coalesce(array_agg(m.id order by m.id), '{}') into v_ids from marked m;
  if cardinality(v_ids) > 0 then
    perform private.audit('payments.receipts_purged', 'card_receipt', null, jsonb_build_object('count', cardinality(v_ids)));
  end if;
  return query select x from unnest(v_ids) as x;
end;
$$;

create function public.pj_card_receipts_purge_failed(p_ids uuid[], p_error text) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_ids is null or cardinality(p_ids) > 100 then raise exception 'invalid' using errcode = '22023', hint = 'ids'; end if;
  if p_error is null or p_error !~ '^[a-z0-9_]{3,40}$' then raise exception 'invalid' using errcode = '22023', hint = 'error'; end if;
  -- Allaqachon o'chirilgan (masalan, parallel ishga tushishda) yoki navbatda bo'lmagan cheklar qayd etilmaydi.
  with recorded as (
    insert into private.pj_card_receipt_purge_failures as f (receipt_id, last_error)
    select r.id, p_error from public.pj_card_receipts r
    where r.id = any(p_ids)
      and r.purged_at is null
      and r.status in ('approved', 'rejected')
      and r.reviewed_at <= now() - private.pj_card_receipt_retention()
    on conflict (receipt_id) do update
      set attempts = f.attempts + 1, last_error = excluded.last_error, last_failed_at = clock_timestamp()
    returning f.receipt_id
  )
  select count(*) into v_count from recorded;
  if v_count > 0 then
    perform private.audit('payments.receipts_purge_failed', 'card_receipt', null, jsonb_build_object('count', v_count, 'error', p_error));
  end if;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Huquqlar: faqat service_role.
-- ---------------------------------------------------------------------------------------------
revoke all on function private.pj_card_receipt_retention() from public, anon, authenticated;
revoke all on function public.pj_card_receipts_purge_due(uuid, integer) from public, anon, authenticated;
revoke all on function public.pj_card_receipts_purge_mark(uuid[]) from public, anon, authenticated;
revoke all on function public.pj_card_receipts_purge_failed(uuid[], text) from public, anon, authenticated;
grant execute on function public.pj_card_receipts_purge_due(uuid, integer) to service_role;
grant execute on function public.pj_card_receipts_purge_mark(uuid[]) to service_role;
grant execute on function public.pj_card_receipts_purge_failed(uuid[], text) to service_role;
