-- L-2: Admin sinov buyurtmasini qaytaradi (faqat sinov to'lovi, pul yechilmagan). Haqiqiy to'lovni qaytarish — faqat
-- provayder (Click/Payme) qaytarganini server tasdiqlagach `pj_payment_refund` (service_role) orqali; provayderlar hali
-- ulanmagan (B-09), shuning uchun interfeysda haqiqiy to'lovni qaytarish amali yo'q (BR-26: soxta amal yo'q).
--
-- `pj_refund_test_order`: to'lov hisobotlarini ko'radigan (`payments.read`) va moderatsiya qiladigan (`projects.moderate`)
-- foydalanuvchi — Admin. Faqat `is_test = true` va `status = 'paid'` buyurtma (aks holda PL002, hint 'real' yoki 'status').
-- Ta'siri `pj_payment_refund` bilan bir xil: buyurtma → refunded, yuklab olish huquqi bekor, to'lov hodisasi 'refunded';
-- farqi — hodisa va auditda bajaruvchi (Admin) yoziladi, auditda `is_test: true`.

create function public.pj_refund_test_order(p_order uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.pj_orders;
begin
  if not (private.has_permission('payments.read', 'all') and private.pj_can_moderate()) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_order from public.pj_orders o where o.id = p_order for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  -- Haqiqiy to'lov: pul provayder orqali qaytariladi — bu funksiya uni o'zgartirmaydi.
  if not v_order.is_test then raise exception 'real payment' using errcode = 'PL002', hint = 'real'; end if;
  if v_order.status <> 'paid' then raise exception 'not paid' using errcode = 'PL002', hint = 'status'; end if;

  update public.pj_orders o set status = 'refunded' where o.id = p_order;
  update public.pj_entitlements e set revoked_at = now() where e.order_id = p_order and e.revoked_at is null;
  insert into public.pj_payment_events (order_id, provider, event, provider_txn_id, amount_uzs, actor_id)
  values (p_order, v_order.provider, 'refunded', v_order.provider_txn_id, v_order.amount_uzs, (select auth.uid()));
  perform private.audit('payments.refunded', 'order', p_order::text,
    jsonb_build_object('is_test', true, 'project_id', v_order.project_id, 'amount_uzs', v_order.amount_uzs));
end;
$$;

comment on function public.pj_refund_test_order(uuid) is
  'Admin: sinov buyurtmasini qaytarish (pul yechilmagan). Haqiqiy to''lov — faqat provayder orqali (pj_payment_refund, service_role).';

revoke all on function public.pj_refund_test_order(uuid) from public, anon;
grant execute on function public.pj_refund_test_order(uuid) to authenticated;

-- Himoya sanasi O'zbekiston vaqti bo'yicha (veb forma ham Toshkent sanasini beradi). Avval bazaning `current_date` (UTC)
-- edi: Toshkentda 00:00–05:00 oralig'ida bugungi sana «kelajak» deb rad etilardi. Qolgan qoidalar o'zgarmagan.
create or replace function public.pj_evaluate(p_version uuid, p_outcome text, p_comment text, p_defended_on date default null) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.pj_versions;
  v_comment text := btrim(coalesce(p_comment, ''));
  v_id uuid;
begin
  select * into v_version from public.pj_versions v where v.id = p_version;
  if not found or not (private.pj_can_moderate() or private.pj_is_reviewer(v_version.project_id))
     or not exists (select 1 from public.pj_projects p where p.id = v_version.project_id and p.deleted_at is null) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if private.pj_is_involved(v_version.project_id, v_version.id) then
    raise exception 'own project' using errcode = 'PL003';
  end if;
  if v_version.decision in ('withdrawn', 'rejected') then raise exception 'closed' using errcode = 'PL002', hint = 'status'; end if;
  if p_outcome is null or p_outcome not in ('passed', 'revise') then raise exception 'invalid' using errcode = '22023', hint = 'outcome'; end if;
  if char_length(v_comment) not between 1 and 4000 then raise exception 'invalid' using errcode = '22023', hint = 'comment'; end if;
  if p_defended_on is not null and (p_defended_on > (now() at time zone 'Asia/Tashkent')::date
                                    or p_defended_on < (v_version.submitted_at at time zone 'Asia/Tashkent')::date) then
    raise exception 'invalid' using errcode = '22023', hint = 'defendedOn';
  end if;
  begin
    insert into public.pj_evaluations (project_id, version_id, reviewer_id, outcome, comment, defended_on)
    values (v_version.project_id, p_version, (select auth.uid()), p_outcome, v_comment, p_defended_on)
    returning id into v_id;
  exception
    when unique_violation then raise exception 'evaluated' using errcode = 'PL002', hint = 'evaluated';
  end;
  perform private.pj_log(v_version.project_id, 'evaluated', jsonb_build_object('version', v_version.version_no, 'outcome', p_outcome));
  perform private.audit('projects.evaluated', 'project', v_version.project_id::text,
    jsonb_build_object('version', v_version.version_no, 'outcome', p_outcome));
  return v_id;
end;
$$;

