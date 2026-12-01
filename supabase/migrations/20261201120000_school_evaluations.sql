-- Maktab o'qituvchisi bahosi hujjati (D-65, 07-A).
--
-- Talaba imzolangan baho varaqasini hujjat (PDF, JPEG yoki PNG) sifatida yuklaydi; biriktirilgan Expert yoki Admin uni
-- tasdiqlaydi yoki rad etadi. Fayl yopiq bucket `practice-documents` da, yo'l `<user_id>/<uuid>.<ext>` (ext: pdf, jpg, png).
-- `school_evaluations` fayl yo'li va SHA-256 xeshini saqlaydi: yaratilgandan keyin ular o'zgarmaydi, faqat holat
-- (pending -> approved yoki rejected) funksiya orqali o'tadi. Modulning qolgan qismlari (portfolio, amaliyot dalillari)
-- umumiy yadro qarori (ticket 10) hal bo'lguncha qurilmaydi.
--
-- Xesh haqida: baza faylni o'qiy olmaydi, shuning uchun xeshni tekshira olmaydi. Uni server yuklangan faylni o'qib hisoblaydi
-- va foydalanuvchi sessiyasi bilan `submit_school_evaluation` ga beradi; mijoz bergan xeshga ishonilmaydi. Baza faqat o'lcham
-- va turni Storage metama'lumoti bilan solishtiradi (metama'lumotda bo'lsa).
--
-- Maxfiylik: skaner qilingan baho varaqasida maktab o'quvchilarining ismi va o'qituvchining shaxsiy ma'lumoti bo'lishi
-- mumkin; voyaga yetmaganlar surati bo'lsa, uni yuklash huquqiy talablar (B-05) aniqlanmaguncha tavsiya etilmaydi.
-- Yuklash standart holatda YOQILGAN (bu hujjat, video emas); Admin o'chira oladi.

-- ---------------------------------------------------------------------------------------------
-- 1. Sozlama (bitta qator).
-- ---------------------------------------------------------------------------------------------
create table private.practice_document_settings (
  id boolean primary key default true,
  uploads_enabled boolean not null default true,
  -- Vaqtincha boshlang'ich qiymatlar: egasi tasdiqlamaguncha yakuniy emas.
  max_file_bytes bigint not null default 10485760,
  max_files_per_user integer not null default 20,
  updated_at timestamptz not null default now(),
  constraint practice_document_settings_singleton check (id),
  constraint practice_document_settings_positive check (max_file_bytes > 0 and max_files_per_user > 0)
);

insert into private.practice_document_settings default values;
alter table private.practice_document_settings enable row level security;

-- ---------------------------------------------------------------------------------------------
-- 2. Bucket: yopiq; PDF, JPEG, PNG.
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('practice-documents', 'practice-documents', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false;

-- ---------------------------------------------------------------------------------------------
-- 3. Yordamchi funksiyalar (siyosatlar ichida).
-- ---------------------------------------------------------------------------------------------
create function private.practice_uploads_allowed() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.uploads_enabled from private.practice_document_settings s), false);
$$;

create function private.practice_quota_ok(p_user_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select s.max_files_per_user > count(o.id)
  from private.practice_document_settings s
  left join storage.objects o on o.bucket_id = 'practice-documents' and split_part(o.name, '/', 1) = p_user_id::text
  group by s.max_files_per_user;
$$;

-- Fayl egasi (yo'lning birinchi papkasi) uuid emas bo'lsa — false (siyosatda xato bermaslik uchun).
create function private.can_review_practice_object(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.is_assigned_expert(split_part(p_name, '/', 1)::uuid, 'practice_portfolio')
    else false
  end;
$$;

revoke all on function private.practice_uploads_allowed() from public;
revoke all on function private.practice_quota_ok(uuid) from public;
revoke all on function private.can_review_practice_object(text) from public;

-- ---------------------------------------------------------------------------------------------
-- 4. school_evaluations.
-- ---------------------------------------------------------------------------------------------
create table public.school_evaluations (
  id uuid primary key default private.uuidv7(),
  student_id uuid not null references public.profiles (id),
  object_path text not null,
  -- Serverda hisoblangan SHA-256 (hex, kichik harf).
  sha256 text not null,
  mime_type text not null,
  size_bytes bigint not null,
  status text not null default 'pending',
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  review_note text,
  constraint school_evaluations_path_format check (
    object_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png)$'
  ),
  constraint school_evaluations_path_owner check (split_part(object_path, '/', 1) = student_id::text),
  constraint school_evaluations_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint school_evaluations_mime_known check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  constraint school_evaluations_size_positive check (size_bytes > 0),
  constraint school_evaluations_status_known check (status in ('pending', 'approved', 'rejected')),
  constraint school_evaluations_review_consistent check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null and review_note is null)
    or (status <> 'pending' and reviewed_by is not null and reviewed_at is not null)
  ),
  constraint school_evaluations_rejection_note check (
    status <> 'rejected' or (review_note is not null and char_length(btrim(review_note)) between 1 and 1000)
  ),
  constraint school_evaluations_note_length check (char_length(review_note) <= 1000),
  constraint school_evaluations_not_self_reviewed check (reviewed_by is distinct from student_id)
);

