-- Ichki chat: o'qildi belgisi va qidiruv (supabase/migrations/20261207100000_internal_chat.sql davomi).
--
-- 1. `ch_read_receipt(suhbat)` — «qarshi tomon» suhbatni qachongacha o'qigani: egasi uchun — Admin jamoasidan (egasidan
--    boshqa) eng oxirgi o'qigan vaqt, Admin uchun — egasining o'qigan vaqti. Kim o'qigani (ism) qaytarilmaydi. Ko'ra olmaydigan
--    suhbat — null. Interfeys o'z xabarlari ostida «Yuborildi» / «O'qildi» ni shundan chiqaradi.
-- 2. `ch_threads_list` ga `p_query`: mavzu yoki xabar matnida (katta-kichik harf farqsiz) qidiruv. Egasi yashirilgan xabar
--    matnida qidira olmaydi (RLS bilan bir xil qoida). 2 belgidan qisqa so'rov — qidiruvsiz; 100 belgigacha. `%`, `_`, `\`
--    oddiy belgi sifatida.

create function public.ch_read_receipt(p_thread uuid) returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when t.owner_id = (select auth.uid())
      then (select max(r.last_read_at) from public.ch_reads r where r.thread_id = t.id and r.user_id <> t.owner_id)
    else (select r.last_read_at from public.ch_reads r where r.thread_id = t.id and r.user_id = t.owner_id)
  end
  from public.ch_threads t
  where t.id = p_thread and private.ch_can_read(p_thread);
$$;

comment on function public.ch_read_receipt(uuid) is
  'Qarshi tomon suhbatni qachongacha o''qigani (egasi uchun — Admin jamoasi, Admin uchun — egasi); ism qaytarilmaydi.';

revoke all on function public.ch_read_receipt(uuid) from public, anon;
grant execute on function public.ch_read_receipt(uuid) to authenticated;

drop function public.ch_threads_list(text, integer, integer);

create function public.ch_threads_list(
  p_status text default null,
  p_limit integer default 30,
  p_offset integer default 0,
  p_query text default null
)
returns table (
  id uuid, subject text, status text, owner_id uuid, owner_name text, owner_username text,
  last_message_at timestamptz, last_preview text, last_author_id uuid, unread integer, total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select case
      when char_length(btrim(coalesce(p_query, ''))) < 2 then null
      else '%' || replace(replace(replace(left(btrim(p_query), 100), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    end as pattern
  ),
  visible as (
    select t.* from public.ch_threads t, q
    where ((t.owner_id = (select auth.uid()) and private.is_active_mfa()) or private.ch_is_admin())
      and (p_status is null or t.status = p_status)
      and (
        q.pattern is null
        or t.subject ilike q.pattern
        or exists (
          select 1 from public.ch_messages m
          where m.thread_id = t.id and (m.hidden_at is null or private.ch_is_admin()) and m.body ilike q.pattern
        )
      )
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

comment on function public.ch_threads_list(text, integer, integer, text) is
  'Suhbatlar ro''yxati (egasi — o''zinikini, Admin — hammasini): holat filtri, mavzu va xabar matni bo''yicha qidiruv.';

revoke all on function public.ch_threads_list(text, integer, integer, text) from public, anon;
grant execute on function public.ch_threads_list(text, integer, integer, text) to authenticated;
