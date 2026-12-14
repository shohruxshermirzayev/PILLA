-- I moduli (Fanlararo integratsiya): dars rejasiga fayl biriktirish.
--
-- Oldin materiallar faqat havola (`il_lessons.materials`, `url`) bilan qo'shilardi. Talaba dars ishlanmasi, taqdimot,
-- tarqatma, rasm yoki qisqa videoni o'z qurilmasidan yuklay olishi kerak (2026-12-14 audit). Havolalar o'zgarmaydi.
--
-- Zanjir loyihalar (L-2) va amaliyot modulidagi bilan bir xil (docs/deploy/UPLOAD-SECURITY.md):
--   1. `il_can_upload` — muallif, reja tahrirlanadigan holatda (draft/returned), chegara ichida (fayl o'qilishidan oldin);
--   2. server faylni tekshiradi (imzo, aniq o'lcham, SHA-256, metama'lumot) va Storage'ga O'ZI yozadi;
--   3. `il_register_upload` (faqat service_role) — xesh, tur, o'lcham;
--   4. `il_add_file` (muallif nomidan) — yozuv `il_lesson_files` ga, qiymatlar 3-qadamdan.
-- Foydalanuvchi nomidan Storage'ga yozish siyosati YO'Q. O'qish: muallif; ko'rib chiquvchi — reja topshirilgandan keyin.
--
-- Turlar: PDF, DOCX, PPTX, XLSX, PNG, JPEG, MP4. Bitta fayl 50 MB gacha, bitta rejada 10 tagacha faol fayl.

-- ---------------------------------------------------------------------------------------------
-- 1. Turlar va server qayd etgan yuklashlar.
-- ---------------------------------------------------------------------------------------------
create function private.il_mime_for_ext(p_ext text) returns text
language sql
immutable
set search_path = ''
as $$
  select case p_ext
    when 'pdf' then 'application/pdf'
    when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    when 'pptx' then 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    when 'png' then 'image/png'
    when 'jpg' then 'image/jpeg'
    when 'mp4' then 'video/mp4'
  end;
$$;

-- Yo'l: <reja id>/<fayl id>.<kengaytma>. Boshqa ko'rinish — null.
create function private.il_lesson_of_object(p_name text) returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|pptx|xlsx|png|jpg|mp4)$'
      then split_part(p_name, '/', 1)::uuid
  end;
$$;

create table private.il_uploads (
  object_path text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now()
);
alter table private.il_uploads enable row level security;

-- ---------------------------------------------------------------------------------------------
-- 2. Rejaga biriktirilgan fayllar.
-- ---------------------------------------------------------------------------------------------
create table public.il_lesson_files (
  id uuid primary key,
  lesson_id uuid not null references public.il_lessons (id) on delete cascade,
  uploaded_by uuid not null references public.profiles (id),
  object_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  sha256 text not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id),
  constraint il_lesson_files_path_lesson check (private.il_lesson_of_object(object_path) = lesson_id),
  constraint il_lesson_files_path_id check (split_part(split_part(object_path, '/', 2), '.', 1) = id::text),
  constraint il_lesson_files_mime_matches check (mime_type = private.il_mime_for_ext(split_part(object_path, '.', 2))),
  constraint il_lesson_files_name_valid check (char_length(btrim(file_name)) between 1 and 200 and file_name !~ '[/\\[:cntrl:]]'),
  constraint il_lesson_files_name_type check (
    coalesce(private.il_mime_for_ext(replace(lower(substring(file_name from '\.([A-Za-z0-9]+)$')), 'jpeg', 'jpg')) = mime_type, false)
  ),
  constraint il_lesson_files_size check (size_bytes > 0 and size_bytes <= 52428800),
  constraint il_lesson_files_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint il_lesson_files_removed_consistent check ((removed_at is null) = (removed_by is null))
);

comment on table public.il_lesson_files is
  'I moduli: dars rejasiga biriktirilgan fayllar (yopiq bucket integration-files). Olib tashlangan fayl yozuvi tarix uchun qoladi.';

create unique index il_lesson_files_path_key on public.il_lesson_files (object_path);
create unique index il_lesson_files_active_sha on public.il_lesson_files (lesson_id, sha256) where removed_at is null;
create index il_lesson_files_lesson_idx on public.il_lesson_files (lesson_id, created_at);

alter table public.il_lesson_files enable row level security;

