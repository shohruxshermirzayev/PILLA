-- Seanslar: ro'yxat va masofadan tugatish (AUTH-09).
--
-- Seanslarni Supabase Auth (`auth.sessions`) yuritadi; bu yerda ular uchun to'rtta funksiya: foydalanuvchi o'z
-- seanslarini ko'radi, bittasini yoki boshqa hammasini tugatadi; Admin foydalanuvchining barcha seanslarini
-- tugatadi. Seans o'chirilganda yangilash tokenlari ham o'chadi; kirish tokenining qolgan qisqa muddatida ham
-- baza holatni har so'rovda tekshiradi (parolni tiklash bilan bir xil yo'l, `revoke_user_sessions`).
--
-- "Joriy seans" — JWT dagi `session_id` da'vosi (Supabase Auth uni har tokenga qo'shadi).

-- ---------------------------------------------------------------------------------------------
-- 1. O'z seanslari ro'yxati. Faqat chaqiruvchining seanslari; manzil va qurilma — o'zining ma'lumoti.
-- ---------------------------------------------------------------------------------------------
create function public.list_my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  expires_at timestamptz,
  user_agent text,
  ip text,
  aal text,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at) as last_active_at,
    s.not_after as expires_at,
    s.user_agent,
    host(s.ip) as ip,
    s.aal::text as aal,
    s.id::text is not distinct from (select auth.jwt() ->> 'session_id') as is_current
  from auth.sessions s
  where s.user_id = (select auth.uid())
  order by last_active_at desc, s.id;
$$;

comment on function public.list_my_sessions() is 'Chaqiruvchining o''z seanslari (qurilma, manzil, faollik). Faqat o''ziniki.';

revoke all on function public.list_my_sessions() from public;
grant execute on function public.list_my_sessions() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. O'z seansini tugatish (joriy seansni ham: bu "chiqish" ga teng). Boshqaning seansi va mavjud bo'lmagan
--    seans bir xil javob beradi — seans mavjudligi oshkor bo'lmaydi.
-- ---------------------------------------------------------------------------------------------
create function public.end_my_session(p_session_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current boolean;
begin
  if (select auth.uid()) is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  v_current := p_session_id::text is not distinct from (select auth.jwt() ->> 'session_id');

  delete from auth.sessions where id = p_session_id and user_id = (select auth.uid());
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  perform private.audit('sessions.ended', 'profile', (select auth.uid())::text, jsonb_build_object('current', v_current));
end;
$$;

revoke all on function public.end_my_session(uuid) from public;
grant execute on function public.end_my_session(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Joriydan boshqa hamma o'z seanslarini tugatish. Joriy seans noma'lum bo'lsa (da'vo yo'q) hech narsa
--    tugatilmaydi: tasodifan hammasini tugatib yuborishdan ko'ra rad etish xavfsizroq.
-- ---------------------------------------------------------------------------------------------
create function public.end_my_other_sessions() returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current uuid;
  v_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  begin
    v_current := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when invalid_text_representation then
    v_current := null;
  end;
  if v_current is null then
    raise exception 'current session unknown' using errcode = 'PL002';
  end if;

  delete from auth.sessions where user_id = (select auth.uid()) and id <> v_current;
  get diagnostics v_count = row_count;

  if v_count > 0 then
    perform private.audit('sessions.ended_others', 'profile', (select auth.uid())::text, jsonb_build_object('count', v_count));
  end if;
  return v_count;
end;
$$;

revoke all on function public.end_my_other_sessions() from public;
grant execute on function public.end_my_other_sessions() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Admin: foydalanuvchining barcha seanslarini tugatadi (hisob xavfsizligi shubhasi, yo'qolgan qurilma).
--    Ruxsat: users.manage (Admin, aal2). O'z hisobi uchun emas: o'z seanslarini 2 va 3 bilan boshqaradi, aks holda
--    Admin tasodifan o'zini ham chiqarib yuborardi. Audit nol seans bo'lganda ham yoziladi.
-- ---------------------------------------------------------------------------------------------
create function public.admin_end_user_sessions(p_user_id uuid) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'own account' using errcode = 'PL003';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_count = row_count;

  perform private.audit('sessions.ended_by_admin', 'profile', p_user_id::text, jsonb_build_object('count', v_count));
  return v_count;
end;
$$;

revoke all on function public.admin_end_user_sessions(uuid) from public;
grant execute on function public.admin_end_user_sessions(uuid) to authenticated;
