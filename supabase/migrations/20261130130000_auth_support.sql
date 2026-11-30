-- Kirish va ro'yxatdan o'tish uchun server yordamchilari (AUTH-11; D-45, D-51).
--
-- Ikkala funksiyani faqat server chaqiradi (`service_role`): urinishlar hisobi va "yetim" Auth
-- hisobini topish. Foydalanuvchi sessiyasi bilan ularga kirib bo'lmaydi.

-- ---------------------------------------------------------------------------------------------
-- 1. Urinishlar chegarasi (AUTH-11): vaqt oynalari bo'yicha hisoblagich.
--
--    Kalit — server hisoblagan xesh (amal + username yoki IP manzil): jadvalda username ham, IP manzil
--    ham ochiq saqlanmaydi (docs/SECURITY_AND_PRIVACY.md: keraksiz shaxsiy ma'lumot yig'ilmaydi).
--    Hisob bazada turadi, shuning uchun server qayta ishga tushsa yoki bir nechta nusxada ishlasa ham saqlanadi.
-- ---------------------------------------------------------------------------------------------
create table private.rate_limits (
  key text not null,
  -- Oyna uzunligi kalitning bir qismi: bitta kalit turli uzunlikdagi oynalarda alohida sanaladi.
  window_seconds integer not null,
  window_start timestamptz not null,
  count integer not null,
  primary key (key, window_seconds, window_start),
  constraint rate_limits_key_is_hash check (key ~ '^[0-9a-f]{64}$'),
  constraint rate_limits_count_positive check (count > 0)
);

comment on table private.rate_limits is 'Urinishlar hisoblagichi: kalit (xesh) va vaqt oynasi bo''yicha. Faqat server.';

create index rate_limits_window_idx on private.rate_limits (window_start);

alter table private.rate_limits enable row level security;

-- Kalit bo'yicha joriy oynadagi urinishlar sonini `p_cost` ga oshiradi va natijani qaytaradi.
-- `p_cost = 0` — hisobni o'zgartirmasdan o'qish (masalan, parolni tekshirishdan oldin).
-- Oyna belgilangan chegaralarga tekislangan (masalan, 15 daqiqalik oynalar :00, :15, :30, :45 da boshlanadi).
create function public.rate_limit_hit(p_key text, p_window_seconds integer, p_cost integer default 1) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_count integer;
begin
  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'window must be between 1 second and 1 day' using errcode = 'invalid_parameter_value';
  end if;
  if p_cost is null or p_cost < 0 or p_cost > 1000 then
    raise exception 'cost must be between 0 and 1000' using errcode = 'invalid_parameter_value';
  end if;
  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  if p_cost = 0 then
    select r.count into v_count
    from private.rate_limits r
    where r.key = p_key and r.window_seconds = p_window_seconds and r.window_start = v_window;
    return coalesce(v_count, 0);
  end if;

  insert into private.rate_limits as r (key, window_seconds, window_start, count)
  values (p_key, p_window_seconds, v_window, p_cost)
  on conflict (key, window_seconds, window_start) do update set count = r.count + excluded.count
  returning r.count into v_count;

  -- Yangi oyna ochilganda eskirgan oynalar tozalanadi (eng uzun oyna bir kun).
  if v_count = p_cost then
    delete from private.rate_limits where window_start < now() - interval '2 days';
  end if;

  return v_count;
end;
$$;

comment on function public.rate_limit_hit(text, integer, integer) is
  'Urinishlar hisoblagichi: joriy oynadagi sonni oshiradi va qaytaradi. Faqat server uchun.';

revoke all on function public.rate_limit_hit(text, integer, integer) from public;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 2. "Yetim" Auth hisobi: username band, lekin profili yo'q.
--
--    Ro'yxatdan o'tish ikki qadamdan iborat: Auth hisobi, so'ng ariza (profil). Ikkinchi qadam
--    bajarilmasa server Auth hisobini o'chiradi; o'chirish ham bajarilmasa (masalan, tarmoq uzilsa),
--    username egasiz band bo'lib qoladi. Keyingi urinishda server shunday hisobni shu funksiya orqali
--    topadi va o'chiradi.
--
--    Bir daqiqadan yosh hisob qaytarilmaydi: u hozir bajarilayotgan boshqa ro'yxatdan o'tishga
--    tegishli bo'lishi mumkin.
-- ---------------------------------------------------------------------------------------------
create function public.orphan_auth_user_id(p_username text) returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users u
  where u.email = private.auth_identifier(p_username)
    and u.created_at < now() - interval '1 minute'
    and not exists (select 1 from public.profiles p where p.id = u.id)
  limit 1;
$$;

comment on function public.orphan_auth_user_id(text) is
  'Username band, lekin profili yo''q (bir daqiqadan eski) Auth hisobining kaliti. Faqat server uchun.';

revoke all on function public.orphan_auth_user_id(text) from public;
grant execute on function public.orphan_auth_user_id(text) to service_role;
