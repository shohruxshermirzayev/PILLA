-- Ichki muloqot (chat): foydalanuvchi ↔ Admin jamoasi. Platforma ichidagi xabarlar — tashqi messenjer (Telegram va h.k.)
-- bilan bog'lanish YO'Q.
--
-- Kodlar: jadval prefiksi `ch_`, interfeys `/messages`. Yozish faqat funksiyalar orqali (D-46), muhim amallar auditda
-- (`chat.*`). Xatolar: PL001 topilmadi yoki ruxsat yo'q, PL002 holat mos emas (hint — sabab), PL004 juda tez-tez (hint —
-- chegara), 22023 noto'g'ri maydon (hint — maydon nomi).
--
-- Kim nimani ko'radi:
--   * suhbat egasi (har qanday faol foydalanuvchi: talaba, Expert) — faqat o'z suhbatlari;
--   * Admin — `messages.admin` (`all`): hamma suhbatlar; javob beradi, yopadi, qayta ochadi, foydalanuvchiga o'zi yozadi.
-- Boshqa foydalanuvchilar bir-birining suhbatini ko'rmaydi (talaba ↔ talaba chati yo'q — maqsad: Admin bilan muloqot).
--
-- Spamdan himoya bazada (bir nechta server nusxasida ham to'g'ri): bitta foydalanuvchi daqiqasiga 20 tadan, soatiga
-- 10 ta yangi suhbatdan ko'p yarata olmaydi. Xabar o'zgartirilmaydi va o'chirilmaydi (yozishmalar tarixi butun qoladi);
-- Admin noo'rin xabarni yashira oladi (`hidden_at`, sababi auditda).
--
-- Fayllar: yopiq `chat-files` bucketi (`<suhbat id>/<fayl id>.<kengaytma>`), 10 MiB gacha; PDF, DOCX, PPTX, XLSX, PNG,
-- JPEG. Ishonch chegarasi A moduli bilan bir xil: ruxsat oldindan (`ch_can_upload`), server faylni tekshiradi va Storage'ga
-- o'zi yozadi, `ch_attach_file` faqat service_role uchun.

-- ---------------------------------------------------------------------------------------------
-- 1. Jadvallar.
-- ---------------------------------------------------------------------------------------------
create table public.ch_threads (
  id uuid primary key default private.uuidv7(),
  owner_id uuid not null references public.profiles (id),
  subject text not null,
  status text not null default 'open',
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id),
  constraint ch_threads_status check (status in ('open', 'closed')),
  constraint ch_threads_subject check (char_length(btrim(subject)) between 2 and 120),
  constraint ch_threads_closed check ((status = 'closed') = (closed_at is not null))
);
create index ch_threads_owner_idx on public.ch_threads (owner_id, last_message_at desc);
create index ch_threads_recent_idx on public.ch_threads (last_message_at desc);
create index ch_threads_created_by_idx on public.ch_threads (created_by);

create table public.ch_files (
  id uuid primary key default private.uuidv7(),
  thread_id uuid not null references public.ch_threads (id),
  uploaded_by uuid not null references public.profiles (id),
  object_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  sha256 text not null,
  created_at timestamptz not null default now(),
  constraint ch_files_name check (char_length(file_name) between 1 and 200),
  constraint ch_files_size check (size_bytes between 1 and 10485760),
  constraint ch_files_sha check (sha256 ~ '^[0-9a-f]{64}$')
);
create index ch_files_thread_idx on public.ch_files (thread_id);
create index ch_files_uploaded_by_idx on public.ch_files (uploaded_by);

create table public.ch_messages (
  id uuid primary key default private.uuidv7(),
  thread_id uuid not null references public.ch_threads (id),
  author_id uuid not null references public.profiles (id),
  body text not null default '',
  file_id uuid unique references public.ch_files (id),
  -- Ikki marta yuborishdan himoya (tarmoq uzilib, forma qayta yuborilsa): mijoz har xabarga o'z identifikatorini beradi.
  client_id uuid not null,
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid references public.profiles (id),
  constraint ch_messages_body check (char_length(body) <= 4000),
  constraint ch_messages_content check (char_length(btrim(body)) >= 1 or file_id is not null),
  constraint ch_messages_hidden check ((hidden_at is null) = (hidden_by is null)),
  constraint ch_messages_client unique (author_id, client_id)
);
create index ch_messages_thread_idx on public.ch_messages (thread_id, created_at);
create index ch_messages_author_idx on public.ch_messages (author_id, created_at desc);
create index ch_messages_hidden_by_idx on public.ch_messages (hidden_by) where hidden_by is not null;