comment on table public.school_evaluations is 'Talabaning imzolangan maktab baho varaqasi hujjati. Yo''l va xesh o''zgarmaydi; holat faqat funksiya orqali o''tadi.';

create unique index school_evaluations_path_key on public.school_evaluations (object_path);
create index school_evaluations_student_idx on public.school_evaluations (student_id, submitted_at desc);
create index school_evaluations_pending_idx on public.school_evaluations (submitted_at) where status = 'pending';

-- Fayl baho hujjatiga bog'langan bo'lsa egasi uni o'chira olmaydi (yaxlitlik).
create function private.practice_object_unreferenced(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.school_evaluations e where e.object_path = p_name);
$$;

revoke all on function private.practice_object_unreferenced(text) from public;

-- Yaxlitlik: faqat holat o'tishi (pending -> approved yoki rejected) va tekshiruv maydonlari o'zgaradi.
create function private.school_evaluations_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.student_id, new.object_path, new.sha256, new.mime_type, new.size_bytes, new.submitted_at)
     is distinct from (old.id, old.student_id, old.object_path, old.sha256, old.mime_type, old.size_bytes, old.submitted_at) then
    raise exception 'school_evaluations: file path, hash and owner are immutable' using errcode = 'restrict_violation';
  end if;
  if old.status <> 'pending' then
    raise exception 'school_evaluations: a decision cannot be changed' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

revoke all on function private.school_evaluations_guard() from public;

create trigger school_evaluations_guard
  before update on public.school_evaluations
  for each row execute function private.school_evaluations_guard();
create trigger school_evaluations_forbid_delete
  before delete on public.school_evaluations
  for each row execute function private.forbid_mutation();
create trigger school_evaluations_forbid_truncate
  before truncate on public.school_evaluations
  for each statement execute function private.forbid_mutation();

alter table public.school_evaluations enable row level security;
grant select on public.school_evaluations to authenticated;

create policy school_evaluations_select_own on public.school_evaluations
  for select to authenticated
  using (student_id = (select auth.uid()) and (select private.is_active()));

create policy school_evaluations_select_expert on public.school_evaluations
  for select to authenticated
  using ((select private.is_assigned_expert(student_id, 'practice_portfolio')));

create policy school_evaluations_select_admin on public.school_evaluations
  for select to authenticated
  using ((select private.has_permission('practice.review', 'all')));

-- ---------------------------------------------------------------------------------------------
-- 5. storage.objects siyosatlari: faqat `practice-documents`. Yangilash yo'q (qayta yozish xeshni buzardi).
-- ---------------------------------------------------------------------------------------------
create policy practice_documents_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'practice-documents'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png)$'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and (select private.is_active())
    and (select private.practice_uploads_allowed())
    and (select private.practice_quota_ok((select auth.uid())))
  );

create policy practice_documents_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'practice-documents' and split_part(name, '/', 1) = (select auth.uid())::text and (select private.is_active()));

create policy practice_documents_select_expert on storage.objects
  for select to authenticated
  using (bucket_id = 'practice-documents' and (select private.can_review_practice_object(name)));

create policy practice_documents_select_admin on storage.objects
  for select to authenticated
  using (bucket_id = 'practice-documents' and (select private.has_permission('practice.review', 'all')));

create policy practice_documents_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'practice-documents'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and (select private.is_active())
    and (select private.practice_object_unreferenced(name))
  );

create policy practice_documents_delete_admin on storage.objects
  for delete to authenticated
  using (bucket_id = 'practice-documents' and (select private.has_permission('practice.review', 'all')));

-- ---------------------------------------------------------------------------------------------
-- 6. Talaba: hujjatni topshirish. Faqat o'z yo'li; obyekt bucket'da mavjud bo'lishi shart.
--    Xesh serverda hisoblanadi (yuqoridagi izoh). O'lcham va tur Storage metama'lumoti bilan solishtiriladi.
-- ---------------------------------------------------------------------------------------------
create function public.submit_school_evaluation(p_object_path text, p_sha256 text, p_mime text, p_size bigint) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
  v_metadata jsonb;
  v_id uuid;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_object_path is null or split_part(p_object_path, '/', 1) <> v_user::text then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select o.metadata into v_metadata from storage.objects o where o.bucket_id = 'practice-documents' and o.name = p_object_path;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  if v_sha !~ '^[0-9a-f]{64}$' or p_mime is null or p_mime not in ('application/pdf', 'image/jpeg', 'image/png') or p_size is null or p_size <= 0 then
    raise exception 'invalid document description' using errcode = 'invalid_parameter_value';
  end if;
  if (v_metadata ->> 'size') ~ '^[0-9]+$' and (v_metadata ->> 'size')::bigint <> p_size then
    raise exception 'size does not match the stored object' using errcode = 'invalid_parameter_value';
  end if;
  if coalesce(v_metadata ->> 'mimetype', p_mime) <> p_mime then
    raise exception 'type does not match the stored object' using errcode = 'invalid_parameter_value';
  end if;

  begin
    insert into public.school_evaluations (student_id, object_path, sha256, mime_type, size_bytes)
    values (v_user, p_object_path, v_sha, p_mime, p_size)
    returning id into v_id;
  exception
    when unique_violation then
      raise exception 'document already submitted' using errcode = 'PL002';
    when check_violation then
      raise exception 'invalid document description' using errcode = 'invalid_parameter_value';
  end;

  perform private.audit('school_evaluations.submitted', 'school_evaluation', v_id::text, jsonb_build_object('student_id', v_user, 'sha256', v_sha));
  return v_id;
