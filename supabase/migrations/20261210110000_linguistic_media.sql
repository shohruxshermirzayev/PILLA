-- L-1 mavzu materiallari: rasmlar va fayllar (D-76).
--
-- Muharrir (Admin yoki L-1 ga biriktirilgan Expert) qoralama mavzuga rasm (PNG, JPEG) yoki fayl (PDF, DOCX, PPTX, XLSX)
-- biriktiradi, rasm uchun muqobil matn (alt) yozadi, keraksizini o'chiradi. Talaba materialni faqat mavzuni ko'ra olsa
-- ko'radi: `lg_media` ning o'qish qoidasi `lg_lectures` qoidasiga tayanadi (chop etilgan mavzu — faol foydalanuvchiga,
-- hammasi — muharrirga), alohida ko'rinish mantiqi yo'q.
--
-- Ishonch chegarasi chat va A moduli bilan bir xil, lekin ruxsat foydalanuvchining o'z nomidan tekshiriladi:
--   1) `lg_media_reserve` (foydalanuvchi seansi) — muharrir, mavzu qoralama, o'lcham va soni chegarada → yo'l band qilinadi
--      (`<mavzu id>/<fayl id>.<kengaytma>`, 15 daqiqa);
--   2) server faylni oqimda tekshiradi (imzo, aniq o'lcham, SHA-256; rasmdan EXIF/GPS olib tashlanadi) va yopiq `lg-media`
--      bucketiga O'ZI yozadi (bucketda foydalanuvchi yozish/o'qish siyosati yo'q);
--   3) `lg_attach_media` (faqat service_role) — band qilingan, muddati o'tmagan yo'lni, Storage'dagi o'lcham va turini qayta
--      tekshirib ro'yxatga oladi.
-- O'qish: server foydalanuvchi seansi bilan `lg_media` qatorini o'qiydi (RLS), shundan keyingina obyektni server kaliti bilan
-- uzatadi. Ko'ra olmaydiganga — 404.
--
-- Material o'zgarsa mavzuning ekspert belgisi o'chadi (talaba ko'radigan mazmun o'zgardi). Tahrirlar tarixiga (lg_revisions)
-- material yozilmaydi — u matn emas; qo'shish va o'chirish audit jurnalida (`linguistics.media_*`).
-- Materiali bor mavzu o'chirilmaydi (PL002 hint media): avval materiallar o'chiriladi (Storage obyekti ham).
--
-- Xatolar: PL001 topilmadi yoki ruxsat yo'q, PL002 holat (hint — sabab), PL004 juda tez-tez, 22023 noto'g'ri maydon (hint).

-- ---------------------------------------------------------------------------------------------
-- 1. Jadvallar.
-- ---------------------------------------------------------------------------------------------
create table public.lg_media (
  id uuid primary key,
  lecture_id uuid not null references public.lg_lectures (id) on delete restrict,
  object_path text not null unique,
  file_name text not null,
  alt_text text not null default '',
  mime_type text not null,
  size_bytes bigint not null,
  sha256 text not null,
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint lg_media_name check (char_length(file_name) between 1 and 200),
  constraint lg_media_alt check (char_length(alt_text) <= 300),
  constraint lg_media_size check (size_bytes between 1 and 10485760),
  constraint lg_media_sha check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint lg_media_mime check (mime_type in (
    'image/png', 'image/jpeg', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))
);
create index lg_media_lecture_idx on public.lg_media (lecture_id, created_at);
create index lg_media_uploaded_by_idx on public.lg_media (uploaded_by);

