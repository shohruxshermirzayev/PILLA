-- Yopiq videolarni saqlash (egasi qarori 08-A; .scratch/modullar/issues/02-yopiq-video-saqlash.md).
--
-- Supabase Storage'da yopiq bucket `private-videos` (public = false). Videoni brauzerga server beradi: tekshiruvdan
-- keyin qisqa muddatli imzolangan havola yaratadi (bu bazadan tashqarida, WEB ishi). Bu migratsiya: bucket, `storage.objects`
-- uchun RLS, yuklash chegaralari sozlamasi va yuklash bayrog'i.
--
-- Yo'l sxemasi (HLS'ga o'tishda ham o'zgarmaydi): `<user_id>/<uuid>.<ext>`. Hozir ext = mp4 (MP4/H.264, Range bilan ko'rish).
-- HLS bo'lak va ro'yxat fayllarini keyinchalik server (`service_role`, RLS'ni chetlab o'tadi) `<user_id>/<uuid>/...` ostida
-- yozadi; o'qish siyosati faqat birinchi papka bo'yicha, shuning uchun u ham egasiga ko'rinadi.
--
-- Yuklash standart holatda O'CHIQ: voyaga yetmaganlar ko'ringan videolarni yuklash huquqiy talablar aniqlanmaguncha yopiq.
-- Admin yoqadi (`set_video_upload_settings`). Hajm va son chegaralari YAKUNIY EMAS: ular sozlama; qiymatlarni egasi tasdiqlaydi.

-- ---------------------------------------------------------------------------------------------
-- 1. Sozlama (bitta qator). Faqat funksiyalar orqali.
-- ---------------------------------------------------------------------------------------------
create table private.video_upload_settings (
  id boolean primary key default true,
  uploads_enabled boolean not null default false,
  -- Vaqtincha boshlang'ich qiymatlar: egasi tasdiqlamaguncha yakuniy emas.
  max_file_bytes bigint not null default 524288000,
  max_files_per_user integer not null default 20,
  max_total_bytes_per_user bigint not null default 5368709120,
  updated_at timestamptz not null default now(),
  constraint video_upload_settings_singleton check (id),
  constraint video_upload_settings_positive check (max_file_bytes > 0 and max_files_per_user > 0 and max_total_bytes_per_user > 0)
);

comment on table private.video_upload_settings is 'Yopiq video yuklash sozlamasi (bitta qator): yoqilgan-yoqilmagan, hajm va son chegaralari.';

insert into private.video_upload_settings default values;
alter table private.video_upload_settings enable row level security;

-- ---------------------------------------------------------------------------------------------
-- 2. Bucket. Yopiq; faqat MP4; hajm chegarasi sozlamadan (Storage xizmati amal qildiradi).
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-videos', 'private-videos', false, 524288000, array['video/mp4'])
on conflict (id) do update set public = false;

-- ---------------------------------------------------------------------------------------------
-- 3. Yordamchi funksiyalar (siyosatlar ichida chaqiriladi).
-- ---------------------------------------------------------------------------------------------
create function private.video_uploads_allowed() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.uploads_enabled from private.video_upload_settings s), false);
$$;

-- Foydalanuvchi yana fayl yuklay oladimi: soni va umumiy hajmi chegaradan oshmagan bo'lishi kerak.
create function private.video_quota_ok(p_user_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select s.max_files_per_user > count(o.id)
     and s.max_total_bytes_per_user > coalesce(sum(case when (o.metadata ->> 'size') ~ '^[0-9]+$' then (o.metadata ->> 'size')::bigint end), 0)
  from private.video_upload_settings s
  left join storage.objects o
    on o.bucket_id = 'private-videos' and split_part(o.name, '/', 1) = p_user_id::text
  group by s.max_files_per_user, s.max_total_bytes_per_user;
$$;

revoke all on function private.video_uploads_allowed() from public;
revoke all on function private.video_quota_ok(uuid) from public;
grant execute on function private.video_uploads_allowed() to authenticated;
grant execute on function private.video_quota_ok(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. storage.objects siyosatlari. Faqat `private-videos` bucket'i; boshqa bucket'larga tegmaydi.
--    Egasi — yo'lning birinchi papkasi (`<user_id>/`). Admin (`practice.review`, hammasi) — o'qiydi va o'chiradi.
--    Biriktirilgan Expert hozircha yo'q (Expert biriktirish qarori ochiq: ticket 06).
-- ---------------------------------------------------------------------------------------------
create policy private_videos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'private-videos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and (select private.is_active())
    and (select private.video_uploads_allowed())
    and (select private.video_quota_ok((select auth.uid())))
  );

create policy private_videos_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'private-videos' and split_part(name, '/', 1) = (select auth.uid())::text and (select private.is_active()));