end;
$$;

revoke all on function public.submit_school_evaluation(text, text, text, bigint) from public;
grant execute on function public.submit_school_evaluation(text, text, text, bigint) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 7. Expert yoki Admin: tasdiqlash yoki rad etish. Faqat pending holatdan; o'z hujjatini baholab bo'lmaydi.
--    Rad etishda izoh majburiy. Ruxsat yo'q va hujjat yo'q — bir xil PL001.
-- ---------------------------------------------------------------------------------------------
create function public.review_school_evaluation(p_id uuid, p_decision text, p_note text default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reviewer uuid := (select auth.uid());
  v_row public.school_evaluations;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into v_row from public.school_evaluations where id = p_id for update;
  if not found
     or not (private.is_assigned_expert(v_row.student_id, 'practice_portfolio') or private.has_permission('practice.review', 'all')) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.student_id = v_reviewer then
    raise exception 'own account' using errcode = 'PL003';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'unknown decision' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(v_note) > 1000 or (p_decision = 'rejected' and v_note is null) then
    raise exception 'a note is required when rejecting (up to 1000 characters)' using errcode = 'invalid_parameter_value';
  end if;
  if v_row.status <> 'pending' then
    raise exception 'already reviewed' using errcode = 'PL002';
  end if;

  update public.school_evaluations
  set status = p_decision, reviewed_by = v_reviewer, reviewed_at = now(), review_note = v_note
  where id = p_id;

  perform private.audit(
    'school_evaluations.reviewed', 'school_evaluation', p_id::text,
    jsonb_build_object('decision', p_decision, 'student_id', v_row.student_id, 'sha256', v_row.sha256)
  );
end;
$$;

revoke all on function public.review_school_evaluation(uuid, text, text) from public;
grant execute on function public.review_school_evaluation(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 8. Yuklash holati va Admin sozlamasi.
-- ---------------------------------------------------------------------------------------------
create function public.practice_document_upload_status()
returns table (uploads_enabled boolean, max_file_bytes bigint, max_files_per_user integer, used_files integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.uploads_enabled, s.max_file_bytes, s.max_files_per_user, count(o.id)::integer
  from private.practice_document_settings s
  left join storage.objects o on o.bucket_id = 'practice-documents' and split_part(o.name, '/', 1) = (select auth.uid())::text
  where (select private.is_active())
  group by s.uploads_enabled, s.max_file_bytes, s.max_files_per_user;
$$;

create function public.set_practice_document_settings(
  p_uploads_enabled boolean default null,
  p_max_file_bytes bigint default null,
  p_max_files_per_user integer default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings private.practice_document_settings;
begin
  if not private.has_permission('settings.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_max_file_bytes <= 0 or p_max_files_per_user <= 0 then
    raise exception 'limits must be positive' using errcode = 'invalid_parameter_value';
  end if;

  update private.practice_document_settings s set
    uploads_enabled = coalesce(p_uploads_enabled, s.uploads_enabled),
    max_file_bytes = coalesce(p_max_file_bytes, s.max_file_bytes),
    max_files_per_user = coalesce(p_max_files_per_user, s.max_files_per_user),
    updated_at = now()
  returning s.* into v_settings;

  update storage.buckets set file_size_limit = v_settings.max_file_bytes where id = 'practice-documents';

  perform private.audit(
    'settings.practice_documents_changed', 'settings', 'practice_documents',
    jsonb_build_object('uploads_enabled', v_settings.uploads_enabled, 'max_file_bytes', v_settings.max_file_bytes, 'max_files_per_user', v_settings.max_files_per_user)
  );
end;
$$;

revoke all on function public.practice_document_upload_status() from public;
revoke all on function public.set_practice_document_settings(boolean, bigint, integer) from public;
grant execute on function public.practice_document_upload_status() to authenticated;
grant execute on function public.set_practice_document_settings(boolean, bigint, integer) to authenticated;

grant execute on function private.practice_uploads_allowed() to authenticated;
grant execute on function private.practice_quota_ok(uuid) to authenticated;
grant execute on function private.can_review_practice_object(text) to authenticated;
grant execute on function private.practice_object_unreferenced(text) to authenticated;
