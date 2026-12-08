-- L-2: karta orqali to'lov (Administrator kartasiga o'tkazma) va chekni tekshirish.
-- Hujjat: docs/payments/CARD-RECEIPT-PAYMENTS.md.
--
-- Oqim: foydalanuvchi `card` buyurtma ochadi → Admin kartasiga pul o'tkazadi → chekni yuklaydi (server yopiq bucket'ga
-- yozadi va `pj_card_receipt_register` bilan qayd etadi) → AI Mentor dastlabki tekshiruvi (`pj_card_receipt_ai_result`,
-- faqat ma'lumot va belgilar) → Administrator bankda mustaqil tekshirib tasdiqlaydi (`pj_card_receipt_approve` →
-- `pj_apply_payment` → huquq) yoki sabab bilan rad etadi (`pj_card_receipt_reject`, buyurtma ochiq qoladi — qayta yuborish).
--
-- Qoidalar:
--   * AI hech qachon to'lovni tasdiqlamaydi: AI natijasi faqat `ai_review → admin_review` o'tkazadi; huquq faqat
--     `payments.manage` ruxsatli Administrator qarori bilan, `pj_apply_payment` orqali (summa, holat, tranzaksiya qayta
--     ishlatilmagani tekshiriladi) ochiladi.
--   * Karta raqami, telefon va Telegram bazada saqlanmaydi (server muhiti). Chek fayli yopiq bucket'da, nomi xavfsiz
--     identifikator (`<foydalanuvchi>/<buyurtma>/<uuid>.<kengaytma>`); OCR to'liq matni saqlanmaydi.
--   * Bir xil fayl (SHA-256) ikki marta qabul qilinmaydi; tranzaksiya raqami boshqa chek yoki to'lovda bo'lsa — belgi
--     (`duplicate_txn`), tasdiqlashda esa `pj_apply_payment` rad etadi (`reused`).
--   * `pj_card_receipts` jadvaliga API rollarining to'g'ridan-to'g'ri huquqi yo'q: faqat funksiyalar.
--   * Ikki qulf: server muhitida karta sozlangan va bazada `card_payments_enabled` (faqat service_role). Standart — o'chiq.
-- Xatolar: PL001 topilmadi yoki ruxsat yo'q; PL002 holat (hint: provider, free, owned, pending, status, active, attempts,
-- duplicate, reused, amount); PL003 o'z to'lovi; 22023 noto'g'ri qiymat (hint — maydon nomi).

-- ---------------------------------------------------------------------------------------------
-- 1. Sozlama, provayder, ruxsat.
-- ---------------------------------------------------------------------------------------------
alter table private.pj_settings add column card_payments_enabled boolean not null default false;

alter table public.pj_orders drop constraint pj_orders_provider_known;
alter table public.pj_orders add constraint pj_orders_provider_known check (provider in ('test', 'click', 'payme', 'card'));

insert into public.permissions (code, description) values
  ('payments.manage', 'Karta to''lovi cheklarini tasdiqlash va rad etish');
insert into public.role_permissions (role_code, permission_code, scope) values ('admin', 'payments.manage', 'all');