-- Muallif (faol hisob) — o'z rejasining fayllari; ko'rib chiquvchi — reja kabi, qoralamadan tashqari (il_lessons siyosati).
create function private.il_can_see_lesson(p_lesson uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select (l.author_id = (select auth.uid()) and private.is_active())
      or (l.status <> 'draft' and private.il_can_review(l.author_id))
    from public.il_lessons l
    where l.id = p_lesson
  ), false);
$$;

create policy il_lesson_files_select on public.il_lesson_files for select to authenticated
  using (removed_at is null and private.il_can_see_lesson(lesson_id));

revoke all on public.il_lesson_files from anon, authenticated;
grant select on public.il_lesson_files to authenticated;

-- Fayl tavsifi o'zgarmaydi; olib tashlangan fayl qaytarilmaydi; yozuv o'chirilmaydi (reja o'chirilsa — cascade).
create function private.il_lesson_files_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.lesson_id, new.uploaded_by, new.object_path, new.file_name, new.mime_type, new.size_bytes, new.sha256, new.created_at)
     is distinct from (old.id, old.lesson_id, old.uploaded_by, old.object_path, old.file_name, old.mime_type, old.size_bytes, old.sha256, old.created_at) then
    raise exception 'il_lesson_files: file description is immutable' using errcode = 'restrict_violation';
  end if;
  if old.removed_at is not null then
    raise exception 'il_lesson_files: a removed file cannot be restored' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;
revoke all on function private.il_lesson_files_guard() from public;
create trigger il_lesson_files_guard before update on public.il_lesson_files for each row execute function private.il_lesson_files_guard();

-- ---------------------------------------------------------------------------------------------
-- 3. Storage: yopiq bucket `integration-files`. Yangilash yo'q (xesh buziladi).
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'integration-files', 'integration-files', false, 52428800,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg',
    'video/mp4'
  ]
)
on conflict (id) do update set public = false;

-- O'qish: faol fayl, rejani ko'ra oladigan foydalanuvchi.
create function private.il_can_read_object(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.il_can_see_lesson(f.lesson_id)
    from public.il_lesson_files f
    where f.object_path = p_name and f.removed_at is null
  ), false);
$$;

create policy integration_files_select on storage.objects for select to authenticated
  using (bucket_id = 'integration-files' and private.il_can_read_object(name));

-- ---------------------------------------------------------------------------------------------
-- 4. Funksiyalar. Xato kodlari il_* bilan bir xil: PL001 — topilmadi yoki ruxsat yo'q, PL002 — holat (hint), 22023 —
-- noto'g'ri qiymat (hint — maydon).
-- ---------------------------------------------------------------------------------------------

