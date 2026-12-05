-- 20261208120000_chat_receipts_search orqaga qaytarish: o'qildi belgisi funksiyasi olib tashlanadi, ro'yxat qidiruvsiz
-- (avvalgi imzo) holiga qaytadi. Ma'lumot o'zgarmaydi.
drop function if exists public.ch_read_receipt(uuid);
drop function if exists public.ch_threads_list(text, integer, integer, text);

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

revoke all on function public.ch_threads_list(text, integer, integer) from public, anon;
grant execute on function public.ch_threads_list(text, integer, integer) to authenticated;
