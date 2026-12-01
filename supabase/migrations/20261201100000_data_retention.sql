-- Shaxsiy ma'lumotni saqlash muddati va hisobni anonimlashtirish MEXANIZMI (B-05).
--
-- Bu migratsiya faqat mexanizm: saqlash muddatini egasi va huquqshunos belgilaydi (B-05), kodda qat'iy muddat yo'q.
-- Rejalashtirilgan ish (pg_cron) yoqilmaydi: `purge_security_events` ni muddat belgilangach server chaqiradi.

-- ---------------------------------------------------------------------------------------------
-- 1. security_events: faqat shaxsiy maydonlarni tozalashga ruxsat.
--
--    Jadval faqat qo'shiladi (D-46): izni o'chirib bo'lmaydi. Lekin IP, brauzer matni, qurilma xeshi va tafsilot shaxsiy
--    ma'lumot, ularni muddatdan keyin tozalash kerak. Murosa: UPDATE umuman taqiqlanmaydi, balki faqat shu to'rt maydonni
--    "bo'shatish"ga ruxsat beradi (ip, user_agent, device_hash -> NULL; metadata -> '{}'); boshqa har qanday o'zgarish va
--    barcha DELETE/TRUNCATE avvalgidek rad etiladi. API rollarida UPDATE huquqi yo'q: tozalash faqat quyidagi funksiyalar
--    orqali. Hodisaning o'zi (tur, vaqt, foydalanuvchi kaliti) izi sifatida qoladi.
-- ---------------------------------------------------------------------------------------------
create function private.security_events_scrub_only() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.user_id, new.event_type, new.created_at, new.seq) is distinct from (old.id, old.user_id, old.event_type, old.created_at, old.seq)
     or new.ip is not null or new.user_agent is not null or new.device_hash is not null or new.metadata <> '{}'::jsonb then
    raise exception 'append-only table "security_events": only clearing personal fields is allowed'
      using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

revoke all on function private.security_events_scrub_only() from public;

drop trigger security_events_forbid_change on public.security_events;

create trigger security_events_forbid_delete
  before delete on public.security_events
  for each row execute function private.forbid_mutation();

create trigger security_events_scrub_only
  before update on public.security_events
  for each row execute function private.security_events_scrub_only();

-- ---------------------------------------------------------------------------------------------
-- 2. Server: berilgan muddatdan eski hodisalarning shaxsiy maydonlarini tozalaydi. Qancha qator o'zgargani qaytadi.
-- ---------------------------------------------------------------------------------------------
create function public.purge_security_events(p_older_than interval) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_older_than is null or p_older_than <= interval '0' then
    raise exception 'interval must be positive' using errcode = 'invalid_parameter_value';
  end if;

  update public.security_events
  set ip = null, user_agent = null, device_hash = null, metadata = '{}'::jsonb
  where created_at < now() - p_older_than
    and (ip is not null or user_agent is not null or device_hash is not null or metadata <> '{}'::jsonb);
  get diagnostics v_count = row_count;

  perform private.audit('security_events.purged', 'security_events', null, jsonb_build_object('older_than', p_older_than::text, 'count', v_count));
  return v_count;
end;
$$;

revoke all on function public.purge_security_events(interval) from public;
grant execute on function public.purge_security_events(interval) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Hisobni anonimlashtirish. Ruxsat: Admin (users.manage, aal2) yoki server (service_role).
--
--    Profil qatori qoladi (audit izi va tashqi kalitlar shunga bog'langan), lekin shaxsiy maydonlar qaytarib bo'lmas
--    tarzda tozalanadi, holat `deleted` bo'ladi. O'zini va oxirgi faol Adminni anonimlashtirib bo'lmaydi
--    (oxirgisini mavjud trigger rad etadi: PL004).
--
--    Server ishi (bazadan tashqari): (1) yopiq video fayllarini Storage API orqali o'chirish (`private-videos/<user_id>/`;
--    qatorni SQL bilan o'chirish faylni qoldiradi); (2) Auth hisobini YUMSHOQ o'chirish (`should_soft_delete`): qattiq
--    o'chirishni `profiles.id -> auth.users.id` (on delete restrict) rad etadi, yumshoq o'chirish esa Auth'dagi email
--    (username'dan hosil qilingan) va telefonni bo'shatadi, shuning uchun eski username qayta ishlatilishi mumkin.
-- ---------------------------------------------------------------------------------------------
create function public.anonymize_profile(p_user_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_status public.user_status;
begin
  if coalesce((select auth.role()), '') <> 'service_role' and not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_actor is not null and p_user_id = v_actor then
    raise exception 'own account' using errcode = 'PL003';
  end if;

  select status into v_status from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_status = 'deleted' then
    raise exception 'already anonymized' using errcode = 'PL002';
  end if;

  -- Avval holat: faol Admin bo'lsa va u oxirgisi bo'lsa trigger butun amalni rad etadi (PL004).
  update public.profiles set
    status = 'deleted',
    deleted_at = now(),
    username = 'deleted_' || substr(replace(p_user_id::text, '-', ''), 1, 20),
    phone = null,
    first_name = null,
    last_name = null,
    patronymic = null,
    institution_id = null,
    institution_other = null,
    faculty_name = null,
    specialization_name = null,
    course_year = null,
    group_name = null,
    birth_date = null,
    birth_place = null,
    email = null,
    email_verified_at = null
  where id = p_user_id;

  -- Rollar bekor qilinadi; vaqtinchalik to'liq kirish ruxsatlari (u subject yoki grantee bo'lsa) tugatiladi.
  update public.user_roles set revoked_at = now(), revoked_by = coalesce(v_actor, p_user_id)
  where user_id = p_user_id and revoked_at is null;
  update public.sensitive_access_grants set revoked_at = now(), revoked_by = coalesce(v_actor, p_user_id)
  where (subject_id = p_user_id or grantee_id = p_user_id) and revoked_at is null and expires_at > now();

  delete from auth.sessions where user_id = p_user_id;
  delete from private.known_devices where user_id = p_user_id;
  delete from private.email_tokens where user_id = p_user_id;
  delete from private.recovery_codes where user_id = p_user_id;

  update public.security_events set ip = null, user_agent = null, device_hash = null, metadata = '{}'::jsonb
  where user_id = p_user_id and (ip is not null or user_agent is not null or device_hash is not null or metadata <> '{}'::jsonb);

  perform private.audit('users.anonymized', 'profile', p_user_id::text);
end;
$$;

revoke all on function public.anonymize_profile(uuid) from public;
grant execute on function public.anonymize_profile(uuid) to authenticated, service_role;