-- Yuklash mumkinmi (server faylni qabul qilishdan OLDIN so'raydi). Bucket'dagi obyektlar soni ham cheklangan
-- (bog'lanmagan obyektlar bilan to'ldirib bo'lmaydi).
create function public.il_can_upload(p_lesson uuid, p_size bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select l.author_id = (select auth.uid()) and private.is_active() and l.status in ('draft', 'returned')
      and p_size is not null and p_size > 0 and p_size <= 52428800
      and (select count(*) from public.il_lesson_files f where f.lesson_id = l.id and f.removed_at is null) < 10
      and (select count(*) from storage.objects o where o.bucket_id = 'integration-files' and split_part(o.name, '/', 1) = l.id::text) < 50
    from public.il_lessons l
    where l.id = p_lesson
  ), false);
$$;

-- Server tekshirgan yuklashni qayd etish (faqat service_role).
create function public.il_register_upload(p_user uuid, p_path text, p_sha256 text, p_mime text, p_size bigint) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_metadata jsonb;
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
begin
  if p_user is null or private.il_lesson_of_object(p_path) is null or v_sha !~ '^[0-9a-f]{64}$'
     or p_mime is distinct from private.il_mime_for_ext(split_part(p_path, '.', 2)) or p_size is null or p_size <= 0 or p_size > 52428800 then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  select o.metadata into v_metadata from storage.objects o where o.bucket_id = 'integration-files' and o.name = p_path;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if (v_metadata ->> 'size') ~ '^[0-9]+$' and (v_metadata ->> 'size')::bigint <> p_size then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if coalesce(v_metadata ->> 'mimetype', p_mime) <> p_mime then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if exists (select 1 from public.il_lesson_files f where f.object_path = p_path) then
    raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end if;
  insert into private.il_uploads (object_path, user_id, sha256, mime_type, size_bytes) values (p_path, p_user, v_sha, p_mime, p_size)
  on conflict (object_path) do nothing;
  if not found then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate'; end if;
end;
$$;

-- Faylni rejaga biriktirish (muallif nomidan). Xesh, tur va o'lcham — server qayd etgan yuklashdan.
create function public.il_add_file(p_lesson uuid, p_id uuid, p_path text, p_name text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lesson public.il_lessons;
  v_upload private.il_uploads;
  v_name text := btrim(coalesce(p_name, ''));
  v_ext text;
begin
  select * into v_lesson from public.il_lessons l where l.id = p_lesson for update;
  if not found or v_lesson.author_id is distinct from (select auth.uid()) or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_lesson.status not in ('draft', 'returned') then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if (select count(*) from public.il_lesson_files f where f.lesson_id = p_lesson and f.removed_at is null) >= 10 then
    raise exception 'quota' using errcode = 'PL002', hint = 'quota';
  end if;
  if p_id is null or p_path is null or private.il_lesson_of_object(p_path) is distinct from p_lesson
     or split_part(split_part(p_path, '/', 2), '.', 1) <> p_id::text then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  select * into v_upload from private.il_uploads u where u.object_path = p_path and u.user_id = (select auth.uid()) for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if char_length(v_name) not between 1 and 200 or v_name ~ '[/\\[:cntrl:]]' then
    raise exception 'invalid' using errcode = '22023', hint = 'fileName';
  end if;
  v_ext := lower(substring(v_name from '\.([A-Za-z0-9]+)$'));
  if private.il_mime_for_ext(case when v_ext = 'jpeg' then 'jpg' else v_ext end) is distinct from v_upload.mime_type then
    raise exception 'invalid' using errcode = '22023', hint = 'fileName';
  end if;

  begin
    insert into public.il_lesson_files (id, lesson_id, uploaded_by, object_path, file_name, mime_type, size_bytes, sha256)
    values (p_id, p_lesson, (select auth.uid()), p_path, v_name, v_upload.mime_type, v_upload.size_bytes, v_upload.sha256);
  exception
    when unique_violation then
      raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end;
  delete from private.il_uploads u where u.object_path = p_path;
  perform private.audit('integration.file_added', 'il_lesson', p_lesson::text, jsonb_build_object('file_id', p_id, 'sha256', v_upload.sha256));
  return p_id;
end;
$$;

-- Faylni olib tashlash (muallif, reja tahrirlanadigan holatda). Storage yo'li qaytariladi — server obyektni o'chiradi.
create function public.il_remove_file(p_file uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.il_lesson_files;
  v_lesson public.il_lessons;
begin
  select * into v_file from public.il_lesson_files f where f.id = p_file for update;
  if not found or v_file.removed_at is not null then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_lesson from public.il_lessons l where l.id = v_file.lesson_id for update;
  if v_lesson.author_id is distinct from (select auth.uid()) or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_lesson.status not in ('draft', 'returned') then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  update public.il_lesson_files f set removed_at = now(), removed_by = (select auth.uid()) where f.id = p_file;
  perform private.audit('integration.file_removed', 'il_lesson', v_file.lesson_id::text, jsonb_build_object('file_id', p_file));
  return v_file.object_path;
end;
$$;

-- Yuklab olish uchun ma'lumot (RLS bilan bir xil huquq). Storage RLS ikkinchi tekshiruv.
create function public.il_file_for_download(p_file uuid)
returns table (object_path text, file_name text, mime_type text, size_bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select f.object_path, f.file_name, f.mime_type, f.size_bytes
  from public.il_lesson_files f
  where f.id = p_file and f.removed_at is null and private.il_can_see_lesson(f.lesson_id);
$$;

revoke all on function private.il_mime_for_ext(text) from public;
revoke all on function private.il_lesson_of_object(text) from public;
revoke all on function private.il_can_see_lesson(uuid) from public;
revoke all on function private.il_can_read_object(text) from public;
revoke all on function public.il_can_upload(uuid, bigint) from public;
revoke all on function public.il_register_upload(uuid, text, text, text, bigint) from public;
revoke all on function public.il_add_file(uuid, uuid, text, text) from public;
revoke all on function public.il_remove_file(uuid) from public;
revoke all on function public.il_file_for_download(uuid) from public;

grant execute on function private.il_can_see_lesson(uuid) to authenticated;
grant execute on function private.il_can_read_object(text) to authenticated;
grant execute on function public.il_can_upload(uuid, bigint) to authenticated;
grant execute on function public.il_add_file(uuid, uuid, text, text) to authenticated;
grant execute on function public.il_remove_file(uuid) to authenticated;
grant execute on function public.il_file_for_download(uuid) to authenticated;
grant execute on function public.il_register_upload(uuid, text, text, text, bigint) to service_role;