create table public.ch_reads (
  thread_id uuid not null references public.ch_threads (id),
  user_id uuid not null references public.profiles (id),
  last_read_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create index ch_reads_user_idx on public.ch_reads (user_id);

-- Server tekshirgan yuklamalar (A modulidagi `pp_uploads` bilan bir xil vazifa): faqat service_role yozadi.
create table private.ch_uploads (
  object_path text primary key,
  user_id uuid not null,
  sha256 text not null,
  mime_type text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now()
);

alter table public.ch_threads enable row level security;
alter table public.ch_files enable row level security;
alter table public.ch_messages enable row level security;
alter table public.ch_reads enable row level security;
alter table private.ch_uploads enable row level security;

-- ---------------------------------------------------------------------------------------------
-- 2. Ruxsat yordamchilari.
-- ---------------------------------------------------------------------------------------------
create function private.ch_is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('messages.admin', 'all');
$$;

-- Foydalanuvchining o'z ma'lumoti (chat, bildirishnomalar): hisob faol VA ikki bosqichli kirish sharti bajarilgan
-- (TOTP yoqilgan bo'lsa seans aal2). Parol o'g'irlangan, kod kiritilmagan seans o'z xabarlarini ham o'qiy olmaydi.
create function private.is_active_mfa() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active() and private.mfa_satisfied();
$$;
revoke all on function private.is_active_mfa() from public, anon;
grant execute on function private.is_active_mfa() to authenticated;

-- Suhbatni ko'rish: egasi (faol) yoki Admin.
create function private.ch_can_read(p_thread uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ch_threads t
    where t.id = p_thread
      and ((t.owner_id = (select auth.uid()) and private.is_active_mfa()) or private.ch_is_admin())
  );
$$;

-- Fayl nomi: yo'l belgilari va boshqaruv belgilarisiz, 200 belgigacha.
create function private.ch_file_name_ok(p_name text) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_name is not null and char_length(p_name) between 1 and 200 and p_name !~ '[/\\[:cntrl:]]' and btrim(p_name) <> '';
$$;

-- Obyekt yo'lidan suhbat: `<uuid>/<uuid>.<ext>` bo'lmasa — null.
create function private.ch_thread_of_object(p_path text) returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|docx|pptx|xlsx|png|jpg)$' then split_part(p_path, '/', 1)::uuid end;
$$;

-- Daqiqasiga xabarlar chegarasi (spam). Bazada: server nusxalari soniga bog'liq emas.
create function private.ch_check_rate() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.ch_messages m where m.author_id = (select auth.uid()) and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many' using errcode = 'PL004', hint = 'messages';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. RLS (faqat o'qish; yozish — funksiyalar).
-- ---------------------------------------------------------------------------------------------
create policy ch_threads_select on public.ch_threads for select to authenticated
  using ((owner_id = (select auth.uid()) and (select private.is_active_mfa())) or (select private.ch_is_admin()));
-- Yashirilgan (moderatsiya) xabar va uning fayli faqat Admin'ga ko'rinadi: egasi uni API orqali ham o'qiy olmaydi.
-- Egasi o'z suhbatida «xabar yashirildi» belgisini `ch_hidden_messages` orqali ko'radi (matnsiz).
create function private.ch_file_hidden(p_file uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.ch_messages m where m.file_id = p_file and m.hidden_at is not null);
$$;
revoke all on function private.ch_file_hidden(uuid) from public, anon;
grant execute on function private.ch_file_hidden(uuid) to authenticated;

create policy ch_messages_select on public.ch_messages for select to authenticated
  using ((select private.ch_can_read(thread_id)) and (hidden_at is null or (select private.ch_is_admin())));
create policy ch_files_select on public.ch_files for select to authenticated
  using ((select private.ch_can_read(thread_id)) and ((select private.ch_is_admin()) or not private.ch_file_hidden(id)));
