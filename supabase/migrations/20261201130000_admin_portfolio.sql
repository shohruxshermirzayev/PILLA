-- Admin portfoliosi: yutuqlar sahifasi (sertifikat, diplom, mukofot) va PDF hujjatlarning rasm ko'rinishi.
-- Topshiriq: docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md.
--
-- Egasining qarori (2026-12-01): portfoliodagi yutuqlar alohida ochiq sahifada hammaga ko'rinadi, tahrirlash faqat
-- Admin'ga tegishli. Bu talabaning amaliyot portfoliosi ("Amaliyotga joriy qilish" moduli) emas; u bilan
-- ma'lumot bo'lishilmaydi.
--
-- Tuzilish:
--   * `portfolio-originals` (yopiq): Admin yuklagan asl PDF, o'zgartirilmaydi. Yo'l `<id>/<revision>.pdf`.
--     Faqat Admin (`content.manage`, `all`, aal2) o'qiydi, yuklaydi va o'chiradi.
--   * `portfolio-previews` (yopiq): har bir sahifaning JPEG rasmi. Yo'l `<id>/<revision>/<sahifa>.jpg`.
--     Rasmni Admin brauzeri pdf.js bilan chizadi va server orqali yuklaydi (server PDF'ni ijro etmaydi).
--     E'lon qilingan yutuqning joriy reviziyasi sahifalari hammaga (anon ham) o'qiladi; qolgani faqat Admin'ga.
--   * `portfolio_achievements`: yutuq ma'lumoti. Jadvalni faqat Admin o'qiydi; ochiq sahifa xavfsiz ustunlarni
--     `published_portfolio_achievements()` orqali oladi (yo'l, xesh va muallif chiqmaydi).
--   * Yozish faqat funksiyalar orqali, har biri audit bilan.
--
-- Asl PDF almashtirilganda reviziya yangilanadi, yutuq qoralamaga qaytadi va rasmlar qayta chiziladi. Shunda eski
-- hujjat rasmlari yangi hujjat nomi bilan ko'rinib qolmaydi.

-- ---------------------------------------------------------------------------------------------
-- 1. Bucketlar.
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-originals', 'portfolio-originals', false, 20971520, array['application/pdf'])
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-previews', 'portfolio-previews', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false;

-- ---------------------------------------------------------------------------------------------
-- 2. Jadval. Turlar: sertifikat, diplom, mukofot, mualliflik guvohnomasi (EHM dasturi — Adliya vazirligi), boshqa.
-- ---------------------------------------------------------------------------------------------
create table public.portfolio_achievements (
  id uuid primary key,
  category text not null,
  title text not null,
  issuer text,
  issued_on date,
  description text,
  revision uuid not null,
  original_path text not null,
  -- Serverda hisoblangan SHA-256 (hex, kichik harf).
  sha256 text not null,
  size_bytes bigint not null,
  page_count integer,
  -- Sahifa rasmlarini chizishda qo'shimcha burish (soat mili bo'yicha): yonboshlab skaner qilingan hujjatlar uchun.
  -- Asl PDF o'zgarmaydi.
  page_rotation smallint not null default 0,
  preview_status text not null default 'pending',
  preview_error text,
  status text not null default 'draft',
  sort_order integer not null default 0,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint portfolio_achievements_category_known check (category in ('certificate', 'diploma', 'award', 'copyright', 'other')),
  constraint portfolio_achievements_title_length check (char_length(btrim(title)) between 1 and 200),
  constraint portfolio_achievements_issuer_length check (issuer is null or char_length(btrim(issuer)) between 1 and 200),
  constraint portfolio_achievements_description_length check (description is null or char_length(btrim(description)) between 1 and 2000),
  constraint portfolio_achievements_path_matches check (original_path = id::text || '/' || revision::text || '.pdf'),
  constraint portfolio_achievements_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint portfolio_achievements_size_positive check (size_bytes > 0),
  constraint portfolio_achievements_preview_known check (preview_status in ('pending', 'ready', 'failed')),
  constraint portfolio_achievements_pages check (
    (preview_status = 'ready' and page_count between 1 and 20) or (preview_status <> 'ready' and page_count is null)
  ),
  constraint portfolio_achievements_error check (
    (preview_status = 'failed' and char_length(preview_error) between 1 and 500) or (preview_status <> 'failed' and preview_error is null)
  ),
  constraint portfolio_achievements_status_known check (status in ('draft', 'published')),
  constraint portfolio_achievements_publish_ready check (
    (status = 'published' and preview_status = 'ready' and published_at is not null) or (status = 'draft' and published_at is null)
  ),
  constraint portfolio_achievements_sort_range check (sort_order between -100000 and 100000),
  constraint portfolio_achievements_rotation_known check (page_rotation in (0, 90, 180, 270))
);

comment on table public.portfolio_achievements is 'Admin portfoliosidagi yutuqlar (sertifikat, diplom, mukofot). Faqat Admin yozadi; e''lon qilinganlari ochiq sahifada.';

create unique index portfolio_achievements_path_key on public.portfolio_achievements (original_path);
create index portfolio_achievements_published_idx on public.portfolio_achievements (sort_order, issued_on desc nulls last, created_at desc) where status = 'published';

create trigger portfolio_achievements_set_updated_at
  before update on public.portfolio_achievements
  for each row execute function private.set_updated_at();

alter table public.portfolio_achievements enable row level security;
grant select on public.portfolio_achievements to authenticated;

create policy portfolio_achievements_select_admin on public.portfolio_achievements
  for select to authenticated
  using ((select private.has_permission('content.manage', 'all')));

-- ---------------------------------------------------------------------------------------------
-- 3. Yordamchilar.
-- ---------------------------------------------------------------------------------------------
create function private.can_manage_portfolio() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('content.manage', 'all');
$$;

-- Rasm hammaga ochiqmi: yutuq e'lon qilingan, yo'l joriy reviziyaga tegishli va sahifa raqami sahifalar sonidan oshmaydi.
create function private.portfolio_preview_public(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-9][0-9]?\.jpg$'
      then exists (
        select 1
        from public.portfolio_achievements a
        where a.id = split_part(p_name, '/', 1)::uuid
          and a.revision = split_part(p_name, '/', 2)::uuid
          and a.status = 'published'
          and split_part(split_part(p_name, '/', 3), '.', 1)::integer <= a.page_count
      )
    else false
  end;
$$;

revoke all on function private.can_manage_portfolio() from public;
revoke all on function private.portfolio_preview_public(text) from public;
grant execute on function private.can_manage_portfolio() to authenticated;
grant execute on function private.portfolio_preview_public(text) to anon, authenticated;

-- Asl PDF bucket'da shu yo'lda bor va metama'lumoti tavsifga mos. Mos kelmasa xato.
create function private.portfolio_check_original(p_path text, p_size bigint) returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_metadata jsonb;
begin
  select o.metadata into v_metadata from storage.objects o where o.bucket_id = 'portfolio-originals' and o.name = p_path;
  if not found then
    raise exception 'original not uploaded' using errcode = 'PL001';
  end if;
  if (v_metadata ->> 'size') ~ '^[0-9]+$' and (v_metadata ->> 'size')::bigint <> p_size then
    raise exception 'size does not match the stored object' using errcode = 'invalid_parameter_value';
  end if;
  if coalesce(v_metadata ->> 'mimetype', 'application/pdf') <> 'application/pdf' then
    raise exception 'type does not match the stored object' using errcode = 'invalid_parameter_value';
  end if;
end;
$$;

revoke all on function private.portfolio_check_original(text, bigint) from public;

-- ---------------------------------------------------------------------------------------------
-- 4. Storage siyosatlari.
-- ---------------------------------------------------------------------------------------------
create policy portfolio_originals_insert_admin on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'portfolio-originals'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$'
    and (select private.can_manage_portfolio())
  );