-- Band qilingan yuklash yo'llari (faqat funksiyalar orqali).
create table private.lg_media_uploads (
  object_path text primary key,
  lecture_id uuid not null references public.lg_lectures (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  size_bytes bigint not null,
  created_at timestamptz not null default now()
);
create index lg_media_uploads_user_idx on private.lg_media_uploads (user_id, created_at);

alter table public.lg_media enable row level security;
alter table private.lg_media_uploads enable row level security;

-- Mavzuni ko'ra olgan — materialini ham ko'radi (ichki so'rovga `lg_lectures` RLS qoidasi qo'llanadi).
create policy lg_media_select on public.lg_media for select to authenticated
  using (exists (select 1 from public.lg_lectures l where l.id = lecture_id));
grant select on public.lg_media to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Yordamchilar.
-- ---------------------------------------------------------------------------------------------
-- Ruxsat etilgan kengaytma → MIME (mp4 yo'q: video bu yerda emas).
create function private.lg_media_mime(p_ext text) returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_ext in ('png', 'jpg', 'pdf', 'docx', 'pptx', 'xlsx') then private.pp_mime_for_ext(p_ext) end;
$$;

-- Mavzu material qo'shish/o'zgartirish uchun ochiqmi: muharrir va mavzu qoralama. Qatorni qulflaydi.
create function private.lg_media_lecture_open(p_lecture uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select l.status into v_status from public.lg_lectures l where l.id = p_lecture for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_status <> 'draft' then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'not_draft';
  end if;
end;
$$;

-- Talaba ko'radigan mazmun o'zgardi — ekspert belgisi o'chadi (tahrir raqami o'zgarmaydi, tarixga yozilmaydi).
create function private.lg_media_changed(p_lecture uuid) returns void
language sql
security definer
set search_path = ''
as $$
  update public.lg_lectures set expert_reviewed_by = null, expert_reviewed_at = null
   where id = p_lecture and expert_reviewed_at is not null;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Funksiyalar.
-- ---------------------------------------------------------------------------------------------
-- 1-qadam: yo'lni band qilish (foydalanuvchi seansi). Mavzuda 30 tagacha material; bitta foydalanuvchi soatiga 60 tagacha.
create function public.lg_media_reserve(p_lecture uuid, p_ext text, p_size bigint) returns text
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

-- 3-qadam: server tekshirib yozgan faylni ro'yxatga olish (faqat service_role). Band qilish bir marta ishlatiladi.
create function public.lg_attach_media(p_path text, p_name text, p_alt text, p_sha256 text, p_mime text, p_size bigint) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_upload private.lg_media_uploads;
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_alt text := btrim(coalesce(p_alt, ''));
  v_metadata jsonb;
  v_id uuid;
begin
  delete from private.lg_media_uploads u where u.object_path = p_path and u.created_at > now() - interval '15 minutes'
  returning * into v_upload;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Rasmdan metama'lumot olib tashlangach fayl kichrayadi: band qilingandan katta bo'lmasin (Storage bilan aniq mos).
  if v_sha !~ '^[0-9a-f]{64}$' or p_size is null or p_size not between 1 and v_upload.size_bytes
     or p_mime is distinct from private.lg_media_mime(split_part(p_path, '.', 2))
     or char_length(v_name) not between 1 and 200 or v_name ~ '[/\\[:cntrl:]]' or char_length(v_alt) > 300 then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  -- Mavzu hamon qoralama (band qilingandan keyin chop etilgan bo'lishi mumkin). Qator qulflanadi: bir vaqtdagi
  -- biriktirishlar navbat bilan o'tadi va mavzu chegarasi (30) aniq saqlanadi.
  perform 1 from public.lg_lectures l where l.id = v_upload.lecture_id and l.status = 'draft' for update;
  if not found then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'not_draft';
  end if;
  if (select count(*) from public.lg_media m where m.lecture_id = v_upload.lecture_id) >= 30 then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'limit';
  end if;
  select o.metadata into v_metadata from storage.objects o where o.bucket_id = 'lg-media' and o.name = p_path;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if (v_metadata ->> 'size') ~ '^[0-9]+$' and (v_metadata ->> 'size')::bigint <> p_size then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if coalesce(v_metadata ->> 'mimetype', p_mime) <> p_mime then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  v_id := split_part(split_part(p_path, '/', 2), '.', 1)::uuid;
  insert into public.lg_media (id, lecture_id, object_path, file_name, alt_text, mime_type, size_bytes, sha256, uploaded_by)
  values (v_id, v_upload.lecture_id, p_path, v_name, v_alt, p_mime, p_size, v_sha, v_upload.user_id);
  perform private.lg_media_changed(v_upload.lecture_id);
  perform private.audit('linguistics.media_attached', 'lg_media', v_id::text,
    jsonb_build_object('lecture', v_upload.lecture_id, 'user', v_upload.user_id, 'size', p_size, 'mime', p_mime));
  return v_id;
end;
$$;

-- Muqobil matn (rasm tavsifi) va ko'rinadigan nom.
create function public.lg_update_media(p_id uuid, p_name text, p_alt text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lecture uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_alt text := btrim(coalesce(p_alt, ''));
begin
  select m.lecture_id into v_lecture from public.lg_media m where m.id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lg_media_lecture_open(v_lecture);
  if char_length(v_name) not between 1 and 200 or v_name ~ '[/\\[:cntrl:]]' then
    raise exception 'invalid' using errcode = '22023', hint = 'name';
  end if;
  if char_length(v_alt) > 300 then
    raise exception 'invalid' using errcode = '22023', hint = 'alt';
  end if;
  update public.lg_media m set file_name = v_name, alt_text = v_alt where m.id = p_id
     and (m.file_name, m.alt_text) is distinct from (v_name, v_alt);
  if found then
    perform private.lg_media_changed(v_lecture);
    perform private.audit('linguistics.media_updated', 'lg_media', p_id::text, jsonb_build_object('lecture', v_lecture));
  end if;
end;
$$;

-- O'chirish: qator o'chadi, Storage yo'li qaytariladi — server obyektni o'zi o'chiradi.
create function public.lg_delete_media(p_id uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lecture uuid;
  v_path text;
begin
  select m.lecture_id into v_lecture from public.lg_media m where m.id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lg_media_lecture_open(v_lecture);
  delete from public.lg_media m where m.id = p_id returning m.object_path into v_path;
  perform private.lg_media_changed(v_lecture);
  perform private.audit('linguistics.media_deleted', 'lg_media', p_id::text, jsonb_build_object('lecture', v_lecture));
  return v_path;
end;
$$;

-- Materiali bor mavzu o'chirilmaydi (Storage'da egasiz fayl qolmasin).
create function private.lg_lecture_media_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.lg_media m where m.lecture_id = old.id) then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'media';
  end if;
  return old;
end;
$$;
create trigger lg_lectures_media_guard before delete on public.lg_lectures
  for each row execute function private.lg_lecture_media_guard();

-- ---------------------------------------------------------------------------------------------
-- 4. Storage: yopiq bucket. Yozish va o'qish faqat server (service_role) orqali.
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lg-media', 'lg-media', false, 10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg'
  ]
);

-- ---------------------------------------------------------------------------------------------
-- 5. Huquqlar.
-- ---------------------------------------------------------------------------------------------
revoke all on function private.lg_media_mime(text) from public;
revoke all on function private.lg_media_lecture_open(uuid) from public;
revoke all on function private.lg_media_changed(uuid) from public;
revoke all on function private.lg_lecture_media_guard() from public;

revoke all on function public.lg_media_reserve(uuid, text, bigint) from public, anon;
revoke all on function public.lg_attach_media(text, text, text, text, text, bigint) from public, anon, authenticated;
revoke all on function public.lg_update_media(uuid, text, text) from public, anon;
revoke all on function public.lg_delete_media(uuid) from public, anon;
grant execute on function public.lg_media_reserve(uuid, text, bigint) to authenticated;
grant execute on function public.lg_attach_media(text, text, text, text, text, bigint) to service_role;
grant execute on function public.lg_update_media(uuid, text, text) to authenticated;
grant execute on function public.lg_delete_media(uuid) to authenticated;