-- ---------------------------------------------------------------------------------------------
-- 2. Cheklar jadvali.
-- ---------------------------------------------------------------------------------------------
create table public.pj_card_receipts (
  id uuid primary key default private.uuidv7(),
  order_id uuid not null references public.pj_orders (id),
  user_id uuid not null references public.profiles (id),
  project_id uuid not null references public.pj_projects (id),
  object_path text not null unique,
  sha256 text not null,
  mime_type text not null,
  size_bytes integer not null,
  status text not null default 'ai_review',
  -- AI dastlabki tekshiruvi: faqat tekshirilgan maydonlar (verdict, summa, sana, tranzaksiya, qabul qiluvchi oxirgi 4
  -- raqami, holat, belgilar, qisqa xulosa). OCR to'liq matni yozilmaydi.
  ai_result jsonb,
  ai_checked_at timestamptz,
  extracted_txn text,
  flags text[] not null default '{}',
  reject_reason text,
  admin_txn_id text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  purged_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  -- Yozilish tartibi: bir tranzaksiyada (bir xil vaqt) yozilgan cheklar ham aniq tartibda.
  seq bigint generated always as identity,
  constraint pj_card_receipts_status_known check (status in ('ai_review', 'admin_review', 'approved', 'rejected')),
  constraint pj_card_receipts_sha256 check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint pj_card_receipts_mime check (mime_type in ('image/jpeg', 'image/png', 'application/pdf')),
  constraint pj_card_receipts_size check (size_bytes between 1 and 5242880),
  constraint pj_card_receipts_reason check (
    (status = 'rejected') = (reject_reason is not null) and (reject_reason is null or char_length(reject_reason) between 3 and 500)
  ),
  constraint pj_card_receipts_reviewed check ((status in ('approved', 'rejected')) = (reviewed_at is not null and reviewed_by is not null)),
  constraint pj_card_receipts_admin_txn check ((status = 'approved') = (admin_txn_id is not null)),
  constraint pj_card_receipts_ai_object check (ai_result is null or jsonb_typeof(ai_result) = 'object')
);

comment on table public.pj_card_receipts is
  'Karta o''tkazmasi cheki. AI xulosasi faqat dastlabki; tasdiq faqat Admin (payments.manage). Faqat funksiyalar orqali.';

-- Bir fayl — bitta chek (boshqa buyurtma yoki foydalanuvchi uchun ham). Bir buyurtmada bitta faol chek.
create unique index pj_card_receipts_sha_once on public.pj_card_receipts (sha256);
create unique index pj_card_receipts_one_active on public.pj_card_receipts (order_id) where status in ('ai_review', 'admin_review');
create index pj_card_receipts_order_idx on public.pj_card_receipts (order_id, seq desc);
create index pj_card_receipts_status_idx on public.pj_card_receipts (status, created_at desc);
create index pj_card_receipts_txn_idx on public.pj_card_receipts (extracted_txn) where extracted_txn is not null;
create index pj_card_receipts_user_idx on public.pj_card_receipts (user_id);
create index pj_card_receipts_project_idx on public.pj_card_receipts (project_id);
create index pj_card_receipts_reviewer_idx on public.pj_card_receipts (reviewed_by) where reviewed_by is not null;

alter table public.pj_card_receipts enable row level security;
revoke all on public.pj_card_receipts from anon, authenticated;

create trigger pj_card_receipts_forbid_delete before delete on public.pj_card_receipts
  for each row execute function private.forbid_mutation();

-- ---------------------------------------------------------------------------------------------
-- 3. Storage: yopiq bucket. Yozish va o'chirish — faqat server (maxfiy kalit); o'qish — chek egasi va to'lovlarni
--    ko'radigan Admin (`payments.read`).
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-receipts', 'payment-receipts', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf']);

create function private.pj_can_read_receipt(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pj_card_receipts r
    where r.object_path = p_name and r.purged_at is null
      and ((r.user_id = (select auth.uid()) and private.is_active() and private.mfa_satisfied())
           or private.has_permission('payments.read', 'all'))
  );
$$;

create policy payment_receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'payment-receipts' and private.pj_can_read_receipt(name));

-- ---------------------------------------------------------------------------------------------
-- 4. Yordamchilar.
-- ---------------------------------------------------------------------------------------------
create function private.pj_project_title(p_project uuid) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left(coalesce(
    (select v.title from public.pj_versions v where v.project_id = p.id and v.version_no = p.published_version), p.title), 160)
  from public.pj_projects p where p.id = p_project;
$$;

create function private.pj_person_name(p_user uuid) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left(btrim(coalesce(pr.first_name, '') || ' ' || coalesce(pr.last_name, '')), 120) from public.profiles pr where pr.id = p_user;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Yoqish (faqat service_role) va buyurtma.
-- ---------------------------------------------------------------------------------------------
create function public.pj_set_card_payments(p_enabled boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_enabled is null then raise exception 'invalid' using errcode = '22023', hint = 'enabled'; end if;
  update private.pj_settings s set card_payments_enabled = p_enabled, updated_at = now();
  perform private.audit('settings.card_payments', 'settings', 'project_files', jsonb_build_object('enabled', p_enabled));
end;
$$;

-- Karta orqali to'lov yoqilganmi (sahifa to'lov oynasini ko'rsatishi uchun). Faol bo'lmagan hisob uchun — false.
create function public.pj_card_payments_enabled() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.card_payments_enabled from private.pj_settings s), false) and private.is_active();
$$;