create policy portfolio_originals_select_admin on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-originals' and (select private.can_manage_portfolio()));

create policy portfolio_originals_delete_admin on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-originals' and (select private.can_manage_portfolio()));

create policy portfolio_previews_insert_admin on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'portfolio-previews'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-9][0-9]?\.jpg$'
    and (select private.can_manage_portfolio())
  );

-- Qayta urinishda bir xil sahifa rasmi ustidan yoziladi (Storage `upsert`).
create policy portfolio_previews_update_admin on storage.objects
  for update to authenticated
  using (bucket_id = 'portfolio-previews' and (select private.can_manage_portfolio()))
  with check (
    bucket_id = 'portfolio-previews'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-9][0-9]?\.jpg$'
    and (select private.can_manage_portfolio())
  );

create policy portfolio_previews_select_admin on storage.objects
  for select to authenticated
  using (bucket_id = 'portfolio-previews' and (select private.can_manage_portfolio()));

create policy portfolio_previews_select_public on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'portfolio-previews' and (select private.portfolio_preview_public(name)));

create policy portfolio_previews_delete_admin on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-previews' and (select private.can_manage_portfolio()));

-- ---------------------------------------------------------------------------------------------
-- 5. Ochiq ro'yxat: faqat e'lon qilinganlar, faqat ko'rsatiladigan ustunlar.
-- ---------------------------------------------------------------------------------------------
create function public.published_portfolio_achievements()
returns table (
  id uuid,
  category text,
  title text,
  issuer text,
  issued_on date,
  description text,
  revision uuid,
  page_count integer,
  published_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.category, a.title, a.issuer, a.issued_on, a.description, a.revision, a.page_count, a.published_at
  from public.portfolio_achievements a
  where a.status = 'published'
  order by a.sort_order, a.issued_on desc nulls last, a.created_at desc;
$$;

revoke all on function public.published_portfolio_achievements() from public;
grant execute on function public.published_portfolio_achievements() to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Admin funksiyalari. Ruxsat yo'q va yutuq yo'q — bir xil PL001.
-- ---------------------------------------------------------------------------------------------
create function private.portfolio_clean(p_value text) returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(coalesce(p_value, '')), '');
$$;

