-- Orqaga qaytarish: 20261215100000_card_receipt_privacy.sql. `cancelled` cheklar bo'lsa — avval ularni qo'lda hal qiling
-- (holat cheklovi qaytganda ular to'xtatadi). 20261214100000 rollback'idan OLDIN bajariladi.
drop trigger if exists pj_card_account_deleted on public.profiles;
drop function if exists private.pj_card_on_account_deleted();

create or replace function public.pj_card_receipt_ai_result(p_receipt uuid, p_result jsonb) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.pj_card_receipts;
  v_order public.pj_orders;
  v_verdict text;
  v_flags text[];
  v_txn text;
  v_amount integer;
  v_paid_at timestamptz;
  v_last4 text;
  v_success boolean;
  v_summary text;
  v_engine text;
  v_known constant text[] := array[
    'amount_mismatch', 'amount_missing', 'unreadable', 'no_success_status', 'txn_missing', 'date_before_order',
    'date_missing', 'date_in_future', 'recipient_mismatch', 'recipient_unverified', 'ai_unavailable'
  ];
begin
  select * into v_receipt from public.pj_card_receipts r where r.id = p_receipt for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_receipt.status <> 'ai_review' then raise exception 'closed' using errcode = 'PL002', hint = 'status'; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' then raise exception 'invalid' using errcode = '22023', hint = 'result'; end if;

  v_verdict := p_result ->> 'verdict';
  if v_verdict is null or v_verdict not in ('ok', 'suspicious', 'unreadable', 'unavailable') then
    raise exception 'invalid' using errcode = '22023', hint = 'verdict';
  end if;
  if jsonb_typeof(coalesce(p_result -> 'flags', '[]'::jsonb)) <> 'array' then raise exception 'invalid' using errcode = '22023', hint = 'flags'; end if;
  select coalesce(array_agg(distinct f), '{}') into v_flags from jsonb_array_elements_text(coalesce(p_result -> 'flags', '[]'::jsonb)) f;
  if not v_flags <@ v_known then raise exception 'invalid' using errcode = '22023', hint = 'flags'; end if;

  v_txn := nullif(p_result ->> 'txn_id', '');
  if v_txn is not null and v_txn !~ '^[A-Za-z0-9_.:-]{3,100}$' then raise exception 'invalid' using errcode = '22023', hint = 'txn'; end if;
  if p_result ? 'amount_uzs' and jsonb_typeof(p_result -> 'amount_uzs') not in ('number', 'null') then
    raise exception 'invalid' using errcode = '22023', hint = 'amount';
  end if;
  begin
    v_amount := (p_result ->> 'amount_uzs')::integer;
    v_paid_at := (p_result ->> 'paid_at')::timestamptz;
  exception when others then
    raise exception 'invalid' using errcode = '22023', hint = 'amount';
  end;
  if v_amount is not null and v_amount not between 0 and 1000000000 then raise exception 'invalid' using errcode = '22023', hint = 'amount'; end if;
  v_last4 := nullif(p_result ->> 'recipient_last4', '');
  if v_last4 is not null and v_last4 !~ '^[0-9]{4}$' then raise exception 'invalid' using errcode = '22023', hint = 'recipient'; end if;
  if p_result ? 'success' and jsonb_typeof(p_result -> 'success') not in ('boolean', 'null') then
    raise exception 'invalid' using errcode = '22023', hint = 'success';
  end if;
  v_success := (p_result ->> 'success')::boolean;
  v_summary := left(btrim(coalesce(p_result ->> 'summary', '')), 500);
  v_engine := left(coalesce(p_result ->> 'engine', ''), 40);

  -- Baza tekshiruvi: tranzaksiya raqami boshqa buyurtmaning chekida yoki tasdiqlangan karta to'lovida bor.
  select * into v_order from public.pj_orders o where o.id = v_receipt.order_id;
  if v_txn is not null and (
    exists (select 1 from public.pj_card_receipts r where r.extracted_txn = v_txn and r.order_id <> v_receipt.order_id)
    or exists (select 1 from public.pj_orders o where o.provider = 'card' and o.provider_txn_id = v_txn and o.id <> v_receipt.order_id)
  ) then
    v_flags := array_append(v_flags, 'duplicate_txn');
    if v_verdict = 'ok' then v_verdict := 'suspicious'; end if;
  end if;

  update public.pj_card_receipts r set
    status = 'admin_review',
    ai_checked_at = now(),
    extracted_txn = v_txn,
    flags = v_flags,
    ai_result = jsonb_build_object(
      'verdict', v_verdict, 'amount_uzs', v_amount, 'paid_at', v_paid_at, 'txn_id', v_txn, 'recipient_last4', v_last4,
      'success', v_success, 'summary', v_summary, 'engine', v_engine
    )
  where r.id = p_receipt;

  -- Adminlarga (payments.manage) xabar. Chek egasi Admin bo'lsa — o'ziga yuborilmaydi.
  begin
    insert into public.notifications (recipient_id, kind, entity_type, entity_id, link, actor_id, metadata)
    select distinct ur.user_id, 'payments.receipt_submitted', 'card_receipt', p_receipt::text,
      '/projects/payments/receipts/' || p_receipt::text, v_receipt.user_id,
      jsonb_build_object(
        'user_name', private.pj_person_name(v_receipt.user_id),
        'project_title', private.pj_project_title(v_receipt.project_id),
        'amount_uzs', v_order.amount_uzs,
        'verdict', v_verdict,
        'flags', cardinality(v_flags)
      )
    from public.user_roles ur
    join public.role_permissions rp on rp.role_code = ur.role_code and rp.permission_code = 'payments.manage' and rp.scope = 'all'
    join public.profiles pr on pr.id = ur.user_id and pr.status = 'active'
    where ur.revoked_at is null and ur.scope_type is null and ur.user_id <> v_receipt.user_id;
  exception when others then
    raise warning 'receipt notification skipped: %', sqlstate;
  end;
  return 'admin_review';
end;
$$;

create or replace function public.pj_card_receipt_reject(p_receipt uuid, p_reason text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_receipt public.pj_card_receipts;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.has_permission('payments.manage', 'all') then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_receipt from public.pj_card_receipts r where r.id = p_receipt for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_receipt.user_id = v_admin then raise exception 'own payment' using errcode = 'PL003'; end if;
  if v_receipt.status not in ('ai_review', 'admin_review') then raise exception 'closed' using errcode = 'PL002', hint = 'status'; end if;
  if char_length(v_reason) not between 3 and 500 then raise exception 'invalid' using errcode = '22023', hint = 'reason'; end if;

  update public.pj_card_receipts r
     set status = 'rejected', reject_reason = v_reason, reviewed_by = v_admin, reviewed_at = now()
   where r.id = p_receipt;
  insert into public.pj_payment_events (order_id, provider, event, provider_txn_id, amount_uzs, actor_id)
  select o.id, 'card', 'rejected', v_receipt.extracted_txn, o.amount_uzs, v_admin from public.pj_orders o where o.id = v_receipt.order_id;
  perform private.audit('payments.receipt_rejected', 'card_receipt', p_receipt::text, jsonb_build_object(
    'order_id', v_receipt.order_id, 'project_id', v_receipt.project_id, 'reason', v_reason,
    'ai_verdict', v_receipt.ai_result ->> 'verdict'));
  insert into public.notifications (recipient_id, kind, entity_type, entity_id, link, actor_id, metadata)
  values (v_receipt.user_id, 'payments.receipt_rejected', 'card_receipt', p_receipt::text,
          '/projects/catalog/' || v_receipt.project_id::text, v_admin,
          jsonb_build_object('project_title', private.pj_project_title(v_receipt.project_id)));
end;
$$;

drop function if exists private.pj_text_has_personal_data(text);

create or replace function public.pj_card_receipts_purge_due(p_after uuid default null, p_limit integer default 100)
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

create or replace function public.pj_card_receipts_purge_mark(p_ids uuid[])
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

create or replace function public.pj_card_receipts_purge_failed(p_ids uuid[], p_error text) returns integer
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

drop function if exists private.pj_card_receipt_purgeable(public.pj_card_receipts);

alter table public.pj_card_receipts drop constraint pj_card_receipts_reviewed;
alter table public.pj_card_receipts add constraint pj_card_receipts_reviewed
  check ((status in ('approved', 'rejected')) = (reviewed_at is not null and reviewed_by is not null));
alter table public.pj_card_receipts drop constraint pj_card_receipts_status_known;
alter table public.pj_card_receipts add constraint pj_card_receipts_status_known
  check (status in ('ai_review', 'admin_review', 'approved', 'rejected'));