create policy ch_reads_select on public.ch_reads for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.ch_threads, public.ch_messages, public.ch_files, public.ch_reads to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Ichki yordamchi: xabar qo'shish (tekshiruvlardan keyin chaqiriladi).
-- ---------------------------------------------------------------------------------------------
create function private.ch_insert_message(p_thread uuid, p_author uuid, p_body text, p_file uuid, p_client uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_at timestamptz;
begin
  -- Vaqt — `clock_timestamp()`: bitta tranzaksiyadagi ketma-ket amallar ham tartib bilan farqlanadi (o'qildi belgisi
  -- shu vaqt bilan solishtiriladi).
  v_at := clock_timestamp();
  insert into public.ch_messages (thread_id, author_id, body, file_id, client_id, created_at)
  values (p_thread, p_author, coalesce(p_body, ''), p_file, p_client, v_at)
  on conflict (author_id, client_id) do nothing
  returning id into v_id;
  if v_id is null then
    -- Xuddi shu xabar avval yuborilgan (qayta urinish): o'sha xabar qaytadi, yangisi yozilmaydi.
    select m.id into v_id from public.ch_messages m where m.author_id = p_author and m.client_id = p_client and m.thread_id = p_thread;
    if v_id is null then raise exception 'invalid' using errcode = '22023', hint = 'client'; end if;
    return v_id;
  end if;
  update public.ch_threads set last_message_at = v_at where id = p_thread;
  insert into public.ch_reads (thread_id, user_id, last_read_at) values (p_thread, p_author, v_at)
  on conflict (thread_id, user_id) do update set last_read_at = excluded.last_read_at;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Funksiyalar (API).
-- ---------------------------------------------------------------------------------------------

-- Yangi suhbat. Oddiy foydalanuvchi — o'zi uchun; Admin `p_owner` bilan foydalanuvchiga o'zi yozishi mumkin.
create function public.ch_start_thread(p_subject text, p_body text, p_client uuid, p_owner uuid default null) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_owner uuid := coalesce(p_owner, (select auth.uid()));
  v_thread uuid;
begin
  if v_me is null or not private.is_active_mfa() then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_owner <> v_me and not private.ch_is_admin() then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_owner <> v_me and not exists (select 1 from public.profiles p where p.id = v_owner and p.status = 'active') then
    raise exception 'invalid' using errcode = '22023', hint = 'owner';
  end if;
  if p_subject is null or char_length(btrim(p_subject)) not between 2 and 120 then raise exception 'invalid' using errcode = '22023', hint = 'subject'; end if;
  if p_body is null or char_length(btrim(p_body)) < 1 or char_length(p_body) > 4000 then raise exception 'invalid' using errcode = '22023', hint = 'body'; end if;
  if p_client is null then raise exception 'invalid' using errcode = '22023', hint = 'client'; end if;
  -- Takroriy yuborish: shu mijoz identifikatori bilan suhbat allaqachon ochilgan.
  select m.thread_id into v_thread from public.ch_messages m where m.author_id = v_me and m.client_id = p_client;
  if v_thread is not null then return v_thread; end if;
  if (select count(*) from public.ch_threads t where t.created_by = v_me and t.created_at > now() - interval '1 hour') >= 10
     and not private.ch_is_admin() then
    raise exception 'too many' using errcode = 'PL004', hint = 'threads';
  end if;
  perform private.ch_check_rate();
  insert into public.ch_threads (owner_id, subject, created_by) values (v_owner, btrim(p_subject), v_me) returning id into v_thread;
  perform private.ch_insert_message(v_thread, v_me, p_body, null, p_client);
  perform private.audit('chat.thread_started', 'chat_thread', v_thread::text,
    jsonb_build_object('by_admin', v_owner <> v_me));
  return v_thread;
end;
$$;

-- Xabar yuborish. Yopiq suhbatga faqat Admin yozadi (yozsa — suhbat qayta ochiladi).
create function public.ch_send(p_thread uuid, p_body text, p_client uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_status text;
  v_admin boolean := private.ch_is_admin();
  v_id uuid;
begin
  if v_me is null or not private.ch_can_read(p_thread) then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_body is null or char_length(btrim(p_body)) < 1 or char_length(p_body) > 4000 then raise exception 'invalid' using errcode = '22023', hint = 'body'; end if;
  if p_client is null then raise exception 'invalid' using errcode = '22023', hint = 'client'; end if;
  select t.status into v_status from public.ch_threads t where t.id = p_thread for update;
  if exists (select 1 from public.ch_messages m where m.author_id = v_me and m.client_id = p_client) then
    return private.ch_insert_message(p_thread, v_me, p_body, null, p_client);
  end if;
  if v_status = 'closed' and not v_admin then raise exception 'closed' using errcode = 'PL002', hint = 'closed'; end if;
  perform private.ch_check_rate();
  v_id := private.ch_insert_message(p_thread, v_me, p_body, null, p_client);
  if v_status = 'closed' then
    update public.ch_threads set status = 'open', closed_at = null, closed_by = null where id = p_thread;
    perform private.audit('chat.thread_reopened', 'chat_thread', p_thread::text, '{}'::jsonb);
  end if;
  return v_id;
end;
$$;

-- O'qildi belgisi: suhbatdagi hozirgacha bo'lgan xabarlar.
create function public.ch_mark_read(p_thread uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.ch_can_read(p_thread) then raise exception 'not found' using errcode = 'PL001'; end if;
  insert into public.ch_reads (thread_id, user_id, last_read_at) values (p_thread, (select auth.uid()), clock_timestamp())
  on conflict (thread_id, user_id) do update set last_read_at = greatest(public.ch_reads.last_read_at, excluded.last_read_at);
end;
$$;

-- Suhbatni yopish yoki qayta ochish. Egasi o'z suhbatini yopishi mumkin; qayta ochish — Admin.
create function public.ch_set_status(p_thread uuid, p_status text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_status text;
  v_admin boolean := private.ch_is_admin();
begin
  if not private.ch_can_read(p_thread) then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_status not in ('open', 'closed') then raise exception 'invalid' using errcode = '22023', hint = 'status'; end if;
  select t.owner_id, t.status into v_owner, v_status from public.ch_threads t where t.id = p_thread for update;
  if v_status = p_status then return; end if;
  if p_status = 'open' and not v_admin then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_status = 'closed' and not v_admin and v_owner <> (select auth.uid()) then raise exception 'not found' using errcode = 'PL001'; end if;
  update public.ch_threads
    set status = p_status,
        closed_at = case when p_status = 'closed' then now() end,
        closed_by = case when p_status = 'closed' then (select auth.uid()) end
    where id = p_thread;
  perform private.audit(case when p_status = 'closed' then 'chat.thread_closed' else 'chat.thread_reopened' end,
    'chat_thread', p_thread::text, '{}'::jsonb);
end;
$$;

-- Noo'rin xabarni yashirish (faqat Admin, sababi auditda). Xabar o'chirilmaydi.
create function public.ch_hide_message(p_message uuid, p_reason text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.ch_is_admin() then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then raise exception 'invalid' using errcode = '22023', hint = 'reason'; end if;
  update public.ch_messages set hidden_at = now(), hidden_by = (select auth.uid()) where id = p_message and hidden_at is null;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.audit('chat.message_hidden', 'chat_message', p_message::text, jsonb_build_object('reason', btrim(p_reason)));
end;
$$;

-- O'qilmagan xabarli suhbatlar soni (sarlavhadagi belgi uchun). Admin — hamma suhbatlar bo'yicha.
create function public.ch_unread_count() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.ch_threads t
  left join public.ch_reads r on r.thread_id = t.id and r.user_id = (select auth.uid())
  where ((t.owner_id = (select auth.uid()) and private.is_active_mfa()) or private.ch_is_admin())
    and exists (
      select 1 from public.ch_messages m
      where m.thread_id = t.id and m.author_id <> (select auth.uid()) and m.hidden_at is null
        and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
    );
$$;

-- Fayl yuklashdan oldin ruxsat va o'lcham (Storage'ga yozishdan oldin).
create function public.ch_can_upload(p_thread uuid, p_size bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.ch_can_read(p_thread)
    and p_size is not null and p_size between 1 and 10485760
    and (select t.status = 'open' or private.ch_is_admin() from public.ch_threads t where t.id = p_thread)
    and (select count(*) from public.ch_files f where f.uploaded_by = (select auth.uid()) and f.created_at > now() - interval '1 hour') < 30;
$$;

-- Server tekshirgan faylni ro'yxatga olish va xabar sifatida qo'shish (faqat service_role; `p_user` — so'rov egasi,
-- server uni seansdan oladi va avval `ch_can_upload` ni foydalanuvchi nomidan chaqirgan).
create function public.ch_attach_file(p_user uuid, p_path text, p_name text, p_sha256 text, p_mime text, p_size bigint, p_client uuid, p_body text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread uuid := private.ch_thread_of_object(p_path);
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
  v_metadata jsonb;
  v_file uuid;
  v_admin boolean;
  v_message uuid;
begin
  if p_user is null or v_thread is null or v_sha !~ '^[0-9a-f]{64}$' or p_size is null or p_size not between 1 and 10485760
     -- Kengaytma → MIME xaritasi A moduli bilan umumiy; yo'l tekshiruvi (`ch_thread_of_object`) mp4 ni o'tkazmaydi.
     or p_mime is distinct from private.pp_mime_for_ext(split_part(p_path, '.', 2))
     or not private.ch_file_name_ok(p_name) or p_client is null or char_length(coalesce(p_body, '')) > 4000 then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  v_admin := exists (
    select 1 from public.user_roles r join public.role_permissions rp on rp.role_code = r.role_code
    where r.user_id = p_user and r.revoked_at is null and r.scope_type is null and rp.permission_code = 'messages.admin' and rp.scope = 'all'
  );
  if not exists (
    select 1 from public.ch_threads t join public.profiles p on p.id = p_user and p.status = 'active'
    where t.id = v_thread and (t.owner_id = p_user or v_admin) and (t.status = 'open' or v_admin)
  ) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select o.metadata into v_metadata from storage.objects o where o.bucket_id = 'chat-files' and o.name = p_path;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if (v_metadata ->> 'size') ~ '^[0-9]+$' and (v_metadata ->> 'size')::bigint <> p_size then raise exception 'invalid' using errcode = '22023', hint = 'file'; end if;
  if coalesce(v_metadata ->> 'mimetype', p_mime) <> p_mime then raise exception 'invalid' using errcode = '22023', hint = 'file'; end if;
  insert into private.ch_uploads (object_path, user_id, sha256, mime_type, size_bytes) values (p_path, p_user, v_sha, p_mime, p_size)
  on conflict (object_path) do nothing;
  if not found then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate'; end if;
  insert into public.ch_files (id, thread_id, uploaded_by, object_path, file_name, mime_type, size_bytes, sha256)
  values (split_part(split_part(p_path, '/', 2), '.', 1)::uuid, v_thread, p_user, p_path, btrim(p_name), p_mime, p_size, v_sha)
  returning id into v_file;
  v_message := private.ch_insert_message(v_thread, p_user, btrim(coalesce(p_body, '')), v_file, p_client);
  perform private.audit('chat.file_attached', 'chat_file', v_file::text, jsonb_build_object('thread', v_thread, 'size', p_size, 'mime', p_mime));
  return v_message;
end;
$$;

-- Yuklab olish uchun fayl ma'lumoti (RLS bilan: faqat suhbatni ko'ra oladigan foydalanuvchi; yashirilgan xabar fayli — faqat Admin).
create function public.ch_file_for_download(p_file uuid) returns table (object_path text, file_name text, mime_type text, size_bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select f.object_path, f.file_name, f.mime_type, f.size_bytes
  from public.ch_files f
  join public.ch_messages m on m.file_id = f.id
  where f.id = p_file and private.ch_can_read(f.thread_id) and (m.hidden_at is null or private.ch_is_admin());
$$;

-- Suhbatlar ro'yxati (egasining nomi, oxirgi xabar qisqa matni, o'qilmaganlar soni) — bitta so'rovda, sahifalab.
-- Suhbatdagi yashirilgan xabarlar o'rni (matn va faylsiz): egasi moderatsiya bo'lganini ko'radi, mazmunini emas.
create function public.ch_hidden_messages(p_thread uuid, p_limit integer default 200)
returns table (id uuid, author_id uuid, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.author_id, m.created_at
  from public.ch_messages m
  where m.thread_id = p_thread and m.hidden_at is not null and private.ch_can_read(p_thread)
  order by m.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 500);
$$;
revoke all on function public.ch_hidden_messages(uuid, integer) from public, anon;
grant execute on function public.ch_hidden_messages(uuid, integer) to authenticated;

create function public.ch_threads_list(p_status text default null, p_limit integer default 30, p_offset integer default 0)
returns table (
  id uuid, subject text, status text, owner_id uuid, owner_name text, owner_username text,
  last_message_at timestamptz, last_preview text, last_author_id uuid, unread integer, total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with visible as (
    select t.* from public.ch_threads t
    where ((t.owner_id = (select auth.uid()) and private.is_active_mfa()) or private.ch_is_admin())
      and (p_status is null or t.status = p_status)
  )
  select v.id, v.subject, v.status, v.owner_id,
    btrim(concat_ws(' ', p.last_name, p.first_name)), p.username,
    v.last_message_at,
    (select case when m.hidden_at is not null then '' when m.file_id is not null and btrim(m.body) = '' then '📎' else left(m.body, 140) end
       from public.ch_messages m where m.thread_id = v.id order by m.created_at desc limit 1),
    (select m.author_id from public.ch_messages m where m.thread_id = v.id order by m.created_at desc limit 1),
    (select count(*)::integer from public.ch_messages m
       left join public.ch_reads r on r.thread_id = v.id and r.user_id = (select auth.uid())
       where m.thread_id = v.id and m.author_id <> (select auth.uid()) and m.hidden_at is null
         and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)),
    count(*) over ()
  from visible v
  join public.profiles p on p.id = v.owner_id
  order by v.last_message_at desc, v.id desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------------------------------------------------------------------------------------------
-- 6. Storage: yopiq bucket. Yozish va o'qish faqat server (service_role) orqali.
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-files', 'chat-files', false, 10485760,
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
-- 7. Huquqlar.
-- ---------------------------------------------------------------------------------------------
revoke all on function private.ch_is_admin() from public;
revoke all on function private.ch_can_read(uuid) from public;
revoke all on function private.ch_file_name_ok(text) from public;
revoke all on function private.ch_thread_of_object(text) from public;
revoke all on function private.ch_check_rate() from public;
revoke all on function private.ch_insert_message(uuid, uuid, text, uuid, uuid) from public;
grant execute on function private.ch_is_admin() to authenticated;
grant execute on function private.ch_can_read(uuid) to authenticated;

revoke all on function public.ch_start_thread(text, text, uuid, uuid) from public, anon;
revoke all on function public.ch_send(uuid, text, uuid) from public, anon;
revoke all on function public.ch_mark_read(uuid) from public, anon;
revoke all on function public.ch_set_status(uuid, text) from public, anon;
revoke all on function public.ch_hide_message(uuid, text) from public, anon;
revoke all on function public.ch_unread_count() from public, anon;
revoke all on function public.ch_can_upload(uuid, bigint) from public, anon;
revoke all on function public.ch_attach_file(uuid, text, text, text, text, bigint, uuid, text) from public, anon, authenticated;
revoke all on function public.ch_file_for_download(uuid) from public, anon;
revoke all on function public.ch_threads_list(text, integer, integer) from public, anon;

grant execute on function public.ch_start_thread(text, text, uuid, uuid) to authenticated;
grant execute on function public.ch_send(uuid, text, uuid) to authenticated;
grant execute on function public.ch_mark_read(uuid) to authenticated;
grant execute on function public.ch_set_status(uuid, text) to authenticated;
grant execute on function public.ch_hide_message(uuid, text) to authenticated;
grant execute on function public.ch_unread_count() to authenticated;
grant execute on function public.ch_can_upload(uuid, bigint) to authenticated;
grant execute on function public.ch_attach_file(uuid, text, text, text, text, bigint, uuid, text) to service_role;
grant execute on function public.ch_file_for_download(uuid) to authenticated;
grant execute on function public.ch_threads_list(text, integer, integer) to authenticated;