revoke all on function private.portfolio_clean(text) from public;

create function public.create_portfolio_achievement(
  p_id uuid,
  p_revision uuid,
  p_category text,
  p_title text,
  p_issuer text,
  p_issued_on date,
  p_description text,
  p_sha256 text,
  p_size bigint
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text := p_id::text || '/' || p_revision::text || '.pdf';
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_id is null or p_revision is null or p_size is null or p_size <= 0 or v_sha !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid document description' using errcode = 'invalid_parameter_value';
  end if;
  perform private.portfolio_check_original(v_path, p_size);

  begin
    insert into public.portfolio_achievements (id, category, title, issuer, issued_on, description, revision, original_path, sha256, size_bytes, created_by)
    values (
      p_id, p_category, btrim(coalesce(p_title, '')), private.portfolio_clean(p_issuer), p_issued_on, private.portfolio_clean(p_description),
      p_revision, v_path, v_sha, p_size, (select auth.uid())
    );
  exception
    when unique_violation then
      raise exception 'already exists' using errcode = 'PL002';
    when check_violation then
      raise exception 'invalid achievement' using errcode = 'invalid_parameter_value';
  end;

  perform private.audit('portfolio.created', 'portfolio_achievement', p_id::text, jsonb_build_object('sha256', v_sha, 'size_bytes', p_size));
  return p_id;
end;
$$;

create function public.update_portfolio_achievement(
  p_id uuid,
  p_category text,
  p_title text,
  p_issuer text,
  p_issued_on date,
  p_description text,
  p_sort_order integer default 0
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  begin
    update public.portfolio_achievements set
      category = p_category,
      title = btrim(coalesce(p_title, '')),
      issuer = private.portfolio_clean(p_issuer),
      issued_on = p_issued_on,
      description = private.portfolio_clean(p_description),
      sort_order = coalesce(p_sort_order, 0)
    where id = p_id;
  exception
    when check_violation or not_null_violation then
      raise exception 'invalid achievement' using errcode = 'invalid_parameter_value';
  end;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('portfolio.updated', 'portfolio_achievement', p_id::text, '{}'::jsonb);
end;
$$;

-- Asl PDF'ni almashtirish: yangi reviziya, qoralama, rasmlar qayta chiziladi. Eski PDF yo'li qaytariladi
-- (server uni va eski rasmlarni Storage API orqali o'chiradi).
create function public.replace_portfolio_original(p_id uuid, p_revision uuid, p_sha256 text, p_size bigint) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.portfolio_achievements;
  v_path text := p_id::text || '/' || p_revision::text || '.pdf';
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_old from public.portfolio_achievements where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_revision is null or p_revision = v_old.revision or p_size is null or p_size <= 0 or v_sha !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid document description' using errcode = 'invalid_parameter_value';
  end if;
  perform private.portfolio_check_original(v_path, p_size);

  update public.portfolio_achievements set
    revision = p_revision, original_path = v_path, sha256 = v_sha, size_bytes = p_size,
    page_count = null, preview_status = 'pending', preview_error = null, status = 'draft', published_at = null
  where id = p_id;

  perform private.audit(
    'portfolio.original_replaced', 'portfolio_achievement', p_id::text,
    jsonb_build_object('sha256', v_sha, 'previous_sha256', v_old.sha256, 'size_bytes', p_size)
  );
  return v_old.original_path;
end;
$$;

-- Rasmlar tayyor: joriy reviziyaning 1..p_page_count sahifalari bucket'da bo'lishi shart.
create function public.complete_portfolio_previews(p_id uuid, p_revision uuid, p_page_count integer) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.portfolio_achievements;
  v_present integer;
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.portfolio_achievements where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_revision is distinct from v_row.revision then
    raise exception 'stale revision' using errcode = 'PL002';
  end if;
  if p_page_count is null or p_page_count not between 1 and 20 then
    raise exception 'page count must be between 1 and 20' using errcode = 'invalid_parameter_value';
  end if;

  select count(*) into v_present
  from storage.objects o
  where o.bucket_id = 'portfolio-previews'
    and o.name in (select p_id::text || '/' || p_revision::text || '/' || n || '.jpg' from generate_series(1, p_page_count) n);
  if v_present <> p_page_count then
    raise exception 'page images missing' using errcode = 'invalid_parameter_value';
  end if;

  update public.portfolio_achievements set page_count = p_page_count, preview_status = 'ready', preview_error = null where id = p_id;
  perform private.audit('portfolio.previews_ready', 'portfolio_achievement', p_id::text, jsonb_build_object('page_count', p_page_count));
end;
$$;

-- Rasm chizib bo'lmadi: xato qayd etiladi, Admin qayta urinadi. E'lon qilingan yutuq qoralamaga qaytadi.
create function public.fail_portfolio_previews(p_id uuid, p_revision uuid, p_error text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.portfolio_achievements;
  v_error text := left(coalesce(private.portfolio_clean(p_error), 'unknown error'), 500);
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.portfolio_achievements where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_revision is distinct from v_row.revision then
    raise exception 'stale revision' using errcode = 'PL002';
  end if;

  update public.portfolio_achievements set
    page_count = null, preview_status = 'failed', preview_error = v_error, status = 'draft', published_at = null
  where id = p_id;
  perform private.audit('portfolio.previews_failed', 'portfolio_achievement', p_id::text, jsonb_build_object('error', v_error));
end;
$$;

-- Qayta chizishni boshlash: holat `pending` ga qaytadi (e'lon qilingan bo'lsa — qoralamaga).
create function public.restart_portfolio_previews(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  update public.portfolio_achievements set
    page_count = null, preview_status = 'pending', preview_error = null, status = 'draft', published_at = null
  where id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('portfolio.previews_restarted', 'portfolio_achievement', p_id::text, '{}'::jsonb);
end;
$$;

-- Burishni o'zgartirish: rasmlar yangi burchak bilan qayta chiziladi (holat `pending`, qoralama).
create function public.set_portfolio_rotation(p_id uuid, p_rotation integer) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_rotation is null or p_rotation not in (0, 90, 180, 270) then
    raise exception 'rotation must be 0, 90, 180 or 270' using errcode = 'invalid_parameter_value';
  end if;
  update public.portfolio_achievements set
    page_rotation = p_rotation, page_count = null, preview_status = 'pending', preview_error = null, status = 'draft', published_at = null
  where id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('portfolio.rotation_changed', 'portfolio_achievement', p_id::text, jsonb_build_object('rotation', p_rotation));
end;
$$;

-- E'lon qilish faqat rasmlar tayyor bo'lsa; qoralamaga qaytarish har doim mumkin.
create function public.set_portfolio_achievement_status(p_id uuid, p_status text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.portfolio_achievements;
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status is null or p_status not in ('draft', 'published') then
    raise exception 'unknown status' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_row from public.portfolio_achievements where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status = 'published' and v_row.preview_status <> 'ready' then
    raise exception 'previews are not ready' using errcode = 'PL002';
  end if;
  if v_row.status = p_status then
    return;
  end if;

  update public.portfolio_achievements set
    status = p_status, published_at = case when p_status = 'published' then now() end
  where id = p_id;
  perform private.audit('portfolio.status_changed', 'portfolio_achievement', p_id::text, jsonb_build_object('status', p_status));
end;
$$;

-- O'chirish: qator o'chadi; fayllarni server Storage API orqali o'chiradi (qator yo'qligi sababli ular hech kimga
-- ochiq emas — `portfolio_preview_public` qatorga bog'liq).
create function public.delete_portfolio_achievement(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.portfolio_achievements;
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  delete from public.portfolio_achievements where id = p_id returning * into v_row;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('portfolio.deleted', 'portfolio_achievement', p_id::text, jsonb_build_object('sha256', v_row.sha256, 'title', v_row.title));
end;
$$;

revoke all on function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint) from public;
revoke all on function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer) from public;
revoke all on function public.replace_portfolio_original(uuid, uuid, text, bigint) from public;
revoke all on function public.complete_portfolio_previews(uuid, uuid, integer) from public;
revoke all on function public.fail_portfolio_previews(uuid, uuid, text) from public;
revoke all on function public.restart_portfolio_previews(uuid) from public;
revoke all on function public.set_portfolio_achievement_status(uuid, text) from public;
revoke all on function public.set_portfolio_rotation(uuid, integer) from public;
revoke all on function public.delete_portfolio_achievement(uuid) from public;

grant execute on function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint) to authenticated;
grant execute on function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer) to authenticated;
grant execute on function public.replace_portfolio_original(uuid, uuid, text, bigint) to authenticated;
grant execute on function public.complete_portfolio_previews(uuid, uuid, integer) to authenticated;
grant execute on function public.fail_portfolio_previews(uuid, uuid, text) to authenticated;
grant execute on function public.restart_portfolio_previews(uuid) to authenticated;
grant execute on function public.set_portfolio_achievement_status(uuid, text) to authenticated;
grant execute on function public.set_portfolio_rotation(uuid, integer) to authenticated;
grant execute on function public.delete_portfolio_achievement(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 7. Loyiha boshqaruvchisining surati (ochiq sahifa sarlavhasi). Repozitoriy ochiq bo'lgani uchun surat kodda emas,
--    Storage'da: bitta obyekt `owner` (JPEG, PNG yoki WebP). Hammaga o'qiladi; faqat Admin yuklaydi, almashtiradi
--    va o'chiradi.
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-profile', 'portfolio-profile', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false;

create policy portfolio_profile_select_public on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'portfolio-profile' and name = 'owner');

create policy portfolio_profile_insert_admin on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio-profile' and name = 'owner' and (select private.can_manage_portfolio()));

create policy portfolio_profile_update_admin on storage.objects
  for update to authenticated
  using (bucket_id = 'portfolio-profile' and (select private.can_manage_portfolio()))
  with check (bucket_id = 'portfolio-profile' and name = 'owner' and (select private.can_manage_portfolio()));

create policy portfolio_profile_delete_admin on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio-profile' and (select private.can_manage_portfolio()));
