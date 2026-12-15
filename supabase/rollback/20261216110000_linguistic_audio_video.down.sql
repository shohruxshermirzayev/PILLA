-- Orqaga qaytarish: 20261216110000_linguistic_audio_video.sql. Mavzularda audio yoki video material bo'lsa, cheklov
-- qaytganda bu skript to'xtaydi (ma'lumot jim o'chirilmaydi): avval ularni ilovadan o'chiring. Obyektlar Storage'dan ham
-- olib tashlanadi. 20261210110000 rollback'idan OLDIN bajariladi.
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/png',
      'image/jpeg'
    ]
where id = 'lg-media';

create or replace function public.lg_media_reserve(p_lecture uuid, p_ext text, p_size bigint) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_path text;
begin
  perform private.lg_media_lecture_open(p_lecture);
  if private.lg_media_mime(p_ext) is null then
    raise exception 'invalid' using errcode = '22023', hint = 'type';
  end if;
  if p_size is null or p_size not between 1 and 10485760 then
    raise exception 'invalid' using errcode = '22023', hint = 'size';
  end if;
  -- Mavzu chegarasi: biriktirilganlar + yuklanayotganlar (muddati o'tmagan band qilishlar). `lg_attach_media` qayta tekshiradi.
  if (select count(*) from public.lg_media m where m.lecture_id = p_lecture)
     + (select count(*) from private.lg_media_uploads u where u.lecture_id = p_lecture and u.created_at > now() - interval '15 minutes') >= 30 then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'limit';
  end if;
  -- Soatlik chegara: shu soatda biriktirilganlar + hali biriktirilmagan band qilishlar (biriktirilgach band qilish o'chadi).
  if (select count(*) from public.lg_media m where m.uploaded_by = v_user and m.created_at > now() - interval '1 hour')
     + (select count(*) from private.lg_media_uploads u where u.user_id = v_user and u.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too many' using errcode = 'PL004', hint = 'hour';
  end if;
  delete from private.lg_media_uploads u where u.created_at < now() - interval '1 day';
  v_path := p_lecture::text || '/' || private.uuidv7()::text || '.' || p_ext;
  insert into private.lg_media_uploads (object_path, lecture_id, user_id, size_bytes) values (v_path, p_lecture, v_user, p_size);
  return v_path;
end;
$$;

alter table public.lg_media drop constraint lg_media_size;
alter table public.lg_media drop constraint lg_media_mime;
alter table public.lg_media
  add constraint lg_media_mime check (mime_type in (
    'image/png', 'image/jpeg', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
  add constraint lg_media_size check (size_bytes between 1 and 10485760);

drop function private.lg_media_max_bytes(text);

create or replace function private.lg_media_mime(p_ext text) returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_ext in ('png', 'jpg', 'pdf', 'docx', 'pptx', 'xlsx') then private.pp_mime_for_ext(p_ext) end;
$$;