-- Karta buyurtmasi (idempotent). Tekshiruvlar `pj_create_order` bilan bir xil: katalogdagi, yuklab olishga ruxsat
-- berilgan loyiha; muallif, Admin va Expert bepul; huquq bo'lsa qayta sotilmaydi.
create function public.pj_card_order_open(p_project uuid, p_idempotency_key text)
returns table (id uuid, status text, amount_uzs integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_settings private.pj_settings;
  v_order public.pj_orders;
begin
  if not (private.is_active() and private.mfa_satisfied()) then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_settings from private.pj_settings;
  if not v_settings.card_payments_enabled then raise exception 'provider unavailable' using errcode = 'PL002', hint = 'provider'; end if;
  if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'invalid' using errcode = '22023', hint = 'idempotencyKey';
  end if;

  select * into v_order from public.pj_orders o where o.user_id = v_user and o.idempotency_key = p_idempotency_key;
  if found then
    if v_order.project_id <> p_project or v_order.provider <> 'card' then
      raise exception 'invalid' using errcode = '22023', hint = 'idempotencyKey';
    end if;
    return query select v_order.id, v_order.status, v_order.amount_uzs;
    return;
  end if;

  perform 1 from public.pj_projects p
    join public.pj_versions v on v.project_id = p.id and v.version_no = p.published_version
    where p.id = p_project and p.deleted_at is null and p.listed and v.allow_download
    for share of p;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if private.pj_is_member(p_project) or private.pj_can_moderate() or private.pj_is_reviewer(p_project) then
    raise exception 'free' using errcode = 'PL002', hint = 'free';
  end if;
  if private.pj_entitlement(p_project) is not null then raise exception 'owned' using errcode = 'PL002', hint = 'owned'; end if;

  select * into v_order from public.pj_orders o where o.user_id = v_user and o.project_id = p_project and o.status = 'pending';
  if found then
    -- Boshqa provayderdagi ochiq buyurtma (masalan, sinov) avval bekor qilinadi.
    if v_order.provider <> 'card' then raise exception 'pending' using errcode = 'PL002', hint = 'pending'; end if;
    return query select v_order.id, v_order.status, v_order.amount_uzs;
    return;
  end if;

  begin
    insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key)
    values (v_user, p_project, v_settings.download_price_uzs, 'card', false, p_idempotency_key)
    returning * into v_order;
  exception
    when unique_violation then
      select * into v_order from public.pj_orders o
      where o.user_id = v_user and (o.idempotency_key = p_idempotency_key or (o.project_id = p_project and o.status = 'pending'))
      limit 1;
      if v_order.provider <> 'card' or v_order.project_id <> p_project then
        raise exception 'pending' using errcode = 'PL002', hint = 'pending';
      end if;
      return query select v_order.id, v_order.status, v_order.amount_uzs;
      return;
  end;
  update public.pj_orders o set provider_invoice_id = 'card-' || o.id::text where o.id = v_order.id;
  insert into public.pj_payment_events (order_id, provider, event, amount_uzs, actor_id)
  values (v_order.id, 'card', 'pending', v_order.amount_uzs, v_user);
  perform private.audit('payments.order_created', 'order', v_order.id::text,
    jsonb_build_object('project_id', p_project, 'amount_uzs', v_order.amount_uzs, 'provider', 'card', 'is_test', false));
  return query select v_order.id, v_order.status, v_order.amount_uzs;
end;
$$;

