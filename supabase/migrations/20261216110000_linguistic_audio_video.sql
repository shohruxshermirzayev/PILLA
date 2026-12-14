-- L moduli (Lingvistika) mavzu materiallari: audio va qisqa video.
--
-- Fonetika (tovushlar, urg'u, talaffuz) va nutq mashqlari uchun namunani eshittirish yoki ko'rsatish kerak; oldin faqat
-- rasm, PDF va Office hujjatlari qabul qilinardi (2026-12-14 audit). Qo'shiladi:
--   MP3 (audio/mpeg), M4A (audio/mp4 — telefon diktofoni), WAV (audio/wav), MP4 (video/mp4).
-- Chegara: audio va video — 50 MB; rasm va hujjatlar — 10 MB (o'zgarmadi). Yuklash zanjiri o'zgarmaydi
-- (20261210110000_linguistic_media.sql): band qilish → server tekshiruvi → ro'yxatga olish.

-- Kengaytma → MIME.
create or replace function private.lg_media_mime(p_ext text) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_ext in ('png', 'jpg', 'pdf', 'docx', 'pptx', 'xlsx', 'mp4') then private.pp_mime_for_ext(p_ext)
    when p_ext = 'mp3' then 'audio/mpeg'
    when p_ext = 'm4a' then 'audio/mp4'
    when p_ext = 'wav' then 'audio/wav'
  end;
$$;

-- Tur bo'yicha eng katta hajm (bayt).
create function private.lg_media_max_bytes(p_mime text) returns bigint
language sql
immutable
set search_path = ''
as $$
  select case when p_mime in ('audio/mpeg', 'audio/mp4', 'audio/wav', 'video/mp4') then 52428800 else 10485760 end::bigint;
$$;
revoke all on function private.lg_media_max_bytes(text) from public;

alter table public.lg_media drop constraint lg_media_size;
alter table public.lg_media drop constraint lg_media_mime;
alter table public.lg_media
  add constraint lg_media_mime check (mime_type in (
    'image/png', 'image/jpeg', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'audio/mpeg', 'audio/mp4', 'audio/wav', 'video/mp4')),
  add constraint lg_media_size check (size_bytes between 1 and private.lg_media_max_bytes(mime_type));

-- 1-qadam: band qilish — o'lcham chegarasi endi turga bog'liq (qolgani o'zgarmadi).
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
  if p_size is null or p_size not between 1 and private.lg_media_max_bytes(private.lg_media_mime(p_ext)) then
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

-- Storage: bucket chegarasi va turlari.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/png',
      'image/jpeg',
      'audio/mpeg',
      'audio/mp4',
      'audio/wav',
      'video/mp4'
    ]
where id = 'lg-media';