create policy private_videos_select_admin on storage.objects
  for select to authenticated
  using (bucket_id = 'private-videos' and (select private.has_permission('practice.review', 'all')));

-- Yangilash faqat o'z papkasida va yuklash yoqilgan bo'lsa (bo'lib yuklash va qayta yozish shuni talab qilishi mumkin).
create policy private_videos_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'private-videos' and split_part(name, '/', 1) = (select auth.uid())::text and (select private.is_active()))
  with check (
    bucket_id = 'private-videos'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and (select private.is_active())
    and (select private.video_uploads_allowed())
  );

create policy private_videos_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'private-videos' and split_part(name, '/', 1) = (select auth.uid())::text and (select private.is_active()));

create policy private_videos_delete_admin on storage.objects
  for delete to authenticated
  using (bucket_id = 'private-videos' and (select private.has_permission('practice.review', 'all')));

-- ---------------------------------------------------------------------------------------------
-- 5. Foydalanuvchi: yuklash holati (interfeys tugmani ko'rsatish yoki yashirish uchun). Faqat o'zining hisobi.
-- ---------------------------------------------------------------------------------------------
create function public.video_upload_status()
returns table (uploads_enabled boolean, max_file_bytes bigint, max_files_per_user integer, max_total_bytes_per_user bigint, used_files integer, used_bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.uploads_enabled, s.max_file_bytes, s.max_files_per_user, s.max_total_bytes_per_user,
    count(o.id)::integer,
    coalesce(sum(case when (o.metadata ->> 'size') ~ '^[0-9]+$' then (o.metadata ->> 'size')::bigint end), 0)::bigint
  from private.video_upload_settings s
  left join storage.objects o
    on o.bucket_id = 'private-videos' and split_part(o.name, '/', 1) = (select auth.uid())::text
  where (select private.is_active())
  group by s.uploads_enabled, s.max_file_bytes, s.max_files_per_user, s.max_total_bytes_per_user;
$$;

revoke all on function public.video_upload_status() from public;
grant execute on function public.video_upload_status() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Admin: sozlamani o'zgartirish. Berilmagan (null) qiymat o'zgarmaydi. Bucket'ning hajm chegarasi ham yangilanadi.
--    Ruxsat: settings.manage (Admin, aal2).
-- ---------------------------------------------------------------------------------------------
create function public.set_video_upload_settings(
  p_uploads_enabled boolean default null,
  p_max_file_bytes bigint default null,
  p_max_files_per_user integer default null,
  p_max_total_bytes_per_user bigint default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings private.video_upload_settings;
begin
  if not private.has_permission('settings.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_max_file_bytes <= 0 or p_max_files_per_user <= 0 or p_max_total_bytes_per_user <= 0 then
    raise exception 'limits must be positive' using errcode = 'invalid_parameter_value';
  end if;

  update private.video_upload_settings s set
    uploads_enabled = coalesce(p_uploads_enabled, s.uploads_enabled),
    max_file_bytes = coalesce(p_max_file_bytes, s.max_file_bytes),
    max_files_per_user = coalesce(p_max_files_per_user, s.max_files_per_user),
    max_total_bytes_per_user = coalesce(p_max_total_bytes_per_user, s.max_total_bytes_per_user),
    updated_at = now()
  returning s.* into v_settings;

  update storage.buckets set file_size_limit = v_settings.max_file_bytes where id = 'private-videos';

  perform private.audit(
    'settings.video_uploads_changed', 'settings', 'video_uploads',
    jsonb_build_object(
      'uploads_enabled', v_settings.uploads_enabled, 'max_file_bytes', v_settings.max_file_bytes,
      'max_files_per_user', v_settings.max_files_per_user, 'max_total_bytes_per_user', v_settings.max_total_bytes_per_user
    )
  );
end;
$$;

revoke all on function public.set_video_upload_settings(boolean, bigint, integer, bigint) from public;
grant execute on function public.set_video_upload_settings(boolean, bigint, integer, bigint) to authenticated;