-- Foydalanuvchining shu loyiha bo'yicha karta to'lovi holati (eng so'nggi buyurtma va uning so'nggi cheki). Fayl yo'li,
-- AI xulosasi va boshqa ichki maydonlar qaytarilmaydi; rad sababi — faqat rad etilgan chekda.
create function public.pj_card_payment_state(p_project uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_order public.pj_orders;
  v_receipt public.pj_card_receipts;
  v_attempts integer;
begin
  if v_user is null or not (private.is_active() and private.mfa_satisfied()) then return null; end if;
  select * into v_order from public.pj_orders o
  where o.user_id = v_user and o.project_id = p_project and o.provider = 'card'
  order by (o.status = 'pending') desc, o.created_at desc
  limit 1;
  if not found then return null; end if;
  select * into v_receipt from public.pj_card_receipts r where r.order_id = v_order.id order by r.seq desc limit 1;
  select count(*)::integer into v_attempts from public.pj_card_receipts r where r.order_id = v_order.id;
  return jsonb_build_object(
    'order_id', v_order.id,
    'order_status', v_order.status,
    'amount_uzs', v_order.amount_uzs,
    'created_at', v_order.created_at,
    'attempts', v_attempts,
    'max_attempts', 5,
    'receipt', case when v_receipt.id is null then null else jsonb_build_object(
      'id', v_receipt.id,
      'status', v_receipt.status,
      'submitted_at', v_receipt.created_at,
      'reviewed_at', v_receipt.reviewed_at,
      'reject_reason', case when v_receipt.status = 'rejected' then v_receipt.reject_reason end
    ) end
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 6. Chekni qayd etish (server, service_role): fayl yopiq bucket'ga server tomonidan yozilgan, turi va imzosi oqimda
--    tekshirilgan, SHA-256 server hisoblagan. Bu funksiya yana: buyurtma egasi, holati, yo'l shakli, obyekt o'lchami.
-- ---------------------------------------------------------------------------------------------
create function public.pj_card_receipt_register(p_user uuid, p_order uuid, p_path text, p_sha256 text, p_mime text, p_size bigint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.pj_orders;
  v_ext text;
  v_size text;
  v_id uuid;
begin
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'invalid' using errcode = '22023', hint = 'sha256'; end if;
  v_ext := case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'application/pdf' then 'pdf' end;
  if v_ext is null then raise exception 'invalid' using errcode = '22023', hint = 'mime'; end if;
  if p_size is null or p_size not between 1 and 5242880 then raise exception 'invalid' using errcode = '22023', hint = 'size'; end if;

  select * into v_order from public.pj_orders o where o.id = p_order for update;
  if not found or v_order.user_id is distinct from p_user or v_order.provider <> 'card' then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not (select s.card_payments_enabled from private.pj_settings s) then
    raise exception 'provider unavailable' using errcode = 'PL002', hint = 'provider';
  end if;
  if v_order.status <> 'pending' then raise exception 'closed' using errcode = 'PL002', hint = 'status'; end if;
  if p_path is null or p_path !~ ('^' || p_user::text || '/' || p_order::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.' || v_ext || '$') then
    raise exception 'invalid' using errcode = '22023', hint = 'path';
  end if;
  select o.metadata ->> 'size' into v_size from storage.objects o where o.bucket_id = 'payment-receipts' and o.name = p_path;
  if v_size is null or v_size <> p_size::text then raise exception 'invalid' using errcode = '22023', hint = 'path'; end if;

  if exists (select 1 from public.pj_card_receipts r where r.order_id = p_order and r.status in ('ai_review', 'admin_review')) then
    raise exception 'active' using errcode = 'PL002', hint = 'active';
  end if;
  if (select count(*) from public.pj_card_receipts r where r.order_id = p_order) >= 5 then
    raise exception 'attempts' using errcode = 'PL002', hint = 'attempts';
  end if;
  if exists (select 1 from public.pj_card_receipts r where r.sha256 = p_sha256) then
    raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end if;

  begin
    insert into public.pj_card_receipts (order_id, user_id, project_id, object_path, sha256, mime_type, size_bytes)
    values (p_order, p_user, v_order.project_id, p_path, p_sha256, p_mime, p_size)
    returning id into v_id;
  exception
    when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_user, 'payments.receipt_submitted', 'card_receipt', v_id::text,
          jsonb_build_object('order_id', p_order, 'project_id', v_order.project_id, 'mime', p_mime, 'size_bytes', p_size));
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 7. AI dastlabki tekshiruvi natijasi (server, service_role). Faqat `ai_review → admin_review`. Qiymatlar qat'iy
--    tekshiriladi; baza o'zi takror tranzaksiyani belgilaydi. Adminlarga (payments.manage) bildirishnoma.
-- ---------------------------------------------------------------------------------------------
create function public.pj_card_receipt_ai_result(p_receipt uuid, p_result jsonb) returns text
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

-- ---------------------------------------------------------------------------------------------
-- 8. Admin: navbat, fayl, qaror.
-- ---------------------------------------------------------------------------------------------
create function public.pj_card_receipts_admin(p_status text default null, p_receipt uuid default null)
returns table (
  id uuid, status text, created_at timestamptz, ai_checked_at timestamptz, user_id uuid, user_name text, username text,
  project_id uuid, project_title text, order_id uuid, order_status text, expected_amount_uzs integer,
  ai_verdict text, ai_amount_uzs integer, ai_txn_id text, ai_paid_at timestamptz, ai_success boolean,
  ai_recipient_last4 text, ai_summary text, flags text[], mime_type text, size_bytes integer,
  reviewed_at timestamptz, reviewer_name text, reject_reason text, admin_txn_id text, purged boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.created_at, r.ai_checked_at, r.user_id, private.pj_person_name(r.user_id), pr.username,
    r.project_id, private.pj_project_title(r.project_id), r.order_id, o.status, o.amount_uzs,
    r.ai_result ->> 'verdict', (r.ai_result ->> 'amount_uzs')::integer, r.ai_result ->> 'txn_id',
    (r.ai_result ->> 'paid_at')::timestamptz, (r.ai_result ->> 'success')::boolean, r.ai_result ->> 'recipient_last4',
    r.ai_result ->> 'summary', r.flags, r.mime_type, r.size_bytes,
    r.reviewed_at, private.pj_person_name(r.reviewed_by), r.reject_reason, r.admin_txn_id, r.purged_at is not null
  from public.pj_card_receipts r
  join public.pj_orders o on o.id = r.order_id
  join public.profiles pr on pr.id = r.user_id
  where private.has_permission('payments.read', 'all')
    and (p_receipt is null or r.id = p_receipt)
    and (p_status is null
         or (p_status = 'open' and r.status in ('ai_review', 'admin_review'))
         or r.status = p_status)
  order by r.seq desc
  limit 200;
$$;

-- Chek faylini ko'rish uchun yo'l (Admin). Fayl serverda Admin'ning o'z tokeni bilan o'qiladi (Storage RLS).
create function public.pj_card_receipt_file(p_receipt uuid)
returns table (object_path text, mime_type text, size_bytes integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.object_path, r.mime_type, r.size_bytes from public.pj_card_receipts r
  where r.id = p_receipt and r.purged_at is null and private.has_permission('payments.read', 'all');
$$;

create function public.pj_card_receipt_approve(p_receipt uuid, p_txn_id text, p_bank_verified boolean) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := (select auth.uid());
  v_receipt public.pj_card_receipts;
  v_order public.pj_orders;
  v_txn text := btrim(coalesce(p_txn_id, ''));
  v_result text;
begin
  if not private.has_permission('payments.manage', 'all') then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_receipt from public.pj_card_receipts r where r.id = p_receipt for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_receipt.user_id = v_admin then raise exception 'own payment' using errcode = 'PL003'; end if;
  if v_receipt.status not in ('ai_review', 'admin_review') then raise exception 'closed' using errcode = 'PL002', hint = 'status'; end if;
  if p_bank_verified is not true then raise exception 'invalid' using errcode = '22023', hint = 'bankVerified'; end if;
  if v_txn !~ '^[A-Za-z0-9_.:-]{3,100}$' then raise exception 'invalid' using errcode = '22023', hint = 'txn'; end if;

  select * into v_order from public.pj_orders o where o.id = v_receipt.order_id;
  -- Summa buyurtmadagi (Admin bankda aynan shu summa tushganini tasdiqlaydi); provayder `card`; tranzaksiya qayta
  -- ishlatilmagan — `pj_apply_payment` tekshiradi va huquq beradi.
  v_result := private.pj_apply_payment(v_order.id, 'card', v_txn, v_order.amount_uzs, 'paid');
  if v_result <> 'paid' then
    raise exception 'payment rejected' using errcode = 'PL002', hint = coalesce(nullif(split_part(v_result, ':', 2), ''), 'status');
  end if;

  update public.pj_card_receipts r
     set status = 'approved', reviewed_by = v_admin, reviewed_at = now(), admin_txn_id = v_txn
   where r.id = p_receipt;
  perform private.audit('payments.receipt_approved', 'card_receipt', p_receipt::text, jsonb_build_object(
    'order_id', v_order.id, 'project_id', v_order.project_id, 'amount_uzs', v_order.amount_uzs,
    'ai_verdict', v_receipt.ai_result ->> 'verdict', 'flags', to_jsonb(v_receipt.flags), 'bank_verified', true));
  insert into public.notifications (recipient_id, kind, entity_type, entity_id, link, actor_id, metadata)
  values (v_receipt.user_id, 'payments.receipt_approved', 'card_receipt', p_receipt::text,
          '/projects/catalog/' || v_order.project_id::text, v_admin,
          jsonb_build_object('project_title', private.pj_project_title(v_order.project_id)));
  return 'approved';
end;
$$;

create function public.pj_card_receipt_reject(p_receipt uuid, p_reason text) returns void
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

-- ---------------------------------------------------------------------------------------------
-- 9. Saqlash muddati: qarordan `p_days` kun o'tgan chek fayllari (server ularni Storage'dan o'chiradi). Yozuv qoladi.
-- ---------------------------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------------------------
-- 10. Huquqlar.
-- ---------------------------------------------------------------------------------------------
revoke all on function private.pj_can_read_receipt(text) from public, anon;
revoke all on function private.pj_project_title(uuid) from public, anon;
revoke all on function private.pj_person_name(uuid) from public, anon;
revoke all on function public.pj_set_card_payments(boolean) from public, anon, authenticated;
revoke all on function public.pj_card_payments_enabled() from public, anon;
revoke all on function public.pj_card_order_open(uuid, text) from public, anon;
revoke all on function public.pj_card_payment_state(uuid) from public, anon;
revoke all on function public.pj_card_receipt_register(uuid, uuid, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public.pj_card_receipt_ai_result(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.pj_card_receipts_admin(text, uuid) from public, anon;
revoke all on function public.pj_card_receipt_file(uuid) from public, anon;
revoke all on function public.pj_card_receipt_approve(uuid, text, boolean) from public, anon;
revoke all on function public.pj_card_receipt_reject(uuid, text) from public, anon;
revoke all on function public.pj_card_receipts_purge(integer) from public, anon, authenticated;

grant execute on function private.pj_can_read_receipt(text) to authenticated;
grant execute on function public.pj_card_payments_enabled() to authenticated;
grant execute on function public.pj_card_order_open(uuid, text) to authenticated;
grant execute on function public.pj_card_payment_state(uuid) to authenticated;
grant execute on function public.pj_card_receipts_admin(text, uuid) to authenticated;
grant execute on function public.pj_card_receipt_file(uuid) to authenticated;
grant execute on function public.pj_card_receipt_approve(uuid, text, boolean) to authenticated;
grant execute on function public.pj_card_receipt_reject(uuid, text) to authenticated;
grant execute on function public.pj_set_card_payments(boolean) to service_role;
grant execute on function public.pj_card_receipt_register(uuid, uuid, text, text, text, bigint) to service_role;
grant execute on function public.pj_card_receipt_ai_result(uuid, jsonb) to service_role;
grant execute on function public.pj_card_receipts_purge(integer) to service_role;
